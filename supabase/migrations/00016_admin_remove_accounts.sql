CREATE OR REPLACE FUNCTION public.admin_remove_user_account(p_target_user_id UUID)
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
        RAISE EXCEPTION 'Unauthorized: Only active Administrators may remove accounts.'
            USING ERRCODE = '42501';
    END IF;

    IF p_target_user_id IS NULL OR p_target_user_id = v_admin_id THEN
        RAISE EXCEPTION 'Invalid target account.'
            USING ERRCODE = '22000';
    END IF;

    SELECT id, display_name, email, role
    INTO v_target
    FROM public.profiles
    WHERE id = p_target_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Account not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_target.role NOT IN ('trainer', 'student') THEN
        RAISE EXCEPTION 'Only Trainer and Student accounts can be removed.'
            USING ERRCODE = '22000';
    END IF;

    INSERT INTO public.audit_logs (
        actor_id, actor_role, action, target_type, target_id, before_payload
    )
    VALUES (
        v_admin_id,
        'admin',
        'REMOVE_USER_ACCOUNT',
        'profiles',
        p_target_user_id,
        jsonb_build_object(
            'display_name', v_target.display_name,
            'email', v_target.email,
            'role', v_target.role
        )
    );

    DELETE FROM public.accommodations WHERE granted_by = p_target_user_id;
    DELETE FROM public.monitoring_reviews WHERE reviewer_id = p_target_user_id;
    DELETE FROM public.proctoring_reviews WHERE reviewer_id = p_target_user_id;
    DELETE FROM public.result_releases WHERE released_by = p_target_user_id;
    DELETE FROM public.appeal_decisions WHERE decided_by = p_target_user_id;
    DELETE FROM public.appeals WHERE student_id = p_target_user_id;
    DELETE FROM public.attempts WHERE student_id = p_target_user_id;

    DELETE FROM auth.users WHERE id = p_target_user_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Auth account not found; removal was cancelled.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN jsonb_build_object(
        'removed', true,
        'user_id', p_target_user_id,
        'role', v_target.role
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_user_account(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_user_account(UUID) TO authenticated;
