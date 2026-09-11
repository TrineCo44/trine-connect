const express = require('express');
const paymob = require('../services/paymob');
const ledger = require('../services/ledger');
const config = require('../config');

const router = express.Router();

/**
 * POST /api/payments/charge
 * body: { clientOrderId, amountUsd, freelancerId, jobDescription, billingData }
 *
 * Creates a Paymob payment intention for a client to pay into escrow.
 * Frontend takes the returned client_secret and renders Paymob's
 * unified checkout with it.
 */
router.post('/charge', async (req, res) => {
  try {
    const { clientOrderId, amountUsd, freelancerId, billingData } = req.body;

    if (!amountUsd || amountUsd <= 0) {
      return res.status(400).json({ error: 'amountUsd must be > 0' });
    }

    // NOTE: Paymob settles Egyptian rails in EGP. If you're charging
    // in USD-equivalent, decide your EGP conversion here (or charge in
    // EGP directly and keep the USD figure as your internal reference
    // price) — don't assume the client's card gets billed in USD just
    // because your ledger tracks USD.
    const amountCents = Math.round(amountUsd * 100);

    const intention = await paymob.createIntention({
      amountCents,
      currency: 'EGP', // change to 'USD' only if your Paymob account/integration supports it
      billingData,
      integrationIds: [config.paymob.integrationIdCard, config.paymob.integrationIdWallet].filter(
        Boolean
      ),
      merchantOrderId: clientOrderId,
      redirectionUrl: undefined,
    });

    // Track the pending escrow entry however fits your job/order model —
    // this is intentionally left as a log line since order state lives
    // in your real DB, not in this scaffold.
    console.log('Created Paymob intention for order', clientOrderId, 'freelancer', freelancerId);

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
      config.paymob.publicKey
    )}&clientSecret=${encodeURIComponent(intention.client_secret)}`;

    res.json({ clientSecret: intention.client_secret, paymobIntentionId: intention.id, checkoutUrl });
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

  if (transaction.success) {
    // Resolve userId from your own order record using
    // transaction.order.merchant_order_id — not shown here since order
    // storage isn't part of this scaffold.
    const userId = transaction.order?.merchant_order_id;
    const amountCents = transaction.amount_cents;
    const currency = transaction.currency || 'EGP';

    if (userId && amountCents) {
      const amount = amountCents / 100; // wallets.available is decimal, not cents
      try {
        await ledger.credit(userId, currency, amount, `Paymob transaction #${transaction.id}`);
        console.log(`Credited ${amount} ${currency} to ${userId} after successful payment`);
      } catch (err) {
        console.error('Failed to credit ledger from webhook', err);
        return res.status(500).send('Ledger credit failed');
      }
    }
  } else {
    console.log('Paymob transaction failed or was declined', transaction.id);
  }

  res.sendStatus(200);
});

module.exports = router;
