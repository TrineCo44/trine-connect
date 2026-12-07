const express = require('express');
const ledger = require('../services/ledger');
const paypalPayout = require('../services/payouts/paypal');
const payoneerPayout = require('../services/payouts/payoneer');
const localPayout = require('../services/payouts/localPayout');
const requireAuth = require('../middleware/require-auth');
const supabase = require('../config/supabase');

const MIN_WITHDRAWAL_USD = 25;
const MAX_WITHDRAWAL_USD = 500;
const WITHDRAWAL_FEE_RATE = 0.05;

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
 * body: { amountUsd, currency, payoutMethodId, egpRate? }
 * The payout destination is loaded from the signed-in user's saved method.
 */
router.post('/request', requireAuth, async (req, res) => {
  const { amountUsd, currency = 'USD', payoutMethodId, egpRate } = req.body;
  const userId = req.user.id;

  try {
    const requestedAmountUsd = Number(amountUsd);
    if (!Number.isFinite(requestedAmountUsd) || requestedAmountUsd < MIN_WITHDRAWAL_USD || requestedAmountUsd > MAX_WITHDRAWAL_USD) {
      return res.status(400).json({ error: 'Withdrawals must be between $25 and $500' });
    }
    if (String(currency).toUpperCase() !== 'USD') {
      return res.status(400).json({ error: 'Withdrawals are currently available in USD only' });
    }
    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('id_verified').eq('id', userId).maybeSingle();
    if (profileError) throw profileError;
    if (profile?.id_verified !== true) {
      return res.status(403).json({ error: 'Identity verification is required before you can withdraw' });
    }
    if (typeof payoutMethodId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payoutMethodId)) {
      return res.status(400).json({ error: 'Choose a saved payout method' });
    }
    const { data: payoutMethod, error: methodError } = await supabase
      .from('payout_methods')
      .select('id, method_type, account_identifier, country')
      .eq('id', payoutMethodId)
      .eq('user_id', userId)
      .maybeSingle();
    if (methodError) throw methodError;
    if (!payoutMethod || !payoutMethod.account_identifier) {
      return res.status(404).json({ error: 'Saved payout method not found' });
    }
    const method = payoutMethod.method_type;
    const accountIdentifier = payoutMethod.account_identifier;
    const countryCode = String(payoutMethod.country || '').toUpperCase();
    const account = await ledger.getBalance(userId, 'USD');
    if (account.available < requestedAmountUsd) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    const feeUsd = Math.round(requestedAmountUsd * WITHDRAWAL_FEE_RATE * 100) / 100;
    const payoutAmountUsd = Math.round((requestedAmountUsd - feeUsd) * 100) / 100;
    let result;

    switch (method) {
      case 'paypal':
        result = await paypalPayout.sendPayout({
          freelancerId: userId,
          email: accountIdentifier,
          amountUsd: payoutAmountUsd,
          countryCode,
        });
        break;

      case 'payoneer':
        result = await payoneerPayout.requestPayout({
          freelancerId: userId,
          payoneerId: accountIdentifier,
          amountUsd: payoutAmountUsd,
        });
        break;

      case 'vodafone_cash':
      case 'instapay':
      case 'fawry':
        result = await localPayout.requestPayout({
          freelancerId: userId,
          amountUsd: payoutAmountUsd,
          method,
          phoneOrIban: accountIdentifier,
          egpRate,
        });
        break;

      default:
        return res.status(400).json({ error: `Unknown payout method: ${method}` });
    }

    // Only debit the ledger after the payout call succeeded (or was
    // successfully queued) — never debit first and hope the call works.
    await ledger.debit(userId, "USD", requestedAmountUsd, `Payout via ${method} (5% fee: ${feeUsd.toFixed(2)})`);

    res.json({ status: 'ok', result, requestedAmountUsd, feeUsd, payoutAmountUsd });
  } catch (err) {
    if (err.code === 'PAYPAL_COUNTRY_NOT_ELIGIBLE') {
      return res.status(400).json({ error: err.message });
    }
    console.error('Payout failed', err.response?.data || err.message);
    res.status(500).json({ error: 'Payout failed', detail: err.message });
  }
});

module.exports = router;
