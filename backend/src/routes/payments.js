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

    const amountEgpPiasters = Math.round(amount * config.fx.egpPerUsd * 100);
    if (amountEgpPiasters <= 0) {
      return res.status(400).json({ error: 'Converted payment amount is too small' });
    }
    const merchantOrderId = crypto.randomUUID();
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
        ...billingData,
        email: req.user.email || billingData.email || 'customer@trine.invalid',
      },
      integrationIds: [config.paymob.integrationIdCard],
      merchantOrderId,
      notificationUrl: config.paymob.notificationUrl,
      redirectionUrl: config.paymob.redirectionUrl,
    });

    const { error: updateError } = await supabase.from('paymob_topups')
      .update({ paymob_intention_id: String(intention.id) })
      .eq('merchant_order_id', merchantOrderId);
    if (updateError) throw updateError;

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
