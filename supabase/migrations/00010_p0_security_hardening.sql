-- ==============================================================================
-- Migration: 00010_p0_security_hardening.sql
-- Project: Student Assessment Portal (Analytix Bench / DataSpace Academy)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: P0 Critical Security Remediation:
--   1. Auth <-> Profiles trigger & self-role-escalation guard
--   2. Harden SECURITY DEFINER functions (search_path, is_active, REVOKE PUBLIC)
--   3. Eliminate overly permissive USING (true) & student tampering RLS policies
--   4. Isolate protected answer keys (question_options.is_correct & protected_answer_keys)
--   5. Server-authoritative examination timing, submission, proctoring & review RPCs
--   6. Fix release_results grading_status bug & harden 00005 RPCs
--   7. Harden storage bucket policies
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend Profiles for Consistent Identity, Lockout & Trainer Assignment
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS assigned_trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_trainer_name TEXT,
    ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS locked_reason TEXT,
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_assigned_trainer ON public.profiles(assigned_trainer_id);

-- ------------------------------------------------------------------------------
-- 2. Harden Role & Authorization Helper Functions (SECURITY DEFINER + search_path)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_trainer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('trainer', 'admin') AND is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_reviewer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('reviewer', 'admin') AND is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_trainer_for_student(p_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT public.is_admin() OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = p_student_id
          AND p.assigned_trainer_id = auth.uid()
          AND EXISTS (
              SELECT 1 FROM public.profiles t
              WHERE t.id = auth.uid() AND t.role = 'trainer' AND t.is_active = true
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_trainer_for_attempt(p_attempt_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT public.is_admin() OR EXISTS (
        SELECT 1
        FROM public.attempts a
        JOIN public.assessment_versions av ON av.id = a.assessment_version_id
        JOIN public.assessments asmt ON asmt.id = av.assessment_id
        LEFT JOIN public.profiles stu ON stu.id = a.student_id
        WHERE a.id = p_attempt_id
          AND (asmt.created_by = auth.uid() OR stu.assigned_trainer_id = auth.uid())
          AND EXISTS (
              SELECT 1 FROM public.profiles t
              WHERE t.id = auth.uid() AND t.role = 'trainer' AND t.is_active = true
          )
    );
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_trainer() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_reviewer() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_assigned_trainer_for_student(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_trainer_for_attempt(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_trainer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_reviewer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_assigned_trainer_for_student(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_trainer_for_attempt(UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. Auth <-> Profiles Auto-Provisioning & Privilege Column Guard
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_display_name TEXT;
BEGIN
    v_display_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
        split_part(COALESCE(NEW.email, 'learner@domain.local'), '@', 1)
    );
    IF char_length(v_display_name) < 2 THEN
        v_display_name := 'Student Learner';
    END IF;

    -- SECURITY INVARIANT: Self-registered accounts ALWAYS start as 'student'.
    -- Client metadata MUST NEVER dictate admin, trainer, or reviewer roles.
    INSERT INTO public.profiles (id, display_name, email, role, is_active)
    VALUES (NEW.id, v_display_name, lower(NEW.email), 'student', true)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
    -- Allow Supabase SQL Editor / server migrations / service_role to bootstrap or manage admin roles
    IF (auth.uid() IS NULL AND current_user IN ('postgres', 'supabase_admin', 'service_role'))
       OR auth.role() = 'service_role' THEN
        RETURN NEW;
    END IF;

    IF NOT public.is_admin() THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.role IS DISTINCT FROM OLD.role
           OR NEW.is_active IS DISTINCT FROM OLD.is_active
           OR NEW.assigned_trainer_id IS DISTINCT FROM OLD.assigned_trainer_id
           OR NEW.assigned_trainer_name IS DISTINCT FROM OLD.assigned_trainer_name
           OR NEW.locked_at IS DISTINCT FROM OLD.locked_at
           OR NEW.locked_reason IS DISTINCT FROM OLD.locked_reason THEN
            RAISE EXCEPTION 'Forbidden: Only Administrators may modify account roles, active status, or trainer assignments.'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Safe self-profile provisioning RPC for auth users created prior to trigger setup
CREATE OR REPLACE FUNCTION public.ensure_own_profile()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_user RECORD;
    v_display_name TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT id, email, raw_user_meta_data INTO v_user
    FROM auth.users
    WHERE id = v_uid;

    IF NOT FOUND OR v_user.email IS NULL THEN
        RAISE EXCEPTION 'Authenticated user record not found.' USING ERRCODE = 'P0002';
    END IF;

    v_display_name := COALESCE(
        NULLIF(trim(v_user.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(v_user.raw_user_meta_data->>'name'), ''),
        split_part(v_user.email, '@', 1)
    );
    IF char_length(v_display_name) < 2 THEN
        v_display_name := 'Student Learner';
    END IF;

    INSERT INTO public.profiles (id, display_name, email, role, is_active)
    VALUES (v_user.id, v_display_name, lower(v_user.email), 'student', true)
    ON CONFLICT (id) DO NOTHING;

    RETURN jsonb_build_object('status', 'ok', 'user_id', v_uid);
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_own_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_own_profile() TO authenticated;

-- Backfill any pre-existing auth.users that do not yet have a profile row
INSERT INTO public.profiles (id, display_name, email, role, is_active)
SELECT
    u.id,
    CASE
        WHEN char_length(COALESCE(
            NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
            NULLIF(trim(u.raw_user_meta_data->>'name'), ''),
            split_part(COALESCE(u.email, 'learner@domain.local'), '@', 1)
        )) < 2 THEN 'Student Learner'
        ELSE COALESCE(
            NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
            NULLIF(trim(u.raw_user_meta_data->>'name'), ''),
            split_part(COALESCE(u.email, 'learner@domain.local'), '@', 1)
        )
    END,
    lower(u.email),
    'student',
    true
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_guard_profile_privileges ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileges
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_columns();

-- ------------------------------------------------------------------------------
-- 4. Harden Profiles RLS
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_read_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;

CREATE POLICY "profiles_read_scoped" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        id = auth.uid()
        OR public.is_admin()
        OR public.is_assigned_trainer_for_student(id)
        OR (
            public.is_reviewer() AND EXISTS (
                SELECT 1 FROM public.attempts a
                WHERE a.student_id = profiles.id
                  AND a.review_status IN ('flagged_pending_review', 'cleared', 'caution_noted', 'escalated')
            )
        )
        OR (
            public.is_reviewer() AND EXISTS (
                SELECT 1 FROM public.examination_attempts ea
                JOIN public.proctoring_violations pv ON pv.attempt_id = ea.id
                WHERE ea.student_id = profiles.id
            )
        )
    );

CREATE POLICY "profiles_update_own" ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid() AND is_active = true)
    WITH CHECK (id = auth.uid() AND role = public.current_user_role());

CREATE POLICY "profiles_admin_all" ON public.profiles
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 5. Harden Core Exam Tables (00002): attempts, submissions, responses, questions
-- ------------------------------------------------------------------------------
-- Prevent students from mutating attempts directly (status, is_released, deadline_at)
DROP POLICY IF EXISTS "attempts_student_read" ON public.attempts;
DROP POLICY IF EXISTS "attempts_student_insert" ON public.attempts;
DROP POLICY IF EXISTS "attempts_student_update" ON public.attempts;
DROP POLICY IF EXISTS "attempts_admin_all" ON public.attempts;

CREATE POLICY "attempts_scoped_read" ON public.attempts
    FOR SELECT TO authenticated
    USING (
        student_id = auth.uid()
        OR public.is_admin()
        OR public.is_trainer_for_attempt(id)
        OR (public.is_reviewer() AND review_status <> 'not_flagged')
    );

CREATE POLICY "attempts_admin_manage" ON public.attempts
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Prevent students from fabricating submission receipts directly
DROP POLICY IF EXISTS "submissions_insert" ON public.submissions;
DROP POLICY IF EXISTS "submissions_read" ON public.submissions;

CREATE POLICY "submissions_scoped_read" ON public.submissions
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = submissions.attempt_id AND a.student_id = auth.uid())
        OR public.is_admin()
        OR public.is_trainer_for_attempt(attempt_id)
    );

-- Tighten responses policy (no post-deadline or post-submission edits)
DROP POLICY IF EXISTS "responses_student_read" ON public.responses;
DROP POLICY IF EXISTS "responses_student_write" ON public.responses;
DROP POLICY IF EXISTS "responses_student_update" ON public.responses;

CREATE POLICY "responses_scoped_read" ON public.responses
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = responses.attempt_id AND a.student_id = auth.uid())
        OR public.is_admin()
        OR public.is_trainer_for_attempt(attempt_id)
    );

CREATE POLICY "responses_student_insert_active" ON public.responses
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = responses.attempt_id
              AND a.student_id = auth.uid()
              AND a.status = 'in_progress'
              AND timezone('utc', now()) <= a.deadline_at
        )
    );

