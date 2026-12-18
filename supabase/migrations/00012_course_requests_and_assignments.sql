-- ==============================================================================
-- Migration: 00012_course_requests_and_assignments.sql
-- Project: Student Assessment Portal (Analytix Bench / DataSpace Academy)
-- Description:
--   1. Add cohort_name, trainer_id, trainer_name to public.courses
--   2. Support 'enroll_requested' and 'drop_requested' in student_enrollments
--      so student course selections and drops require Admin approval
--   3. Add Admin RPCs: admin_assign_student_courses & admin_decide_enrollment_request
--   4. Seed default active courses if not yet present in public.courses
-- ==============================================================================

-- 1. Extend public.courses with Cohort Name & Trainer Name
ALTER TABLE public.courses
    ADD COLUMN IF NOT EXISTS cohort_name TEXT,
    ADD COLUMN IF NOT EXISTS trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS trainer_name TEXT;

-- 2. Expand student_enrollments.status check constraint for Admin approval workflow
DO $$
DECLARE
    v_con_name TEXT;
BEGIN
    SELECT conname INTO v_con_name
    FROM pg_constraint
    WHERE conrelid = 'public.student_enrollments'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%';

    IF v_con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.student_enrollments DROP CONSTRAINT %I', v_con_name);
    END IF;

    ALTER TABLE public.student_enrollments
        ADD CONSTRAINT student_enrollments_status_check
        CHECK (status IN ('enroll_requested', 'enrolled', 'drop_requested', 'completed', 'dropped'));
END;
$$;

-- 3. Tighten student_enrollments RLS so students can only REQUEST enroll/drop (Admin approves)
DROP POLICY IF EXISTS "enrollments_student_manage_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_manage_own" ON public.student_enrollments
    FOR INSERT TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND status = 'enroll_requested'
        AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = student_enrollments.course_id AND c.status = 'active')
    );

DROP POLICY IF EXISTS "enrollments_student_update_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_update_own" ON public.student_enrollments
    FOR UPDATE TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (student_id = auth.uid() AND status IN ('enroll_requested', 'drop_requested'));

-- 4. Admin RPC: Assign multiple courses to a student directly
CREATE OR REPLACE FUNCTION public.admin_assign_student_courses(
    p_student_id UUID,
    p_course_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_cid UUID;
    v_ids UUID[] := COALESCE(p_course_ids, ARRAY[]::UUID[]);
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may assign courses to students.' USING ERRCODE = '42501';
    END IF;

    -- Drop existing enrolled/requested courses not in p_course_ids
    UPDATE public.student_enrollments
    SET status = 'dropped',
        updated_at = timezone('utc', now())
    WHERE student_id = p_student_id
      AND status IN ('enrolled', 'enroll_requested', 'drop_requested')
      AND NOT (course_id = ANY(v_ids));

    -- Upsert each selected course as enrolled
    FOREACH v_cid IN ARRAY v_ids
    LOOP
        INSERT INTO public.student_enrollments (student_id, course_id, status, enrolled_at, updated_at)
        VALUES (p_student_id, v_cid, 'enrolled', timezone('utc', now()), timezone('utc', now()))
        ON CONFLICT (student_id, course_id) DO UPDATE SET
            status = 'enrolled',
            updated_at = timezone('utc', now());
    END LOOP;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin', 'ASSIGN_STUDENT_COURSES', 'profiles', p_student_id,
        jsonb_build_object('course_ids', v_ids)
    );

    RETURN jsonb_build_object('student_id', p_student_id, 'course_ids', v_ids);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_assign_student_courses(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_student_courses(UUID, UUID[]) TO authenticated;

-- 5. Admin RPC: Approve or Decline student course enroll/drop requests
CREATE OR REPLACE FUNCTION public.admin_decide_enrollment_request(
    p_enrollment_id UUID,
    p_approve BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_row RECORD;
    v_next_status TEXT;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may approve or decline course requests.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_row FROM public.student_enrollments WHERE id = p_enrollment_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Enrollment request not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_row.status = 'enroll_requested' THEN
        v_next_status := CASE WHEN p_approve THEN 'enrolled' ELSE 'dropped' END;
    ELSIF v_row.status = 'drop_requested' THEN
        v_next_status := CASE WHEN p_approve THEN 'dropped' ELSE 'enrolled' END;
    ELSE
        RAISE EXCEPTION 'Enrollment is not awaiting approval (current status: %).', v_row.status USING ERRCODE = '22000';
    END IF;

    UPDATE public.student_enrollments
    SET status = v_next_status,
        updated_at = timezone('utc', now())
    WHERE id = p_enrollment_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin',
        CASE WHEN p_approve THEN 'APPROVE_ENROLLMENT_REQUEST' ELSE 'DECLINE_ENROLLMENT_REQUEST' END,
        'student_enrollments', p_enrollment_id,
        jsonb_build_object('student_id', v_row.student_id, 'course_id', v_row.course_id, 'previous_status', v_row.status, 'next_status', v_next_status)
    );

    RETURN jsonb_build_object('id', p_enrollment_id, 'status', v_next_status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_decide_enrollment_request(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_enrollment_request(UUID, BOOLEAN) TO authenticated;

-- 6. Seed existing platform courses into public.courses if not already present
INSERT INTO public.courses (name, slug, category, description, status)
VALUES
    ('MS Data Analytics', 'ms-data-analytics', 'Data & Analytics', 'Industry-Ready MS Data Analytics training manual covering Excel, SQL, Power BI, Python, Statistics, and Business Strategy.', 'active'),
    ('Cyber Security', 'cyber-security', 'Cyber Security', 'Network security, penetration testing fundamentals, SIEM event analysis, and proctored compliance standards.', 'active'),
    ('Data Science', 'data-science', 'Data & Analytics', 'Statistical inference, predictive modeling, feature engineering, and business intelligence visualization.', 'active'),
    ('Machine Learning', 'machine-learning', 'Machine Learning', 'Supervised and unsupervised learning, model validation, neural architectures, and production ML pipelines.', 'active')
ON CONFLICT (name) DO NOTHING;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 7. Service-role RPC for Edge Function `create-trainer` to atomically set trainer profile
CREATE OR REPLACE FUNCTION public.service_provision_trainer_profile(
    p_user_id UUID,
    p_display_name TEXT,
    p_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
    IF auth.role() <> 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
        RAISE EXCEPTION 'Forbidden: service_role required.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.profiles (
        id, display_name, email, role, is_active, approval_status, must_change_password, email_verified
    )
    VALUES (
        p_user_id, trim(p_display_name), lower(trim(p_email)), 'trainer', true, 'approved', true, true
    )
    ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        email = EXCLUDED.email,
        role = 'trainer',
        is_active = true,
        approval_status = 'approved',
        must_change_password = true,
        email_verified = true;

    RETURN jsonb_build_object('id', p_user_id, 'role', 'trainer', 'must_change_password', true);
END;
$$;
REVOKE ALL ON FUNCTION public.service_provision_trainer_profile(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_provision_trainer_profile(UUID, TEXT, TEXT) TO service_role;

-- Ensure service_role (used by Edge Functions) has full table/sequence/function privileges
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
