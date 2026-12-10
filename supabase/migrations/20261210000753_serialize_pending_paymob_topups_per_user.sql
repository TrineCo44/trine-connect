CREATE UNIQUE INDEX IF NOT EXISTS paymob_topups_one_pending_per_user_uidx
  ON public.paymob_topups (user_id)
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.claim_paymob_topup_intention(_user_id uuid, _idempotency_key uuid, _amount_usd numeric, _amount_egp_piasters integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  topup public.paymob_topups%ROWTYPE;
BEGIN
  IF _user_id IS NULL OR _idempotency_key IS NULL OR _amount_usd IS NULL
     OR _amount_usd < 1 OR _amount_usd > 10000
     OR _amount_egp_piasters IS NULL OR _amount_egp_piasters <= 0 THEN
    RAISE EXCEPTION 'Invalid Paymob top-up request';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || ':paymob_topup', 0));

  SELECT * INTO topup
  FROM public.paymob_topups
  WHERE user_id = _user_id AND idempotency_key = _idempotency_key
  FOR UPDATE;

  IF FOUND THEN
    IF topup.amount_usd <> round(_amount_usd, 2)
       OR topup.amount_egp_piasters <> _amount_egp_piasters THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
    IF topup.status = 'paid' THEN
      RETURN jsonb_build_object('status', 'paid');
    END IF;
    IF topup.status = 'pending' AND topup.client_secret IS NOT NULL
       AND topup.paymob_intention_id IS NOT NULL
       AND topup.paymob_order_id IS NOT NULL
       AND topup.payment_intent_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'status', 'ready',
        'merchant_order_id', topup.merchant_order_id,
        'paymob_intention_id', topup.paymob_intention_id,
        'paymob_order_id', topup.paymob_order_id,
        'payment_intent_id', topup.payment_intent_id,
        'client_secret', topup.client_secret
      );
    END IF;
    IF topup.status = 'pending' AND topup.intention_started_at IS NOT NULL
       AND topup.intention_started_at > now() - interval '2 minutes' THEN
      RETURN jsonb_build_object('status', 'in_progress');
    END IF;

    UPDATE public.paymob_topups
    SET merchant_order_id = gen_random_uuid()::text,
        paymob_intention_id = NULL,
        paymob_order_id = NULL,
        payment_intent_id = NULL,
        client_secret = NULL,
        intention_started_at = now(),
        intention_token = gen_random_uuid(),
        amount_usd = round(_amount_usd, 2),
        amount_egp_piasters = _amount_egp_piasters,
        status = 'pending'
    WHERE id = topup.id
    RETURNING * INTO topup;
  ELSE
    SELECT * INTO topup
    FROM public.paymob_topups
    WHERE user_id = _user_id AND status = 'pending'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      IF topup.amount_usd <> round(_amount_usd, 2)
         OR topup.amount_egp_piasters <> _amount_egp_piasters THEN
        RETURN jsonb_build_object('status', 'pending_existing');
      END IF;
      IF topup.client_secret IS NOT NULL AND topup.paymob_intention_id IS NOT NULL
         AND topup.paymob_order_id IS NOT NULL AND topup.payment_intent_id IS NOT NULL THEN
        RETURN jsonb_build_object(
          'status', 'ready',
          'merchant_order_id', topup.merchant_order_id,
          'paymob_intention_id', topup.paymob_intention_id,
          'paymob_order_id', topup.paymob_order_id,
          'payment_intent_id', topup.payment_intent_id,
          'client_secret', topup.client_secret
        );
      END IF;
      IF topup.intention_started_at IS NOT NULL
         AND topup.intention_started_at > now() - interval '2 minutes' THEN
        RETURN jsonb_build_object('status', 'in_progress');
      END IF;

      UPDATE public.paymob_topups
      SET idempotency_key = _idempotency_key,
          merchant_order_id = gen_random_uuid()::text,
          paymob_intention_id = NULL,
          paymob_order_id = NULL,
          payment_intent_id = NULL,
          client_secret = NULL,
          intention_started_at = now(),
          intention_token = gen_random_uuid(),
          amount_usd = round(_amount_usd, 2),
          amount_egp_piasters = _amount_egp_piasters,
          status = 'pending'
      WHERE id = topup.id
      RETURNING * INTO topup;
    ELSE
      INSERT INTO public.paymob_topups (
        user_id, idempotency_key, merchant_order_id, amount_usd,
        amount_egp_piasters, status, intention_started_at, intention_token
      ) VALUES (
        _user_id, _idempotency_key, gen_random_uuid()::text, round(_amount_usd, 2),
        _amount_egp_piasters, 'pending', now(), gen_random_uuid()
      )
      RETURNING * INTO topup;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'status', 'create',
    'merchant_order_id', topup.merchant_order_id,
    'creation_token', topup.intention_token
  );
END;
$function$
;
REVOKE ALL ON FUNCTION public.claim_paymob_topup_intention(uuid, uuid, numeric, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_paymob_topup_intention(uuid, uuid, numeric, integer) TO service_role;
