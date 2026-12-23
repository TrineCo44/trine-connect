CREATE TABLE public.contract_cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL UNIQUE REFERENCES public.contracts(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id),
  responded_by uuid REFERENCES auth.users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

GRANT SELECT ON public.contract_cancellation_requests TO authenticated;
GRANT ALL ON public.contract_cancellation_requests TO service_role;
ALTER TABLE public.contract_cancellation_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Contract parties view cancellation requests" ON public.contract_cancellation_requests
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.contracts c
    WHERE c.id = contract_cancellation_requests.contract_id
      AND auth.uid() IN (c.client_id, c.freelancer_id)
  ));

CREATE OR REPLACE FUNCTION public.complete_mutual_contract_cancellation(
  _cancellation_id uuid,
  _actor_id uuid
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cancellation public.contract_cancellation_requests%ROWTYPE;
  contract public.contracts%ROWTYPE;
  refundable numeric(14,2);
  milestone record;
BEGIN
  SELECT * INTO cancellation
  FROM public.contract_cancellation_requests
  WHERE id = _cancellation_id
  FOR UPDATE;
  IF NOT FOUND OR cancellation.status <> 'pending' THEN
    RAISE EXCEPTION 'Cancellation request is no longer pending';
  END IF;

  SELECT * INTO contract
  FROM public.contracts
  WHERE id = cancellation.contract_id
  FOR UPDATE;
  IF NOT FOUND OR contract.status <> 'active' THEN
    RAISE EXCEPTION 'Only active contracts can be cancelled';
  END IF;
  IF _actor_id = cancellation.requested_by
    OR _actor_id NOT IN (contract.client_id, contract.freelancer_id) THEN
    RAISE EXCEPTION 'Cancellation must be accepted by the other contract party';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.milestones
    WHERE contract_id = contract.id AND status = 'disputed'
  ) THEN
    RAISE EXCEPTION 'Resolve disputed milestones before cancelling the contract';
  END IF;

  SELECT COALESCE(sum(amount), 0) INTO refundable
  FROM public.milestones
  WHERE contract_id = contract.id AND status IN ('funded', 'submitted');

  FOR milestone IN
    SELECT id, amount, currency
    FROM public.milestones
    WHERE contract_id = contract.id AND status IN ('funded', 'submitted')
    FOR UPDATE
  LOOP
    UPDATE public.wallets
    SET in_escrow = in_escrow - milestone.amount,
        available = available + milestone.amount,
        updated_at = now()
    WHERE user_id = contract.client_id
      AND currency = milestone.currency
      AND in_escrow >= milestone.amount;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cannot refund milestone %: client escrow balance is insufficient', milestone.id;
    END IF;

    UPDATE public.milestones
    SET status = 'refunded', updated_at = now()
    WHERE id = milestone.id;

    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES (contract.client_id, contract.id, milestone.id, 'escrow_refund', milestone.amount, milestone.currency, 'Mutual contract cancellation');
  END LOOP;

  UPDATE public.contracts SET status = 'cancelled', updated_at = now() WHERE id = contract.id;
  UPDATE public.contract_cancellation_requests
  SET status = 'confirmed', responded_by = _actor_id, responded_at = now()
  WHERE id = cancellation.id;

  PERFORM public.notify_user(
    contract.client_id, 'system', 'Contract cancelled by mutual agreement',
    format('Unspent escrow of %s was returned to your wallet', refundable),
    format('/contracts/%s', contract.id)
  );
  PERFORM public.notify_user(
    contract.freelancer_id, 'system', 'Contract cancelled by mutual agreement',
    cancellation.reason,
    format('/contracts/%s', contract.id)
  );

  RETURN refundable;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) TO service_role;
