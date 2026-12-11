REVOKE ALL ON FUNCTION public.adjust_trust_score(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.adjust_trust_score(uuid, integer) FROM anon;
REVOKE ALL ON FUNCTION public.adjust_trust_score(uuid, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_trust_score(uuid, integer) TO service_role;