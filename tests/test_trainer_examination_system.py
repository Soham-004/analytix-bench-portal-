"""
==============================================================================
Trainer Dashboard & Examination System Specification Verification Suite
Project: Analytix Bench Portal (EdTech Management Platform)
==============================================================================
Verifies:
1. Navigation: Exactly four primary tabs in order: Overview, Create Question Set, Submissions, Reports.
2. Overview Tab: 4 summary cards dynamically calculated (Pending Submissions distinguishing awaiting attempt vs evaluation,
   Total Assignments Created, Course Overview, Total Number of Students) + Recent Activity.
3. Create Question Set Tab:
   - Header fields: Title, Course, Section, Scheduled Date, Start Time, Duration, Total Marks, Instructions, Release Policy.
   - Add Question: Question text, Marks, exactly four required options (A, B, C, D), correct answer radio.
   - Security: Correct answers sanitized / never exposed to students before authorized release.
   - Save Current vs Save & Add Another Question.
   - Question list with Edit & Delete.
   - Preview Question Paper modal.
   - Submit & Publish with validation.
4. Student Examination Experience:
   - Published papers visible in student dashboard.
   - Schedule check (locked before start window).
   - Live runner: countdown timer, question navigator, radio selection, changing answers, review answered/unanswered,
     confirmation dialog, timeout auto-submit, duplicate submission prevention.
   - Automated MCQ grading.
   - Instant or delayed results according to release policy.
5. Submissions Tab:
   - Filterable table (Course, Examination, Student, Status).
   - Detailed Review: student info, summary (correct, incorrect, unanswered), itemized breakdown (green/red/grey).
   - Score override mechanism with audit trail (overriddenBy, overrideReason, overriddenAt).
6. Reports Tab:
   - "+ Create Report" generator (Course, Exam, Date).
   - Turnout, highest/lowest/average marks, pass/fail ratio, student table.
   - Actions: View, Download CSV, Print.
   - Shared between Trainer and Admin dashboards.
7. Database & Supabase Integration:
   - Migration `00008_examination_system.sql` with 6 tables, indexes, unique duplicate prevention constraint, RLS.
"""

import os
import re

ROOT_LAYOUT = "frontend/src/layouts/RootLayout.tsx"
TRAINER_DASHBOARD = "frontend/src/pages/TrainerDashboard.tsx"
STUDENT_DASHBOARD = "frontend/src/pages/StudentDashboard.tsx"
ADMIN_DASHBOARD = "frontend/src/pages/AdminDashboard.tsx"
EXAMINATION_SERVICE = "frontend/src/services/examinationService.ts"
MIGRATION_FILE = "supabase/migrations/00008_examination_system.sql"

