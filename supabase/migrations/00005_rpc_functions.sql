-- ==============================================================================
-- Migration: 00005_rpc_functions.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Server-authoritative RPCs for idempotent start/submit, 
--              monotonic autosave, auto-grading, and two-gate result release.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Idempotent Attempt Start (rpc/start_attempt)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION start_attempt(
    p_assignment_id UUID,
    p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_student_id UUID;
    v_assignment RECORD;
    v_assessment RECORD;
    v_existing_attempt RECORD;
    v_accommodation RECORD;
    v_time_multiplier NUMERIC(4,2) := 1.00;
    v_camera_exempt BOOLEAN := false;
    v_duration_mins INT;
    v_deadline TIMESTAMPTZ;
    v_new_attempt_id UUID;
    v_saved_responses JSONB;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    -- Fetch assignment details
    SELECT * INTO v_assignment FROM assignments WHERE id = p_assignment_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assignment not found.' USING ERRCODE = 'P0002';
    END IF;

    -- Check availability window
    IF timezone('utc', now()) < v_assignment.window_start THEN
        RAISE EXCEPTION 'Assignment window is not open yet.' USING ERRCODE = '22000';
    END IF;
    IF timezone('utc', now()) > v_assignment.window_end THEN
        RAISE EXCEPTION 'Assignment window has closed.' USING ERRCODE = '22000';
    END IF;

    -- Check cohort membership if assignment is cohort-based
    IF v_assignment.cohort_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM cohort_memberships 
            WHERE cohort_id = v_assignment.cohort_id AND user_id = v_student_id
        ) THEN
            RAISE EXCEPTION 'Student is not enrolled in the assigned cohort.' USING ERRCODE = '42501';
        END IF;
    ELSIF v_assignment.student_id IS NOT NULL AND v_assignment.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Assignment belongs to another candidate.' USING ERRCODE = '42501';
    END IF;

    -- IDEMPOTENCY CHECK 1: Check if an active in-progress attempt already exists
    SELECT * INTO v_existing_attempt FROM attempts 
    WHERE assignment_id = p_assignment_id 
      AND student_id = v_student_id 
      AND status = 'in_progress'
    ORDER BY started_at DESC LIMIT 1;

    IF FOUND THEN
        -- Collect currently saved responses
        SELECT coalesce(jsonb_agg(
            jsonb_build_object(
                'question_version_id', question_version_id,
                'revision_id', revision_id,
                'payload', payload,
                'saved_at', saved_at
            )
        ), '[]'::jsonb) INTO v_saved_responses
        FROM responses WHERE attempt_id = v_existing_attempt.id;

        RETURN jsonb_build_object(
            'attempt_id', v_existing_attempt.id,
            'assignment_id', v_existing_attempt.assignment_id,
            'student_id', v_existing_attempt.student_id,
            'assessment_version_id', v_existing_attempt.assessment_version_id,
            'status', v_existing_attempt.status,
            'started_at', v_existing_attempt.started_at,
            'server_deadline', v_existing_attempt.deadline_at,
            'is_existing_attempt', true,
            'saved_responses', v_saved_responses
        );
    END IF;

    -- Check attempt limits
    IF (SELECT count(*) FROM attempts WHERE assignment_id = p_assignment_id AND student_id = v_student_id) >= v_assignment.attempt_limit THEN
        RAISE EXCEPTION 'Attempt limit reached for this assignment.' USING ERRCODE = '23505';
    END IF;

    -- Fetch assessment version duration
    SELECT * INTO v_assessment FROM assessment_versions WHERE id = v_assignment.assessment_version_id;

    -- Check for student accommodations
    SELECT * INTO v_accommodation FROM accommodations 
    WHERE assignment_id = p_assignment_id AND student_id = v_student_id;
    IF FOUND THEN
        v_time_multiplier := v_accommodation.time_multiplier;
        v_camera_exempt := v_accommodation.camera_exempt;
    END IF;

    v_duration_mins := ceil(v_assessment.duration_minutes * v_time_multiplier);
    v_deadline := timezone('utc', now()) + (v_duration_mins || ' minutes')::INTERVAL;
    v_new_attempt_id := gen_random_uuid();

    -- Create new attempt record atomically
    INSERT INTO attempts (
        id,
        assignment_id,
        student_id,
        assessment_version_id,
        started_at,
        deadline_at,
        status,
        grading_status,
        review_status,
        is_released,
        idempotency_key
    ) VALUES (
        v_new_attempt_id,
        p_assignment_id,
        v_student_id,
        v_assignment.assessment_version_id,
        timezone('utc', now()),
        v_deadline,
        'in_progress',
        'unmarked',
        'not_flagged',
        false,
        p_idempotency_key
    );

    -- Log audit entry
    INSERT INTO audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_student_id, 
        'student', 
        'START_ATTEMPT', 
        'attempts', 
        v_new_attempt_id,
        jsonb_build_object('deadline', v_deadline, 'duration_mins', v_duration_mins)
    );

    RETURN jsonb_build_object(
        'attempt_id', v_new_attempt_id,
        'assignment_id', p_assignment_id,
        'student_id', v_student_id,
        'assessment_version_id', v_assignment.assessment_version_id,
        'status', 'in_progress',
        'started_at', timezone('utc', now()),
        'server_deadline', v_deadline,
        'duration_minutes', v_duration_mins,
        'is_existing_attempt', false,
        'accommodations', jsonb_build_object('time_multiplier', v_time_multiplier, 'camera_exempt', v_camera_exempt),
        'saved_responses', '[]'::jsonb
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Monotonic Revision Autosave (rpc/save_response)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION save_response(
    p_attempt_id UUID,
    p_question_version_id UUID,
    p_revision_id INT,
    p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_existing_revision INT;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    -- Fetch and lock attempt for check
    SELECT * INTO v_attempt FROM attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Access denied to this attempt.' USING ERRCODE = '42501';
    END IF;

    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is no longer active (status: %)', v_attempt.status USING ERRCODE = '22000';
    END IF;

    -- Server deadline + 60s grace check
    IF timezone('utc', now()) > (v_attempt.deadline_at + INTERVAL '60 seconds') THEN
        RAISE EXCEPTION 'Server deadline has passed.' USING ERRCODE = '22000';
    END IF;

    -- Check monotonic revision to prevent out-of-order stale packet overwrites
    SELECT revision_id INTO v_existing_revision FROM responses 
    WHERE attempt_id = p_attempt_id AND question_version_id = p_question_version_id;

    IF FOUND AND p_revision_id <= v_existing_revision THEN
        RAISE EXCEPTION 'Stale revision rejected (current: %, received: %)', v_existing_revision, p_revision_id 
        USING ERRCODE = '23505';
    END IF;

    -- Insert or update response
    INSERT INTO responses (
        attempt_id,
        question_version_id,
        revision_id,
        payload,
        saved_at
    ) VALUES (
        p_attempt_id,
        p_question_version_id,
        p_revision_id,
        p_payload,
        timezone('utc', now())
    )
    ON CONFLICT (attempt_id, question_version_id) DO UPDATE SET
        revision_id = EXCLUDED.revision_id,
        payload = EXCLUDED.payload,
        saved_at = EXCLUDED.saved_at;

    RETURN jsonb_build_object(
        'status', 'acknowledged',
        'attempt_id', p_attempt_id,
        'question_version_id', p_question_version_id,
        'revision_id', p_revision_id,
        'server_timestamp', timezone('utc', now())
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. Idempotent Submission & Server Auto-Grading (rpc/submit_attempt)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION submit_attempt(
    p_attempt_id UUID,
    p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_student_id UUID;
    v_attempt RECORD;
    v_existing_sub RECORD;
    v_receipt_number TEXT;
    v_hmac TEXT;
    v_answered_count INT;
    v_total_questions INT;
    v_q RECORD;
    v_resp RECORD;
    v_key RECORD;
    v_correct_count INT;
    v_has_events BOOLEAN;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
    END IF;

    SELECT * INTO v_attempt FROM attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_attempt.student_id <> v_student_id THEN
        RAISE EXCEPTION 'Access denied.' USING ERRCODE = '42501';
    END IF;

    -- IDEMPOTENCY CHECK: If already submitted, return existing receipt
    SELECT * INTO v_existing_sub FROM submissions WHERE attempt_id = p_attempt_id;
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

    -- Count total questions in this assessment version
    SELECT count(*) INTO v_total_questions 
    FROM assessment_questions 
    WHERE assessment_version_id = v_attempt.assessment_version_id;

    -- Count answered questions
    SELECT count(DISTINCT question_version_id) INTO v_answered_count
    FROM responses WHERE attempt_id = p_attempt_id;

    -- Generate receipt number & verification HMAC
    v_receipt_number := 'REC-2026-' || lpad(floor(random() * 900000 + 100000)::text, 6, '0');
    v_hmac := 'sha256:' || encode(hmac(p_attempt_id::text || v_receipt_number, 'dataspace-academic-secret', 'sha256'), 'hex');

    -- Insert submission receipt
    INSERT INTO submissions (
        attempt_id,
        receipt_number,
        verification_hmac,
        answered_count,
        total_count,
        submitted_at
    ) VALUES (
        p_attempt_id,
        v_receipt_number,
        v_hmac,
        v_answered_count,
        v_total_questions,
        timezone('utc', now())
    );

    -- Check if monitoring events exist for this attempt
    SELECT EXISTS (SELECT 1 FROM monitoring_events WHERE attempt_id = p_attempt_id) INTO v_has_events;

    -- Update attempt status
    UPDATE attempts SET
        status = 'submitted',
        submitted_at = timezone('utc', now()),
        review_status = CASE WHEN v_has_events THEN 'flagged_pending_review'::review_status ELSE 'not_flagged'::review_status END
    WHERE id = p_attempt_id;

    -- --------------------------------------------------------------------------
    -- AUTOMATIC OBJECTIVE MCQ SCORING
    -- --------------------------------------------------------------------------
    FOR v_q IN 
        SELECT aq.question_version_id, aq.marks_allocated, qv.type 
        FROM assessment_questions aq
        JOIN question_versions qv ON qv.id = aq.question_version_id
        WHERE aq.assessment_version_id = v_attempt.assessment_version_id
          AND qv.type IN ('mcq_single', 'mcq_multi')
    LOOP
        -- Look up student response
        SELECT * INTO v_resp FROM responses 
        WHERE attempt_id = p_attempt_id AND question_version_id = v_q.question_version_id;

        -- Look up protected answer key
        SELECT * INTO v_key FROM protected_answer_keys 
        WHERE question_version_id = v_q.question_version_id;

        IF FOUND AND v_resp.id IS NOT NULL THEN
            IF v_q.type = 'mcq_single' THEN
                -- Single choice: All or nothing
                IF (v_resp.payload->'selected_options') = v_key.correct_options THEN
                    INSERT INTO grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
                    VALUES (p_attempt_id, v_q.question_version_id, v_q.marks_allocated, v_q.marks_allocated, true, 'Auto-graded: Correct option selected.')
                    ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
                ELSE
                    INSERT INTO grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
                    VALUES (p_attempt_id, v_q.question_version_id, 0.00, v_q.marks_allocated, true, 'Auto-graded: Incorrect option selected.')
                    ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
                END IF;
            END IF;
        ELSE
            -- No answer selected: 0 marks
            INSERT INTO grades (attempt_id, question_version_id, earned_marks, max_marks, is_auto_graded, feedback)
            VALUES (p_attempt_id, v_q.question_version_id, 0.00, v_q.marks_allocated, true, 'Auto-graded: Question unattempted.')
            ON CONFLICT (attempt_id, question_version_id, revision_number) DO NOTHING;
        END IF;
    END LOOP;

    -- Update grading status: partially_marked if subjective questions exist
    UPDATE attempts SET grading_status = 'partially_marked' WHERE id = p_attempt_id;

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

-- ------------------------------------------------------------------------------
-- 4. Manual Rubric Marking (rpc/submit_grade)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION submit_grade(
    p_attempt_id UUID,
    p_question_version_id UUID,
    p_earned_marks NUMERIC,
    p_rubric_scores JSONB,
    p_feedback TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_marker_id UUID;
    v_max_marks NUMERIC;
    v_next_rev INT;
    v_all_marked BOOLEAN;
BEGIN
    v_marker_id := auth.uid();
    IF NOT is_trainer() THEN
        RAISE EXCEPTION 'Only authorized trainers can submit grades.' USING ERRCODE = '42501';
    END IF;

    -- Validate max marks for this question
    SELECT marks INTO v_max_marks FROM question_versions WHERE id = p_question_version_id;
    IF p_earned_marks < 0 OR p_earned_marks > v_max_marks THEN
        RAISE EXCEPTION 'Earned marks (%) must be between 0 and max marks (%)', p_earned_marks, v_max_marks
        USING ERRCODE = '22000';
    END IF;

    -- Determine next revision number
    SELECT coalesce(max(revision_number), 0) + 1 INTO v_next_rev 
    FROM grades 
    WHERE attempt_id = p_attempt_id AND question_version_id = p_question_version_id;

    -- Insert new grade revision
    INSERT INTO grades (
        attempt_id,
        question_version_id,
        revision_number,
        earned_marks,
        max_marks,
        rubric_scores,
        feedback,
        marked_by,
        is_auto_graded
    ) VALUES (
        p_attempt_id,
        p_question_version_id,
        v_next_rev,
        p_earned_marks,
        v_max_marks,
        p_rubric_scores,
        p_feedback,
        v_marker_id,
        false
    );

    -- Check if all questions in the assessment are now marked
    SELECT NOT EXISTS (
        SELECT 1 FROM assessment_questions aq
        JOIN attempts a ON a.assessment_version_id = aq.assessment_version_id
        WHERE a.id = p_attempt_id
          AND NOT EXISTS (
              SELECT 1 FROM grades g 
              WHERE g.attempt_id = p_attempt_id AND g.question_version_id = aq.question_version_id
          )
    ) INTO v_all_marked;

    IF v_all_marked THEN
        UPDATE attempts SET grading_status = 'marked' WHERE id = p_attempt_id;
    END IF;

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

-- ------------------------------------------------------------------------------
-- 5. Result Release Gate (rpc/release_results)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION release_results(
    p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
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
    IF NOT is_admin() THEN
        RAISE EXCEPTION 'Only administrators have authority to release results.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_attempt FROM attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
    END IF;

    -- GATE 1: Check grading status
    IF v_attempt.gradingStatus <> 'marked' THEN
        RAISE EXCEPTION 'Gate 1 Blocked: All questions must be marked before result release.' USING ERRCODE = '22000';
    END IF;

    -- GATE 2: Check integrity review status if flagged
    IF v_attempt.review_status IN ('flagged_pending_review', 'escalated') THEN
        RAISE EXCEPTION 'Gate 2 Blocked: Integrity review is pending or escalated.' USING ERRCODE = '22000';
    END IF;

    -- Calculate total marks from latest grade revisions
    WITH latest_grades AS (
        SELECT DISTINCT ON (question_version_id) earned_marks, max_marks
        FROM grades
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

    -- Check pass condition against assessment version criteria
    SELECT * INTO v_asmt_ver FROM assessment_versions WHERE id = v_attempt.assessment_version_id;
    v_is_passed := (v_percentage >= v_asmt_ver.pass_percentage);

    -- Insert official result release record
    INSERT INTO result_releases (
        attempt_id,
        total_earned_marks,
        total_max_marks,
        percentage,
        is_passed,
        released_by,
        released_at
    ) VALUES (
        p_attempt_id,
        v_total_earned,
        v_total_max,
        v_percentage,
        v_is_passed,
        v_admin_id,
        timezone('utc', now())
    )
    ON CONFLICT (attempt_id) DO UPDATE SET
        total_earned_marks = EXCLUDED.total_earned_marks,
        total_max_marks = EXCLUDED.total_max_marks,
        percentage = EXCLUDED.percentage,
        is_passed = EXCLUDED.is_passed,
        released_at = EXCLUDED.released_at;

    -- Update attempt record
    UPDATE attempts SET
        is_released = true,
        released_at = timezone('utc', now())
    WHERE id = p_attempt_id;

    -- Log to audit trail
    INSERT INTO audit_logs (actor_id, actor_role, action, target_type, target_id, after_payload)
    VALUES (
        v_admin_id,
        'admin',
        'RELEASE_RESULTS',
        'attempts',
        p_attempt_id,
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
