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
CREATE POLICY "profiles_read_own" ON profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR is_admin() OR is_trainer() OR is_reviewer());

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid() AND role = (SELECT role FROM profiles WHERE id = auth.uid())); -- Prevent self-role-escalation

CREATE POLICY "profiles_admin_all" ON profiles
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 4. Cohorts & Memberships Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "cohorts_read_members" ON cohorts
    FOR SELECT TO authenticated
    USING (
        is_admin() OR is_trainer() OR
        EXISTS (SELECT 1 FROM cohort_memberships WHERE cohort_id = cohorts.id AND user_id = auth.uid())
    );

CREATE POLICY "cohorts_admin_all" ON cohorts
    FOR ALL TO authenticated
    USING (is_admin());

CREATE POLICY "cohort_memberships_read" ON cohort_memberships
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR is_admin() OR is_trainer());

CREATE POLICY "cohort_memberships_admin_all" ON cohort_memberships
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 5. Questions & Question Versions Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "questions_read" ON questions
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin());

CREATE POLICY "questions_trainer_manage" ON questions
    FOR ALL TO authenticated
    USING (is_trainer())
    WITH CHECK (is_trainer());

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

CREATE POLICY "question_versions_trainer_manage" ON question_versions
    FOR ALL TO authenticated
    USING (is_trainer() AND is_published = false)
    WITH CHECK (is_trainer());

-- ------------------------------------------------------------------------------
-- 6. Protected Answer Keys (CRITICAL: ZERO Student SELECT)
-- ------------------------------------------------------------------------------
CREATE POLICY "protected_keys_staff_read" ON protected_answer_keys
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin());

CREATE POLICY "protected_keys_trainer_manage" ON protected_answer_keys
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin())
    WITH CHECK (is_trainer() OR is_admin());

-- ------------------------------------------------------------------------------
-- 7. Assessments & Assessment Versions
-- ------------------------------------------------------------------------------
CREATE POLICY "assessments_staff_manage" ON assessments
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

CREATE POLICY "assessments_student_read" ON assessments
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM assignments ass
        JOIN assessment_versions av ON av.id = ass.assessment_version_id
        LEFT JOIN cohort_memberships cm ON cm.cohort_id = ass.cohort_id
        WHERE av.assessment_id = assessments.id
        AND (ass.student_id = auth.uid() OR cm.user_id = auth.uid())
    ));

CREATE POLICY "assessment_versions_staff_manage" ON assessment_versions
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

CREATE POLICY "assessment_versions_student_read" ON assessment_versions
    FOR SELECT TO authenticated
    USING (is_published = true AND EXISTS (
        SELECT 1 FROM assignments ass
        LEFT JOIN cohort_memberships cm ON cm.cohort_id = ass.cohort_id
        WHERE ass.assessment_version_id = assessment_versions.id
        AND (ass.student_id = auth.uid() OR cm.user_id = auth.uid())
    ));

CREATE POLICY "assessment_questions_read" ON assessment_questions
    FOR SELECT TO authenticated
    USING (is_trainer() OR is_admin() OR EXISTS (
        SELECT 1 FROM attempts
        WHERE attempts.assessment_version_id = assessment_questions.assessment_version_id
        AND attempts.student_id = auth.uid()
    ));

CREATE POLICY "assessment_questions_staff_manage" ON assessment_questions
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin());

-- ------------------------------------------------------------------------------
-- 8. Assignments & Accommodations
-- ------------------------------------------------------------------------------
CREATE POLICY "assignments_read" ON assignments
    FOR SELECT TO authenticated
    USING (
        is_admin() OR is_trainer() OR
        student_id = auth.uid() OR
        EXISTS (SELECT 1 FROM cohort_memberships WHERE cohort_id = assignments.cohort_id AND user_id = auth.uid())
    );

CREATE POLICY "assignments_admin_manage" ON assignments
    FOR ALL TO authenticated
    USING (is_admin());

CREATE POLICY "accommodations_read" ON accommodations
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR is_admin() OR is_trainer());

