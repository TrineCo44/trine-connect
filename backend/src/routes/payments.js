const express = require('express');
const paymob = require('../services/paymob');
const supabase = require('../config/supabase');
const config = require('../config');
const crypto = require('crypto');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();
const chargeAttempts = new Map();

function limitPaymentIntentRequests(req, res, next) {
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 8;
  const current = chargeAttempts.get(req.user.id);
  const recent = current && now - current.startedAt < windowMs
    ? current
    : { startedAt: now, count: 0 };

  if (recent.count >= limit) {
    res.setHeader('Retry-After', Math.ceil((recent.startedAt + windowMs - now) / 1000));
    return res.status(429).json({ error: 'Too many payment attempts. Please wait one minute and try again.' });
  }

  recent.count += 1;
  chargeAttempts.set(req.user.id, recent);

  if (chargeAttempts.size > 10000) {
    for (const [userId, entry] of chargeAttempts) {
      if (now - entry.startedAt >= windowMs) chargeAttempts.delete(userId);
    }
  }
  return next();
}

function billingField(input, key, fallback = 'NA') {
  const value = input && typeof input[key] === 'string' ? input[key].trim() : '';
  return (value || fallback).slice(0, 120);
}

function buildBillingData(input, user) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const metadata = user.user_metadata || {};
  return {
    apartment: billingField(source, 'apartment'),
    email: user.email,
    floor: billingField(source, 'floor'),
    first_name: billingField(source, 'first_name', metadata.first_name || 'TRINE'),
    street: billingField(source, 'street'),
    building: billingField(source, 'building'),
    phone_number: billingField(source, 'phone_number', metadata.phone_number || 'NA'),
    shipping_method: billingField(source, 'shipping_method', 'UNK'),
    postal_code: billingField(source, 'postal_code'),
    city: billingField(source, 'city', metadata.city || 'NA'),
    country: billingField(source, 'country', metadata.country || 'EG'),
    last_name: billingField(source, 'last_name', metadata.last_name || 'Customer'),
    state: billingField(source, 'state', metadata.state_region || 'NA'),
  };
}

/**
 * POST /api/payments/charge
 * body: { clientOrderId, amountUsd, freelancerId, jobDescription, billingData }
 *
 * Creates a Paymob payment intention for a client to pay into escrow.
 * Frontend takes the returned client_secret and renders Paymob's
 * unified checkout with it.
 */
router.post('/charge', requireAuth, limitPaymentIntentRequests, async (req, res) => {
  try {
    const { amountUsd, billingData = {}, requestKey } = req.body;
    const amount = Number(amountUsd);
    if (typeof requestKey !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey)) {
      return res.status(400).json({ error: 'A valid payment request key is required' });
    }

    if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || Math.round(amount * 100) !== amount * 100) {
      return res.status(400).json({ error: 'amountUsd must be between 1 and 10000 with at most 2 decimal places' });
    }
    if (!Number.isFinite(config.fx.egpPerUsd) || config.fx.egpPerUsd <= 0) {
      return res.status(503).json({ error: 'PAYMOB_EGP_PER_USD must be configured before accepting top-ups' });
    }
    if (/^(pk_live_|sk_live_)/i.test(config.paymob.publicKey || '') ||
        /^(pk_live_|sk_live_)/i.test(config.paymob.secretKey || '')) {
      return res.status(503).json({
        error: 'Live Paymob payments are disabled until refund and chargeback reconciliation is implemented and verified.',
      });
    }
    if (!config.paymob.publicKey || !config.paymob.secretKey || !config.paymob.integrationIdCard) {
      return res.status(503).json({ error: 'Paymob card payments are not configured' });
    }
    if (!config.paymob.hmacSecret || !config.paymob.notificationUrl) {
      return res.status(503).json({ error: 'Paymob webhook URL and HMAC secret must be configured before accepting payments' });
    }
    try {
      const callbackUrl = new URL(config.paymob.notificationUrl);
      if (callbackUrl.protocol !== 'https:' || callbackUrl.pathname !== '/api/payments/webhook') {
        return res.status(503).json({ error: 'PAYMOB_NOTIFICATION_URL must be the public HTTPS webhook endpoint' });
      }
    } catch {
      return res.status(503).json({ error: 'PAYMOB_NOTIFICATION_URL must be a valid public HTTPS URL' });
    }
    if (!req.user.email) {
      return res.status(400).json({ error: 'A verified account email is required for card payments' });
    }

    try {
      const returnUrl = new URL(config.paymob.redirectionUrl);
      if (returnUrl.protocol !== 'https:') {
        return res.status(503).json({ error: 'PAYMOB_REDIRECTION_URL must use HTTPS' });
      }
    } catch {
      return res.status(503).json({ error: 'PAYMOB_REDIRECTION_URL must be a valid HTTPS URL' });
    }

    const amountEgpPiasters = Math.round(amount * config.fx.egpPerUsd * 100);
    if (amountEgpPiasters <= 0) {
      return res.status(400).json({ error: 'Converted payment amount is too small' });
    }

    const { data: claim, error: claimError } = await supabase.rpc('claim_paymob_topup_intention', {
      _user_id: req.user.id,
      _idempotency_key: requestKey,
      _amount_usd: amount.toFixed(2),
      _amount_egp_piasters: amountEgpPiasters,
    });
    if (claimError) throw claimError;

    if (claim?.status === 'conflict') {
      return res.status(409).json({ error: 'This payment request key was already used for a different amount' });
    }
    if (claim?.status === 'paid') {
      return res.status(409).json({ error: 'This payment request has already been completed' });
    }
    if (claim?.status === 'in_progress') {
      res.setHeader('Retry-After', '10');
      return res.status(409).json({ error: 'Your payment checkout is still being prepared. Please retry shortly.' });
    }
    if (claim?.status === 'ready' && claim.client_secret && claim.paymob_intention_id) {
      const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
        config.paymob.publicKey
      )}&clientSecret=${encodeURIComponent(claim.client_secret)}`;
      return res.json({
        clientSecret: claim.client_secret,
        paymobIntentionId: claim.paymob_intention_id,
        checkoutUrl,
        amountUsd: amount,
        amountEgp: (amountEgpPiasters / 100).toFixed(2),
        egpPerUsd: config.fx.egpPerUsd,
      });
    }
    if (claim?.status !== 'create' || !claim.merchant_order_id || !claim.creation_token) {
      throw new Error('Paymob payment request could not be reserved');
    }

    const merchantOrderId = claim.merchant_order_id;
    const creationToken = claim.creation_token;

    const intention = await paymob.createIntention({
      amountCents: amountEgpPiasters,
      currency: 'EGP',
      billingData: buildBillingData(billingData, req.user),
      integrationIds: [config.paymob.integrationIdCard],
      merchantOrderId,
      notificationUrl: config.paymob.notificationUrl,
      redirectionUrl: config.paymob.redirectionUrl,
    });

    const { data: savedIntention, error: updateError } = await supabase.from('paymob_topups')
      .update({
        paymob_intention_id: String(intention.id),
        client_secret: intention.client_secret,
        intention_started_at: null,
        intention_token: null,
      })
      .eq('merchant_order_id', merchantOrderId)
      .eq('intention_token', creationToken)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!savedIntention) {
      return res.status(409).json({ error: 'The payment request changed while checkout was being prepared. Please try again.' });
    }

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
      config.paymob.publicKey
    )}&clientSecret=${encodeURIComponent(intention.client_secret)}`;

    res.json({
      clientSecret: intention.client_secret,
      paymobIntentionId: intention.id,
      checkoutUrl,
      amountUsd: amount,
      amountEgp: (amountEgpPiasters / 100).toFixed(2),
      egpPerUsd: config.fx.egpPerUsd,
    });
  } catch (err) {
    console.error('Failed to create Paymob intention', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to create payment intention' });
  }
});

