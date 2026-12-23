-- Remove the manually-created duplicate of the unique constraint index.
-- The reviews_contract_id_reviewer_id_key constraint continues enforcing
-- one review per contract and reviewer.
DROP INDEX IF EXISTS public.reviews_contract_reviewer_uniq;
