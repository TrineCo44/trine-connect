CREATE TABLE public.contract_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  milestone_id uuid NOT NULL UNIQUE REFERENCES public.milestones(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  freelancer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  client_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_title text NOT NULL,
  client_name text,
  freelancer_name text,
  milestone_title text NOT NULL,
  gross_amount numeric(14,2) NOT NULL CHECK (gross_amount > 0),
  commission_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  net_amount numeric(14,2) NOT NULL CHECK (net_amount >= 0),
  currency text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contract_invoices_client_issued_idx ON public.contract_invoices (client_id, issued_at DESC);
CREATE INDEX contract_invoices_freelancer_issued_idx ON public.contract_invoices (freelancer_id, issued_at DESC);
ALTER TABLE public.contract_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contract_invoices FROM anon, authenticated;
GRANT SELECT ON TABLE public.contract_invoices TO authenticated;
CREATE POLICY "Users view their contract invoices" ON public.contract_invoices
  FOR SELECT TO authenticated
  USING (client_id = auth.uid() OR freelancer_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.create_contract_invoice_on_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _contract public.contracts%ROWTYPE;
  _job public.jobs%ROWTYPE;
  _client_name text;
  _freelancer_name text;
  _gross numeric(14,2);
BEGIN
  IF NEW.status::text = 'released' AND OLD.status::text IS DISTINCT FROM 'released' THEN
    SELECT * INTO _contract FROM public.contracts WHERE id = NEW.contract_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot create invoice: contract not found'; END IF;
    SELECT * INTO _job FROM public.jobs WHERE id = _contract.job_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot create invoice: job not found'; END IF;
    SELECT display_name INTO _client_name FROM public.profiles WHERE id = _contract.client_id;
    SELECT display_name INTO _freelancer_name FROM public.profiles WHERE id = _contract.freelancer_id;
    _gross := round(NEW.amount, 2);
    INSERT INTO public.contract_invoices (
      invoice_number, contract_id, milestone_id, job_id, freelancer_id, client_id,
      job_title, client_name, freelancer_name, milestone_title,
      gross_amount, commission_amount, net_amount, currency, issued_at
    )
    VALUES (
      'TRN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0'),
      _contract.id, NEW.id, _job.id, _contract.freelancer_id, _contract.client_id,
      _job.title, _client_name, _freelancer_name, NEW.title,
      _gross, 0.00, _gross, NEW.currency::text, coalesce(NEW.released_at, now())
    )
    ON CONFLICT (milestone_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_contract_invoice_on_release ON public.milestones;
CREATE TRIGGER trg_contract_invoice_on_release
  AFTER UPDATE OF status ON public.milestones
  FOR EACH ROW
  WHEN (NEW.status = 'released' AND OLD.status IS DISTINCT FROM 'released')
  EXECUTE FUNCTION public.create_contract_invoice_on_release();
