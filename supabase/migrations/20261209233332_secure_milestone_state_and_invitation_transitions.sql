CREATE OR REPLACE FUNCTION public.submit_milestone_work(
  _milestone_id uuid, _note text, _links text[] DEFAULT '{}', _files jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _contract_id uuid;
  _contract public.contracts%ROWTYPE;
  _milestone public.milestones%ROWTYPE;
  _submission_id uuid;
  _round integer;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF _note IS NULL OR length(trim(_note)) < 5 OR length(_note) > 4000 THEN RAISE EXCEPTION 'Submission note must be between 5 and 4000 characters'; END IF;
  IF coalesce(array_length(_links, 1), 0) > 10 OR EXISTS (
    SELECT 1 FROM unnest(coalesce(_links, '{}'::text[])) AS link WHERE link !~* '^https?://'
  ) THEN RAISE EXCEPTION 'Submission links are invalid'; END IF;
  IF jsonb_typeof(coalesce(_files, '[]'::jsonb)) <> 'array'
     OR jsonb_array_length(coalesce(_files, '[]'::jsonb)) > 10
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(coalesce(_files, '[]'::jsonb)) AS item
       WHERE coalesce(item->>'path','') NOT LIKE _milestone_id::text || '/%'
          OR position('..' in coalesce(item->>'path','')) > 0
          OR position(chr(92) in coalesce(item->>'path','')) > 0
          OR position('/' in substring(coalesce(item->>'path','') from length(_milestone_id::text) + 2)) > 0
     ) THEN RAISE EXCEPTION 'Submission files are invalid'; END IF;

  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  IF _contract.freelancer_id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Only the contract freelancer can submit work'; END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text <> 'funded' THEN RAISE EXCEPTION 'Only funded milestones on active contracts can be submitted'; END IF;

  SELECT coalesce(max(ms.round), 0) + 1 INTO _round FROM public.milestone_submissions ms WHERE ms.milestone_id = _milestone.id;
  INSERT INTO public.milestone_submissions (milestone_id, freelancer_id, round, note, links, files)
  VALUES (_milestone.id, _user_id, _round, trim(_note), coalesce(_links, '{}'::text[]), coalesce(_files, '[]'::jsonb))
  RETURNING id INTO _submission_id;

  UPDATE public.milestones SET status = 'submitted', submission_note = trim(_note), submitted_at = now(), updated_at = now()
   WHERE id = _milestone.id AND status = 'funded';
  PERFORM public.notify_user(_contract.client_id, 'milestone_delivered', 'Work submitted for review',
    'Milestone: ' || _milestone.title, format('/contracts/%s', _contract.id));
  RETURN _submission_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.submit_milestone_work(uuid, text, text[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_milestone_work(uuid, text, text[], jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_milestone_changes(_milestone_id uuid, _feedback text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _contract_id uuid;
  _contract public.contracts%ROWTYPE;
  _milestone public.milestones%ROWTYPE;
  _submission_id uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF _feedback IS NULL OR length(trim(_feedback)) < 10 OR length(_feedback) > 4000 THEN RAISE EXCEPTION 'Feedback must be between 10 and 4000 characters'; END IF;
  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  IF _contract.client_id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Only the client can request changes'; END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text <> 'submitted' THEN RAISE EXCEPTION 'This milestone is not waiting for review'; END IF;

  SELECT ms.id INTO _submission_id FROM public.milestone_submissions ms
   WHERE ms.milestone_id = _milestone.id ORDER BY ms.created_at DESC LIMIT 1 FOR UPDATE;
  IF _submission_id IS NULL THEN RAISE EXCEPTION 'No work submission was found'; END IF;
  UPDATE public.milestone_submissions SET status = 'changes_requested', client_feedback = trim(_feedback), reviewed_at = now()
   WHERE id = _submission_id;
  UPDATE public.milestones SET status = 'funded', revision_count = coalesce(revision_count, 0) + 1, updated_at = now()
   WHERE id = _milestone.id AND status = 'submitted';
  PERFORM public.notify_user(_contract.freelancer_id, 'system', 'Changes requested',
    'Milestone: ' || _milestone.title, format('/contracts/%s', _contract.id));
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.request_milestone_changes(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_milestone_changes(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_invitation(_invitation_id uuid, _accept boolean)
RETURNS TABLE (job_id uuid, contract_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _inv public.job_invitations%ROWTYPE;
  _job_id uuid;
  _contract_id uuid;
  _deadline date;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  SELECT * INTO _inv FROM public.job_invitations i WHERE i.id = _invitation_id FOR UPDATE;
  IF NOT FOUND OR _inv.freelancer_id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF _inv.status <> 'pending' THEN RAISE EXCEPTION 'This invitation has already been answered'; END IF;

  IF NOT _accept THEN
    UPDATE public.job_invitations SET status = 'declined', responded_at = now() WHERE id = _inv.id;
    PERFORM public.notify_user(_inv.client_id, 'system', 'Invitation declined', _inv.title, '/invitations');
    RETURN QUERY SELECT _inv.job_id, NULL::uuid; RETURN;
  END IF;

  IF _inv.kind = 'invite' THEN
    UPDATE public.job_invitations SET status = 'accepted', responded_at = now() WHERE id = _inv.id;
    PERFORM public.notify_user(_inv.client_id, 'system', 'Invitation accepted — proposal coming', _inv.title, format('/jobs/%s', _inv.job_id));
    RETURN QUERY SELECT _inv.job_id, NULL::uuid; RETURN;
  END IF;

  IF _inv.kind <> 'offer' OR _inv.amount IS NULL OR _inv.amount < 5 OR _inv.delivery_days IS NULL
     OR _inv.delivery_days < 1 OR _inv.delivery_days > 365 THEN RAISE EXCEPTION 'This direct offer is invalid'; END IF;
  _deadline := current_date + _inv.delivery_days;

  INSERT INTO public.jobs (client_id, title, description, category, skills_required, budget_type, budget_min, budget_max, currency, deadline, status)
  VALUES (_inv.client_id, _inv.title, coalesce(_inv.message, _inv.title), 'Direct hire', '{}', 'fixed', _inv.amount, _inv.amount, 'USD', _deadline, 'in_progress')
  RETURNING id INTO _job_id;
  INSERT INTO public.contracts (job_id, client_id, freelancer_id, total_amount, currency, status, terms)
  VALUES (_job_id, _inv.client_id, _inv.freelancer_id, _inv.amount, 'USD', 'active', _inv.message)
  RETURNING id INTO _contract_id;
  INSERT INTO public.milestones (contract_id, title, amount, currency, due_date, position)
  VALUES (_contract_id, _inv.title, _inv.amount, 'USD', _deadline, 1);
  UPDATE public.job_invitations SET status = 'accepted', responded_at = now(), job_id = _job_id, contract_id = _contract_id WHERE id = _inv.id;
  PERFORM public.notify_user(_inv.client_id, 'proposal_accepted', 'Offer accepted — fund the milestone to start',
    _inv.title, format('/contracts/%s', _contract_id));
  RETURN QUERY SELECT _job_id, _contract_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.respond_invitation(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_invitation(uuid, boolean) TO authenticated;

DROP POLICY IF EXISTS "Parties update milestones" ON public.milestones;
CREATE POLICY "Clients update pending milestone details" ON public.milestones FOR UPDATE TO authenticated
USING (status = 'pending'::public.milestone_status AND EXISTS (
  SELECT 1 FROM public.contracts c WHERE c.id = milestones.contract_id AND c.client_id = auth.uid()
))
WITH CHECK (status = 'pending'::public.milestone_status AND EXISTS (
  SELECT 1 FROM public.contracts c WHERE c.id = milestones.contract_id AND c.client_id = auth.uid()
));
REVOKE INSERT, UPDATE ON public.milestones FROM anon, authenticated;
GRANT INSERT (contract_id, title, description, amount, currency, due_date, position) ON public.milestones TO authenticated;
GRANT UPDATE (title, description, amount, currency, due_date, position) ON public.milestones TO authenticated;

DROP POLICY IF EXISTS "Clients create contracts on own jobs" ON public.contracts;
DROP POLICY IF EXISTS "Parties update contract" ON public.contracts;
REVOKE INSERT, UPDATE ON public.contracts FROM anon, authenticated;

DROP POLICY IF EXISTS "Parties open disputes" ON public.disputes;
REVOKE INSERT ON public.disputes FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.milestone_submissions FROM anon, authenticated;
