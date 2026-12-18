-- ==============================================================================
-- Migration: 00013_trainer_cohort_batch_scoping.sql
-- Project: Student Assessment Portal (Analytix Bench / DataSpace Academy)
-- Description:
--   1. Fix guard_profile_privilege_columns() so SECURITY DEFINER RPCs
--      (e.g. mark_trainer_password_changed) can update privilege flags when
--      called by an authenticated user.
--   2. Extend service_provision_trainer_profile() to assign cohort_id & batch_name
--      during Trainer creation by Admin.
--   3. Update is_assigned_trainer_for_student() so Trainers can view students in
--      their assigned Cohort / Batch (and never students from other cohorts).
-- ==============================================================================

-- 1. Fix privilege column guard: SECURITY DEFINER functions run as `postgres`
--    even when `auth.uid()` is populated for the calling user.
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
    IF current_user IN ('postgres', 'supabase_admin', 'service_role')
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
           OR NEW.locked_reason IS DISTINCT FROM OLD.locked_reason
           OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
           OR NEW.batch_name IS DISTINCT FROM OLD.batch_name
           OR NEW.cohort_id IS DISTINCT FROM OLD.cohort_id
           OR NEW.must_change_password IS DISTINCT FROM OLD.must_change_password THEN
            RAISE EXCEPTION 'Forbidden: Only Administrators may modify account roles, active status, approvals, or batch/cohort assignments.'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- 2. Extend service_provision_trainer_profile with Cohort & Batch assignment
CREATE OR REPLACE FUNCTION public.service_provision_trainer_profile(
    p_user_id UUID,
    p_display_name TEXT,
    p_email TEXT,
    p_batch_name TEXT DEFAULT NULL,
    p_cohort_id UUID DEFAULT NULL,
    p_cohort_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_batch TEXT := NULLIF(trim(COALESCE(p_batch_name, '')), '');
    v_cohort_id UUID := p_cohort_id;
    v_cohort_name TEXT := NULLIF(trim(COALESCE(p_cohort_name, '')), '');
BEGIN
    IF auth.role() <> 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
        RAISE EXCEPTION 'Forbidden: service_role required.' USING ERRCODE = '42501';
    END IF;

    IF v_cohort_id IS NULL AND v_cohort_name IS NOT NULL AND char_length(v_cohort_name) >= 3 THEN
        SELECT id INTO v_cohort_id FROM public.cohorts WHERE lower(name) = lower(v_cohort_name) LIMIT 1;
        IF v_cohort_id IS NULL THEN
            INSERT INTO public.cohorts (name, description, is_active)
            VALUES (v_cohort_name, 'Cohort created during trainer provisioning', true)
            RETURNING id INTO v_cohort_id;
        END IF;
    END IF;

    INSERT INTO public.profiles (
        id, display_name, email, role, is_active, approval_status,
        must_change_password, email_verified, batch_name, cohort_id
    )
    VALUES (
        p_user_id, trim(p_display_name), lower(trim(p_email)), 'trainer', true, 'approved',
        true, true, v_batch, v_cohort_id
    )
    ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        email = EXCLUDED.email,
        role = 'trainer',
        is_active = true,
        approval_status = 'approved',
        must_change_password = true,
        email_verified = true,
        batch_name = COALESCE(EXCLUDED.batch_name, public.profiles.batch_name),
        cohort_id = COALESCE(EXCLUDED.cohort_id, public.profiles.cohort_id);

    IF v_cohort_id IS NOT NULL THEN
        INSERT INTO public.cohort_memberships (cohort_id, user_id)
        VALUES (v_cohort_id, p_user_id)
        ON CONFLICT (cohort_id, user_id) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'id', p_user_id,
        'role', 'trainer',
        'must_change_password', true,
        'batch_name', v_batch,
        'cohort_id', v_cohort_id
    );
END;
$$;
REVOKE ALL ON FUNCTION public.service_provision_trainer_profile(UUID, TEXT, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_provision_trainer_profile(UUID, TEXT, TEXT, TEXT, UUID, TEXT) TO service_role;

-- 3. Scope Trainer student visibility strictly to their assigned Cohort / Batch / direct assignment
CREATE OR REPLACE FUNCTION public.is_assigned_trainer_for_student(p_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT public.is_admin() OR EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.profiles t ON t.id = auth.uid()
        WHERE p.id = p_student_id
          AND p.role = 'student'
          AND t.role = 'trainer'
          AND t.is_active = true
          AND (
              p.assigned_trainer_id = t.id
              OR (t.cohort_id IS NOT NULL AND p.cohort_id = t.cohort_id)
              OR (t.batch_name IS NOT NULL AND p.batch_name IS NOT NULL AND lower(p.batch_name) = lower(t.batch_name))
          )
    );
$$;
REVOKE ALL ON FUNCTION public.is_assigned_trainer_for_student(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assigned_trainer_for_student(UUID) TO authenticated;
