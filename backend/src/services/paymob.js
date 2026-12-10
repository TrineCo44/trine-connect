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
  specialReference,
  notificationUrl,
  redirectionUrl,
}) {
  const response = await axios.post(
    `${BASE_URL}/v1/intention/`,
    {
      amount: amountCents,
      currency,
      payment_methods: integrationIds,
      items: [{ name: 'TRINE wallet top-up', amount: amountCents, description: 'Wallet balance top-up', quantity: 1 }],
      billing_data: billingData,
      special_reference: merchantOrderId,
      special_reference: specialReference || merchantOrderId,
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
 * Verify Paymob's documented 20-field transaction-processed callback HMAC.
 * The field order must still be confirmed with a real sandbox callback from
 * the merchant account before live payments are enabled.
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

  const concatenated = orderedFields.map((f) => {
    const value = getNested(transactionObj, f);
    return value === null || value === undefined ? '' : String(value);
  }).join('');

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
