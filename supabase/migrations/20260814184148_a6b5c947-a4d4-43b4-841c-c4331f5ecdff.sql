CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq START 1000;

CREATE TABLE public.invoices (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_number text NOT NULL UNIQUE,
  milestone_id uuid NOT NULL UNIQUE REFERENCES public.payment_milestones(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.payment_jobs(id) ON DELETE CASCADE,
  freelancer_id uuid,
  client_id uuid NOT NULL,
  job_title text NOT NULL,
  client_name text,
  freelancer_name text,
  milestone_title text NOT NULL,
  gross_amount numeric(14,2) NOT NULL,
  commission_amount numeric(14,2) NOT NULL,
  net_amount numeric(14,2) NOT NULL,
  currency text NOT NULL DEFAULT 'EGP',
  issued_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Parties can view their invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (auth.uid() = freelancer_id OR auth.uid() = client_id);

CREATE POLICY "Admins can view all invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.create_invoice_on_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j public.payment_jobs;
  cname text;
  fname text;
  gross numeric(14,2);
  commission numeric(14,2);
BEGIN
  IF NEW.stage = 'released' AND (OLD.stage IS DISTINCT FROM 'released') THEN
    SELECT * INTO j FROM public.payment_jobs WHERE id = NEW.job_id;
    SELECT display_name INTO cname FROM public.profiles WHERE id = j.client_id;
    IF j.freelancer_id IS NOT NULL THEN
      SELECT display_name INTO fname FROM public.profiles WHERE id = j.freelancer_id;
    END IF;
    gross := ROUND(NEW.amount::numeric, 2);
    commission := ROUND(gross * 0.10, 2);
    INSERT INTO public.invoices (
      invoice_number, milestone_id, job_id, freelancer_id, client_id,
      job_title, client_name, freelancer_name, milestone_title,
      gross_amount, commission_amount, net_amount, currency, issued_at
    ) VALUES (
      'TRN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0'),
      NEW.id, NEW.job_id, j.freelancer_id, j.client_id,
      j.title, cname, fname, NEW.title,
      gross, commission, gross - commission, j.currency,
      COALESCE(NEW.released_at, now())
    )
    ON CONFLICT (milestone_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_invoice_on_release
AFTER UPDATE ON public.payment_milestones
FOR EACH ROW EXECUTE FUNCTION public.create_invoice_on_release();