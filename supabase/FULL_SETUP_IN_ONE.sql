-- ==============================================================================
-- CONSOLIDATED IDEMPOTENT SUPABASE SETUP SCRIPT
-- Generated from migrations 00001 through 00013
-- Run once in Supabase Dashboard -> SQL Editor -> New Query
-- ==============================================================================

-- >>> BEGIN 00001_initial_schema.sql <<<
-- ==============================================================================
-- Migration: 00001_initial_schema.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Core schema, enums, tables, constraints, and audit functions
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. Custom Enum Types
-- ------------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM (
    'student',
    'trainer',
    'reviewer',
    'admin',
    'product_owner'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE domain_subject AS ENUM (
    'excel',
    'sql',
    'power_bi',
    'python'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE difficulty_level AS ENUM (
    'beginner',
    'medium',
    'advanced'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE question_type AS ENUM (
    'mcq_single',
    'mcq_multi',
    'short_answer',
    'practical_upload'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE attempt_status AS ENUM (
    'in_progress',
    'submitted',
    'expired'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE grading_status AS ENUM (
    'unmarked',
    'partially_marked',
    'marked'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE review_status AS ENUM (
    'not_flagged',
    'flagged_pending_review',
    'cleared',
    'caution_noted',
    'escalated'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE monitoring_event_type AS ENUM (
    'face_absent',
    'multiple_faces',
    'significant_movement',
    'tab_hidden',
    'camera_interrupted'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE review_decision AS ENUM (
    'cleared',
    'caution_noted',
    'escalated'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE appeal_status AS ENUM (
    'submitted',
    'under_review',
    'resolved',
    'rejected'
);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Core Identity & User Profiles
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY,
    display_name TEXT NOT NULL CHECK (char_length(display_name) >= 2),
    email TEXT NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    role user_role NOT NULL DEFAULT 'student',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- ------------------------------------------------------------------------------
-- 3. Cohorts & Memberships
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cohorts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE CHECK (char_length(name) >= 3),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS cohort_memberships (
    cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    PRIMARY KEY (cohort_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_cohort_memberships_user ON cohort_memberships(user_id);

-- ------------------------------------------------------------------------------
-- 4. Question Banks & Versioning
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject domain_subject NOT NULL,
    topic TEXT NOT NULL CHECK (char_length(topic) >= 2),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS question_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    type question_type NOT NULL,
    prompt TEXT NOT NULL CHECK (char_length(prompt) >= 5),
    options JSONB DEFAULT '[]'::jsonb, -- Array of {id, label} for MCQs (without answers)
    dataset_url TEXT,                 -- URL or bucket path to downloadable starter file
    rubric JSONB,                     -- Multi-criterion rubric [{criterion, max_marks, levels: [...]}]
    marks NUMERIC(6,2) NOT NULL CHECK (marks > 0),
    difficulty difficulty_level NOT NULL DEFAULT 'medium',
    expected_time_minutes INTEGER CHECK (expected_time_minutes IS NULL OR expected_time_minutes > 0),
    is_published BOOLEAN NOT NULL DEFAULT false,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (question_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_question_versions_qid ON question_versions(question_id);
CREATE INDEX IF NOT EXISTS idx_question_versions_published ON question_versions(is_published);

-- ------------------------------------------------------------------------------
-- 5. Protected Answer Keys (Isolated from Student Access)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS protected_answer_keys (
    question_version_id UUID PRIMARY KEY REFERENCES question_versions(id) ON DELETE CASCADE,
    correct_options JSONB,            -- Array of correct option IDs e.g. ["opt_b"]
    solution_notes TEXT,
    reference_code_or_query TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 6. Assessment Blueprints & Versions
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL CHECK (char_length(title) >= 3),
    subject domain_subject NOT NULL,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS assessment_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5),
    total_marks NUMERIC(6,2) NOT NULL CHECK (total_marks > 0),
    pass_percentage NUMERIC(5,2) NOT NULL DEFAULT 60.00 CHECK (pass_percentage BETWEEN 0 AND 100),
    practical_minimum_percentage NUMERIC(5,2) CHECK (practical_minimum_percentage IS NULL OR practical_minimum_percentage BETWEEN 0 AND 100),
    instructions TEXT NOT NULL,
    requires_camera BOOLEAN NOT NULL DEFAULT true,
    is_published BOOLEAN NOT NULL DEFAULT false,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (assessment_id, version_number)
);

CREATE TABLE IF NOT EXISTS assessment_questions (
    assessment_version_id UUID NOT NULL REFERENCES assessment_versions(id) ON DELETE CASCADE,
    question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
    display_order INTEGER NOT NULL CHECK (display_order >= 1),
    marks_allocated NUMERIC(6,2) NOT NULL CHECK (marks_allocated > 0),
    PRIMARY KEY (assessment_version_id, question_version_id),
    UNIQUE (assessment_version_id, display_order)
);

-- ------------------------------------------------------------------------------
-- 7. Assignments & Accommodations
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_version_id UUID NOT NULL REFERENCES assessment_versions(id) ON DELETE RESTRICT,
    cohort_id UUID REFERENCES cohorts(id) ON DELETE CASCADE,
    student_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    window_start TIMESTAMPTZ NOT NULL,
    window_end TIMESTAMPTZ NOT NULL,
    attempt_limit INTEGER NOT NULL DEFAULT 1 CHECK (attempt_limit >= 1),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CHECK (window_end > window_start),
    CHECK ((cohort_id IS NOT NULL AND student_id IS NULL) OR (cohort_id IS NULL AND student_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_assignments_cohort ON assignments(cohort_id);
CREATE INDEX IF NOT EXISTS idx_assignments_student ON assignments(student_id);

CREATE TABLE IF NOT EXISTS accommodations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    time_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00 CHECK (time_multiplier >= 1.00),
    camera_exempt BOOLEAN NOT NULL DEFAULT false,
    reason TEXT NOT NULL CHECK (char_length(reason) >= 3),
    granted_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (student_id, assignment_id)
);

-- ------------------------------------------------------------------------------
-- 8. Attempts & Responses
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    assessment_version_id UUID NOT NULL REFERENCES assessment_versions(id) ON DELETE RESTRICT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    deadline_at TIMESTAMPTZ NOT NULL,
    submitted_at TIMESTAMPTZ,
    status attempt_status NOT NULL DEFAULT 'in_progress',
    grading_status grading_status NOT NULL DEFAULT 'unmarked',
    review_status review_status NOT NULL DEFAULT 'not_flagged',
    is_released BOOLEAN NOT NULL DEFAULT false,
    released_at TIMESTAMPTZ,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_assignment ON attempts(assignment_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status ON attempts(status);
CREATE INDEX IF NOT EXISTS idx_attempts_released ON attempts(is_released);

CREATE TABLE IF NOT EXISTS responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
    revision_id INTEGER NOT NULL DEFAULT 1 CHECK (revision_id >= 1),
    payload JSONB NOT NULL,            -- { selected_options: [...] } or { text_answer: "..." }
    saved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (attempt_id, question_version_id)
);

CREATE INDEX IF NOT EXISTS idx_responses_attempt ON responses(attempt_id);

-- ------------------------------------------------------------------------------
-- 9. Practical File Submissions & Receipts
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submission_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
    file_path TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    file_extension TEXT NOT NULL CHECK (file_extension IN ('.xlsx', '.xls', '.pbix', '.sql', '.py', '.pdf', '.docx')),
    mime_type TEXT NOT NULL,
    file_bytes BIGINT NOT NULL CHECK (file_bytes > 0 AND file_bytes <= 20971520), -- 20 MB cap
    sha256_checksum TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (attempt_id, question_version_id)
);

CREATE TABLE IF NOT EXISTS submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
    receipt_number TEXT NOT NULL UNIQUE,
    verification_hmac TEXT NOT NULL,
    answered_count INTEGER NOT NULL CHECK (answered_count >= 0),
    total_count INTEGER NOT NULL CHECK (total_count > 0),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 10. Monitoring Events & Human Reviews
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS monitoring_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    sequence_number INTEGER NOT NULL CHECK (sequence_number >= 1),
    event_type monitoring_event_type NOT NULL,
    client_timestamp TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    duration_seconds NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (duration_seconds >= 0),
    confidence NUMERIC(4,3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1.0)),
    metadata_json JSONB DEFAULT '{}'::jsonb,
    UNIQUE (attempt_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_monitoring_events_attempt ON monitoring_events(attempt_id);

CREATE TABLE IF NOT EXISTS monitoring_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    decision review_decision NOT NULL,
    narrative_reason TEXT NOT NULL CHECK (char_length(narrative_reason) >= 10),
    policy_version TEXT NOT NULL DEFAULT '1.0',
    decided_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 11. Grades & Result Releases
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
    revision_number INTEGER NOT NULL DEFAULT 1 CHECK (revision_number >= 1),
    earned_marks NUMERIC(6,2) NOT NULL CHECK (earned_marks >= 0),
    max_marks NUMERIC(6,2) NOT NULL CHECK (max_marks > 0),
    rubric_scores JSONB,               -- [{ criterion: "...", awarded: 5, max: 5 }]
    feedback TEXT,
    marked_by UUID REFERENCES profiles(id) ON DELETE SET NULL, -- NULL for auto-graded MCQs
    is_auto_graded BOOLEAN NOT NULL DEFAULT false,
    marked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CHECK (earned_marks <= max_marks),
    UNIQUE (attempt_id, question_version_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_grades_attempt ON grades(attempt_id);

CREATE TABLE IF NOT EXISTS result_releases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
    total_earned_marks NUMERIC(6,2) NOT NULL CHECK (total_earned_marks >= 0),
    total_max_marks NUMERIC(6,2) NOT NULL CHECK (total_max_marks > 0),
    percentage NUMERIC(5,2) NOT NULL CHECK (percentage BETWEEN 0 AND 100),
    is_passed BOOLEAN NOT NULL,
    released_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    released_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 12. Student Appeals & Appeal Decisions
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appeals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    reason TEXT NOT NULL CHECK (char_length(reason) >= 10),
    status appeal_status NOT NULL DEFAULT 'submitted',
    assigned_reviewer_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS appeal_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appeal_id UUID NOT NULL REFERENCES appeals(id) ON DELETE CASCADE,
    decided_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    previous_marks NUMERIC(6,2) NOT NULL,
    revised_marks NUMERIC(6,2) NOT NULL,
    finding_notes TEXT NOT NULL CHECK (char_length(finding_notes) >= 5),
    decided_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 13. System Audit Log (Append-Only)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID,
    before_payload JSONB,
    after_payload JSONB,
    ip_address INET,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_occurred_at ON audit_logs(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);

-- ------------------------------------------------------------------------------
-- 14. Consent & Trust Records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    attempt_id UUID REFERENCES attempts(id) ON DELETE CASCADE,
    notice_version TEXT NOT NULL DEFAULT '1.0',
    consent_type TEXT NOT NULL CHECK (consent_type IN ('preflight_camera_consent', 'dpdp_privacy_consent', 'cookie_essential_consent')),
    consented_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 15. Helper Audit Function & Updated_At Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at_column();

-- >>> END 00001_initial_schema.sql <<<

-- >>> BEGIN 00002_row_level_security.sql <<<
-- ==============================================================================
-- Migration: 00002_row_level_security.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Complete Row-Level Security (RLS) policies for all 23 tables
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Helper Functions for Auth Context
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role AS $$
    SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND role = 'admin' AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_trainer()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND role IN ('trainer', 'admin') AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_reviewer()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND role IN ('reviewer', 'admin') AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 2. Enable RLS on EVERY Table
-- ------------------------------------------------------------------------------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cohort_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE protected_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE accommodations ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE result_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE appeal_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 3. Profiles Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_read_own" ON profiles;
CREATE POLICY "profiles_read_own" ON profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR is_admin() OR is_trainer() OR is_reviewer());

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid() AND role = (SELECT role FROM profiles WHERE id = auth.uid())); -- Prevent self-role-escalation

DROP POLICY IF EXISTS "profiles_admin_all" ON profiles;
CREATE POLICY "profiles_admin_all" ON profiles
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 4. Cohorts & Memberships Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "cohorts_read_members" ON cohorts;
CREATE POLICY "cohorts_read_members" ON cohorts
    FOR SELECT TO authenticated
    USING (
        is_admin() OR is_trainer() OR
        EXISTS (SELECT 1 FROM cohort_memberships WHERE cohort_id = cohorts.id AND user_id = auth.uid())
    );

DROP POLICY IF EXISTS "cohorts_admin_all" ON cohorts;
CREATE POLICY "cohorts_admin_all" ON cohorts
    FOR ALL TO authenticated
    USING (is_admin());

DROP POLICY IF EXISTS "cohort_memberships_read" ON cohort_memberships;
CREATE POLICY "cohort_memberships_read" ON cohort_memberships
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR is_admin() OR is_trainer());

DROP POLICY IF EXISTS "cohort_memberships_admin_all" ON cohort_memberships;
CREATE POLICY "cohort_memberships_admin_all" ON cohort_memberships
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 5. Questions & Question Versions Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "questions_read" ON questions;
CREATE POLICY "questions_read" ON questions
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin());

DROP POLICY IF EXISTS "questions_trainer_manage" ON questions;
CREATE POLICY "questions_trainer_manage" ON questions
    FOR ALL TO authenticated
    USING (is_trainer())
    WITH CHECK (is_trainer());

DROP POLICY IF EXISTS "question_versions_read" ON question_versions;
CREATE POLICY "question_versions_read" ON question_versions
    FOR SELECT TO authenticated
    USING (
        is_trainer() OR is_admin() OR
        (is_published = true AND EXISTS (
            -- Student is in an active attempt referencing this question
            SELECT 1 FROM attempts a
            JOIN assessment_questions aq ON aq.assessment_version_id = a.assessment_version_id
            WHERE aq.question_version_id = question_versions.id
            AND a.student_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "question_versions_trainer_manage" ON question_versions;
CREATE POLICY "question_versions_trainer_manage" ON question_versions
    FOR ALL TO authenticated
    USING (is_trainer() AND is_published = false)
    WITH CHECK (is_trainer());

-- ------------------------------------------------------------------------------
-- 6. Protected Answer Keys (CRITICAL: ZERO Student SELECT)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "protected_keys_staff_read" ON protected_answer_keys;
CREATE POLICY "protected_keys_staff_read" ON protected_answer_keys
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin());

DROP POLICY IF EXISTS "protected_keys_trainer_manage" ON protected_answer_keys;
CREATE POLICY "protected_keys_trainer_manage" ON protected_answer_keys
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin())
    WITH CHECK (is_trainer() OR is_admin());

-- ------------------------------------------------------------------------------
-- 7. Assessments & Assessment Versions
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "assessments_staff_manage" ON assessments;
CREATE POLICY "assessments_staff_manage" ON assessments
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

DROP POLICY IF EXISTS "assessments_student_read" ON assessments;
CREATE POLICY "assessments_student_read" ON assessments
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM assignments ass
        JOIN assessment_versions av ON av.id = ass.assessment_version_id
        LEFT JOIN cohort_memberships cm ON cm.cohort_id = ass.cohort_id
        WHERE av.assessment_id = assessments.id
        AND (ass.student_id = auth.uid() OR cm.user_id = auth.uid())
    ));

DROP POLICY IF EXISTS "assessment_versions_staff_manage" ON assessment_versions;
CREATE POLICY "assessment_versions_staff_manage" ON assessment_versions
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

DROP POLICY IF EXISTS "assessment_versions_student_read" ON assessment_versions;
CREATE POLICY "assessment_versions_student_read" ON assessment_versions
    FOR SELECT TO authenticated
    USING (is_published = true AND EXISTS (
        SELECT 1 FROM assignments ass
        LEFT JOIN cohort_memberships cm ON cm.cohort_id = ass.cohort_id
        WHERE ass.assessment_version_id = assessment_versions.id
        AND (ass.student_id = auth.uid() OR cm.user_id = auth.uid())
    ));

DROP POLICY IF EXISTS "assessment_questions_read" ON assessment_questions;
CREATE POLICY "assessment_questions_read" ON assessment_questions
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin() OR EXISTS (
        SELECT 1 FROM attempts
        WHERE attempts.assessment_version_id = assessment_questions.assessment_version_id
        AND attempts.student_id = auth.uid()
    ));

DROP POLICY IF EXISTS "assessment_questions_staff_manage" ON assessment_questions;
CREATE POLICY "assessment_questions_staff_manage" ON assessment_questions
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

-- ------------------------------------------------------------------------------
-- 8. Assignments & Accommodations
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "assignments_read" ON assignments;
CREATE POLICY "assignments_read" ON assignments
    FOR SELECT TO authenticated
    USING (
        is_admin() OR is_trainer() OR
        student_id = auth.uid() OR
        EXISTS (SELECT 1 FROM cohort_memberships WHERE cohort_id = assignments.cohort_id AND user_id = auth.uid())
    );

DROP POLICY IF EXISTS "assignments_admin_manage" ON assignments;
CREATE POLICY "assignments_admin_manage" ON assignments
    FOR ALL TO authenticated
    USING (is_admin());

DROP POLICY IF EXISTS "accommodations_read" ON accommodations;
CREATE POLICY "accommodations_read" ON accommodations
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR is_admin() OR is_trainer());

DROP POLICY IF EXISTS "accommodations_admin_manage" ON accommodations;
CREATE POLICY "accommodations_admin_manage" ON accommodations
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 9. Attempts
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "attempts_student_read" ON attempts;
CREATE POLICY "attempts_student_read" ON attempts
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR is_trainer() OR is_reviewer() OR is_admin());

DROP POLICY IF EXISTS "attempts_student_insert" ON attempts;
CREATE POLICY "attempts_student_insert" ON attempts
    FOR INSERT TO authenticated
    WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "attempts_student_update" ON attempts;
CREATE POLICY "attempts_student_update" ON attempts
    FOR UPDATE TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "attempts_admin_all" ON attempts;
CREATE POLICY "attempts_admin_all" ON attempts
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 10. Responses
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "responses_student_read" ON responses;
CREATE POLICY "responses_student_read" ON responses
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = responses.attempt_id AND attempts.student_id = auth.uid())
        OR is_trainer() OR is_admin()
    );

DROP POLICY IF EXISTS "responses_student_write" ON responses;
CREATE POLICY "responses_student_write" ON responses
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM attempts 
            WHERE attempts.id = responses.attempt_id 
            AND attempts.student_id = auth.uid() 
            AND attempts.status = 'in_progress'
            AND timezone('utc', now()) <= attempts.deadline_at + INTERVAL '60 seconds'
        )
    );