CREATE POLICY "responses_student_update_active" ON public.responses
    FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = responses.attempt_id
              AND a.student_id = auth.uid()
              AND a.status = 'in_progress'
              AND timezone('utc', now()) <= a.deadline_at
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = responses.attempt_id
              AND a.student_id = auth.uid()
              AND a.status = 'in_progress'
              AND timezone('utc', now()) <= a.deadline_at
        )
    );

-- Restrict question_versions & assessment_questions to active in-progress attempts or released attempts
DROP POLICY IF EXISTS "question_versions_read" ON public.question_versions;
CREATE POLICY "question_versions_read" ON public.question_versions
    FOR SELECT TO authenticated
    USING (
        public.is_trainer() OR public.is_admin() OR
        (is_published = true AND EXISTS (
            SELECT 1 FROM public.attempts a
            JOIN public.assessment_questions aq ON aq.assessment_version_id = a.assessment_version_id
            WHERE aq.question_version_id = question_versions.id
              AND a.student_id = auth.uid()
              AND (a.status = 'in_progress' OR a.is_released = true)
        ))
    );

DROP POLICY IF EXISTS "assessment_questions_read" ON public.assessment_questions;
CREATE POLICY "assessment_questions_read" ON public.assessment_questions
    FOR SELECT TO authenticated
    USING (
        public.is_trainer() OR public.is_admin() OR EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.assessment_version_id = assessment_questions.assessment_version_id
              AND a.student_id = auth.uid()
              AND (a.status = 'in_progress' OR a.is_released = true)
        )
    );

-- Ensure protected_answer_keys has zero public/anon privileges
REVOKE ALL ON public.protected_answer_keys FROM PUBLIC, anon;

-- Prevent students from directly inserting/forging monitoring_events (must use log_monitoring_event RPC)
DROP POLICY IF EXISTS "monitoring_events_student_insert" ON public.monitoring_events;

-- Tighten monitoring_reviews: only active reviewers/admins can write their own review
DROP POLICY IF EXISTS "monitoring_reviews_reviewer_write" ON public.monitoring_reviews;
CREATE POLICY "monitoring_reviews_reviewer_write" ON public.monitoring_reviews
    FOR INSERT TO authenticated
    WITH CHECK (public.is_reviewer() AND reviewer_id = auth.uid());

-- Tighten appeals: students can SELECT/INSERT own appeals, NOT modify status/closed_at
DROP POLICY IF EXISTS "appeals_student_access" ON public.appeals;
CREATE POLICY "appeals_scoped_read" ON public.appeals
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR public.is_admin() OR public.is_reviewer());

CREATE POLICY "appeals_student_insert" ON public.appeals
    FOR INSERT TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND status = 'submitted'
        AND EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = appeals.attempt_id
              AND a.student_id = auth.uid()
              AND a.is_released = true
        )
        AND assigned_reviewer_id IS NULL
    );

CREATE POLICY "appeals_staff_update" ON public.appeals
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR public.is_reviewer())
    WITH CHECK (public.is_admin() OR public.is_reviewer());

-- Prevent client tampering with audit_logs
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. Harden Courses & Enrollments (00007): Remove USING (true)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "sections_read_all" ON public.course_sections;
DROP POLICY IF EXISTS "materials_read_all" ON public.section_materials;
DROP POLICY IF EXISTS "links_read_all" ON public.section_links;
DROP POLICY IF EXISTS "attachments_read_all" ON public.section_attachments;

CREATE POLICY "sections_read_active_courses" ON public.course_sections
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = course_sections.course_id AND c.status = 'active'
        )
    );

CREATE POLICY "materials_read_active_courses" ON public.section_materials
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.course_sections cs
            JOIN public.courses c ON c.id = cs.course_id
            WHERE cs.id = section_materials.section_id AND c.status = 'active'
        )
    );

CREATE POLICY "links_read_active_courses" ON public.section_links
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.course_sections cs
            JOIN public.courses c ON c.id = cs.course_id
            WHERE cs.id = section_links.section_id AND c.status = 'active'
        )
    );

CREATE POLICY "attachments_read_active_courses" ON public.section_attachments
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.course_sections cs
            JOIN public.courses c ON c.id = cs.course_id
            WHERE cs.id = section_attachments.section_id AND c.status = 'active'
        )
    );

-- Allow students to self-enroll / drop ONLY their own enrollments in active courses
DROP POLICY IF EXISTS "enrollments_student_manage_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_manage_own" ON public.student_enrollments
    FOR INSERT TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND status = 'enrolled'
        AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = student_enrollments.course_id AND c.status = 'active')
    );

CREATE POLICY "enrollments_student_update_own" ON public.student_enrollments
    FOR UPDATE TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (student_id = auth.uid() AND status IN ('enrolled', 'dropped'));

-- ------------------------------------------------------------------------------
-- 7. CRITICAL FIX: Isolate question_options.is_correct & Harden Exam System (00008)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "exam_sets_student_select" ON public.examination_sets;
CREATE POLICY "exam_sets_student_select" ON public.examination_sets
    FOR SELECT TO authenticated
    USING (
        status IN ('scheduled', 'live', 'published')
        AND EXISTS (
            SELECT 1 FROM public.student_enrollments se
            WHERE se.student_id = auth.uid()
              AND se.course_id = examination_sets.course_id
              AND se.status = 'enrolled'
        )
    );

DROP POLICY IF EXISTS "exam_questions_read" ON public.examination_questions;
DROP POLICY IF EXISTS "question_options_select" ON public.question_options;
DROP POLICY IF EXISTS "attempts_student_own" ON public.examination_attempts;
DROP POLICY IF EXISTS "answers_all" ON public.student_answers;
DROP POLICY IF EXISTS "reports_trainer_all" ON public.examination_reports;

-- Students CANNOT select question_options directly because it contains is_correct!
CREATE POLICY "question_options_staff_only_read" ON public.question_options
    FOR SELECT TO authenticated
    USING (public.is_trainer() OR public.is_admin());

-- Questions: Trainers/Admins or Students enrolled in active course for non-draft exams
CREATE POLICY "exam_questions_scoped_read" ON public.examination_questions
    FOR SELECT TO authenticated
    USING (
        public.is_trainer() OR public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.examination_sets es
            JOIN public.student_enrollments se ON se.course_id = es.course_id
            WHERE es.id = examination_questions.examination_id
              AND es.status IN ('scheduled', 'live', 'completed', 'published')
              AND se.student_id = auth.uid()
              AND se.status = 'enrolled'
        )
    );

-- Examination Attempts: Students can ONLY SELECT their own attempts; Trainers/Admins can view scoped attempts.
-- ALL writes to examination_attempts go through server-authoritative SECURITY DEFINER RPCs!
CREATE OR REPLACE FUNCTION public.can_student_view_examination_result(p_attempt_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.examination_attempts ea
        JOIN public.examination_sets es ON es.id = ea.examination_id
        WHERE ea.id = p_attempt_id
          AND ea.student_id = auth.uid()
          AND ea.status IN ('submitted', 'evaluated')
          AND (
              es.results_release_policy = 'immediately'
              OR (
                  es.results_release_policy = 'after_window_close'
                  AND timezone('utc', now()) >= es.scheduled_date + es.start_time
                      + make_interval(mins => es.duration_minutes)
              )
          )
    );
