const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.PAYMOB_HMAC_SECRET = 'trine-paymob-test-secret';
// Keep this unit test runnable with Node's built-ins alone; the service's
// network client and environment loader are irrelevant to HMAC verification.
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'axios') return {};
  if (request === '../config') return { paymob: { hmacSecret: process.env.PAYMOB_HMAC_SECRET } };
  return originalLoad.call(this, request, parent, isMain);
};
const { verifyTransactionHmac } = require('./paymob');
Module._load = originalLoad;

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
    .update(fields.map((value) => value === null || value === undefined ? '' : String(value)).join(''))
    .digest('hex');
}

test('accepts a correctly signed Paymob transaction callback', () => {
  assert.equal(verifyTransactionHmac(transaction, sign(transaction)), true);
});

test('rejects a tampered Paymob transaction callback', () => {
  const changed = { ...transaction, amount_cents: transaction.amount_cents + 1 };
  assert.equal(verifyTransactionHmac(changed, sign(transaction)), false);
});

test('rejects a tampered signed Paymob order ID', () => {
  const changed = { ...transaction, order: { ...transaction.order, id: transaction.order.id + 1 } };
  assert.equal(verifyTransactionHmac(changed, sign(transaction)), false);
});

test('rejects missing, malformed and wrong-length HMAC values', () => {
  assert.equal(verifyTransactionHmac(transaction, undefined), false);
  assert.equal(verifyTransactionHmac(transaction, 'not-a-signature'), false);
  assert.equal(verifyTransactionHmac(transaction, 'a'.repeat(127)), false);
});

test('treats null callback fields as empty strings when signing', () => {
  const withNull = { ...transaction, source_data: { ...transaction.source_data, pan: null } };
  assert.equal(verifyTransactionHmac(withNull, sign(withNull)), true);
});