DROP POLICY IF EXISTS "responses_student_update" ON responses;
CREATE POLICY "responses_student_update" ON responses
    FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM attempts 
            WHERE attempts.id = responses.attempt_id 
            AND attempts.student_id = auth.uid() 
            AND attempts.status = 'in_progress'
            AND timezone('utc', now()) <= attempts.deadline_at + INTERVAL '60 seconds'
        )
    );

-- ------------------------------------------------------------------------------
-- 11. Practical Submission Files & Receipts
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "submission_files_student_read" ON submission_files;
CREATE POLICY "submission_files_student_read" ON submission_files
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submission_files.attempt_id AND attempts.student_id = auth.uid())
        OR is_trainer() OR is_admin()
    );

DROP POLICY IF EXISTS "submission_files_student_insert" ON submission_files;
CREATE POLICY "submission_files_student_insert" ON submission_files
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM attempts 
            WHERE attempts.id = submission_files.attempt_id 
            AND attempts.student_id = auth.uid() 
            AND attempts.status = 'in_progress'
            AND timezone('utc', now()) <= attempts.deadline_at + INTERVAL '60 seconds'
        )
    );

DROP POLICY IF EXISTS "submissions_read" ON submissions;
CREATE POLICY "submissions_read" ON submissions
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submissions.attempt_id AND attempts.student_id = auth.uid())
        OR is_admin() OR is_trainer()
    );