$$;
REVOKE ALL ON FUNCTION public.can_student_view_examination_result(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_student_view_examination_result(UUID) TO authenticated;

DROP POLICY IF EXISTS "exam_attempts_scoped_read" ON public.examination_attempts;
CREATE POLICY "exam_attempts_scoped_read" ON public.examination_attempts
    FOR SELECT TO authenticated
    USING (
        (student_id = auth.uid() AND (status = 'in_progress' OR public.can_student_view_examination_result(id)))
        OR public.is_admin()
        OR (public.is_trainer() AND (
            public.is_assigned_trainer_for_student(student_id)
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = examination_attempts.examination_id AND es.trainer_id = auth.uid())
        ))
    );

CREATE POLICY "exam_attempts_admin_manage" ON public.examination_attempts
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Student Answers: Students can ONLY SELECT their own answers; Trainers/Admins can evaluate scoped attempts.
DROP POLICY IF EXISTS "student_answers_scoped_read" ON public.student_answers;
CREATE POLICY "student_answers_scoped_read" ON public.student_answers
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = student_answers.attempt_id
              AND (
                  (ea.student_id = auth.uid() AND public.can_student_view_examination_result(ea.id))
                  OR public.is_admin()
                  OR (public.is_trainer() AND (
                      public.is_assigned_trainer_for_student(ea.student_id)
                      OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = ea.examination_id AND es.trainer_id = auth.uid())
                  ))
              )
        )
    );

CREATE POLICY "student_answers_trainer_override" ON public.student_answers
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (public.is_trainer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            JOIN public.examination_sets es ON es.id = ea.examination_id
            WHERE ea.id = student_answers.attempt_id
              AND (es.trainer_id = auth.uid() OR public.is_assigned_trainer_for_student(ea.student_id))
        ))
    )
    WITH CHECK (
        public.is_admin()
        OR (public.is_trainer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            JOIN public.examination_sets es ON es.id = ea.examination_id
            WHERE ea.id = student_answers.attempt_id
              AND (es.trainer_id = auth.uid() OR public.is_assigned_trainer_for_student(ea.student_id))
        ))
    );

-- Reports: Trainers only see/manage their own reports (Admins see all)
CREATE POLICY "reports_trainer_scoped" ON public.examination_reports
    FOR ALL TO authenticated
    USING (public.is_admin() OR (public.is_trainer() AND trainer_id = auth.uid()))
    WITH CHECK (public.is_admin() OR (public.is_trainer() AND trainer_id = auth.uid()));

-- ------------------------------------------------------------------------------
-- 8. Harden Proctoring Tables (00009): Remove Direct Student Insert
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "proctoring_violations_student_insert_own" ON public.proctoring_violations;
DROP POLICY IF EXISTS "proctoring_alerts_admin_trainer" ON public.proctoring_alerts;

CREATE POLICY "proctoring_violations_reviewer_read" ON public.proctoring_violations
    FOR SELECT TO authenticated
    USING (public.is_reviewer() OR public.is_admin());

CREATE POLICY "proctoring_alerts_admin_trainer" ON public.proctoring_alerts
    FOR ALL TO authenticated
    USING (
        public.is_admin()
        OR public.is_reviewer()
        OR (public.is_trainer() AND (
            assigned_trainer_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = proctoring_alerts.examination_id AND es.trainer_id = auth.uid())
        ))
    )
    WITH CHECK (
        public.is_admin()
        OR public.is_reviewer()
        OR (public.is_trainer() AND (
            assigned_trainer_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = proctoring_alerts.examination_id AND es.trainer_id = auth.uid())
        ))
    );

-- ------------------------------------------------------------------------------
-- 9. Harden Storage Policies (00003)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "practical_student_read_own" ON storage.objects;
CREATE POLICY "practical_student_read_own" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'practical-uploads' AND (
            EXISTS (
                SELECT 1 FROM public.attempts a
                WHERE a.id::text = (storage.foldername(name))[1]
                  AND (a.student_id = auth.uid() OR public.is_trainer_for_attempt(a.id) OR public.is_admin())
            )
        )
    );

