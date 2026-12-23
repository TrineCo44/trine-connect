ALTER TABLE public.payout_methods
  ADD CONSTRAINT payout_methods_card_tokenization_required
  CHECK (method_type::text <> 'card');
