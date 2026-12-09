const express = require('express');
const paymob = require('../services/paymob');
const supabase = require('../config/supabase');
const config = require('../config');
const crypto = require('crypto');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

/**
 * POST /api/payments/charge
 * body: { clientOrderId, amountUsd, freelancerId, jobDescription, billingData }
 *
 * Creates a Paymob payment intention for a client to pay into escrow.
 * Frontend takes the returned client_secret and renders Paymob's
 * unified checkout with it.
 */
router.post('/charge', requireAuth, async (req, res) => {
  let merchantOrderId = null;
  let paymentIntentId = null;
  try {
    const { amountUsd, billingData = {} } = req.body;
    const amount = Number(amountUsd);

    if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || Math.round(amount * 100) !== amount * 100) {
      return res.status(400).json({ error: 'amountUsd must be between 1 and 10000 with at most 2 decimal places' });
    }
    if (!Number.isFinite(config.fx.egpPerUsd) || config.fx.egpPerUsd <= 0) {
      return res.status(503).json({ error: 'PAYMOB_EGP_PER_USD must be configured before accepting top-ups' });
    }
    if (!config.paymob.publicKey || !config.paymob.secretKey || !config.paymob.integrationIdCard) {
      return res.status(503).json({ error: 'Paymob card payments are not configured' });
    }

    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('first_name, last_name, phone_number, country, state_region')
      .eq('id', req.user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const firstName = String(profile?.first_name || billingData.first_name || '').trim();
    const lastName = String(profile?.last_name || billingData.last_name || '').trim();
    const phoneNumber = String(profile?.phone_number || billingData.phone_number || '').trim();
    const email = String(req.user.email || billingData.email || '').trim();
    if (!firstName || !lastName || !email || !/^\+?[0-9][0-9\s().-]{6,18}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Complete your first name, last name and a valid phone number in your TRINE profile before starting a payment.',
      });
    }

    const amountEgpPiasters = Math.round(amount * config.fx.egpPerUsd * 100);
    if (amountEgpPiasters <= 0) {
      return res.status(400).json({ error: 'Converted payment amount is too small' });
    }

    const { data: pendingTopup, error: pendingTopupError } = await supabase.from('paymob_topups')
      .select('merchant_order_id')
      .eq('user_id', req.user.id)
      .eq('status', 'pending')
      .limit(1)
      .maybeSingle();
    if (pendingTopupError) throw pendingTopupError;
    if (pendingTopup) {
      return res.status(409).json({
        error: 'You already have a pending top-up. Complete it or contact support before starting another.',
      });
    }

    merchantOrderId = crypto.randomUUID();
    const { error: insertError } = await supabase.from('paymob_topups').insert({
      user_id: req.user.id,
      merchant_order_id: merchantOrderId,
      amount_usd: amount.toFixed(2),
      amount_egp_piasters: amountEgpPiasters,
      status: 'pending',
    });
    if (insertError) throw insertError;

    const intention = await paymob.createIntention({
      amountCents: amountEgpPiasters,
      currency: 'EGP',
      billingData: {
        first_name: firstName,
        last_name: lastName,
        email,
        phone_number: phoneNumber,
        country: String(profile?.country || billingData.country || 'EG'),
        city: String(profile?.state_region || billingData.city || 'NA'),
        state: String(profile?.state_region || billingData.state || 'NA'),
        street: String(billingData.street || 'NA'),
        building: String(billingData.building || 'NA'),
        floor: String(billingData.floor || 'NA'),
        apartment: String(billingData.apartment || 'NA'),
        postal_code: String(billingData.postal_code || 'NA'),
      },
      integrationIds: [config.paymob.integrationIdCard],
      merchantOrderId,
      redirectionUrl: undefined,
      notificationUrl: config.paymob.notificationUrl,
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
        idempotency_key: merchantOrderId,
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

    const { error: updateError } = await supabase.from('paymob_topups')
      .update({
        paymob_intention_id: String(intention.id),
        paymob_order_id: paymobOrderId,
        payment_intent_id: paymentIntent.id,
      })
      .eq('merchant_order_id', merchantOrderId);
    if (updateError) throw updateError;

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
    if (merchantOrderId) {
      await supabase.from('paymob_topups').delete().eq('merchant_order_id', merchantOrderId);
    }
    console.error('Failed to create Paymob intention', { status: err.response?.status, code: err.code, message: err.message });
    return res.status(500).json({ error: 'Failed to create payment intention' });
  }
});

/**
 * POST /api/payments/webhook
 * Paymob calls this after a transaction attempt. ALWAYS verify the
 * HMAC before trusting the payload — never credit a ledger based on
 * an unverified webhook.
 */
router.post('/webhook', async (req, res) => {
  const receivedHmac = req.query.hmac;
  const transaction = req.body?.obj;

  if (!transaction || typeof receivedHmac !== 'string') {
    return res.status(400).send('Missing transaction or HMAC');
  }

  if (!paymob.verifyTransactionHmac(transaction, receivedHmac)) {
    console.warn('Rejected Paymob webhook with invalid HMAC');
    return res.status(401).send('Invalid HMAC');
  }

  // order.id is part of Paymob's signed HMAC field list. Use it as the
  // authoritative callback lookup key; merchant_order_id is only a secondary
  // consistency check because it is not part of the HMAC calculation.
  const paymobOrderId = Number(transaction.order?.id);
  const callbackMerchantReference = transaction.order?.merchant_order_id;
  const transactionId = transaction.id;
  const amountPiasters = Number(transaction.amount_cents);
  const currency = String(transaction.currency || '').toUpperCase();

  if (!Number.isSafeInteger(paymobOrderId) || paymobOrderId <= 0
    || transactionId === undefined || transactionId === null
    || !Number.isSafeInteger(amountPiasters) || amountPiasters <= 0
    || currency !== 'EGP'
    || String(transaction.integration_id) !== String(config.paymob.integrationIdCard)) {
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

  // Pending authorizations and refund/void notifications are acknowledged but
  // never treated as a successful wallet top-up by this handler.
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