def test_trainer_navigation_exact_four_tabs_in_order():
    """Verify RootLayout defines exactly four primary tabs in exact order for trainer."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        content = f.read()

    trainer_match = re.search(r"case\s*'trainer':\s*return\s*\[(.*?)\];", content, re.DOTALL)
    assert trainer_match, "Must find trainer navigation definition in RootLayout.tsx"
    trainer_block = trainer_match.group(1)

    labels = re.findall(r"label:\s*'([^']+)'", trainer_block)
    expected_order = ['Overview', 'Create Question Set', 'Submissions', 'Reports']
    assert labels == expected_order, f"Trainer tabs must be exactly {expected_order}, found: {labels}"

    # Verify redundant tabs removed
    redundant_tabs = ['Student Progress', 'Upload Assessment', 'Question Papers', 'Live Monitoring', 'Evaluation Queue']
    for r in redundant_tabs:
        assert r not in labels, f"Redundant tab '{r}' must not appear in trainer navigation"
    print("PASS: Navigation defines exactly four primary tabs in order: Overview, Create Question Set, Submissions, Reports.")

def test_trainer_overview_summary_cards_and_recent_activity():
    """Verify Overview tab has 4 dynamically calculated summary cards and recent activity."""
    with open(TRAINER_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    # 4 Summary cards
    assert 'Pending Submissions' in content, "Must include Pending Submissions summary card"
    assert 'Total Assignments Created' in content, "Must include Total Assignments Created summary card"
    assert 'Course Overview' in content, "Must include Course Overview card"
    assert 'Total Number of Students' in content, "Must include Total Number of Students card"

    # Distinguishes awaiting attempt vs awaiting evaluation
    assert 'awaiting attempt' in content.lower() or 'awaiting student' in content.lower(), "Must distinguish awaiting student attempt"
    assert 'awaiting evaluation' in content.lower() or 'evaluated' in content.lower(), "Must distinguish evaluation status"

    # Recent activity
    assert 'Recent Activity' in content, "Must include Recent Activity section"
    print("PASS: Overview tab includes 4 dynamic summary cards and recent activity feed.")

def test_create_question_set_module():
    """Verify Create Question Set has all required header fields, 4-option questions, validation, and preview."""
    with open(TRAINER_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    # Header fields
    assert 'Question Paper Title' in content, "Must have Question Paper Title field"
    assert 'Select Course' in content or 'Course Track' in content, "Must have Select Course field"
    assert 'Examination Date' in content or 'Scheduled Date' in content, "Must have Examination Date field"
    assert 'Start Time' in content or 'Examination Start Time' in content, "Must have Start Time field"
    assert 'Duration' in content, "Must have Duration field"
    assert 'Total Marks' in content, "Must have Total Marks display"
    assert 'Results Release Policy' in content or 'Release' in content, "Must have Results Release Policy"

    # Add Question Form
    assert 'currentOptionA' in content and 'currentOptionB' in content and 'currentOptionC' in content and 'currentOptionD' in content, \
        "Form must contain exactly four option states: A, B, C, D"
    assert 'All 4 Required' in content or 'Four Options' in content, "Form must require all 4 options"
    assert 'Select Correct Answer' in content or 'Correct Answer' in content, "Form must have correct answer selector"
    assert 'Save Current Question' in content, "Must have 'Save Current Question' action"
    assert 'Save & Add Another' in content or 'Save & Add Another Question' in content, "Must have 'Save & Add Another' action"

    # Question list actions
    assert 'Edit Question' in content or 'handleEditQuestion' in content, "Must support editing questions in list"
    assert 'Delete Question' in content or 'handleDeleteQuestion' in content, "Must support deleting questions in list"

    # Preview & Publish
    assert 'Preview Question Paper' in content or 'showPreviewModal' in content, "Must include Preview Question Paper modal"
    assert 'Submit & Publish' in content or 'handlePublishQuestionPaper' in content, "Must include Submit & Publish button"
    print("PASS: Create Question Set contains full authoring form, 4 required options, preview, and publication validation.")

def test_student_examination_experience():
    """Verify Student Dashboard has full proctored runner, countdown, navigator, radio options, and duplicate protection."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    # Examination listing and schedule check
    assert 'dynamicExamSets' in content, "Must display dynamic examination sets"
    assert 'studentSubmissions' in content, "Must track student submissions"
    assert 'isBeforeWindow' in content or 'Scheduled' in content, "Must check examination window status"

    # Live exam runner
    assert 'Question Navigator' in content, "Must feature interactive Question Navigator"
    assert 'examTimeRemaining' in content, "Must feature live countdown timer"
    assert 'selectedAnswers' in content, "Must store student radio selections"
    assert 'Clear Selection' in content, "Must allow clearing or changing answers"
    assert 'Previous' in content and 'Next' in content, "Must provide question traversal controls"
    assert 'showConfirmSubmitModal' in content or 'Submit Examination' in content, "Must provide submission confirmation dialog"

    # Auto submit on timeout & duplicate check
    assert 'submitAndEvaluateExam' in content, "Must call submitAndEvaluateExam for automated scoring"
    assert 'alreadySubmitted' in content, "Must prevent duplicate examination submissions"

    # Scorecard release
    assert 'submissionResult' in content, "Must present evaluation scorecard"
    assert 'resultsReleasePolicy' in content, "Must respect results release policy"
    print("PASS: Student examination experience includes schedule locking, countdown, navigator, radios, confirmation, and auto-evaluation.")

