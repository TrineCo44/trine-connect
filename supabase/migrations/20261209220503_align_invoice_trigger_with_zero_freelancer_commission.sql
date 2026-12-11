create or replace function public.create_invoice_on_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  j public.payment_jobs;
  cname text;
  fname text;
  gross numeric(14,2);
  commission numeric(14,2);
begin
  if new.stage = 'released' and (old.stage is distinct from 'released') then
    select * into j from public.payment_jobs where id = new.job_id;
    select display_name into cname from public.profiles where id = j.client_id;
    if j.freelancer_id is not null then
      select display_name into fname from public.profiles where id = j.freelancer_id;
    end if;
    gross := round(new.amount::numeric, 2);
    commission := 0.00;
    insert into public.invoices (
      invoice_number, milestone_id, job_id, freelancer_id, client_id,
      job_title, client_name, freelancer_name, milestone_title,
      gross_amount, commission_amount, net_amount, currency, issued_at
    ) values (
      'TRN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0'),
      new.id, new.job_id, j.freelancer_id, j.client_id,
      j.title, cname, fname, new.title,
      gross, commission, gross - commission, j.currency,
      coalesce(new.released_at, now())
    )
    on conflict (milestone_id) do nothing;
  end if;
  return new;
end;
$function$;
