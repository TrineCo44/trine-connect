const express = require('express');
const paymob = require('../services/paymob');
const supabase = require('../config/supabase');
const config = require('../config');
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

function countryCode(value) {
  const raw = String(value || '').trim();
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  const known = {
    egypt: 'EG', 'south sudan': 'SS', sudan: 'SD', kenya: 'KE',
    nigeria: 'NG', ghana: 'GH', uganda: 'UG', ethiopia: 'ET',
    'united states': 'US', usa: 'US', 'united kingdom': 'GB', uk: 'GB',
    'saudi arabia': 'SA', 'united arab emirates': 'AE', canada: 'CA',
  };
  return known[raw.toLowerCase()] || 'EG';
}

function buildBillingData(input, user, profile) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    apartment: billingField(source, 'apartment'),
    email: user.email,
    floor: billingField(source, 'floor'),
    first_name: billingField(source, 'first_name', profile.first_name),
    street: billingField(source, 'street'),
    building: billingField(source, 'building'),
    phone_number: billingField(source, 'phone_number', profile.phone_number),
    shipping_method: billingField(source, 'shipping_method', 'UNK'),
    postal_code: billingField(source, 'postal_code'),
    city: billingField(source, 'city', profile.state_region || 'NA'),
    country: countryCode(source.country || profile.country || 'EG'),
    last_name: billingField(source, 'last_name', profile.last_name),
    state: billingField(source, 'state', profile.state_region || 'NA'),
  };
}

/**
 * Create a sandbox Paymob top-up intention. The signed Paymob order ID is
 * persisted and used for webhook correlation; merchant_order_id is only a
 * secondary consistency check because it is not included in Paymob's HMAC.
 */
