const axios = require('axios');
const crypto = require('crypto');
const config = require('../config');

const BASE_URL = 'https://accept.paymob.com';

/**
 * Create a payment intention. This is Paymob's current recommended
 * "unified intention" flow — one request replaces the older 3-step
 * auth-token / order / payment-key dance.
 *
 * amountCents: integer, smallest currency unit (piasters for EGP, cents for USD)
 * currency: 'EGP' or 'USD' depending on what you're charging the client
 * billingData: { first_name, last_name, email, phone_number, ...}
 * integrationIds: array of Paymob integration IDs to offer (card, wallet, etc.)
 */
async function createIntention({
  amountCents,
  currency,
  billingData,
  integrationIds,
  merchantOrderId,
  notificationUrl,
  redirectionUrl,
}) {
  const response = await axios.post(
    `${BASE_URL}/v1/intention/`,
    {
      amount: amountCents,
      currency,
      payment_methods: integrationIds,
      billing_data: billingData,
      merchant_order_id: merchantOrderId,
      notification_url: notificationUrl,
      redirection_url: redirectionUrl,
      extras: {},
    },
    {
      headers: {
        Authorization: `Token ${config.paymob.secretKey}`,
        'Content-Type': 'application/json',
      },
    }
  );

  // client_secret is what your frontend uses to render Paymob's
  // unified checkout iframe/redirect.
  return response.data;
}

/**
 * Verify the HMAC on a transaction processed callback so you know the
 * webhook actually came from Paymob and wasn't spoofed. Paymob computes
 * the HMAC over a specific ordered concatenation of transaction fields —
 * confirm the exact field order/names against your Paymob dashboard's
 * current HMAC spec before relying on this in production, since Paymob
 * has changed the field list across API versions in the past.
 */
function verifyTransactionHmac(transactionObj, receivedHmac) {
  const orderedFields = [
    'amount_cents',
    'created_at',
    'currency',
    'error_occured',
    'has_parent_transaction',
    'id',
    'integration_id',
    'is_3d_secure',
    'is_auth',
    'is_capture',
    'is_refunded',
    'is_standalone_payment',
    'is_voided',
    'order.id',
    'owner',
    'pending',
    'source_data.pan',
    'source_data.sub_type',
    'source_data.type',
    'success',
  ];

  const getNested = (obj, path) =>
    path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);

  const concatenated = orderedFields.map((f) => String(getNested(transactionObj, f))).join('');

  const computedHmac = crypto
    .createHmac('sha512', config.paymob.hmacSecret)
    .update(concatenated)
    .digest('hex');

  if (typeof receivedHmac !== 'string' || !/^[a-f0-9]{128}$/i.test(receivedHmac)) {
    return false;
  }

  const expected = Buffer.from(computedHmac, 'hex');
  const received = Buffer.from(receivedHmac, 'hex');
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

module.exports = { createIntention, verifyTransactionHmac };