DROP POLICY IF EXISTS "submissions_insert" ON submissions;
CREATE POLICY "submissions_insert" ON submissions
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submissions.attempt_id AND attempts.student_id = auth.uid())
    );

-- ------------------------------------------------------------------------------
-- 12. Monitoring Events & Human Reviews
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "monitoring_events_student_insert" ON monitoring_events;
CREATE POLICY "monitoring_events_student_insert" ON monitoring_events
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM attempts 
            WHERE attempts.id = monitoring_events.attempt_id 
            AND attempts.student_id = auth.uid() 
            AND attempts.status = 'in_progress'
        )
    );

DROP POLICY IF EXISTS "monitoring_events_staff_read" ON monitoring_events;
CREATE POLICY "monitoring_events_staff_read" ON monitoring_events
    FOR SELECT TO authenticated
    USING (is_reviewer() OR is_admin());

DROP POLICY IF EXISTS "monitoring_reviews_read" ON monitoring_reviews;
CREATE POLICY "monitoring_reviews_read" ON monitoring_reviews
    FOR SELECT TO authenticated
    USING (is_reviewer() OR is_admin());

DROP POLICY IF EXISTS "monitoring_reviews_reviewer_write" ON monitoring_reviews;
CREATE POLICY "monitoring_reviews_reviewer_write" ON monitoring_reviews
    FOR INSERT TO authenticated
    WITH CHECK (is_reviewer());