router.post('/charge', requireAuth, limitPaymentIntentRequests, async (req, res) => {
  let paymentIntentId = null;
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
    if (!req.user.email || !req.user.email_confirmed_at) {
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

    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('first_name, last_name, phone_number, country, state_region')
      .eq('id', req.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    const firstName = String(profile?.first_name || '').trim();
    const lastName = String(profile?.last_name || '').trim();
    const phoneNumber = String(profile?.phone_number || '').trim();
    if (!firstName || !lastName || !/^\+?[0-9][0-9\s().-]{6,18}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Complete your first name, last name and a valid phone number in your TRINE profile before starting a payment.',
      });
    }

    const amountEgpPiasters = Math.round(amount * config.fx.egpPerUsd * 100);
    if (!Number.isSafeInteger(amountEgpPiasters) || amountEgpPiasters <= 0) {
      return res.status(400).json({ error: 'Converted payment amount is invalid' });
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
    if (claim?.status === 'pending_existing') {
      return res.status(409).json({
        error: 'You already have a pending top-up. Complete it or contact support before starting another.',
      });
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
      billingData: buildBillingData(billingData, req.user, profile),
      integrationIds: [config.paymob.integrationIdCard, config.paymob.integrationIdWallet].filter(Boolean),
      merchantOrderId,
      specialReference: merchantOrderId,
      notificationUrl: config.paymob.notificationUrl,
      redirectionUrl: config.paymob.redirectionUrl,
    });

    const paymobOrderId = Number(intention.intention_order_id);
    if (intention.id === undefined || intention.id === null
      || typeof intention.client_secret !== 'string' || !intention.client_secret
      || !Number.isSafeInteger(paymobOrderId) || paymobOrderId <= 0) {
      throw new Error('Paymob did not return a complete intention and signed order reference');
    }

    const { data: paymentIntent, error: intentError } = await supabase.from('trine_payment_intents')
      .insert({
        user_id: req.user.id,
        provider_code: 'paymob',
        client_reference: merchantOrderId,
        provider_reference: String(intention.id),
        idempotency_key: requestKey,
        amount: amount.toFixed(2),
        currency: 'USD',
        status: 'requires_action',
        description: 'Paymob wallet top-up',
        provider_metadata: {
          paymob_order_id: paymobOrderId,
          amount_egp_piasters: amountEgpPiasters,
        },
      })
      .select('id')
      .single();
    if (intentError) throw intentError;
    paymentIntentId = paymentIntent.id;

    const { data: savedIntention, error: updateError } = await supabase.from('paymob_topups')
      .update({
        paymob_intention_id: String(intention.id),
        paymob_order_id: paymobOrderId,
        payment_intent_id: paymentIntent.id,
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
      await supabase.from('trine_payment_intents').delete().eq('id', paymentIntent.id);
      paymentIntentId = null;
      return res.status(409).json({ error: 'The payment request changed while checkout was being prepared. Please try again.' });
    }

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
      config.paymob.publicKey
    )}&clientSecret=${encodeURIComponent(intention.client_secret)}`;
    return res.json({
      clientSecret: intention.client_secret,
      paymobIntentionId: String(intention.id),
      checkoutUrl,
      amountUsd: amount,
      amountEgp: (amountEgpPiasters / 100).toFixed(2),
      egpPerUsd: config.fx.egpPerUsd,
    });
  } catch (err) {
    if (paymentIntentId) {
      await supabase.from('trine_payment_intents').delete().eq('id', paymentIntentId);
    }
    console.error('Failed to create Paymob intention', { status: err.response?.status, code: err.code, message: err.message });
    return res.status(500).json({ error: 'Failed to create payment intention' });
  }
});

/**
 * Paymob transaction-processed webhook. Only a valid HMAC and the signed
 * order.id can identify the pending top-up; merchant_order_id is secondary.
 */
router.post('/webhook', express.json(), async (req, res) => {
  const receivedHmac = req.query.hmac;
  const transaction = req.body?.obj;
  if (!transaction || typeof receivedHmac !== 'string') {
    return res.status(400).send('Missing transaction or HMAC');
  }
  if (!paymob.verifyTransactionHmac(transaction, receivedHmac)) {
    console.warn('Rejected Paymob webhook with invalid HMAC');
    return res.status(401).send('Invalid HMAC');
  }

  const paymobOrderId = Number(transaction.order?.id);
  const callbackMerchantReference = transaction.order?.merchant_order_id;
  const transactionId = transaction.id;
  const amountPiasters = Number(transaction.amount_cents);
  const currency = String(transaction.currency || '').toUpperCase();

  if (!Number.isSafeInteger(paymobOrderId) || paymobOrderId <= 0
    || transactionId === undefined || transactionId === null
    || !Number.isSafeInteger(amountPiasters) || amountPiasters <= 0
    || currency !== 'EGP'
    || ![config.paymob.integrationIdCard, config.paymob.integrationIdWallet]
      .filter(Boolean)
      .map(String)
      .includes(String(transaction.integration_id))) {
    return res.status(400).send('Invalid signed order reference, amount, currency or integration');
  }

  const { data: topup, error: lookupError } = await supabase.from('paymob_topups')
    .select('merchant_order_id, amount_egp_piasters, payment_intent_id')
    .eq('paymob_order_id', paymobOrderId)
    .maybeSingle();
  if (lookupError) {
    console.error('Failed to look up Paymob top-up', lookupError);
    return res.status(500).send('Payment lookup failed');
  }
  if (!topup) return res.status(404).send('Unknown signed Paymob order reference');
  if (callbackMerchantReference && callbackMerchantReference !== topup.merchant_order_id) {
    return res.status(400).send('Merchant reference does not match the signed Paymob order');
  }
  if (amountPiasters !== topup.amount_egp_piasters || !topup.payment_intent_id) {
    return res.status(400).send('Paymob amount or payment intent does not match the stored top-up');
  }

  const finalSuccess = transaction.success === true
    && transaction.pending === false
    && transaction.error_occured === false
    && transaction.is_refunded !== true
    && transaction.is_voided !== true;
  const finalFailure = transaction.success === false
    && transaction.pending === false
    && transaction.is_refunded !== true
    && transaction.is_voided !== true;

  // Refund and void callbacks are acknowledged but not reversed automatically.
  // Live keys are blocked until that reversal path is implemented.
  if (!finalSuccess && !finalFailure) return res.sendStatus(200);

  const rpcName = finalSuccess ? 'complete_paymob_topup' : 'fail_paymob_topup';
  const { error: reconciliationError } = await supabase.rpc(rpcName, {
    _merchant_order_id: topup.merchant_order_id,
    _paymob_order_id: paymobOrderId,
    _transaction_id: String(transactionId),
    _amount_egp_piasters: amountPiasters,
    _currency: currency,
  });
  if (reconciliationError) {
    console.error('Failed to reconcile Paymob callback', {
      outcome: finalSuccess ? 'success' : 'failure',
      code: reconciliationError.code,
      message: reconciliationError.message,
    });
    return res.status(500).send('Payment reconciliation failed');
  }
  return res.sendStatus(200);
});

module.exports = router;
