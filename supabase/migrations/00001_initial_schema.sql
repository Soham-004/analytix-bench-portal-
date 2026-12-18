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
CREATE TYPE user_role AS ENUM (
    'student',
    'trainer',
    'reviewer',
    'admin',
    'product_owner'
);

CREATE TYPE domain_subject AS ENUM (
    'excel',
    'sql',
    'power_bi',
    'python'
);

CREATE TYPE difficulty_level AS ENUM (
    'beginner',
    'medium',
    'advanced'
);

CREATE TYPE question_type AS ENUM (
    'mcq_single',
    'mcq_multi',
    'short_answer',
    'practical_upload'
);

CREATE TYPE attempt_status AS ENUM (
    'in_progress',
    'submitted',
    'expired'
);

CREATE TYPE grading_status AS ENUM (
    'unmarked',
    'partially_marked',
    'marked'
);

CREATE TYPE review_status AS ENUM (
    'not_flagged',
    'flagged_pending_review',
    'cleared',
    'caution_noted',
    'escalated'
);

CREATE TYPE monitoring_event_type AS ENUM (
    'face_absent',
    'multiple_faces',
    'significant_movement',
    'tab_hidden',
    'camera_interrupted'
);

CREATE TYPE review_decision AS ENUM (
    'cleared',
    'caution_noted',
    'escalated'
);

CREATE TYPE appeal_status AS ENUM (
    'submitted',
    'under_review',
    'resolved',
    'rejected'
);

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

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at_column();