-- ------------------------------------------------------------------------------
-- 13. Grades & Result Releases
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "grades_student_read_released" ON grades;
CREATE POLICY "grades_student_read_released" ON grades
    FOR SELECT TO authenticated
    USING (
        -- Students can ONLY view grades when the attempt is released
        (EXISTS (
            SELECT 1 FROM attempts 
            WHERE attempts.id = grades.attempt_id 
            AND attempts.student_id = auth.uid() 
            AND attempts.is_released = true
        ))
        OR is_trainer() OR is_admin()
    );

DROP POLICY IF EXISTS "grades_trainer_manage" ON grades;
CREATE POLICY "grades_trainer_manage" ON grades
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin())
    WITH CHECK (is_trainer() OR is_admin());

DROP POLICY IF EXISTS "result_releases_read" ON result_releases;
CREATE POLICY "result_releases_read" ON result_releases
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = result_releases.attempt_id AND attempts.student_id = auth.uid())
        OR is_admin() OR is_trainer()
    );

DROP POLICY IF EXISTS "result_releases_admin_manage" ON result_releases;
CREATE POLICY "result_releases_admin_manage" ON result_releases
    FOR ALL TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- ------------------------------------------------------------------------------
-- 14. Appeals & Decisions
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "appeals_student_access" ON appeals;
CREATE POLICY "appeals_student_access" ON appeals
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR is_admin() OR is_reviewer())
    WITH CHECK (student_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "appeal_decisions_read" ON appeal_decisions;
CREATE POLICY "appeal_decisions_read" ON appeal_decisions
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM appeals WHERE appeals.id = appeal_decisions.appeal_id AND appeals.student_id = auth.uid())
        OR is_admin() OR is_reviewer()
    );

DROP POLICY IF EXISTS "appeal_decisions_staff_manage" ON appeal_decisions;
CREATE POLICY "appeal_decisions_staff_manage" ON appeal_decisions
    FOR ALL TO authenticated
    USING (is_admin() OR is_reviewer());

-- ------------------------------------------------------------------------------
-- 15. Audit Logs (Append-Only) & Consent Records
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_logs_admin_read" ON audit_logs;
CREATE POLICY "audit_logs_admin_read" ON audit_logs
    FOR SELECT TO authenticated
    USING (is_admin());

DROP POLICY IF EXISTS "consent_records_student" ON consent_records;
CREATE POLICY "consent_records_student" ON consent_records
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR is_admin())
    WITH CHECK (student_id = auth.uid());

-- >>> END 00002_row_level_security.sql <<<

-- >>> BEGIN 00003_storage_buckets.sql <<<
-- ==============================================================================
-- Migration: 00003_storage_buckets.sql
-- Project: Student Assessment Platform (DataSpace Academy)
-- Database: Supabase Storage
-- Description: Storage buckets and RLS policies for practical files & datasets
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Create Buckets
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    (
        'practical-uploads',
        'practical-uploads',
        false, -- Strictly private
        20971520, -- 20 MB ceiling
        ARRAY[
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', -- .xlsx
            'application/vnd.ms-excel',                                         -- .xls
            'application/octet-stream',                                         -- .pbix
            'text/plain',                                                       -- .sql / .py
            'text/x-sql',
            'text/x-python',
            'application/pdf',                                                  -- .pdf
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' -- .docx
        ]
    ),
    (
        'practice-datasets',
        'practice-datasets',
        true, -- Public read for starter files
        10485760, -- 10 MB ceiling
        ARRAY[
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/csv',
            'application/octet-stream',
            'text/plain'
        ]
    )
ON CONFLICT (id) DO UPDATE SET
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ------------------------------------------------------------------------------
-- 2. Storage RLS Policies for practical-uploads
-- ------------------------------------------------------------------------------
-- Practical upload path convention: practical-uploads/{attempt_id}/{filename}

DROP POLICY IF EXISTS "practical_student_upload" ON storage.objects;
CREATE POLICY "practical_student_upload" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'practical-uploads' AND
        EXISTS (
            SELECT 1 FROM public.attempts
            WHERE attempts.id::text = (storage.foldername(name))[1]
            AND attempts.student_id = auth.uid()
            AND attempts.status = 'in_progress'
            AND timezone('utc', now()) <= attempts.deadline_at + INTERVAL '60 seconds'
        )
    );

DROP POLICY IF EXISTS "practical_student_read_own" ON storage.objects;
CREATE POLICY "practical_student_read_own" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'practical-uploads' AND
        (
            EXISTS (
                SELECT 1 FROM public.attempts
                WHERE attempts.id::text = (storage.foldername(name))[1]
                AND attempts.student_id = auth.uid()
            )
            OR public.is_trainer()
            OR public.is_admin()
        )
    );

-- ------------------------------------------------------------------------------
-- 3. Storage Policies for practice-datasets
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "practice_datasets_public_read" ON storage.objects;
CREATE POLICY "practice_datasets_public_read" ON storage.objects
    FOR SELECT TO public
    USING (bucket_id = 'practice-datasets');

DROP POLICY IF EXISTS "practice_datasets_staff_manage" ON storage.objects;
CREATE POLICY "practice_datasets_staff_manage" ON storage.objects
    FOR ALL TO authenticated
    USING (bucket_id = 'practice-datasets' AND (public.is_trainer() OR public.is_admin()))
    WITH CHECK (bucket_id = 'practice-datasets' AND (public.is_trainer() OR public.is_admin()));

-- >>> END 00003_storage_buckets.sql <<<

-- >>> BEGIN 00005_rpc_functions.sql <<<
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

-- >>> END 00005_rpc_functions.sql <<<