/**
 * POST /api/payments/webhook
 * Paymob calls this after a transaction attempt. ALWAYS verify the
 * HMAC before trusting the payload — never credit a ledger based on
 * an unverified webhook.
 */
router.post('/webhook', express.json(), async (req, res) => {
  const receivedHmac = req.query.hmac;
  const transaction = req.body.obj;

  if (!transaction || !receivedHmac) {
    return res.status(400).send('Missing transaction or hmac');
  }

  const valid = paymob.verifyTransactionHmac(transaction, receivedHmac);
  if (!valid) {
    console.warn('Rejected Paymob webhook with invalid HMAC');
    return res.status(401).send('Invalid HMAC');
  }

  if (
    transaction.success === true &&
    transaction.pending !== true &&
    transaction.is_refunded !== true &&
    transaction.is_voided !== true
  ) {
    if (!config.paymob.integrationIdCard) {
      return res.status(503).send('Paymob card integration is not configured');
    }
    if (String(transaction.integration_id) !== String(config.paymob.integrationIdCard)) {
      console.warn('Rejected Paymob callback for an unexpected integration');
      return res.status(400).send('Unexpected payment integration');
    }

    const merchantOrderId = transaction.order?.merchant_order_id;
    const amountCents = Number(transaction.amount_cents);
    if (
      !merchantOrderId ||
      !transaction.id ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0 ||
      String(transaction.currency).toUpperCase() !== 'EGP'
    ) {
      return res.status(400).send('Missing or invalid payment reference, amount, or currency');
    }

    const { data: topup, error: lookupError } = await supabase.from('paymob_topups')
      .select('merchant_order_id')
      .eq('merchant_order_id', String(merchantOrderId))
      .maybeSingle();
    if (lookupError) {
      console.error('Failed to look up Paymob top-up', lookupError);
      return res.status(500).send('Payment lookup failed');
    }
    if (!topup) return res.status(404).send('Unknown payment reference');

    const { error: creditError } = await supabase.rpc('complete_paymob_topup', {
      _merchant_order_id: String(merchantOrderId),
      _transaction_id: String(transaction.id),
      _amount_egp_piasters: amountCents,
      _currency: String(transaction.currency),
    });
    if (creditError) {
      console.error('Failed to reconcile Paymob top-up', creditError);
      return res.status(500).send('Ledger credit failed');
    }
  } else {
    console.log('Paymob transaction failed or was declined', transaction.id);
  }

  res.sendStatus(200);
});

module.exports = router;
