const express = require('express');
const payoneerPayout = require('../services/payouts/payoneer');
const localPayout = require('../services/payouts/localPayout');
const requireAuth = require('../middleware/require-auth');
const supabase = require('../config/supabase');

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
 * body: { amountUsd, currency, payoutMethodId, egpRate? }
 * The payout destination is loaded from the signed-in user's saved method.
 */
router.post('/request', requireAuth, async (_req, res) => {
  // Do not execute provider payouts from this legacy route. Wallet withdrawals
  // must first be reserved through the atomic TRINE withdrawal transaction and
  // reviewed by an administrator. Provider disbursement will be re-enabled only
  // through an approved, idempotent server-side provider adapter.
  return res.status(503).json({
    error: 'Automated payouts are temporarily unavailable. Submit a withdrawal request from your TRINE Wallet.',
  });
});

module.exports = router;
