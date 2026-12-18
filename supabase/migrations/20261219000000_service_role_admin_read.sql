-- SGS AI Group V1.3 RC1
-- Allow the trusted backend to verify CMS administrators.
-- Applied to production on 19 December 2026.

BEGIN;

GRANT SELECT ON TABLE public.cms_admins
TO service_role;

COMMIT;