-- >>> BEGIN 00007_admin_courses_and_sections.sql <<<
-- ==============================================================================
-- Migration: 00007_admin_courses_and_sections.sql
-- Project: Analytix Bench Portal (EdTech Management Platform)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Courses, Course Sections, Rich Materials, Links, Attachments,
--              Student Enrollments, Progress Tracking, User Activity & RLS
-- ==============================================================================

-- 1. Courses Table
CREATE TABLE IF NOT EXISTS public.courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
    slug TEXT UNIQUE,
    category TEXT DEFAULT 'Data & Analytics',
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_courses_status ON public.courses(status);
CREATE INDEX IF NOT EXISTS idx_courses_name ON public.courses(name);

-- 2. Course Sections Table
CREATE TABLE IF NOT EXISTS public.course_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_course_sections_course ON public.course_sections(course_id, order_index);

-- 3. Section Learning Materials (Rich Text / Markdown)
CREATE TABLE IF NOT EXISTS public.section_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL UNIQUE REFERENCES public.course_sections(id) ON DELETE CASCADE,
    content_html TEXT NOT NULL DEFAULT '',
    content_markdown TEXT DEFAULT '',
    word_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. Section External Links
CREATE TABLE IF NOT EXISTS public.section_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
    url TEXT NOT NULL CHECK (url ~* '^https?://'),
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_section_links_section ON public.section_links(section_id);

-- 5. Section Attachments (Stored in Supabase Private Storage)
CREATE TABLE IF NOT EXISTS public.section_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type TEXT NOT NULL,
    storage_bucket TEXT NOT NULL DEFAULT 'practical-uploads',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_section_attachments_section ON public.section_attachments(section_id);

-- 6. Student Enrollments
CREATE TABLE IF NOT EXISTS public.student_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled', 'completed', 'dropped')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (student_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_student_enrollments_student ON public.student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_enrollments_course ON public.student_enrollments(course_id);

-- 7. Student Section Progress
CREATE TABLE IF NOT EXISTS public.student_section_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    section_id UUID NOT NULL REFERENCES public.course_sections(id) ON DELETE CASCADE,
    is_completed BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (student_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_student_progress_student ON public.student_section_progress(student_id);

-- 8. User Activity Audit Log
CREATE TABLE IF NOT EXISTS public.user_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    activity_type TEXT NOT NULL, -- 'login', 'section_read', 'exam_start', 'exam_submit', 'course_enrolled'
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user ON public.user_activity(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 9. Row Level Security Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_section_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

-- Helper security functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_active = true
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Courses: Everyone authenticated can read active courses, only admin can create/update/delete
DROP POLICY IF EXISTS "courses_read_all" ON public.courses;
CREATE POLICY "courses_read_all" ON public.courses
    FOR SELECT TO authenticated
    USING (status = 'active' OR public.is_admin());

DROP POLICY IF EXISTS "courses_admin_all" ON public.courses;
CREATE POLICY "courses_admin_all" ON public.courses
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Course Sections: Read by authenticated, modified by admin
DROP POLICY IF EXISTS "sections_read_all" ON public.course_sections;
CREATE POLICY "sections_read_all" ON public.course_sections
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "sections_admin_all" ON public.course_sections;
CREATE POLICY "sections_admin_all" ON public.course_sections
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Materials, Links, Attachments: Read by authenticated, modified by admin
DROP POLICY IF EXISTS "materials_read_all" ON public.section_materials;
CREATE POLICY "materials_read_all" ON public.section_materials FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "materials_admin_all" ON public.section_materials;
CREATE POLICY "materials_admin_all" ON public.section_materials FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "links_read_all" ON public.section_links;
CREATE POLICY "links_read_all" ON public.section_links FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "links_admin_all" ON public.section_links;
CREATE POLICY "links_admin_all" ON public.section_links FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "attachments_read_all" ON public.section_attachments;
CREATE POLICY "attachments_read_all" ON public.section_attachments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "attachments_admin_all" ON public.section_attachments;
CREATE POLICY "attachments_admin_all" ON public.section_attachments FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Enrollments: Student can view their own, Admin can view/modify all
DROP POLICY IF EXISTS "enrollments_student_read" ON public.student_enrollments;
CREATE POLICY "enrollments_student_read" ON public.student_enrollments
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "enrollments_admin_all" ON public.student_enrollments;
CREATE POLICY "enrollments_admin_all" ON public.student_enrollments
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Progress: Student can view/modify own, Admin can view all
DROP POLICY IF EXISTS "progress_student_all" ON public.student_section_progress;
CREATE POLICY "progress_student_all" ON public.student_section_progress
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR public.is_admin())
    WITH CHECK (student_id = auth.uid() OR public.is_admin());

-- User Activity: Student can insert own, Admin can view all
DROP POLICY IF EXISTS "activity_insert_own" ON public.user_activity;
CREATE POLICY "activity_insert_own" ON public.user_activity
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "activity_admin_read" ON public.user_activity;
CREATE POLICY "activity_admin_read" ON public.user_activity
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

-- >>> END 00007_admin_courses_and_sections.sql <<<

-- >>> BEGIN 00008_examination_system.sql <<<
-- ==============================================================================
-- Migration: 00008_examination_system.sql
-- Project: Analytix Bench Portal (EdTech Management Platform)
-- Database: PostgreSQL 15+ (Supabase)
-- Description: Examination Sets, MCQs, Options, Attempts, Secure Evaluation,
--              Student Answers, Reports & Strict Row Level Security
-- ==============================================================================

-- 1. Examination Sets Table
CREATE TABLE IF NOT EXISTS public.examination_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    section_id UUID REFERENCES public.course_sections(id) ON DELETE SET NULL,
    title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
    scheduled_date DATE NOT NULL,
    start_time TIME NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    total_marks INTEGER NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
    instructions TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'live', 'completed', 'published')),
    results_release_policy TEXT NOT NULL DEFAULT 'immediately' CHECK (results_release_policy IN ('immediately', 'after_window_close')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_sets_course ON public.examination_sets(course_id);
CREATE INDEX IF NOT EXISTS idx_exam_sets_trainer ON public.examination_sets(trainer_id);
CREATE INDEX IF NOT EXISTS idx_exam_sets_status ON public.examination_sets(status);
CREATE INDEX IF NOT EXISTS idx_exam_sets_schedule ON public.examination_sets(scheduled_date, start_time);

-- 2. Examination Questions Table (MCQs)
CREATE TABLE IF NOT EXISTS public.examination_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL CHECK (char_length(trim(question_text)) >= 3),
    marks INTEGER NOT NULL DEFAULT 1 CHECK (marks > 0),
    question_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON public.examination_questions(examination_id, question_order);

-- 3. Question Options Table (Exactly 4 options A, B, C, D per question)
CREATE TABLE IF NOT EXISTS public.question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.examination_questions(id) ON DELETE CASCADE,
    option_label TEXT NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text TEXT NOT NULL CHECK (char_length(trim(option_text)) >= 1),
    is_correct BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (question_id, option_label)
);

