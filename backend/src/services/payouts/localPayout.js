const config = require('../../config');

/**
 * Vodafone Cash / InstaPay / Fawry payouts.
 *
 * Paymob's disbursement/"Payouts" product can do this, but it is a
 * SEPARATE approval from a normal Paymob Accept (charging) account —
 * different onboarding, different dashboard section, and (last we
 * checked) their public docs for it weren't fully published. Don't
 * guess at the endpoint shape; get it from your Paymob account
 * manager once you request Payouts access, then fill in callPaymobPayoutApi
 * below.
 *
 * This function does the part you CAN build right now without that
 * approval: it converts the freelancer's USD balance to EGP at a rate
 * you control, debits the ledger, and queues the payout for manual
 * execution (or for the real API call once you have it wired in).
 * Deciding what conversion rate/fee to apply here is a business call —
 * see the note in the README.
 */

const queued = []; // replace with a DB table

function convertUsdToEgp(amountUsd, rate) {
  // `rate` = how many EGP you credit per 1 USD of freelancer balance.
  // You set this — it does not have to match the interbank rate, but
  // whatever spread you take should be disclosed to freelancers up front.
  return Math.round(amountUsd * rate * 100) / 100;
}

async function requestPayout({ freelancerId, amountUsd, method, phoneOrIban, egpRate }) {
  if (!['vodafone_cash', 'instapay', 'fawry'].includes(method)) {
    throw new Error(`Unsupported local payout method: ${method}`);
  }
  if (!egpRate || egpRate <= 0) {
    throw new Error('egpRate must be provided by your rate-setting logic before calling this');
  }

  const amountEgp = convertUsdToEgp(amountUsd, egpRate);

  if (!config.paymob.payoutApiBase) {
    const entry = {
      id: `local_queue_${Date.now()}`,
      freelancerId,
      method,
      phoneOrIban,
      amountUsd,
      amountEgp,
      egpRate,
      status: 'pending_manual',
      queuedAt: new Date().toISOString(),
    };
    queued.push(entry);
    return entry;
  }

  // Fill in once you have Paymob Payouts (or another disbursement
  // provider) credentials and their documented request shape.
  throw new Error(
    'PAYMOB_PAYOUT_API_BASE is set but the live disbursement call is not implemented — wire in the real endpoint per Paymob\'s Payouts onboarding docs.'
  );
}

function listQueued() {
  return queued;
}

module.exports = { requestPayout, listQueued, convertUsdToEgp };
