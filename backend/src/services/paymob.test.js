const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.PAYMOB_HMAC_SECRET = 'trine-paymob-test-secret';
const { verifyTransactionHmac } = require('./paymob');

const transaction = {
  amount_cents: 12500,
  created_at: '2026-12-09T10:00:00Z',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 123456789,
  integration_id: 98765,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 456789, merchant_order_id: 'trine-test-order' },
  owner: 54321,
  pending: false,
  source_data: { pan: '4242', sub_type: 'Visa', type: 'card' },
  success: true,
};

function sign(payload) {
  const fields = [
    payload.amount_cents, payload.created_at, payload.currency, payload.error_occured,
    payload.has_parent_transaction, payload.id, payload.integration_id, payload.is_3d_secure,
    payload.is_auth, payload.is_capture, payload.is_refunded, payload.is_standalone_payment,
    payload.is_voided, payload.order.id, payload.owner, payload.pending,
    payload.source_data.pan, payload.source_data.sub_type, payload.source_data.type, payload.success,
  ];
  return crypto.createHmac('sha512', process.env.PAYMOB_HMAC_SECRET)
    .update(fields.map(String).join(''))
    .digest('hex');
}

test('accepts a correctly signed Paymob transaction callback', () => {
  assert.equal(verifyTransactionHmac(transaction, sign(transaction)), true);
});

test('rejects a tampered Paymob transaction callback', () => {
  const changed = { ...transaction, amount_cents: transaction.amount_cents + 1 };
  assert.equal(verifyTransactionHmac(changed, sign(transaction)), false);
});

test('rejects missing, malformed and wrong-length HMAC values', () => {
  assert.equal(verifyTransactionHmac(transaction, undefined), false);
  assert.equal(verifyTransactionHmac(transaction, 'not-a-signature'), false);
  assert.equal(verifyTransactionHmac(transaction, 'a'.repeat(127)), false);
});
