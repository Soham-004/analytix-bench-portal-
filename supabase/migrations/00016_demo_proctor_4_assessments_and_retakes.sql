-- ==============================================================================
-- Migration: 00016_demo_proctor_4_assessments_and_retakes.sql
-- Purpose:
--   1. Create an isolated sandbox course + 4 published proctored assessments
--      visible ONLY to the demo proctor student (demo.proctor.student@dataspace.academy)
--      to test camera phone/device detection and head-movement proctoring.
--   2. Allow ONLY the demo proctor student to retake assessments unlimited times
--      by resetting their finalized attempt in start_proctored_exam_attempt().
-- ==============================================================================

DO $$
DECLARE
    v_demo_student_id CONSTANT UUID := '45454545-4545-4545-4545-454545454545';
    v_demo_course_id  CONSTANT UUID := 'd0000000-0000-0000-0000-000000000001';
    v_trainer_id      UUID;

    v_exam_ids CONSTANT UUID[] := ARRAY[
        'e0000000-0000-0000-0000-000000000001'::uuid,
        'e0000000-0000-0000-0000-000000000002'::uuid,
        'e0000000-0000-0000-0000-000000000003'::uuid,
        'e0000000-0000-0000-0000-000000000004'::uuid
    ];
    v_titles CONSTANT TEXT[] := ARRAY[
        'Phone & Device Detection Test #1 (High Sensitivity)',
        'Phone & Device Detection Test #2 (Medium Sensitivity)',
        'Phone & Device Detection Test #3 (Multi-Device & Head Pose)',
        'Phone & Device Detection Test #4 (Relaxed Head / Device Focus)'
    ];
    v_instructions CONSTANT TEXT[] := ARRAY[
        'Demo Assessment 1: Hold a phone in front of the webcam (chest, lap, or hand) to verify high-sensitivity phone_detected triggers.',
        'Demo Assessment 2: Test standard medium-sensitivity phone and unauthorized device detection during a normal exam.',
        'Demo Assessment 3: Test combined laptop/tablet/remote unauthorized_device detection alongside head-movement warnings.',
        'Demo Assessment 4: Low head-movement sensitivity with active phone/device detection so you can focus on testing device angles and lighting.'
    ];
    v_configs CONSTANT JSONB[] := ARRAY[
        '{"cameraMonitoringEnabled":true,"deviceDetectionEnabled":true,"fullscreenMonitoringEnabled":true,"maxWarnings":3,"headMovementSensitivity":"high","yawThresholdDeg":16,"pitchThresholdDeg":14,"persistenceMs":1300,"cooldownMs":7000,"autoSubmitOnWarningLimit":true}'::jsonb,
        '{"cameraMonitoringEnabled":true,"deviceDetectionEnabled":true,"fullscreenMonitoringEnabled":true,"maxWarnings":3,"headMovementSensitivity":"medium","yawThresholdDeg":22,"pitchThresholdDeg":18,"persistenceMs":1800,"cooldownMs":7000,"autoSubmitOnWarningLimit":true}'::jsonb,
        '{"cameraMonitoringEnabled":true,"deviceDetectionEnabled":true,"fullscreenMonitoringEnabled":true,"maxWarnings":3,"headMovementSensitivity":"high","yawThresholdDeg":18,"pitchThresholdDeg":15,"persistenceMs":1400,"cooldownMs":6000,"autoSubmitOnWarningLimit":true}'::jsonb,
        '{"cameraMonitoringEnabled":true,"deviceDetectionEnabled":true,"fullscreenMonitoringEnabled":true,"maxWarnings":3,"headMovementSensitivity":"low","yawThresholdDeg":30,"pitchThresholdDeg":25,"persistenceMs":2500,"cooldownMs":7000,"autoSubmitOnWarningLimit":true}'::jsonb
    ];
    i INT;
    q_idx INT;
    v_q_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_demo_student_id) THEN
        RAISE EXCEPTION 'Demo student profile (%) not found. Run 00015_demo_proctor_student.sql first.', v_demo_student_id;
    END IF;

    SELECT id INTO v_trainer_id
    FROM public.profiles
    WHERE role IN ('trainer', 'admin')
    ORDER BY CASE WHEN role = 'trainer' THEN 0 ELSE 1 END, created_at ASC
    LIMIT 1;

    -- 1. Dedicated sandbox course (enrolled ONLY for the demo student)
    INSERT INTO public.courses (id, name, slug, category, description, status, created_by)
    VALUES (
        v_demo_course_id,
        'Proctoring & Device Detection Sandbox',
        'proctoring-device-detection-sandbox',
        'Proctoring QA',
        'Isolated demo course with 4 repeatable proctored assessments for testing camera phone & device detection.',
        'active',
        v_trainer_id
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        status = 'active';

    -- Ensure ONLY the demo student is enrolled in this sandbox course
    INSERT INTO public.student_enrollments (student_id, course_id, status)
    VALUES (v_demo_student_id, v_demo_course_id, 'enrolled')
    ON CONFLICT (student_id, course_id) DO UPDATE SET
        status = 'enrolled',
        updated_at = timezone('utc', now());

    -- 2. Create/update the 4 published proctored assessments + 3 MCQs each
    FOR i IN 1..4 LOOP
        INSERT INTO public.examination_sets (
            id, trainer_id, course_id, title, scheduled_date, start_time,
            duration_minutes, total_marks, instructions, status,
            results_release_policy, proctoring_config
        ) VALUES (
            v_exam_ids[i],
            v_trainer_id,
            v_demo_course_id,
            v_titles[i],
            CURRENT_DATE,
            '00:00:00'::time,
            30,
            15,
            v_instructions[i],
            'published',
            'immediately',
            v_configs[i]
        )
        ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            instructions = EXCLUDED.instructions,
            status = 'published',
            duration_minutes = 30,
            total_marks = 15,
            proctoring_config = EXCLUDED.proctoring_config;

        FOR q_idx IN 1..3 LOOP
            v_q_id := ('f0000000-0000-0000-000' || i::text || '-00000000000' || q_idx::text)::uuid;

            INSERT INTO public.examination_questions (id, examination_id, question_text, marks, question_order)
            VALUES (
                v_q_id,
                v_exam_ids[i],
                CASE q_idx
                    WHEN 1 THEN '[Test ' || i || ' - Q1] While the webcam is active, which behavior should trigger a proctoring warning?'
                    WHEN 2 THEN '[Test ' || i || ' - Q2] What happens when the shared proctoring warning limit (3/3) is reached?'
                    ELSE        '[Test ' || i || ' - Q3] Which camera condition is required for reliable MediaPipe device & face monitoring?'
                END,
                5,
                q_idx
            )
            ON CONFLICT (id) DO UPDATE SET
                question_text = EXCLUDED.question_text,
                marks = EXCLUDED.marks,
                question_order = EXCLUDED.question_order;

            INSERT INTO public.question_options (question_id, option_label, option_text, is_correct) VALUES
                (v_q_id, 'A', CASE q_idx
                    WHEN 1 THEN 'Holding a mobile phone or unauthorized screen in front of the camera'
                    WHEN 2 THEN 'The assessment is automatically submitted and flagged for review'
                    ELSE        'Clear front-facing lighting with an unobstructed camera feed'
                END, true),
                (v_q_id, 'B', 'Keeping both hands on the keyboard and eyes on the screen', false),
                (v_q_id, 'C', 'Reading the question silently without moving', false),
                (v_q_id, 'D', 'Using a single browser window in fullscreen mode', false)
            ON CONFLICT (question_id, option_label) DO UPDATE SET
                option_text = EXCLUDED.option_text,
                is_correct = EXCLUDED.is_correct;
        END LOOP;
    END LOOP;
END $$;

-- 3. Allow unlimited retakes ONLY for the demo proctor student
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
    v_is_demo_student BOOLEAN;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_student_id;
    IF NOT FOUND OR NOT v_profile.is_active THEN
        RAISE EXCEPTION 'Account is locked or inactive.' USING ERRCODE = '42501';
    END IF;

    v_is_demo_student := (
        v_student_id = '45454545-4545-4545-4545-454545454545'::uuid
        AND lower(COALESCE(v_profile.email, '')) = 'demo.proctor.student@dataspace.academy'
    );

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
        IF v_existing.status IN ('submitted', 'evaluated', 'auto_submitted') THEN
            IF v_is_demo_student THEN
                -- Demo student only: remove prior finalized attempt (cascades answers & violations) to allow unlimited retakes
                DELETE FROM public.examination_attempts WHERE id = v_existing.id;
            ELSE
                RAISE EXCEPTION 'You have already completed and submitted this assessment.' USING ERRCODE = '23505';
            END IF;
        ELSE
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
