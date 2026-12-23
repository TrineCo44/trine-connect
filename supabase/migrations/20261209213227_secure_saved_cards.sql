ALTER TABLE public.payout_methods
  ADD COLUMN IF NOT EXISTS card_brand text,
  ADD COLUMN IF NOT EXISTS card_last4 text,
  ADD COLUMN IF NOT EXISTS gateway_token text;

ALTER TABLE public.payout_methods
  ALTER COLUMN account_identifier DROP NOT NULL;

UPDATE public.payout_methods
SET
  card_brand = CASE
    WHEN regexp_replace(account_identifier, '\D', '', 'g') LIKE '4%' THEN 'Visa'
    WHEN regexp_replace(account_identifier, '\D', '', 'g') ~ '^(5[1-5]|2[2-7])' THEN 'Mastercard'
    WHEN regexp_replace(account_identifier, '\D', '', 'g') ~ '^3[47]' THEN 'American Express'
    WHEN regexp_replace(account_identifier, '\D', '', 'g') ~ '^6(011|5)' THEN 'Discover'
    ELSE 'Card'
  END,
  card_last4 = right(regexp_replace(account_identifier, '\D', '', 'g'), 4),
  account_identifier = NULL
WHERE method_type = 'card';