CREATE INDEX IF NOT EXISTS idx_question_options_q ON public.question_options(question_id);

-- 4. Examination Attempts Table (Strict duplicate submission prevention)
CREATE TABLE IF NOT EXISTS public.examination_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    submitted_at TIMESTAMPTZ,
    obtained_marks NUMERIC(6, 2) DEFAULT 0,
    total_marks NUMERIC(6, 2) DEFAULT 0,
    percentage NUMERIC(5, 2) DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'evaluated', 'expired')),
    evaluated_at TIMESTAMPTZ,
    UNIQUE (examination_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam ON public.examination_attempts(examination_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_student ON public.examination_attempts(student_id);

-- 5. Student Answers Table (Evaluation records & audit trail)
CREATE TABLE IF NOT EXISTS public.student_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.examination_questions(id) ON DELETE CASCADE,
    selected_option_id UUID REFERENCES public.question_options(id) ON DELETE SET NULL,
    selected_option_label TEXT CHECK (selected_option_label IN ('A', 'B', 'C', 'D')),
    is_correct BOOLEAN DEFAULT false,
    marks_awarded NUMERIC(5, 2) DEFAULT 0,
    manual_override_marks NUMERIC(5, 2),
    override_reason TEXT,
    overridden_by UUID REFERENCES public.profiles(id),
    overridden_at TIMESTAMPTZ,
    UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_student_answers_attempt ON public.student_answers(attempt_id);

-- 6. Examination Reports Table (Shared between Trainer & Admin Dashboards)
CREATE TABLE IF NOT EXISTS public.examination_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    report_title TEXT NOT NULL,
    report_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_reports_exam ON public.examination_reports(examination_id);
CREATE INDEX IF NOT EXISTS idx_exam_reports_course ON public.examination_reports(course_id);

-- ------------------------------------------------------------------------------
-- 7. Row Level Security Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.examination_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_reports ENABLE ROW LEVEL SECURITY;

-- Examination Sets:
-- Trainers: manage examinations for their courses
-- Students: view scheduled/live/published exams
-- Admins: view all
DROP POLICY IF EXISTS "exam_sets_admin_all" ON public.examination_sets;
CREATE POLICY "exam_sets_admin_all" ON public.examination_sets
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "exam_sets_trainer_all" ON public.examination_sets;
CREATE POLICY "exam_sets_trainer_all" ON public.examination_sets
    FOR ALL TO authenticated
    USING (trainer_id = auth.uid() OR public.is_admin())
    WITH CHECK (trainer_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "exam_sets_student_select" ON public.examination_sets;
CREATE POLICY "exam_sets_student_select" ON public.examination_sets
    FOR SELECT TO authenticated
    USING (status IN ('scheduled', 'live', 'completed', 'published'));

-- Questions & Options:
-- Students can select questions during live window.
-- Students CANNOT view is_correct flag directly through question_options.
DROP POLICY IF EXISTS "exam_questions_read" ON public.examination_questions;
CREATE POLICY "exam_questions_read" ON public.examination_questions
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "exam_questions_trainer" ON public.examination_questions;
CREATE POLICY "exam_questions_trainer" ON public.examination_questions
    FOR ALL TO authenticated
    USING (public.is_trainer() OR public.is_admin())
    WITH CHECK (public.is_trainer() OR public.is_admin());

-- Options: Students can read option_label and option_text
DROP POLICY IF EXISTS "question_options_select" ON public.question_options;
CREATE POLICY "question_options_select" ON public.question_options
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "question_options_trainer" ON public.question_options;
CREATE POLICY "question_options_trainer" ON public.question_options
    FOR ALL TO authenticated
    USING (public.is_trainer() OR public.is_admin())
    WITH CHECK (public.is_trainer() OR public.is_admin());

-- Attempts: Students manage own attempts; Trainers and Admins can view and evaluate
DROP POLICY IF EXISTS "attempts_student_own" ON public.examination_attempts;
CREATE POLICY "attempts_student_own" ON public.examination_attempts
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
    WITH CHECK (student_id = auth.uid() OR public.is_trainer() OR public.is_admin());

-- Answers:
DROP POLICY IF EXISTS "answers_all" ON public.student_answers;
CREATE POLICY "answers_all" ON public.student_answers
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = student_answers.attempt_id
            AND (ea.student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.examination_attempts ea
            WHERE ea.id = student_answers.attempt_id
            AND (ea.student_id = auth.uid() OR public.is_trainer() OR public.is_admin())
        )
    );

-- Reports: Shared between Trainers and Admins
DROP POLICY IF EXISTS "reports_admin_all" ON public.examination_reports;
CREATE POLICY "reports_admin_all" ON public.examination_reports
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "reports_trainer_all" ON public.examination_reports;
CREATE POLICY "reports_trainer_all" ON public.examination_reports
    FOR ALL TO authenticated
    USING (trainer_id = auth.uid() OR public.is_trainer() OR public.is_admin())
    WITH CHECK (trainer_id = auth.uid() OR public.is_trainer() OR public.is_admin());

-- >>> END 00008_examination_system.sql <<<

-- >>> BEGIN 00009_proctoring_system.sql <<<
-- ==============================================================================
-- Migration: 00009_proctoring_system.sql
-- Project: Analytix Bench / Axiom Portal
-- Description: Camera & Browser Proctoring Configuration, Server-Anchored
--              Examination Attempts, Timestamped Violation Logs, Private
--              Snapshots Metadata & Admin/Trainer Violation Notifications
-- ==============================================================================

-- 1. Extend examination_sets with proctoring configuration
ALTER TABLE public.examination_sets
    ADD COLUMN IF NOT EXISTS proctoring_config JSONB NOT NULL DEFAULT '{
      "cameraMonitoringEnabled": true,
      "fullscreenMonitoringEnabled": true,
      "maxWarnings": 3,
      "headMovementSensitivity": "medium",
      "yawThresholdDeg": 22,
      "pitchThresholdDeg": 18,
      "persistenceMs": 1800,
      "cooldownMs": 7000,
      "autoSubmitOnWarningLimit": true
    }'::jsonb;

-- 2. Extend examination_attempts with server-authoritative timing, terms & warning state
ALTER TABLE public.examination_attempts
    ADD COLUMN IF NOT EXISTS terms_version TEXT,
    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS locked_duration_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS warnings_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_warnings INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS submission_reason TEXT NOT NULL DEFAULT 'normal'
      CHECK (submission_reason IN ('normal', 'warning_limit', 'time_expired'));

-- 3. Proctoring Violations Log Table (Independent lifecycle; snapshots private)
CREATE TABLE IF NOT EXISTS public.proctoring_violations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    source TEXT NOT NULL CHECK (source IN ('camera', 'browser')),
    violation_type TEXT NOT NULL,
    movement_direction TEXT,
    head_pose JSONB,
    warning_number INTEGER NOT NULL CHECK (warning_number >= 1),
    max_warnings INTEGER NOT NULL DEFAULT 3,
    description TEXT NOT NULL,
    snapshot_storage_path TEXT,
    exam_status_at_event TEXT NOT NULL DEFAULT 'in_progress',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_proctoring_violations_attempt ON public.proctoring_violations(attempt_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_proctoring_violations_student ON public.proctoring_violations(student_id);
CREATE INDEX IF NOT EXISTS idx_proctoring_violations_trainer ON public.proctoring_violations(assigned_trainer_id);

-- 4. Admin & Trainer Automatic-Submission Alerts Table
CREATE TABLE IF NOT EXISTS public.proctoring_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.examination_attempts(id) ON DELETE CASCADE,
    examination_id UUID NOT NULL REFERENCES public.examination_sets(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_trainer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reason TEXT NOT NULL CHECK (reason IN ('warning_limit', 'time_expired')),
    warnings_count INTEGER NOT NULL,
    max_warnings INTEGER NOT NULL,
    message TEXT NOT NULL,
    acknowledged_by UUID[] NOT NULL DEFAULT '{}'::uuid[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_proctoring_alerts_trainer ON public.proctoring_alerts(assigned_trainer_id);

-- 5. Row Level Security (Authorized Admins & Assigned Trainers only for snapshots & violations)
ALTER TABLE public.proctoring_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proctoring_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "proctoring_violations_admin_all" ON public.proctoring_violations;
CREATE POLICY "proctoring_violations_admin_all" ON public.proctoring_violations
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "proctoring_violations_trainer_read" ON public.proctoring_violations;
CREATE POLICY "proctoring_violations_trainer_read" ON public.proctoring_violations
    FOR SELECT TO authenticated
    USING (
      public.is_trainer() AND (
        assigned_trainer_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.examination_sets es
          WHERE es.id = proctoring_violations.examination_id AND es.trainer_id = auth.uid()
        )
      )
    );

DROP POLICY IF EXISTS "proctoring_violations_student_insert_own" ON public.proctoring_violations;
CREATE POLICY "proctoring_violations_student_insert_own" ON public.proctoring_violations
    FOR INSERT TO authenticated
    WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "proctoring_alerts_admin_trainer" ON public.proctoring_alerts;
CREATE POLICY "proctoring_alerts_admin_trainer" ON public.proctoring_alerts
    FOR ALL TO authenticated
    USING (public.is_admin() OR (public.is_trainer() AND assigned_trainer_id = auth.uid()));

-- >>> END 00009_proctoring_system.sql <<<

-- >>> BEGIN 00010_p0_security_hardening.sql <<<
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

DROP POLICY IF EXISTS "profiles_read_scoped" ON public.profiles;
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

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid() AND is_active = true)
    WITH CHECK (id = auth.uid() AND role = public.current_user_role());

DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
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

DROP POLICY IF EXISTS "attempts_scoped_read" ON public.attempts;
CREATE POLICY "attempts_scoped_read" ON public.attempts
    FOR SELECT TO authenticated
    USING (
        student_id = auth.uid()
        OR public.is_admin()
        OR public.is_trainer_for_attempt(id)
        OR (public.is_reviewer() AND review_status <> 'not_flagged')
    );

DROP POLICY IF EXISTS "attempts_admin_manage" ON public.attempts;
CREATE POLICY "attempts_admin_manage" ON public.attempts
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Prevent students from fabricating submission receipts directly
DROP POLICY IF EXISTS "submissions_insert" ON public.submissions;
DROP POLICY IF EXISTS "submissions_read" ON public.submissions;

DROP POLICY IF EXISTS "submissions_scoped_read" ON public.submissions;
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

DROP POLICY IF EXISTS "responses_scoped_read" ON public.responses;
CREATE POLICY "responses_scoped_read" ON public.responses
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = responses.attempt_id AND a.student_id = auth.uid())
        OR public.is_admin()
        OR public.is_trainer_for_attempt(attempt_id)
    );

