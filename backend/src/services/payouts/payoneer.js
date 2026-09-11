const config = require('../../config');

/**
 * Payoneer is the realistic USD-receiving option for Egyptian
 * freelancers (PayPal isn't — see paypal.js). But Payoneer does not
 * have an open self-serve payout API for small platforms: you apply
 * to their Partner / Mass Payouts program, go through approval, and
 * they issue you program credentials. There's no way to code around
 * that step.
 *
 * Until you have real Payoneer partner credentials, this function
 * queues the payout request in your own system (status: "pending_manual")
 * rather than pretending to call a live API. That queue is something
 * your team can action manually (or via Payoneer's dashboard) while
 * the partner application is in progress, and you can swap the queue
 * write for a real API call once credentials exist.
 */

const queued = []; // replace with a DB table, e.g. `payout_requests`

async function requestPayout({ freelancerId, payoneerId, amountUsd, note }) {
  if (!config.payoneer.programId) {
    const entry = {
      id: `payoneer_queue_${Date.now()}`,
      freelancerId,
      payoneerId,
      amountUsd,
      note,
      status: 'pending_manual',
      queuedAt: new Date().toISOString(),
    };
    queued.push(entry);
    return entry;
  }

  // Once PAYONEER_PROGRAM_ID / API credentials are set, replace this
  // block with the actual Payoneer Mass Payouts API call per the
  // integration guide they send you during partner onboarding —
  // request/response shape is program-specific and issued to you
  // directly, not published generically.
  throw new Error(
    'Payoneer program credentials are set but the live API call is not implemented yet — fill in the real request here per your Payoneer integration guide.'
  );
}

function listQueued() {
  return queued;
}

module.exports = { requestPayout, listQueued };
