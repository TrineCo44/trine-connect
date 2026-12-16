REVOKE EXECUTE ON FUNCTION public.adjust_trust_score(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_trust_score(uuid, int) TO service_role;