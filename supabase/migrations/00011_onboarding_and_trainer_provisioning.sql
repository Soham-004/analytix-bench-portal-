-- ==============================================================================
-- Migration: 00011_onboarding_and_trainer_provisioning.sql
-- Project: Student Assessment Portal (Analytix Bench / DataSpace Academy)
-- Description:
--   1. Extend profiles with unique phone, approval_status, batch_name,
--      cohort_id, must_change_password, email_verified, phone_verified
--   2. Update handle_new_auth_user() so self-registered students start as
--      'pending' until Admin assigns batch/cohort & approves
--   3. Harden guard_profile_privilege_columns() for new privilege columns
--   4. Add RPCs:
--      - check_registration_availability(email, phone)
--      - complete_own_phone_verification(phone)
--      - mark_trainer_password_changed()
--      - admin_approve_student(student_id, batch_name, cohort_id, cohort_name)
--      - admin_reject_student(student_id, reason)
-- ==============================================================================

-- 1. Extend profiles table
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    ADD COLUMN IF NOT EXISTS batch_name TEXT,
    ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT false;

-- Enforce unique normalized phone number (allows NULL for legacy/admin-created accounts)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_unique
    ON public.profiles (phone)
    WHERE phone IS NOT NULL AND phone <> '';

CREATE INDEX IF NOT EXISTS idx_profiles_approval_status
    ON public.profiles (approval_status);

-- 2. Update Auth <-> Profiles auto-provisioning trigger
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_display_name TEXT;
    v_phone TEXT;
    v_is_admin_provisioned BOOLEAN;
