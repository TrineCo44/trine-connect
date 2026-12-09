ALTER TABLE public.gig_orders
  DROP CONSTRAINT IF EXISTS gig_orders_status_check;
ALTER TABLE public.gig_orders
  ADD CONSTRAINT gig_orders_status_check CHECK (status IN ('in_progress','completed','cancelled','disputed'));

CREATE OR REPLACE FUNCTION public.sync_gig_order_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.gig_orders
     SET status = CASE NEW.status
       WHEN 'completed' THEN 'completed'
       WHEN 'cancelled' THEN 'cancelled'
       WHEN 'disputed' THEN 'disputed'
       ELSE 'in_progress'
     END
   WHERE contract_id = NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_gig_order_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sync_gig_order_status_after_contract_update ON public.contracts;
CREATE TRIGGER sync_gig_order_status_after_contract_update
AFTER UPDATE OF status ON public.contracts
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.sync_gig_order_status();