CREATE POLICY "accommodations_admin_manage" ON accommodations
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 9. Attempts
-- ------------------------------------------------------------------------------
CREATE POLICY "attempts_student_read" ON attempts
    FOR SELECT TO authenticated
    USING (student_id = auth.uid() OR is_trainer() OR is_reviewer() OR is_admin());

CREATE POLICY "attempts_student_insert" ON attempts
    FOR INSERT TO authenticated
    WITH CHECK (student_id = auth.uid());

CREATE POLICY "attempts_student_update" ON attempts
    FOR UPDATE TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (student_id = auth.uid());

CREATE POLICY "attempts_admin_all" ON attempts
    FOR ALL TO authenticated
    USING (is_admin());

-- ------------------------------------------------------------------------------
-- 10. Responses
-- ------------------------------------------------------------------------------
CREATE POLICY "responses_student_read" ON responses
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = responses.attempt_id AND attempts.student_id = auth.uid())
        OR is_trainer() OR is_admin()
    );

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
CREATE POLICY "submission_files_student_read" ON submission_files
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submission_files.attempt_id AND attempts.student_id = auth.uid())
        OR is_trainer() OR is_admin()
    );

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

CREATE POLICY "submissions_read" ON submissions
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submissions.attempt_id AND attempts.student_id = auth.uid())
        OR is_admin() OR is_trainer()
    );

CREATE POLICY "submissions_insert" ON submissions
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = submissions.attempt_id AND attempts.student_id = auth.uid())
    );

-- ------------------------------------------------------------------------------
-- 12. Monitoring Events & Human Reviews
-- ------------------------------------------------------------------------------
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

CREATE POLICY "monitoring_events_staff_read" ON monitoring_events
    FOR SELECT TO authenticated
    USING (is_reviewer() OR is_admin());

CREATE POLICY "monitoring_reviews_read" ON monitoring_reviews
    FOR SELECT TO authenticated
    USING (is_reviewer() OR is_admin());

CREATE POLICY "monitoring_reviews_reviewer_write" ON monitoring_reviews
    FOR INSERT TO authenticated
    WITH CHECK (is_reviewer());

-- ------------------------------------------------------------------------------
-- 13. Grades & Result Releases
-- ------------------------------------------------------------------------------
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

CREATE POLICY "grades_trainer_manage" ON grades
    FOR ALL TO authenticated
    USING (is_trainer() OR is_admin())
    WITH CHECK (is_trainer() OR is_admin());

CREATE POLICY "result_releases_read" ON result_releases
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM attempts WHERE attempts.id = result_releases.attempt_id AND attempts.student_id = auth.uid())
        OR is_admin() OR is_trainer()
    );

CREATE POLICY "result_releases_admin_manage" ON result_releases
    FOR ALL TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- ------------------------------------------------------------------------------
-- 14. Appeals & Decisions
-- ------------------------------------------------------------------------------
CREATE POLICY "appeals_student_access" ON appeals
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR is_admin() OR is_reviewer())
    WITH CHECK (student_id = auth.uid() OR is_admin());

CREATE POLICY "appeal_decisions_read" ON appeal_decisions
    FOR SELECT TO authenticated
    USING (
        EXISTS (SELECT 1 FROM appeals WHERE appeals.id = appeal_decisions.appeal_id AND appeals.student_id = auth.uid())
        OR is_admin() OR is_reviewer()
    );

CREATE POLICY "appeal_decisions_staff_manage" ON appeal_decisions
    FOR ALL TO authenticated
    USING (is_admin() OR is_reviewer());

-- ------------------------------------------------------------------------------
-- 15. Audit Logs (Append-Only) & Consent Records
-- ------------------------------------------------------------------------------
CREATE POLICY "audit_logs_admin_read" ON audit_logs
    FOR SELECT TO authenticated
    USING (is_admin());

CREATE POLICY "consent_records_student" ON consent_records
    FOR ALL TO authenticated
    USING (student_id = auth.uid() OR is_admin())
    WITH CHECK (student_id = auth.uid());
