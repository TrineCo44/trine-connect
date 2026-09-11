const supabase = require('../config/supabase');

/**
 * Ledger backed by Trine's EXISTING `wallets` and `transactions` tables
 * (not a new schema — this was rewritten after seeing the real columns).
 *
 * wallets: user_id, currency, available (decimal, NOT cents)
 * transactions: user_id, kind ('deposit' | 'withdrawal'), amount (decimal),
 *               currency, note, created_at
 *
 * Amounts here are decimal currency units (e.g. 49.99), matching how the
 * rest of the codebase already does it — NOT cents like the first draft
 * of this file used. Pass amounts straight through as numbers.
 *
 * NOTE on concurrency: like the first draft, this reads the current
 * `available` value, computes a new one, then writes it back — two
 * separate round trips. Under concurrent requests for the same
 * user_id+currency this can race. Before real money depends on it,
 * move this into a Postgres RPC function that does the read+check+write
 * as one atomic transaction (e.g. `increment_wallet_balance(user_id,
 * currency, delta)` using `UPDATE ... SET available = available + $delta
 * RETURNING available`, which is atomic at the DB level).
 *
 * NOTE on upsert: assumes `wallets` has a unique constraint on
 * (user_id, currency) so onConflict works. Confirm that constraint
 * exists — if it doesn't, the upsert below can create duplicate rows
 * for the same user+currency instead of updating the existing one.
 */

async function getBalance(userId, currency) {
  const { data, error } = await supabase
    .from('wallets')
    .select('available')
    .eq('user_id', userId)
    .eq('currency', currency)
    .maybeSingle();

  if (error) throw error;
  return { user_id: userId, currency, available: Number(data?.available ?? 0) };
}

async function credit(userId, currency, amount, note = '') {
  if (amount <= 0) throw new Error('credit amount must be positive');

  const current = await getBalance(userId, currency);
  const newAvailable = current.available + Number(amount);

  const { error: upsertError } = await supabase
    .from('wallets')
    .upsert(
      { user_id: userId, currency, available: newAvailable },
      { onConflict: 'user_id,currency' }
    );
  if (upsertError) throw upsertError;

  const { error: txnError } = await supabase.from('transactions').insert({
    user_id: userId,
    kind: 'deposit',
    amount: Number(amount),
    currency,
    note,
  });
  if (txnError) throw txnError;

  return { user_id: userId, currency, available: newAvailable };
}

async function debit(userId, currency, amount, note = '') {
  if (amount <= 0) throw new Error('debit amount must be positive');

  const current = await getBalance(userId, currency);
  if (current.available < amount) {
    const err = new Error('insufficient balance');
    err.code = 'INSUFFICIENT_BALANCE';
    throw err;
  }

  const newAvailable = current.available - Number(amount);

  const { error: upsertError } = await supabase
    .from('wallets')
    .upsert(
      { user_id: userId, currency, available: newAvailable },
      { onConflict: 'user_id,currency' }
    );
  if (upsertError) throw upsertError;

  const { error: txnError } = await supabase.from('transactions').insert({
    user_id: userId,
    kind: 'withdrawal',
    amount: Number(amount),
    currency,
    note,
  });
  if (txnError) throw txnError;

  return { user_id: userId, currency, available: newAvailable };
}

module.exports = { getBalance, credit, debit };