DROP POLICY IF EXISTS "responses_student_insert_active" ON public.responses;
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

DROP POLICY IF EXISTS "responses_student_update_active" ON public.responses;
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
DROP POLICY IF EXISTS "monitoring_reviews_reviewer_write" ON public.monitoring_reviews;
CREATE POLICY "monitoring_reviews_reviewer_write" ON public.monitoring_reviews
    FOR INSERT TO authenticated
    WITH CHECK (public.is_reviewer() AND reviewer_id = auth.uid());

-- Tighten appeals: students can SELECT/INSERT own appeals, NOT modify status/closed_at
DROP POLICY IF EXISTS "appeals_student_access" ON public.appeals;
DROP POLICY IF EXISTS "appeals_scoped_read" ON public.appeals;
CREATE POLICY "appeals_scoped_read" ON public.appeals
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR public.is_admin() OR public.is_reviewer());

DROP POLICY IF EXISTS "appeals_student_insert" ON public.appeals;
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

DROP POLICY IF EXISTS "appeals_staff_update" ON public.appeals;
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

DROP POLICY IF EXISTS "sections_read_active_courses" ON public.course_sections;
CREATE POLICY "sections_read_active_courses" ON public.course_sections
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = course_sections.course_id AND c.status = 'active'
        )
    );

DROP POLICY IF EXISTS "materials_read_active_courses" ON public.section_materials;
CREATE POLICY "materials_read_active_courses" ON public.section_materials
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.course_sections cs
            JOIN public.courses c ON c.id = cs.course_id
            WHERE cs.id = section_materials.section_id AND c.status = 'active'
        )
    );

DROP POLICY IF EXISTS "links_read_active_courses" ON public.section_links;
CREATE POLICY "links_read_active_courses" ON public.section_links
    FOR SELECT TO authenticated
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.course_sections cs
            JOIN public.courses c ON c.id = cs.course_id
            WHERE cs.id = section_links.section_id AND c.status = 'active'
        )
    );

DROP POLICY IF EXISTS "attachments_read_active_courses" ON public.section_attachments;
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
DROP POLICY IF EXISTS "enrollments_student_manage_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_manage_own" ON public.student_enrollments
    FOR INSERT TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND status = 'enrolled'
        AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = student_enrollments.course_id AND c.status = 'active')
    );

DROP POLICY IF EXISTS "enrollments_student_update_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_update_own" ON public.student_enrollments
    FOR UPDATE TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (student_id = auth.uid() AND status IN ('enrolled', 'dropped'));

-- ------------------------------------------------------------------------------
-- 7. CRITICAL FIX: Isolate question_options.is_correct & Harden Exam System (00008)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "exam_sets_student_select" ON public.examination_sets;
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
DROP POLICY IF EXISTS "question_options_staff_only_read" ON public.question_options;
CREATE POLICY "question_options_staff_only_read" ON public.question_options
    FOR SELECT TO authenticated
    USING (public.is_trainer() OR public.is_admin());

