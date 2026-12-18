-- Run this in Supabase SQL Editor to grant authenticated & service_role permissions
-- (RLS policies still enforce row-level and role-level security for authenticated users)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Keep strict table-level restrictions
REVOKE ALL ON public.protected_answer_keys FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.proctoring_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.proctoring_reviews TO authenticated;
