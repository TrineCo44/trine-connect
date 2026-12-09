DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND column_default LIKE '%EGP%' LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT %L', r.table_name, r.column_name, 'USD');
  END LOOP;
END $$;
UPDATE public.wallets w SET currency='USD'
WHERE currency='EGP' AND NOT EXISTS (SELECT 1 FROM public.wallets x WHERE x.user_id=w.user_id AND x.currency='USD');