-- Questions: Trainers/Admins or Students enrolled in active course for non-draft exams
DROP POLICY IF EXISTS "exam_questions_scoped_read" ON public.examination_questions;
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

DROP POLICY IF EXISTS "exam_attempts_admin_manage" ON public.examination_attempts;
CREATE POLICY "exam_attempts_admin_manage" ON public.examination_attempts
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Student Answers: Students can ONLY SELECT their own answers; Trainers/Admins can evaluate scoped attempts.
DROP POLICY IF EXISTS "student_answers_scoped_read" ON public.student_answers;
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

DROP POLICY IF EXISTS "student_answers_trainer_override" ON public.student_answers;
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
DROP POLICY IF EXISTS "reports_trainer_scoped" ON public.examination_reports;
CREATE POLICY "reports_trainer_scoped" ON public.examination_reports
    FOR ALL TO authenticated
    USING (public.is_admin() OR (public.is_trainer() AND trainer_id = auth.uid()))
    WITH CHECK (public.is_admin() OR (public.is_trainer() AND trainer_id = auth.uid()));

-- ------------------------------------------------------------------------------
-- 8. Harden Proctoring Tables (00009): Remove Direct Student Insert
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "proctoring_violations_student_insert_own" ON public.proctoring_violations;
DROP POLICY IF EXISTS "proctoring_alerts_admin_trainer" ON public.proctoring_alerts;

DROP POLICY IF EXISTS "proctoring_violations_reviewer_read" ON public.proctoring_violations;
CREATE POLICY "proctoring_violations_reviewer_read" ON public.proctoring_violations
    FOR SELECT TO authenticated
    USING (public.is_reviewer() OR public.is_admin());

DROP POLICY IF EXISTS "proctoring_alerts_admin_trainer" ON public.proctoring_alerts;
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
DROP POLICY IF EXISTS "appeals_scoped_read" ON public.appeals;
CREATE POLICY "appeals_scoped_read" ON public.appeals
    FOR SELECT TO authenticated
    USING (
        student_id = auth.uid() OR public.is_admin()
        OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid())
    );
DROP POLICY IF EXISTS "appeals_staff_update" ON public.appeals;
DROP POLICY IF EXISTS "appeals_staff_update" ON public.appeals;
CREATE POLICY "appeals_staff_update" ON public.appeals
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid()))
    WITH CHECK (public.is_admin() OR (public.is_reviewer() AND assigned_reviewer_id = auth.uid()));

DROP POLICY IF EXISTS "appeal_decisions_read" ON public.appeal_decisions;
DROP POLICY IF EXISTS "appeal_decisions_staff_manage" ON public.appeal_decisions;
DROP POLICY IF EXISTS "appeal_decisions_scoped_read" ON public.appeal_decisions;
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
DROP POLICY IF EXISTS "appeal_decisions_admin_manage" ON public.appeal_decisions;
CREATE POLICY "appeal_decisions_admin_manage" ON public.appeal_decisions
    FOR ALL TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "appeal_decisions_assigned_reviewer_insert" ON public.appeal_decisions;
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
DROP POLICY IF EXISTS "proctoring_reviews_assigned_read" ON public.proctoring_reviews;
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

-- >>> END 00010_p0_security_hardening.sql <<<

-- >>> BEGIN 00011_onboarding_and_trainer_provisioning.sql <<<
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

-- >>> END 00011_onboarding_and_trainer_provisioning.sql <<<

-- >>> BEGIN 00012_course_requests_and_assignments.sql <<<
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
DROP POLICY IF EXISTS "enrollments_student_manage_own" ON public.student_enrollments;
CREATE POLICY "enrollments_student_manage_own" ON public.student_enrollments
    FOR INSERT TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND status = 'enroll_requested'
        AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = student_enrollments.course_id AND c.status = 'active')
    );

DROP POLICY IF EXISTS "enrollments_student_update_own" ON public.student_enrollments;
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

-- >>> END 00012_course_requests_and_assignments.sql <<<

-- >>> BEGIN 00013_trainer_cohort_batch_scoping.sql <<<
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

-- >>> END 00013_trainer_cohort_batch_scoping.sql <<<

-- >>> BEGIN 00016_admin_remove_accounts.sql <<<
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
-- >>> END 00016_admin_remove_accounts.sql <<<

-- >>> BEGIN 00015_demo_proctor_student.sql <<<
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    v_user_id CONSTANT UUID := '45454545-4545-4545-4545-454545454545';
    v_email CONSTANT TEXT := 'demo.proctor.student@dataspace.academy';
    v_password CONSTANT TEXT := 'DemoProctor!2026';
BEGIN
    INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, phone_confirmed_at, raw_app_meta_data,
        raw_user_meta_data, is_super_admin, created_at, updated_at, last_sign_in_at
    )
    VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id, 'authenticated', 'authenticated', v_email,
        crypt(v_password, gen_salt('bf')),
        timezone('utc', now()), timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Demo Proctor Student","phone":"+919999990001","provisioned_by_admin":true}'::jsonb,
        false, timezone('utc', now()), timezone('utc', now()), timezone('utc', now())
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        encrypted_password = EXCLUDED.encrypted_password,
        email_confirmed_at = EXCLUDED.email_confirmed_at,
        phone_confirmed_at = EXCLUDED.phone_confirmed_at,
        raw_app_meta_data = EXCLUDED.raw_app_meta_data,
        raw_user_meta_data = EXCLUDED.raw_user_meta_data,
        updated_at = timezone('utc', now());

    INSERT INTO auth.identities (
        id, user_id, identity_data, provider, provider_id,
        last_sign_in_at, created_at, updated_at
    )
    VALUES (
        v_user_id, v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email),
        'email', v_user_id::text,
        timezone('utc', now()), timezone('utc', now()), timezone('utc', now())
    )
    ON CONFLICT (provider, provider_id) DO UPDATE SET
        identity_data = EXCLUDED.identity_data,
        user_id = EXCLUDED.user_id,
        updated_at = timezone('utc', now());
END $$;

INSERT INTO public.profiles (
    id, display_name, email, phone, role, is_active, approval_status,
    must_change_password, email_verified, phone_verified, batch_name
)
VALUES (
    '45454545-4545-4545-4545-454545454545',
    'Demo Proctor Student',
    'demo.proctor.student@dataspace.academy',
    '+919999990001',
    'student', true, 'approved', false, true, true, 'Proctoring Demo'
)
ON CONFLICT (id) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    role = 'student',
    is_active = true,
    approval_status = 'approved',
    locked_at = NULL,
    locked_reason = NULL,
    must_change_password = false,
    email_verified = true,
    phone_verified = true,
    batch_name = EXCLUDED.batch_name;

-- >>> END 00015_demo_proctor_student.sql <<<