-- ------------------------------------------------------------------------------
-- 10. Fix & Harden 00005 RPC Functions (release_results bug, HMAC, trainer scope)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_attempt(
    p_attempt_id UUID,
    p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_existing_sub RECORD;
    v_receipt_number TEXT;
    v_hmac TEXT;
    v_hmac_secret TEXT;
    v_answered_count INT;
    v_total_questions INT;
    v_q RECORD;
    v_resp RECORD;
    v_key RECORD;
    v_has_events BOOLEAN;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Access denied.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_existing_sub FROM public.submissions WHERE attempt_id = p_attempt_id;
    IF FOUND THEN
        RETURN jsonb_build_object(
            'receipt_number', v_existing_sub.receipt_number,
            'attempt_id', p_attempt_id,
            'submitted_at', v_existing_sub.submitted_at,
            'verification_hmac', v_existing_sub.verification_hmac,
            'answered_count', v_existing_sub.answered_count,
            'total_count', v_existing_sub.total_count,
            'is_duplicate', true
        );
    END IF;

    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is no longer in progress (status: %).', v_attempt.status USING ERRCODE = '22000';
    END IF;

    SELECT count(*) INTO v_total_questions
    FROM public.assessment_questions
    WHERE assessment_version_id = v_attempt.assessment_version_id;

    SELECT count(DISTINCT question_version_id) INTO v_answered_count
    FROM public.responses WHERE attempt_id = p_attempt_id;

    v_receipt_number := 'REC-2026-' || lpad(floor(random() * 900000 + 100000)::text, 6, '0');
    v_hmac_secret := COALESCE(NULLIF(current_setting('app.settings.hmac_secret', true), ''), encode(gen_random_bytes(32), 'hex'));
    v_hmac := 'sha256:' || encode(hmac(p_attempt_id::text || v_receipt_number || timezone('utc', now())::text, v_hmac_secret, 'sha256'), 'hex');

    INSERT INTO public.submissions (
        attempt_id, receipt_number, verification_hmac, answered_count, total_count, submitted_at
    ) VALUES (
        p_attempt_id, v_receipt_number, v_hmac, v_answered_count, GREATEST(1, v_total_questions), timezone('utc', now())
    );

    SELECT EXISTS (SELECT 1 FROM public.monitoring_events WHERE attempt_id = p_attempt_id) INTO v_has_events;

    UPDATE public.attempts SET
        status = 'submitted',
        submitted_at = timezone('utc', now()),
        review_status = CASE WHEN v_has_events THEN 'flagged_pending_review'::public.review_status ELSE 'not_flagged'::public.review_status END
    WHERE id = p_attempt_id;

    FOR v_q IN
        SELECT aq.question_version_id, aq.marks_allocated, qv.type
        FROM public.assessment_questions aq
        JOIN public.question_versions qv ON qv.id = aq.question_version_id
        WHERE aq.assessment_version_id = v_attempt.assessment_version_id
          AND qv.type IN ('mcq_single', 'mcq_multi')
    LOOP
        SELECT * INTO v_resp FROM public.responses
        WHERE attempt_id = p_attempt_id AND question_version_id = v_q.question_version_id;

        SELECT * INTO v_key FROM public.protected_answer_keys
        WHERE question_version_id = v_q.question_version_id;

        IF FOUND AND v_resp.id IS NOT NULL AND v_q.type = 'mcq_single' THEN
            IF (v_resp.payload->'selected_options') = v_key.correct_options THEN
                INSERT INTO public.grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
                VALUES (p_attempt_id, v_q.question_version_id, v_q.marks_allocated, v_q.marks_allocated, true, 'Auto-graded: Correct option selected.')
                ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
            ELSE
                INSERT INTO public.grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
                VALUES (p_attempt_id, v_q.question_version_id, 0.00, v_q.marks_allocated, true, 'Auto-graded: Incorrect option selected.')
                ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
            END IF;
        ELSE
            INSERT INTO public.grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
            VALUES (p_attempt_id, v_q.question_version_id, 0.00, v_q.marks_allocated, true, 'Auto-graded: Question unattempted.')
            ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
        END IF;
    END LOOP;

    UPDATE public.attempts SET grading_status = 'partially_marked' WHERE id = p_attempt_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_student_id, 'student', 'SUBMIT_ATTEMPT', 'attempts', p_attempt_id,
        jsonb_build_object('receipt_number', v_receipt_number, 'answered_count', v_answered_count)
    );

    RETURN jsonb_build_object(
        'receipt_number', v_receipt_number,
        'attempt_id', p_attempt_id,
        'submitted_at', timezone('utc', now()),
        'verification_hmac', v_hmac,
        'answered_count', v_answered_count,
        'total_count', v_total_questions,
        'is_duplicate', false
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_grade(
    p_attempt_id UUID,
    p_question_version_id UUID,
    p_earned_marks NUMERIC,
    p_rubric_scores JSONB,
    p_feedback TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_marker_id UUID;
    v_max_marks NUMERIC;
    v_next_rev INT;
    v_all_marked BOOLEAN;
BEGIN
    v_marker_id := auth.uid();
    IF v_marker_id IS NULL OR NOT public.is_trainer() THEN
        RAISE EXCEPTION 'Only authorized trainers can submit grades.' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_trainer_for_attempt(p_attempt_id) THEN
        RAISE EXCEPTION 'Forbidden: You are not assigned to this student or assessment.' USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(aq.marks_allocated, qv.marks) INTO v_max_marks
    FROM public.attempts a
    JOIN public.question_versions qv ON qv.id = p_question_version_id
    LEFT JOIN public.assessment_questions aq
      ON aq.assessment_version_id = a.assessment_version_id
     AND aq.question_version_id = p_question_version_id
    WHERE a.id = p_attempt_id;

    IF v_max_marks IS NULL THEN
        RAISE EXCEPTION 'Question or attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    IF p_earned_marks < 0 OR p_earned_marks > v_max_marks THEN
        RAISE EXCEPTION 'Earned marks (%) must be between 0 and max marks (%)', p_earned_marks, v_max_marks
        USING ERRCODE = '22000';
    END IF;

    SELECT coalesce(max(revision_number), 0) + 1 INTO v_next_rev
    FROM public.grades
    WHERE attempt_id = p_attempt_id AND question_version_id = p_question_version_id;

    INSERT INTO public.grades (
        attempt_id, question_version_id, revision_number, earned_marks,
        max_marks, rubric_scores, feedback, marked_by, is_auto_graded
    ) VALUES (
        p_attempt_id, p_question_version_id, v_next_rev, p_earned_marks,
        v_max_marks, p_rubric_scores, p_feedback, v_marker_id, false
    );

    SELECT NOT EXISTS (
        SELECT 1 FROM public.assessment_questions aq
        JOIN public.attempts a ON a.assessment_version_id = aq.assessment_version_id
        WHERE a.id = p_attempt_id
          AND NOT EXISTS (
              SELECT 1 FROM public.grades g
              WHERE g.attempt_id = p_attempt_id AND g.question_version_id = aq.question_version_id
          )
    ) INTO v_all_marked;

    IF v_all_marked THEN
        UPDATE public.attempts SET grading_status = 'marked' WHERE id = p_attempt_id;
    END IF;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_marker_id, public.current_user_role()::text, 'SUBMIT_GRADE', 'attempts', p_attempt_id,
        jsonb_build_object('question_version_id', p_question_version_id, 'earned_marks', p_earned_marks, 'revision', v_next_rev)
    );

    RETURN jsonb_build_object(
        'status', 'grade_recorded',
        'attempt_id', p_attempt_id,
        'question_version_id', p_question_version_id,
        'revision_number', v_next_rev,
        'earned_marks', p_earned_marks,
        'max_marks', v_max_marks,
        'all_questions_marked', v_all_marked
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.release_results(
    p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID;
    v_attempt RECORD;
    v_total_earned NUMERIC(6,2);
    v_total_max NUMERIC(6,2);
    v_percentage NUMERIC(5,2);
    v_is_passed BOOLEAN;
    v_asmt_ver RECORD;
BEGIN
    v_admin_id := auth.uid();
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only administrators have authority to release results.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    -- FIXED: snake_case column name grading_status (previously typo gradingStatus in 00005)
    IF v_attempt.grading_status <> 'marked' THEN
        RAISE EXCEPTION 'Gate 1 Blocked: All questions must be marked before result release.' USING ERRCODE = '22000';
    END IF;

    IF v_attempt.review_status IN ('flagged_pending_review', 'escalated') THEN
        RAISE EXCEPTION 'Gate 2 Blocked: Integrity review is pending or escalated.' USING ERRCODE = '22000';
    END IF;

    WITH latest_grades AS (
        SELECT DISTINCT ON (question_version_id) earned_marks, max_marks
        FROM public.grades
        WHERE attempt_id = p_attempt_id
        ORDER BY question_version_id, revision_number DESC
    )
    SELECT
        round(coalesce(sum(earned_marks), 0), 2),
        round(coalesce(sum(max_marks), 0), 2)
    INTO v_total_earned, v_total_max
    FROM latest_grades;

    IF v_total_max > 0 THEN
        v_percentage := round((v_total_earned / v_total_max) * 100.0, 2);
    ELSE
        v_percentage := 0.00;
    END IF;

    SELECT * INTO v_asmt_ver FROM public.assessment_versions WHERE id = v_attempt.assessment_version_id;
    v_is_passed := (v_percentage >= v_asmt_ver.pass_percentage);

    INSERT INTO public.result_releases (
        attempt_id, total_earned_marks, total_max_marks, percentage, is_passed, released_by, released_at
    ) VALUES (
        p_attempt_id, v_total_earned, v_total_max, v_percentage, v_is_passed, v_admin_id, timezone('utc', now())
    )
    ON CONFLICT (attempt_id) DO UPDATE SET
        total_earned_marks = EXCLUDED.total_earned_marks,
        total_max_marks = EXCLUDED.total_max_marks,
        percentage = EXCLUDED.percentage,
        is_passed = EXCLUDED.is_passed,
        released_by = EXCLUDED.released_by,
        released_at = EXCLUDED.released_at;

    UPDATE public.attempts SET
        is_released = true,
        released_at = timezone('utc', now())
    WHERE id = p_attempt_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin', 'RELEASE_RESULTS', 'attempts', p_attempt_id,
        jsonb_build_object('percentage', v_percentage, 'is_passed', v_is_passed)
    );

    RETURN jsonb_build_object(
        'status', 'released',
        'attempt_id', p_attempt_id,
        'total_earned_marks', v_total_earned,
        'total_max_marks', v_total_max,
        'percentage', v_percentage,
        'is_passed', v_is_passed,
        'released_at', timezone('utc', now())
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 11. New Server-Authoritative Examination, Answer-Key Isolation & Proctoring RPCs
-- ------------------------------------------------------------------------------

-- 11A. Student-safe sanitized examination questions (NEVER returns is_correct)
CREATE OR REPLACE FUNCTION public.get_sanitized_exam_questions(
    p_examination_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_exam RECORD;
    v_questions JSONB;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_exam FROM public.examination_sets WHERE id = p_examination_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Examination not found.' USING ERRCODE = 'P0002';
    END IF;

    IF NOT (public.is_trainer() OR public.is_admin()) THEN
        IF v_exam.status = 'draft' THEN
            RAISE EXCEPTION 'Examination is not published.' USING ERRCODE = '42501';
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM public.student_enrollments
            WHERE student_id = v_uid AND course_id = v_exam.course_id AND status = 'enrolled'
        ) THEN
            RAISE EXCEPTION 'Forbidden: Student is not enrolled in this course.' USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT coalesce(jsonb_agg(
        jsonb_build_object(
            'id', eq.id,
            'questionText', eq.question_text,
            'marks', eq.marks,
            'questionOrder', eq.question_order,
            'options', (
                SELECT coalesce(jsonb_agg(
                    jsonb_build_object('label', qo.option_label, 'text', qo.option_text)
                    ORDER BY qo.option_label
                ), '[]'::jsonb)
                FROM public.question_options qo
                WHERE qo.question_id = eq.id
            )
        )
        ORDER BY eq.question_order
    ), '[]'::jsonb) INTO v_questions
    FROM public.examination_questions eq
    WHERE eq.examination_id = p_examination_id;

    RETURN v_questions;
END;
$$;

-- 11B. Server-authoritative Proctored Attempt Start/Resume
CREATE OR REPLACE FUNCTION public.start_proctored_exam_attempt(
    p_examination_id UUID,
    p_terms_version TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_student_id UUID;
    v_exam RECORD;
    v_existing RECORD;
    v_profile RECORD;
    v_duration INT;
    v_max_warnings INT;
    v_started TIMESTAMPTZ;
    v_deadline TIMESTAMPTZ;
    v_new_id UUID;
    v_saved_answers JSONB;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_student_id;
    IF NOT FOUND OR NOT v_profile.is_active THEN
        RAISE EXCEPTION 'Account is locked or inactive.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_exam FROM public.examination_sets WHERE id = p_examination_id;
    IF NOT FOUND OR v_exam.status IN ('draft', 'completed') THEN
        RAISE EXCEPTION 'Published assessment not found.' USING ERRCODE = 'P0002';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.student_enrollments se
        WHERE se.student_id = v_student_id
          AND se.course_id = v_exam.course_id
          AND se.status = 'enrolled'
    ) THEN
        RAISE EXCEPTION 'Forbidden: Student is not enrolled in this course.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_existing FROM public.examination_attempts
    WHERE examination_id = p_examination_id AND student_id = v_student_id
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing.status IN ('submitted', 'evaluated') THEN
            RAISE EXCEPTION 'You have already completed and submitted this assessment.' USING ERRCODE = '23505';
        END IF;

        SELECT coalesce(jsonb_object_agg(question_id::text, selected_option_label), '{}'::jsonb)
        INTO v_saved_answers
        FROM public.student_answers
        WHERE attempt_id = v_existing.id AND selected_option_label IS NOT NULL;

        RETURN jsonb_build_object(
            'attempt_id', v_existing.id,
            'examination_id', v_existing.examination_id,
            'student_id', v_existing.student_id,
            'started_at', v_existing.started_at,
            'deadline_at', v_existing.deadline_at,
            'locked_duration_minutes', v_existing.locked_duration_minutes,
            'warnings_count', v_existing.warnings_count,
            'max_warnings', v_existing.max_warnings,
            'status', v_existing.status,
            'saved_answers', v_saved_answers
        );
    END IF;

    v_duration := GREATEST(1, v_exam.duration_minutes);
    v_max_warnings := GREATEST(1, COALESCE((v_exam.proctoring_config->>'maxWarnings')::int, 3));
    v_started := timezone('utc', now());
    v_deadline := v_started + (v_duration || ' minutes')::interval;
    v_new_id := gen_random_uuid();

    INSERT INTO public.examination_attempts (
        id, examination_id, student_id, started_at, total_marks, status,
        terms_version, terms_accepted_at, locked_duration_minutes, deadline_at,
        warnings_count, max_warnings
    ) VALUES (
        v_new_id, p_examination_id, v_student_id, v_started, v_exam.total_marks, 'in_progress',
        COALESCE(NULLIF(p_terms_version, ''), 'v2.1-2026'), v_started, v_duration, v_deadline,
        0, v_max_warnings
    );

    RETURN jsonb_build_object(
        'attempt_id', v_new_id,
        'examination_id', p_examination_id,
        'student_id', v_student_id,
        'started_at', v_started,
        'deadline_at', v_deadline,
        'locked_duration_minutes', v_duration,
        'warnings_count', 0,
        'max_warnings', v_max_warnings,
        'status', 'in_progress',
        'saved_answers', '{}'::jsonb
    );
END;
$$;

-- 11C. Server-authoritative Answer Autosave for Proctored Exam
CREATE OR REPLACE FUNCTION public.save_proctored_exam_answers(
    p_attempt_id UUID,
    p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_qid TEXT;
    v_label TEXT;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_attempt FROM public.examination_attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND OR v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Forbidden: Attempt not found or unauthorized.' USING ERRCODE = '42501';
    END IF;

    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is already finalized.' USING ERRCODE = '22000';
    END IF;

    IF timezone('utc', now()) > v_attempt.deadline_at THEN
        RAISE EXCEPTION 'Server examination deadline has expired.' USING ERRCODE = '22000';
    END IF;

    FOR v_qid, v_label IN SELECT key, value FROM jsonb_each_text(COALESCE(p_answers, '{}'::jsonb))
    LOOP
        IF v_label IN ('A', 'B', 'C', 'D') AND EXISTS (
            SELECT 1 FROM public.examination_questions eq
            WHERE eq.id = v_qid::uuid AND eq.examination_id = v_attempt.examination_id
        ) THEN
            INSERT INTO public.student_answers (attempt_id, question_id, selected_option_label)
            VALUES (p_attempt_id, v_qid::uuid, v_label)
            ON CONFLICT (attempt_id, question_id) DO UPDATE SET
                selected_option_label = EXCLUDED.selected_option_label;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('status', 'saved', 'server_time', timezone('utc', now()));
END;
$$;

-- 11D. Server-authoritative Proctoring Violation Recording (Prevents client tampering)
CREATE OR REPLACE FUNCTION public.record_proctoring_violation_event(
    p_attempt_id UUID,
    p_source TEXT,
    p_violation_type TEXT,
    p_description TEXT,
    p_movement_direction TEXT DEFAULT NULL,
    p_head_pose JSONB DEFAULT NULL,
    p_snapshot_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_exam RECORD;
    v_profile RECORD;
    v_next_warn INT;
    v_limit_reached BOOLEAN;
    v_trainer_id UUID;
    v_vio_id UUID;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    IF p_source NOT IN ('camera', 'browser') THEN
        RAISE EXCEPTION 'Invalid monitoring source.' USING ERRCODE = '22000';
    END IF;

    IF p_violation_type NOT IN (
        'head_up', 'head_down', 'head_left', 'head_right',
        'face_absent', 'multiple_faces', 'face_out_of_frame', 'camera_unavailable',
        'phone_detected', 'unauthorized_device',
        'fullscreen_exit', 'tab_switch', 'window_blur', 'navigation_attempt'
    ) THEN
        RAISE EXCEPTION 'Invalid violation type.' USING ERRCODE = '22000';
    END IF;

    SELECT * INTO v_attempt FROM public.examination_attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND OR v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Attempt not found or unauthorized.' USING ERRCODE = '42501';
    END IF;

    IF v_attempt.status <> 'in_progress' THEN
        RETURN jsonb_build_object('recorded', false, 'reason', 'already_finalized');
    END IF;

    SELECT * INTO v_exam FROM public.examination_sets WHERE id = v_attempt.examination_id;
    SELECT * INTO v_profile FROM public.profiles WHERE id = v_student_id;
    v_trainer_id := COALESCE(v_profile.assigned_trainer_id, v_exam.trainer_id);

    v_next_warn := LEAST(v_attempt.max_warnings, v_attempt.warnings_count + 1);
    v_limit_reached := v_next_warn >= v_attempt.max_warnings;

    UPDATE public.examination_attempts
    SET warnings_count = v_next_warn
    WHERE id = p_attempt_id;

    v_vio_id := gen_random_uuid();
    INSERT INTO public.proctoring_violations (
        id, attempt_id, examination_id, student_id, assigned_trainer_id,
        source, violation_type, movement_direction, head_pose,
        warning_number, max_warnings, description, snapshot_storage_path,
        exam_status_at_event, occurred_at
    ) VALUES (
        v_vio_id, p_attempt_id, v_attempt.examination_id, v_student_id, v_trainer_id,
        p_source, p_violation_type, p_movement_direction, p_head_pose,
        v_next_warn, v_attempt.max_warnings, left(p_description, 500),
        CASE WHEN p_source = 'camera' THEN p_snapshot_path ELSE NULL END,
        CASE WHEN v_limit_reached THEN 'auto_submitted' ELSE 'in_progress' END,
        timezone('utc', now())
    );

    RETURN jsonb_build_object(
        'recorded', true,
        'violation_id', v_vio_id,
        'warning_number', v_next_warn,
        'max_warnings', v_attempt.max_warnings,
        'limit_reached', v_limit_reached,
        'occurred_at', timezone('utc', now())
    );
END;
$$;

-- 11E. Server-authoritative Proctored Exam Finalization & MCQ Grading
CREATE OR REPLACE FUNCTION public.finalize_proctored_exam_attempt(
    p_attempt_id UUID,
    p_reason TEXT,
    p_answers JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_exam RECORD;
    v_profile RECORD;
    v_q RECORD;
    v_chosen TEXT;
    v_correct_label TEXT;
    v_is_correct BOOLEAN;
    v_marks NUMERIC(6,2);
    v_total_marks NUMERIC(6,2) := 0;
    v_obtained_marks NUMERIC(6,2) := 0;
    v_pct NUMERIC(5,2) := 0;
    v_now TIMESTAMPTZ := timezone('utc', now());
    v_reason TEXT;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    v_reason := CASE WHEN p_reason IN ('normal', 'warning_limit', 'time_expired') THEN p_reason ELSE 'normal' END;

    SELECT * INTO v_attempt FROM public.examination_attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND OR v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Attempt not found or unauthorized.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_exam FROM public.examination_sets WHERE id = v_attempt.examination_id;
    SELECT * INTO v_profile FROM public.profiles WHERE id = v_student_id;

    -- Idempotent return if already submitted
    IF v_attempt.status IN ('submitted', 'evaluated') THEN
        RETURN jsonb_build_object(
            'attempt_id', v_attempt.id,
            'status', v_attempt.status,
            'submitted_at', v_attempt.submitted_at,
            'total_marks', v_attempt.total_marks,
            'obtained_marks', CASE WHEN v_exam.results_release_policy = 'immediately' THEN v_attempt.obtained_marks ELSE NULL END,
            'percentage', CASE WHEN v_exam.results_release_policy = 'immediately' THEN v_attempt.percentage ELSE NULL END,
            'is_duplicate', true
        );
    END IF;

    -- Persist final answers ONLY if within deadline (+5s network transit tolerance) or auto-submitted
    IF v_now <= (v_attempt.deadline_at + interval '5 seconds') OR v_reason IN ('time_expired', 'warning_limit') THEN
        PERFORM public.save_proctored_exam_answers(p_attempt_id, p_answers)
        WHERE v_now <= v_attempt.deadline_at;
    END IF;

    -- Server-side objective grading against question_options.is_correct
    FOR v_q IN
        SELECT id, marks FROM public.examination_questions
        WHERE examination_id = v_attempt.examination_id
        ORDER BY question_order
    LOOP
        v_total_marks := v_total_marks + v_q.marks;

        SELECT selected_option_label INTO v_chosen
        FROM public.student_answers
        WHERE attempt_id = p_attempt_id AND question_id = v_q.id;

        IF v_chosen IS NULL AND p_answers ? v_q.id::text AND v_now <= (v_attempt.deadline_at + interval '5 seconds') THEN
            v_chosen := p_answers->>v_q.id::text;
        END IF;

        SELECT option_label INTO v_correct_label
        FROM public.question_options
        WHERE question_id = v_q.id AND is_correct = true
        LIMIT 1;

        v_is_correct := (v_chosen IS NOT NULL AND v_chosen = v_correct_label);
        v_marks := CASE WHEN v_is_correct THEN v_q.marks ELSE 0 END;
        v_obtained_marks := v_obtained_marks + v_marks;

        INSERT INTO public.student_answers (
            attempt_id, question_id, selected_option_label, is_correct, marks_awarded
        ) VALUES (
            p_attempt_id, v_q.id, v_chosen, v_is_correct, v_marks
        )
        ON CONFLICT (attempt_id, question_id) DO UPDATE SET
            selected_option_label = EXCLUDED.selected_option_label,
            is_correct = EXCLUDED.is_correct,
            marks_awarded = EXCLUDED.marks_awarded;
    END LOOP;

    v_pct := CASE WHEN v_total_marks > 0 THEN round((v_obtained_marks / v_total_marks) * 100.0, 2) ELSE 0 END;

    UPDATE public.examination_attempts SET
        status = 'evaluated',
        submitted_at = v_now,
        evaluated_at = v_now,
        total_marks = v_total_marks,
        obtained_marks = v_obtained_marks,
        percentage = v_pct,
        submission_reason = v_reason
    WHERE id = p_attempt_id;

    IF v_reason IN ('warning_limit', 'time_expired') THEN
        INSERT INTO public.proctoring_alerts (
            attempt_id, examination_id, student_id, assigned_trainer_id,
            reason, warnings_count, max_warnings, message
        ) VALUES (
            p_attempt_id, v_attempt.examination_id, v_student_id,
            COALESCE(v_profile.assigned_trainer_id, v_exam.trainer_id),
            v_reason, v_attempt.warnings_count, v_attempt.max_warnings,
            format('Assessment Automatically Submitted - Student: %s. Assessment: %s. Reason: %s.',
                   v_profile.display_name, v_exam.title, v_reason)
        );
    END IF;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_student_id, 'student', 'FINALIZE_PROCTORED_EXAM', 'examination_attempts', p_attempt_id,
        jsonb_build_object('reason', v_reason, 'warnings_count', v_attempt.warnings_count)
    );

    RETURN jsonb_build_object(
        'attempt_id', p_attempt_id,
        'status', 'evaluated',
        'submitted_at', v_now,
        'total_marks', v_total_marks,
        'obtained_marks', CASE WHEN v_exam.results_release_policy = 'immediately' THEN v_obtained_marks ELSE NULL END,
        'percentage', CASE WHEN v_exam.results_release_policy = 'immediately' THEN v_pct ELSE NULL END,
        'is_duplicate', false
    );
END;
$$;

-- 11F. Log monitoring_event via RPC (validates active ownership & monotonic sequence)
CREATE OR REPLACE FUNCTION public.log_monitoring_event(
    p_attempt_id UUID,
    p_sequence_number INT,
    p_event_type public.monitoring_event_type,
    p_client_timestamp TIMESTAMPTZ,
    p_duration_seconds NUMERIC DEFAULT 0,
    p_confidence NUMERIC DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_attempt RECORD;
    v_id UUID := gen_random_uuid();
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id;
    IF NOT FOUND OR v_attempt.student_id <> v_uid OR v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Forbidden: Active attempt ownership required.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.monitoring_events (
        id, attempt_id, sequence_number, event_type, client_timestamp,
        received_at, duration_seconds, confidence, metadata_json
    ) VALUES (
        v_id, p_attempt_id, p_sequence_number, p_event_type, p_client_timestamp,
        timezone('utc', now()), GREATEST(0, p_duration_seconds), p_confidence, COALESCE(p_metadata, '{}'::jsonb)
    );

    RETURN v_id;
END;
$$;

-- 11G. Reviewer determination RPC
CREATE OR REPLACE FUNCTION public.submit_monitoring_review(
    p_attempt_id UUID,
    p_decision public.review_decision,
    p_narrative_reason TEXT,
    p_policy_version TEXT DEFAULT '1.0'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_reviewer_id UUID;
BEGIN
    v_reviewer_id := auth.uid();
    IF v_reviewer_id IS NULL OR NOT public.is_reviewer() THEN
        RAISE EXCEPTION 'Forbidden: Only authorized Reviewers or Admins may record review decisions.' USING ERRCODE = '42501';
    END IF;

    IF char_length(trim(COALESCE(p_narrative_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'Mandatory written narrative must be at least 10 characters.' USING ERRCODE = '22000';
    END IF;

    INSERT INTO public.monitoring_reviews (
        attempt_id, reviewer_id, decision, narrative_reason, policy_version
    ) VALUES (
        p_attempt_id, v_reviewer_id, p_decision, trim(p_narrative_reason), COALESCE(p_policy_version, '1.0')
    );

    UPDATE public.attempts
    SET review_status = p_decision::text::public.review_status
    WHERE id = p_attempt_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_reviewer_id, public.current_user_role()::text, 'SUBMIT_MONITORING_DETERMINATION', 'attempts', p_attempt_id,
        jsonb_build_object('decision', p_decision, 'reason', trim(p_narrative_reason))
    );

    RETURN jsonb_build_object('status', 'recorded', 'attempt_id', p_attempt_id, 'decision', p_decision);
END;
$$;

-- 11H. Admin Account Provisioning, Role Assignment, Lock/Unlock & Trainer Assignment RPCs
CREATE OR REPLACE FUNCTION public.admin_assign_user_role(
    p_target_user_id UUID,
    p_new_role public.user_role
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_old_role public.user_role;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may assign user roles.' USING ERRCODE = '42501';
    END IF;

    SELECT role INTO v_old_role FROM public.profiles WHERE id = p_target_user_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found.' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.profiles SET role = p_new_role WHERE id = p_target_user_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, before_payload, after_payload)
    VALUES (
        v_admin_id, 'admin', 'ASSIGN_USER_ROLE', 'profiles', p_target_user_id,
        jsonb_build_object('role', v_old_role),
        jsonb_build_object('role', p_new_role)
    );

    RETURN jsonb_build_object('user_id', p_target_user_id, 'role', p_new_role);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_lock_unlock_user(
    p_target_user_id UUID,
    p_is_active BOOLEAN,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_target RECORD;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators can lock or unlock user accounts.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User account not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_target.role = 'admin' AND NOT p_is_active THEN
        RAISE EXCEPTION 'Safety guard: Platform Administrator accounts cannot be self-locked.' USING ERRCODE = '22000';
    END IF;

    UPDATE public.profiles SET
        is_active = p_is_active,
        locked_at = CASE WHEN NOT p_is_active THEN timezone('utc', now()) ELSE NULL END,
        locked_reason = CASE WHEN NOT p_is_active THEN COALESCE(NULLIF(trim(p_reason), ''), 'Locked by Platform Administrator') ELSE NULL END
    WHERE id = p_target_user_id;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin', CASE WHEN p_is_active THEN 'UNLOCK_ACCOUNT' ELSE 'LOCK_ACCOUNT' END,
        'profiles', p_target_user_id, jsonb_build_object('is_active', p_is_active, 'reason', p_reason)
    );

    RETURN jsonb_build_object('user_id', p_target_user_id, 'is_active', p_is_active);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_trainer(
    p_student_id UUID,
    p_trainer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_trainer RECORD;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may assign trainers to students.' USING ERRCODE = '42501';
    END IF;

    IF p_trainer_id IS NULL THEN
        UPDATE public.profiles SET assigned_trainer_id = NULL, assigned_trainer_name = NULL
        WHERE id = p_student_id AND role = 'student';
        RETURN jsonb_build_object('student_id', p_student_id, 'assigned_trainer_id', NULL);
    END IF;

    SELECT * INTO v_trainer FROM public.profiles
    WHERE id = p_trainer_id AND role IN ('trainer', 'reviewer') AND is_active = true;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected Trainer/Evaluator account not found.' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.profiles SET
        assigned_trainer_id = v_trainer.id,
        assigned_trainer_name = v_trainer.display_name
    WHERE id = p_student_id AND role = 'student';

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin', 'ASSIGN_TRAINER', 'profiles', p_student_id,
        jsonb_build_object('trainer_id', v_trainer.id, 'trainer_name', v_trainer.display_name)
    );

    RETURN jsonb_build_object('student_id', p_student_id, 'assigned_trainer_id', v_trainer.id, 'assigned_trainer_name', v_trainer.display_name);
END;
$$;

-- Restrict EXECUTE permissions on all RPCs
REVOKE ALL ON FUNCTION public.start_attempt(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_response(UUID, UUID, INT, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_attempt(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_grade(UUID, UUID, NUMERIC, JSONB, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.release_results(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_sanitized_exam_questions(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_proctored_exam_attempt(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_proctored_exam_answers(UUID, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_proctoring_violation_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finalize_proctored_exam_attempt(UUID, TEXT, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.log_monitoring_event(UUID, INT, public.monitoring_event_type, TIMESTAMPTZ, NUMERIC, NUMERIC, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_monitoring_review(UUID, public.review_decision, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_assign_user_role(UUID, public.user_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_lock_unlock_user(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_assign_trainer(UUID, UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.start_attempt(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_response(UUID, UUID, INT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_attempt(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_grade(UUID, UUID, NUMERIC, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_results(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_sanitized_exam_questions(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_proctored_exam_attempt(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_proctored_exam_answers(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_proctoring_violation_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_proctored_exam_attempt(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_monitoring_event(UUID, INT, public.monitoring_event_type, TIMESTAMPTZ, NUMERIC, NUMERIC, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_monitoring_review(UUID, public.review_decision, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_role(UUID, public.user_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_lock_unlock_user(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_trainer(UUID, UUID) TO authenticated;

-- Enforce that newly created application profiles always map to a Supabase Auth identity.
-- NOT VALID preserves legacy seed rows while PostgreSQL checks all new or changed IDs.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_auth_user_fk'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_auth_user_fk
            FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
    END IF;
END;
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

-- Ensure authenticated users have schema usage and table/sequence privileges
-- (Row-Level Security policies enforce per-role & per-row access control)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Re-assert strict table-level restrictions
REVOKE ALL ON public.protected_answer_keys FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 12. Reviewer assignment boundaries for both assessment models
-- ------------------------------------------------------------------------------
ALTER TABLE public.attempts
    ADD COLUMN IF NOT EXISTS assigned_reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.examination_attempts
    ADD COLUMN IF NOT EXISTS assigned_reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_attempts_reviewer_assignment
    ON public.attempts(assigned_reviewer_id) WHERE assigned_reviewer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_attempts_reviewer_assignment
    ON public.examination_attempts(assigned_reviewer_id) WHERE assigned_reviewer_id IS NOT NULL;

DROP POLICY IF EXISTS "attempts_scoped_read" ON public.attempts;
CREATE POLICY "attempts_scoped_read" ON public.attempts
    FOR SELECT TO authenticated
    USING (
        student_id = auth.uid()
        OR public.is_admin()
        OR public.is_trainer_for_attempt(id)
        OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid()
            AND review_status <> 'not_flagged')
    );

DROP POLICY IF EXISTS "monitoring_events_staff_read" ON public.monitoring_events;
CREATE POLICY "monitoring_events_staff_read" ON public.monitoring_events
    FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR (public.is_reviewer() AND EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = monitoring_events.attempt_id
              AND a.assigned_reviewer_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "monitoring_reviews_read" ON public.monitoring_reviews;
CREATE POLICY "monitoring_reviews_read" ON public.monitoring_reviews
    FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR (public.is_reviewer() AND reviewer_id = auth.uid() AND EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = monitoring_reviews.attempt_id
              AND a.assigned_reviewer_id = auth.uid()
        ))
    );
DROP POLICY IF EXISTS "monitoring_reviews_reviewer_write" ON public.monitoring_reviews;
CREATE POLICY "monitoring_reviews_reviewer_write" ON public.monitoring_reviews
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_reviewer()
        AND reviewer_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = monitoring_reviews.attempt_id
              AND a.assigned_reviewer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "appeals_scoped_read" ON public.appeals;
CREATE POLICY "appeals_scoped_read" ON public.appeals
    FOR SELECT TO authenticated
    USING (
        student_id = auth.uid() OR public.is_admin()
        OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid())
    );
DROP POLICY IF EXISTS "appeals_staff_update" ON public.appeals;
CREATE POLICY "appeals_staff_update" ON public.appeals
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid()))
    WITH CHECK (public.is_admin() OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid()));

DROP POLICY IF EXISTS "appeal_decisions_read" ON public.appeal_decisions;
DROP POLICY IF EXISTS "appeal_decisions_staff_manage" ON public.appeal_decisions;
CREATE POLICY "appeal_decisions_scoped_read" ON public.appeal_decisions
    FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.appeals ap
            WHERE ap.id = appeal_decisions.appeal_id
              AND (ap.student_id = auth.uid()
                   OR (public.is_reviewer() AND ap.assigned_reviewer_id = auth.uid()))
        )
    );
CREATE POLICY "appeal_decisions_admin_manage" ON public.appeal_decisions
    FOR ALL TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "appeal_decisions_assigned_reviewer_insert" ON public.appeal_decisions
    FOR INSERT TO authenticated
    WITH CHECK (
        decided_by = auth.uid() AND public.is_reviewer()
        AND EXISTS (
            SELECT 1 FROM public.appeals ap
            WHERE ap.id = appeal_decisions.appeal_id AND ap.assigned_reviewer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "profiles_read_scoped" ON public.profiles;
CREATE POLICY "profiles_read_scoped" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        id = auth.uid()
        OR public.is_admin()
        OR public.is_assigned_trainer_for_student(id)
        OR EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.student_id = profiles.id
              AND a.assigned_reviewer_id = auth.uid()
              AND public.is_reviewer()
        )
        OR EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.student_id = profiles.id
              AND ea.assigned_reviewer_id = auth.uid()
              AND public.is_reviewer()
        )
    );

DROP POLICY IF EXISTS "exam_attempts_scoped_read" ON public.examination_attempts;
CREATE POLICY "exam_attempts_scoped_read" ON public.examination_attempts
    FOR SELECT TO authenticated
    USING (
        (student_id = auth.uid() AND (status = 'in_progress' OR public.can_student_view_examination_result(id)))
        OR public.is_admin()
        OR (public.is_trainer() AND (
            public.is_assigned_trainer_for_student(student_id)
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = examination_attempts.examination_id AND es.trainer_id = auth.uid())
        ))
        OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid() AND status IN ('submitted', 'evaluated', 'expired'))
    );

DROP POLICY IF EXISTS "proctoring_violations_reviewer_read" ON public.proctoring_violations;
CREATE POLICY "proctoring_violations_reviewer_read" ON public.proctoring_violations
    FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR (public.is_reviewer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = proctoring_violations.attempt_id
              AND ea.assigned_reviewer_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "proctoring_alerts_admin_trainer" ON public.proctoring_alerts;
CREATE POLICY "proctoring_alerts_admin_trainer" ON public.proctoring_alerts
    FOR ALL TO authenticated
    USING (
        public.is_admin()
        OR (public.is_reviewer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = proctoring_alerts.attempt_id AND ea.assigned_reviewer_id = auth.uid()
        ))
        OR (public.is_trainer() AND (
            assigned_trainer_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = proctoring_alerts.examination_id AND es.trainer_id = auth.uid())
        ))
    )
    WITH CHECK (
        public.is_admin()
        OR (public.is_reviewer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = proctoring_alerts.attempt_id AND ea.assigned_reviewer_id = auth.uid()
        ))
        OR (public.is_trainer() AND (
            assigned_trainer_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.examination_sets es WHERE es.id = proctoring_alerts.examination_id AND es.trainer_id = auth.uid())
        ))
    );

CREATE TABLE IF NOT EXISTS public.proctoring_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    decision public.review_decision NOT NULL,
    narrative_reason TEXT NOT NULL CHECK (char_length(trim(narrative_reason)) >= 10),
    policy_version TEXT NOT NULL DEFAULT '1.0',
    decided_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (attempt_id, reviewer_id)
);
ALTER TABLE public.proctoring_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proctoring_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.proctoring_reviews TO authenticated;
CREATE POLICY "proctoring_reviews_assigned_read" ON public.proctoring_reviews
    FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR (reviewer_id = auth.uid() AND public.is_reviewer() AND EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = proctoring_reviews.attempt_id AND ea.assigned_reviewer_id = auth.uid()
        ))
    );

CREATE OR REPLACE FUNCTION public.submit_proctoring_review(
    p_attempt_id UUID,
    p_decision public.review_decision,
    p_narrative_reason TEXT,
    p_policy_version TEXT DEFAULT '1.0'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_reviewer_id UUID := auth.uid();
BEGIN
    IF v_reviewer_id IS NULL OR NOT public.is_reviewer() THEN
        RAISE EXCEPTION 'Forbidden: reviewer role required.' USING ERRCODE = '42501';
    END IF;
    IF char_length(trim(COALESCE(p_narrative_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'A written review reason of at least 10 characters is required.' USING ERRCODE = '22000';
    END IF;
    PERFORM 1 FROM public.examination_attempts ea
    WHERE ea.id = p_attempt_id AND ea.assigned_reviewer_id = v_reviewer_id
      AND ea.status IN ('submitted', 'evaluated', 'expired')
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt is not assigned to this reviewer or is not reviewable.' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.proctoring_reviews(attempt_id, reviewer_id, decision, narrative_reason, policy_version)
    VALUES (p_attempt_id, v_reviewer_id, p_decision, trim(p_narrative_reason), COALESCE(p_policy_version, '1.0'));
    INSERT INTO public.audit_logs(actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (v_reviewer_id, 'reviewer', 'SUBMIT_PROCTORING_REVIEW', 'examination_attempts', p_attempt_id,
            jsonb_build_object('decision', p_decision, 'reason', trim(p_narrative_reason)));
    RETURN jsonb_build_object('status', 'recorded', 'attempt_id', p_attempt_id, 'decision', p_decision);
END;
$$;
REVOKE ALL ON FUNCTION public.submit_proctoring_review(UUID, public.review_decision, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_proctoring_review(UUID, public.review_decision, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_attempt_reviewer(
    p_attempt_id UUID,
    p_reviewer_id UUID,
    p_examination_attempt BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_updated INTEGER;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: administrator role required.' USING ERRCODE = '42501';
    END IF;
    IF p_reviewer_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.id = p_reviewer_id AND p.role = 'reviewer' AND p.is_active
    ) THEN
        RAISE EXCEPTION 'Active reviewer account not found.' USING ERRCODE = 'P0002';
    END IF;
    IF p_examination_attempt THEN
        UPDATE public.examination_attempts SET assigned_reviewer_id = p_reviewer_id WHERE id = p_attempt_id;
    ELSE
        UPDATE public.attempts SET assigned_reviewer_id = p_reviewer_id WHERE id = p_attempt_id;
    END IF;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.audit_logs(actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (v_admin_id, 'admin', 'ASSIGN_ATTEMPT_REVIEWER',
            CASE WHEN p_examination_attempt THEN 'examination_attempts' ELSE 'attempts' END,
            p_attempt_id, jsonb_build_object('reviewer_id', p_reviewer_id));
    RETURN jsonb_build_object('attempt_id', p_attempt_id, 'reviewer_id', p_reviewer_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_assign_attempt_reviewer(UUID, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_attempt_reviewer(UUID, UUID, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_monitoring_review(
    p_attempt_id UUID,
    p_decision public.review_decision,
    p_narrative_reason TEXT,
    p_policy_version TEXT DEFAULT '1.0'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_reviewer_id UUID := auth.uid();
BEGIN
    IF v_reviewer_id IS NULL OR NOT public.is_reviewer() THEN
        RAISE EXCEPTION 'Forbidden: reviewer role required.' USING ERRCODE = '42501';
    END IF;
    IF char_length(trim(COALESCE(p_narrative_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'A written review reason of at least 10 characters is required.' USING ERRCODE = '22000';
    END IF;
    PERFORM 1 FROM public.attempts a
    WHERE a.id = p_attempt_id AND a.assigned_reviewer_id = v_reviewer_id
      AND a.review_status <> 'not_flagged'
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt is not assigned to this reviewer or is not reviewable.' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.monitoring_reviews(attempt_id, reviewer_id, decision, narrative_reason, policy_version)
    VALUES (p_attempt_id, v_reviewer_id, p_decision, trim(p_narrative_reason), COALESCE(p_policy_version, '1.0'));
    UPDATE public.attempts SET review_status = p_decision::text::public.review_status WHERE id = p_attempt_id;
    INSERT INTO public.audit_logs(actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (v_reviewer_id, 'reviewer', 'SUBMIT_MONITORING_DETERMINATION', 'attempts', p_attempt_id,
            jsonb_build_object('decision', p_decision, 'reason', trim(p_narrative_reason)));
    RETURN jsonb_build_object('status', 'recorded', 'attempt_id', p_attempt_id, 'decision', p_decision);
END;
$$;
REVOKE ALL ON FUNCTION public.submit_monitoring_review(UUID, public.review_decision, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_monitoring_review(UUID, public.review_decision, TEXT, TEXT) TO authenticated;
