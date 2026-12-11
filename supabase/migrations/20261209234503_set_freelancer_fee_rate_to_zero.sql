CREATE OR REPLACE FUNCTION public.get_freelancer_fee_rate(_user_id uuid)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $function$
  SELECT 0.00::numeric;
$function$;
