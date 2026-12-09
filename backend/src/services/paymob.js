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
  redirectionUrl,
  notificationUrl,
}) {
  const response = await axios.post(
    `${BASE_URL}/v1/intention/`,
    {
      amount: amountCents,
      currency,
      payment_methods: integrationIds,
      billing_data: billingData,
      special_reference: merchantOrderId,
      redirection_url: redirectionUrl,
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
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
 * Verify Paymob's transaction-processed callback HMAC using the documented
 * 20-field order. Compare the SHA-512 digest in constant time.
 */
function verifyTransactionHmac(transactionObj, receivedHmac) {
  const orderedFields = [
    'amount_cents', 'created_at', 'currency', 'error_occured',
    'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure',
    'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment',
    'is_voided', 'order.id', 'owner', 'pending',
    'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
  ];

  if (!transactionObj || typeof transactionObj !== 'object'
    || typeof receivedHmac !== 'string' || !/^[a-f0-9]{128}$/i.test(receivedHmac)
    || typeof config.paymob.hmacSecret !== 'string' || !config.paymob.hmacSecret) {
    return false;
  }

  const getNested = (obj, path) =>
    path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
  const concatenated = orderedFields.map((field) => {
    const value = getNested(transactionObj, field);
    return value === null || value === undefined ? '' : String(value);
  }).join('');
  const computed = crypto.createHmac('sha512', config.paymob.hmacSecret)
    .update(concatenated)
    .digest();
  const received = Buffer.from(receivedHmac, 'hex');

  return computed.length === received.length && crypto.timingSafeEqual(computed, received);
}

module.exports = { createIntention, verifyTransactionHmac };
