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

REVOKE ALL ON FUNCTION public.record_proctoring_violation_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_proctoring_violation_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated;