BEGIN
    v_display_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
        split_part(COALESCE(NEW.email, 'learner@domain.local'), '@', 1)
    );
    IF char_length(v_display_name) < 2 THEN
        v_display_name := 'Student Learner';
    END IF;

    v_phone := NULLIF(trim(COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', '')), '');
    v_is_admin_provisioned := COALESCE((NEW.raw_user_meta_data->>'provisioned_by_admin')::boolean, false);

    -- SECURITY INVARIANT: Self-registered accounts ALWAYS start as 'student' and 'pending'.
    INSERT INTO public.profiles (
        id,
        display_name,
        email,
        phone,
        role,
        is_active,
        approval_status,
        must_change_password,
        email_verified,
        phone_verified
    )
    VALUES (
        NEW.id,
        v_display_name,
        lower(NEW.email),
        v_phone,
        'student',
        true,
        CASE WHEN v_is_admin_provisioned THEN 'approved' ELSE 'pending' END,
        v_is_admin_provisioned,
        (NEW.email_confirmed_at IS NOT NULL),
        (NEW.phone_confirmed_at IS NOT NULL)
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- 3. Update privilege column guard to protect new onboarding/trainer columns
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
    -- Allow Supabase SQL Editor / migrations / Edge Functions (service_role)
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

-- 4. Update ensure_own_profile() to include pending status for self-registered users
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
    v_phone TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT id, email, phone, email_confirmed_at, phone_confirmed_at, raw_user_meta_data
    INTO v_user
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

    v_phone := NULLIF(trim(COALESCE(v_user.phone, v_user.raw_user_meta_data->>'phone', '')), '');

    INSERT INTO public.profiles (
        id, display_name, email, phone, role, is_active, approval_status, email_verified, phone_verified
    )
    VALUES (
        v_user.id,
        v_display_name,
        lower(v_user.email),
        v_phone,
        'student',
        true,
        'pending',
        (v_user.email_confirmed_at IS NOT NULL),
        (v_user.phone_confirmed_at IS NOT NULL)
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN jsonb_build_object('status', 'ok', 'user_id', v_uid);
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_own_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_own_profile() TO authenticated;

-- 5. Pre-signup uniqueness check for Email & Phone (prevents duplicate phone/email reuse)
CREATE OR REPLACE FUNCTION public.check_registration_availability(
    p_email TEXT,
    p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_email TEXT := lower(trim(COALESCE(p_email, '')));
    v_phone TEXT := trim(COALESCE(p_phone, ''));
    v_email_taken BOOLEAN := false;
    v_phone_taken BOOLEAN := false;
BEGIN
    IF v_email <> '' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.profiles WHERE lower(email) = v_email
            UNION ALL
            SELECT 1 FROM auth.users WHERE lower(email) = v_email
        ) INTO v_email_taken;
    END IF;

    IF v_phone <> '' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.profiles WHERE phone = v_phone
            UNION ALL
            SELECT 1 FROM auth.users WHERE phone = v_phone
        ) INTO v_phone_taken;
    END IF;

    RETURN jsonb_build_object(
        'email_available', NOT v_email_taken,
        'phone_available', NOT v_phone_taken
    );
END;
$$;
REVOKE ALL ON FUNCTION public.check_registration_availability(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_registration_availability(TEXT, TEXT) TO anon, authenticated;

-- 6. Record verified phone & email flags on own profile after OTP verification
CREATE OR REPLACE FUNCTION public.complete_own_phone_verification(
    p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_phone TEXT := trim(COALESCE(p_phone, ''));
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    IF v_phone = '' THEN
        RAISE EXCEPTION 'Phone number is required.' USING ERRCODE = '22000';
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE phone = v_phone AND id <> v_uid) THEN
        RAISE EXCEPTION 'This mobile number is already registered with another account.' USING ERRCODE = '23505';
    END IF;

    UPDATE public.profiles SET
        phone = v_phone,
        phone_verified = true,
        email_verified = true
    WHERE id = v_uid;

    RETURN jsonb_build_object('status', 'verified', 'phone', v_phone);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_own_phone_verification(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_own_phone_verification(TEXT) TO authenticated;

-- 7. Trainer first-login password change completion RPC
CREATE OR REPLACE FUNCTION public.mark_trainer_password_changed()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    UPDATE public.profiles
    SET must_change_password = false,
        email_verified = true
    WHERE id = v_uid;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (v_uid, COALESCE(public.current_user_role()::text, 'trainer'), 'FIRST_LOGIN_PASSWORD_CHANGED', 'profiles', v_uid, jsonb_build_object('must_change_password', false));

    RETURN jsonb_build_object('status', 'updated', 'must_change_password', false);
END;
$$;
REVOKE ALL ON FUNCTION public.mark_trainer_password_changed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_trainer_password_changed() TO authenticated;

-- 8. Admin Student Approval + Batch & Cohort Assignment RPC
CREATE OR REPLACE FUNCTION public.admin_approve_student(
    p_student_id UUID,
    p_batch_name TEXT,
    p_cohort_id UUID DEFAULT NULL,
    p_cohort_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_batch TEXT := trim(COALESCE(p_batch_name, ''));
    v_cohort_id UUID := p_cohort_id;
    v_cohort_name TEXT := trim(COALESCE(p_cohort_name, ''));
    v_student RECORD;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may approve students.' USING ERRCODE = '42501';
    END IF;

    IF char_length(v_batch) < 2 THEN
        RAISE EXCEPTION 'Batch name must be at least 2 characters.' USING ERRCODE = '22000';
    END IF;

    SELECT * INTO v_student FROM public.profiles WHERE id = p_student_id AND role = 'student';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student profile not found.' USING ERRCODE = 'P0002';
    END IF;

    -- Create or resolve cohort if a cohort name was provided without an ID
    IF v_cohort_id IS NULL THEN
        IF char_length(v_cohort_name) < 3 THEN
            v_cohort_name := v_batch;
        END IF;
        SELECT id INTO v_cohort_id FROM public.cohorts WHERE lower(name) = lower(v_cohort_name) LIMIT 1;
        IF v_cohort_id IS NULL THEN
            INSERT INTO public.cohorts (name, description, is_active, created_by)
            VALUES (v_cohort_name, 'Cohort assigned during student approval', true, v_admin_id)
            RETURNING id INTO v_cohort_id;
        END IF;
    END IF;

    UPDATE public.profiles SET
        approval_status = 'approved',
        is_active = true,
        batch_name = v_batch,
        cohort_id = v_cohort_id
    WHERE id = p_student_id;

    INSERT INTO public.cohort_memberships (cohort_id, user_id)
    VALUES (v_cohort_id, p_student_id)
    ON CONFLICT (cohort_id, user_id) DO NOTHING;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id, 'admin', 'APPROVE_STUDENT', 'profiles', p_student_id,
        jsonb_build_object('batch_name', v_batch, 'cohort_id', v_cohort_id, 'approval_status', 'approved')
    );

    RETURN jsonb_build_object(
        'student_id', p_student_id,
        'approval_status', 'approved',
        'batch_name', v_batch,
        'cohort_id', v_cohort_id
    );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_approve_student(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_student(UUID, TEXT, UUID, TEXT) TO authenticated;

-- 9. Admin Student Rejection RPC
CREATE OR REPLACE FUNCTION public.admin_reject_student(
    p_student_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only Administrators may reject student registrations.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.profiles SET
        approval_status = 'rejected',
        is_active = false,
        locked_at = timezone('utc', now()),
        locked_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Registration declined by Administrator')
    WHERE id = p_student_id AND role = 'student';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student profile not found.' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (v_admin_id, 'admin', 'REJECT_STUDENT', 'profiles', p_student_id, jsonb_build_object('reason', p_reason));

    RETURN jsonb_build_object('student_id', p_student_id, 'approval_status', 'rejected');
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_student(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_student(UUID, TEXT) TO authenticated;

-- 10. Ensure table grants include any newly added objects
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
