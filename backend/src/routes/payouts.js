const express = require('express');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

/**
 * GET /api/payouts/methods?countryCode=EG
 * Legacy discovery endpoint. Only local destinations are listed here;
 * automated provider methods remain hidden until partner onboarding is approved.
 */
router.get('/methods', (req, res) => {
  const countryCode = (req.query.countryCode || '').toUpperCase();
  const methods = [];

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
