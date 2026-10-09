ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS account_frozen boolean NOT NULL DEFAULT false;
GRANT SELECT (account_frozen) ON public.profiles TO authenticated;

CREATE TABLE public.contract_cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL UNIQUE REFERENCES public.contracts(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL,
  reason text,
  status text NOT NULL DEFAULT 'pending',
  responded_by uuid,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.contract_cancellation_requests TO authenticated;
GRANT ALL ON public.contract_cancellation_requests TO service_role;
ALTER TABLE public.contract_cancellation_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties read cancellations" ON public.contract_cancellation_requests FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND auth.uid() IN (c.client_id, c.freelancer_id)));
CREATE POLICY "Parties request cancellation" ON public.contract_cancellation_requests FOR INSERT TO authenticated
WITH CHECK (requested_by = auth.uid() AND EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND auth.uid() IN (c.client_id, c.freelancer_id)));
CREATE POLICY "Parties update cancellation" ON public.contract_cancellation_requests FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND auth.uid() IN (c.client_id, c.freelancer_id)));

CREATE TABLE public.flagged_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  reasons text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'open',
  admin_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.flagged_messages TO authenticated;
GRANT ALL ON public.flagged_messages TO service_role;
ALTER TABLE public.flagged_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage flags" ON public.flagged_messages FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.complete_mutual_contract_cancellation(_cancellation_id uuid, _actor_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; c record; _refund numeric := 0;
BEGIN
  SELECT * INTO r FROM contract_cancellation_requests WHERE id = _cancellation_id FOR UPDATE;
  IF r IS NULL OR r.status <> 'pending' THEN RAISE EXCEPTION 'Not pending'; END IF;
  SELECT * INTO c FROM contracts WHERE id = r.contract_id FOR UPDATE;
  IF auth.uid() IS DISTINCT FROM _actor_id OR _actor_id NOT IN (c.client_id, c.freelancer_id) OR _actor_id = r.requested_by THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT COALESCE(sum(amount),0) INTO _refund FROM milestones WHERE contract_id = c.id AND status IN ('funded','submitted');
  UPDATE milestones SET status = 'refunded' WHERE contract_id = c.id AND status IN ('funded','submitted');
  UPDATE milestones SET status = 'refunded' WHERE contract_id = c.id AND status = 'pending';
  IF _refund > 0 THEN
    UPDATE wallets SET available = available + _refund, in_escrow = greatest(in_escrow - _refund, 0), updated_at = now() WHERE user_id = c.client_id;
    INSERT INTO transactions(user_id, contract_id, kind, amount, currency, note) VALUES (c.client_id, c.id, 'escrow_refund', _refund, c.currency, 'Mutual cancellation');
  END IF;
  UPDATE contracts SET status = 'cancelled', updated_at = now() WHERE id = c.id;
  UPDATE contract_cancellation_requests SET status = 'confirmed', responded_by = _actor_id, responded_at = now() WHERE id = r.id;
  RETURN _refund;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) TO authenticated;