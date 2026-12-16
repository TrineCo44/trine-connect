DO $policy_optimize$
DECLARE
  policy_row record;
  rewritten_using text;
  rewritten_check text;
  clauses text;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        coalesce(qual, '') LIKE '%auth.uid()%'
        OR coalesce(with_check, '') LIKE '%auth.uid()%'
      )
      AND (
        coalesce(qual, '') NOT LIKE '%(select auth.uid())%'
        AND coalesce(with_check, '') NOT LIKE '%(select auth.uid())%'
      )
  LOOP
    rewritten_using := CASE
      WHEN policy_row.qual IS NULL THEN NULL
      ELSE replace(policy_row.qual, 'auth.uid()', '(select auth.uid())')
    END;
    rewritten_check := CASE
      WHEN policy_row.with_check IS NULL THEN NULL
      ELSE replace(policy_row.with_check, 'auth.uid()', '(select auth.uid())')
    END;

    clauses := concat_ws(
      ' ',
      CASE WHEN rewritten_using IS NOT NULL THEN format('USING (%s)', rewritten_using) END,
      CASE WHEN rewritten_check IS NOT NULL THEN format('WITH CHECK (%s)', rewritten_check) END
    );

    EXECUTE format(
      'ALTER POLICY %I ON %I.%I %s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      clauses
    );
  END LOOP;
END;
$policy_optimize$;
