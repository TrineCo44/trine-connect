const express = require('express');
const ledger = require('../services/ledger');
const paypalPayout = require('../services/payouts/paypal');
const payoneerPayout = require('../services/payouts/payoneer');
const localPayout = require('../services/payouts/localPayout');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

/**
 * GET /api/payouts/methods?countryCode=EG
 * Tells the frontend which payout methods to actually show a freelancer.
 * This is the enforcement point that keeps a broken "PayPal" button from
 * ever appearing for an Egyptian freelancer in the first place — better
 * to hide it here than let them pick it and fail at payout time.
 */
router.get('/methods', (req, res) => {
  const countryCode = (req.query.countryCode || '').toUpperCase();
  const methods = [];

  if (paypalPayout.isReceiveEligible(countryCode)) {
    methods.push({ id: 'paypal', label: 'PayPal' });
  }
  // Payoneer is broadly usable for Egyptian freelancers once your
  // partner program is approved — no country gate needed here beyond
  // whatever Payoneer itself supports for that country.
  methods.push({ id: 'payoneer', label: 'Payoneer (USD)' });

  if (countryCode === 'EG') {
    methods.push(
      { id: 'vodafone_cash', label: 'Vodafone Cash' },
      { id: 'instapay', label: 'InstaPay' },
      { id: 'fawry', label: 'Fawry' }
    );
  }

  res.json({ methods });
});

/**
 * POST /api/payouts/request
 * body: { userId, amountUsd, currency, method, countryCode, destination, egpRate? }
 *
 * destination shape depends on method:
 *  - paypal: { email }
 *  - payoneer: { payoneerId }
 *  - vodafone_cash / instapay / fawry: { phoneOrIban }
 */
router.post('/request', requireAuth, async (req, res) => {
  const { amountUsd, currency = 'USD', method, countryCode, destination, egpRate } = req.body;
  const userId = req.user.id;

  try {
    if (!Number.isFinite(Number(amountUsd)) || Number(amountUsd) <= 0) {
      return res.status(400).json({ error: 'amountUsd must be greater than zero' });
    }
    if (!destination || typeof destination !== 'object') {
      return res.status(400).json({ error: 'A payout destination is required' });
    }
    const account = await ledger.getBalance(userId, currency);

    if (account.available < amountUsd) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    let result;

    switch (method) {
      case 'paypal':
        result = await paypalPayout.sendPayout({
          freelancerId: userId,
          email: destination.email,
          amountUsd,
          countryCode,
        });
        break;

      case 'payoneer':
        result = await payoneerPayout.requestPayout({
          freelancerId: userId,
          payoneerId: destination.payoneerId,
          amountUsd,
        });
        break;

      case 'vodafone_cash':
      case 'instapay':
      case 'fawry':
        result = await localPayout.requestPayout({
          freelancerId: userId,
          amountUsd,
          method,
          phoneOrIban: destination.phoneOrIban,
          egpRate,
        });
        break;

      default:
        return res.status(400).json({ error: `Unknown payout method: ${method}` });
    }

    // Only debit the ledger after the payout call succeeded (or was
    // successfully queued) — never debit first and hope the call works.
    await ledger.debit(userId, currency, amountUsd, `Payout via ${method}`);

    res.json({ status: 'ok', result });
  } catch (err) {
    if (err.code === 'PAYPAL_COUNTRY_NOT_ELIGIBLE') {
      return res.status(400).json({ error: err.message });
    }
    console.error('Payout failed', err.response?.data || err.message);
    res.status(500).json({ error: 'Payout failed', detail: err.message });
  }
});

module.exports = router;
