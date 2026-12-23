const express = require('express');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

// Provider payouts are intentionally disabled until the platform has
// approved provider accounts, persistent payout reconciliation, and
// operational monitoring. Withdrawal requests are created by the
// authenticated TRINE wallet workflow and reviewed through its admin queue.
router.get('/methods', (_req, res) => {
  res.json({
    methods: [],
    automatedPayoutsEnabled: false,
    message: 'Payout execution is not enabled yet. Withdrawal requests are handled through TRINE wallet review.',
  });
});

router.post('/request', requireAuth, (_req, res) => {
  return res.status(503).json({
    error: 'Automated payout execution is disabled until provider onboarding and reconciliation are complete.',
  });
});

module.exports = router;
