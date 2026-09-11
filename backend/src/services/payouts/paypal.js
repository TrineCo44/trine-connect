const axios = require('axios');
const config = require('../../config');

/**
 * IMPORTANT — read before wiring this into your payout router:
 *
 * Egyptian PayPal accounts can SEND money but cannot RECEIVE payments
 * or withdraw to an Egyptian bank/card. Calling PayPal Payouts for a
 * freelancer whose payout country is Egypt will not land them any
 * money — it either fails outright or leaves funds stuck in an
 * account they can't withdraw from. That's why isReceiveEligible()
 * below defaults to false for any country not explicitly allow-listed.
 *
 * Use this service only for freelancers registered in one of the
 * countries in config.paypalReceiveAllowedCountries. For Egypt-based
 * freelancers, route to payoneer.js or localPayout.js instead.
 */

function isReceiveEligible(countryCode) {
  return config.paypalReceiveAllowedCountries.includes((countryCode || '').toUpperCase());
}

async function getAccessToken() {
  const auth = Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString(
    'base64'
  );
  const response = await axios.post(
    `${config.paypal.baseUrl}/v1/oauth2/token`,
    'grant_type=client_credentials',
    {
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  );
  return response.data.access_token;
}

/**
 * Sends a single payout. Throws if the freelancer's country isn't on
 * the receive-eligible allow-list — this is a deliberate hard stop,
 * not a warning, because a silent failure here means a freelancer
 * thinks they got paid and didn't.
 */
async function sendPayout({ freelancerId, email, amountUsd, countryCode, note }) {
  if (!isReceiveEligible(countryCode)) {
    const err = new Error(
      `PayPal payout blocked: country "${countryCode}" is not confirmed to support receiving PayPal funds. Route this freelancer to a different payout method.`
    );
    err.code = 'PAYPAL_COUNTRY_NOT_ELIGIBLE';
    throw err;
  }

  const accessToken = await getAccessToken();

  const response = await axios.post(
    `${config.paypal.baseUrl}/v1/payments/payouts`,
    {
      sender_batch_header: {
        sender_batch_id: `trine_${freelancerId}_${Date.now()}`,
        email_subject: 'You have a payout from Trine',
        email_message: note || 'Your Trine freelance earnings have been sent.',
      },
      items: [
        {
          recipient_type: 'EMAIL',
          amount: { value: amountUsd.toFixed(2), currency: 'USD' },
          receiver: email,
          note: note || 'Trine freelance payout',
          sender_item_id: `item_${freelancerId}_${Date.now()}`,
        },
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );

  return response.data;
}

module.exports = { isReceiveEligible, sendPayout };