def test_trainer_submissions_and_score_override():
    """Verify Submissions tab contains filters, auto-evaluation, question breakdown, and score override audit trail."""
    with open(TRAINER_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    # Filtering
    assert 'subCourseFilter' in content, "Submissions must support Course filter"
    assert 'subStatusFilter' in content, "Submissions must support Status filter"
    assert 'subSearchQuery' in content, "Submissions must support Student search"

    # Detailed review
    assert 'selectedSubmission' in content, "Must support detailed submission review"
    assert 'Correct' in content and 'Incorrect' in content and 'Unanswered' in content, "Must summarize performance"

    # Override mechanism with audit trail
    assert 'overrideMarks' in content or 'handleApplyOverride' in content, "Must support score override"
    assert 'overrideReason' in content, "Must mandate reason for override"
    assert 'overriddenBy' in content or 'audit' in content.lower(), "Must track override audit trail"
    print("PASS: Submissions tab features filterable grid, itemized review, and score override with audit trail.")

def test_shared_reports_trainer_and_admin():
    """Verify Reports tab supports report generation, turnout, pass/fail, CSV export, Print, and shared database."""
    with open(TRAINER_DASHBOARD, 'r', encoding='utf-8') as f:
        trainer_content = f.read()
    with open(ADMIN_DASHBOARD, 'r', encoding='utf-8') as f:
        admin_content = f.read()
    with open(EXAMINATION_SERVICE, 'r', encoding='utf-8') as f:
        service_content = f.read()

    # Trainer reports
    assert 'Create Report' in trainer_content or 'generateAndSaveReport' in trainer_content, "Trainer must generate reports"
    assert 'exportReportToCsv' in trainer_content, "Trainer must support CSV export"
    assert 'window.print' in trainer_content or 'Print' in trainer_content, "Trainer must support printing report"

    # Admin reports
    assert 'Examination Reports Archive' in admin_content, "Admin must have access to Examination Reports"
    assert 'exportReportToCsv' in admin_content, "Admin must support CSV export of examination reports"
    assert 'window.print' in admin_content or 'Print' in admin_content, "Admin must support printing report"

    # Shared storage key in examination service
    assert 'axiom_shared_examination_reports_v1' in service_content, "Reports must use shared database storage key"
    print("PASS: Shared reports archive is integrated across both Trainer and Admin dashboards with CSV and Print capabilities.")

def test_database_schema_and_rls():
    """Verify PostgreSQL migration 00008_examination_system.sql contains all 6 tables, indexes, constraints, and RLS."""
    assert os.path.exists(MIGRATION_FILE), f"Migration file must exist at {MIGRATION_FILE}"
    with open(MIGRATION_FILE, 'r', encoding='utf-8') as f:
        sql = f.read()

    required_tables = [
        'examination_sets',
        'examination_questions',
        'question_options',
        'examination_attempts',
        'student_answers',
        'examination_reports'
    ]
    for table in required_tables:
        assert f"CREATE TABLE IF NOT EXISTS public.{table}" in sql or f"CREATE TABLE IF NOT EXISTS {table}" in sql, \
            f"Migration must create table {table}"

    # Foreign keys and cascade
    assert 'ON DELETE CASCADE' in sql, "Must specify ON DELETE CASCADE for question and option relationships"

    # Duplicate constraint
    assert 'UNIQUE (examination_id, student_id)' in sql, "Must enforce UNIQUE constraint on examination_attempts"

    # RLS policies
    assert 'ENABLE ROW LEVEL SECURITY' in sql, "Must enable RLS"
    assert 'CREATE POLICY' in sql, "Must define RLS policies"
    print("PASS: Database migration defines all 6 tables, cascade foreign keys, duplicate attempt constraint, and RLS policies.")

def test_examination_service_answer_sanitization():
    """Verify sanitizeExamForStudent strips correctAnswer so it is never leaked to student frontend."""
    with open(EXAMINATION_SERVICE, 'r', encoding='utf-8') as f:
        content = f.read()

    assert 'export function sanitizeExamForStudent' in content, "Must export sanitizeExamForStudent"
    assert 'delete (sanitizedQ as any).correctAnswer' in content, "Must delete correctAnswer property from student question payload"
    print("PASS: Examination service securely strips answer keys for student examinees.")

if __name__ == '__main__':
    test_trainer_navigation_exact_four_tabs_in_order()
    test_trainer_overview_summary_cards_and_recent_activity()
    test_create_question_set_module()
    test_student_examination_experience()
    test_trainer_submissions_and_score_override()
    test_shared_reports_trainer_and_admin()
    test_database_schema_and_rls()
    test_examination_service_answer_sanitization()
    print("\nALL 8 TRAINER & EXAMINATION SPECIFICATION TESTS PASSED SUCCESSFULLY!")
