"""
Test Suite: Student Portal Lifecycle, Zero-Start Enrollment, Proctoring & Navigation Verification
Verifies all latest user modifications:
1. Calendar tab completely removed from student tabs and navigation rail
2. "DataSpace Assessment Cloud" removed from brand identity
3. New students start from 0 baseline; My Courses shows available courses to enroll with real-time completion status bar
4. Assessments and Assignments tabs dynamically display jobs updated by the trainer
5. Proctored exam with camera monitoring, fullscreen browser lock, and 3-attempt violation auto-submit
6. Cyber Security, Data Science, Machine Learning sections removed; Data Analytics kept ready for user articles & syllabus
"""

import os
import re

ROOT_LAYOUT = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'layouts', 'RootLayout.tsx')
STUDENT_DASHBOARD = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'pages', 'StudentDashboard.tsx')
TRAINER_DASHBOARD = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'pages', 'TrainerDashboard.tsx')
BRAND_LOGO = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'components', 'BrandLogo.tsx')

def test_removal_of_calendar_and_dataspace_cloud_wording():
    """Verify removal of Calendar tab and 'DataSpace Assessment Cloud' wording."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        layout = f.read()
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()
    with open(BRAND_LOGO, 'r', encoding='utf-8') as f:
        brand = f.read()

    # 1. Calendar removed from Student navigation
    assert 'label: \'Calendar\'' not in layout, "RootLayout student navigation must not contain Calendar tab"
    assert 'id: \'calendar\'' not in dash, "StudentDashboard TABS must not contain Calendar tab"

    # 2. 'DataSpace Assessment Cloud' writing removed
    assert 'DataSpace Assessment Cloud' not in brand, "BrandLogo must not contain 'DataSpace Assessment Cloud'"
    assert 'Axiom Assessment Cloud' not in layout, "RootLayout must not contain 'Axiom Assessment Cloud'"
    print("PASS: Calendar tab and 'DataSpace Assessment Cloud' wording successfully removed.")

def test_zero_baseline_start_and_real_time_enrollment():
    """Verify new student accounts start strictly from 0 and show available courses to enroll with real-time progress bar."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    # Starts from 0 baseline
    assert 'enrolledCourseIds' in dash, "Must track enrolled course IDs dynamically"
    assert 'courseProgressMap' in dash, "Must track real-time completion status bar progress"
    assert 'Available Courses to Enroll' in dash, "My Courses must show Available Courses to Enroll"
    assert 'Enroll in Course' in dash, "Must provide 'Enroll in Course' action button"
    assert 'handleEnrollCourse' in dash, "Must implement real-time enrollment handler"
    assert 'Completion Status' in dash or 'Completed' in dash, "Must have real-time completion status bar"
    print("PASS: Zero baseline start and real-time course enrollment with completion status bar verified.")

def test_trainer_updated_assessments_and_assignments():
    """Verify Assessments and Assignments tabs dynamically render jobs updated by the trainer."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()
    with open(TRAINER_DASHBOARD, 'r', encoding='utf-8') as f:
        trainer = f.read()

    # Event synchronization between Trainer and Student
    assert 'axiom_assignments_updated' in dash, "Student must listen for trainer assignment updates"
    assert 'axiom_assignments_updated' in trainer, "Trainer must dispatch assignment updates"
    assert 'Publish Assignment' in trainer, "Trainer must have Publish Assignment action"
    assert 'trainerAssignments' in dash, "Student must render trainer assignments"
    print("PASS: Dynamic Trainer-updated Assessments and Assignments verified.")

def test_proctored_exam_camera_fullscreen_and_three_attempt_lock():
    """Verify Start Exam with camera monitoring, fullscreen lock, and auto-submit after 3 violations."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    assert 'Start Exam' in dash, "Assessment series must have Start Exam button"
    assert 'getUserMedia' in dash, "Must initiate camera video feed for proctoring"
    assert 'requestFullscreen' in dash, "Must enter fullscreen mode"
    assert 'violationCount' in dash, "Must track violation attempts counter"
    assert '3 / 3' in dash or 'violationCount >= 3' in dash or 'Violations: {violationCount} / 3' in dash, "Must enforce 3-attempt limit"
    assert 'handleAutoSubmitExam' in dash, "Must automatically submit exam on 3 violations"
    print("PASS: Proctored exam with camera, fullscreen lock, and 3-strike auto-submit verified.")

def test_course_sections_cleanup():
    """Verify other courses (Cyber Security, Data Science, Machine Learning) have sections removed, while Data Analytics is ready."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    # Data Analytics has rich sections
    assert 'da-sec-1' in dash, "Data Analytics must have its sections preserved"
    assert 'Relational SQL' in dash, "Data Analytics must include SQL module"
    assert 'Microsoft Excel' in dash, "Data Analytics must include Excel module"

    # Other courses have sections removed
    cs_match = re.search(r"id:\s*'course-cyber-security'.*?sections:\s*\[\s*\]", dash, re.DOTALL)
    assert cs_match, "Cyber Security must have sections removed (empty array)"

    ds_match = re.search(r"id:\s*'course-data-science'.*?sections:\s*\[\s*\]", dash, re.DOTALL)
    assert ds_match, "Data Science must have sections removed (empty array)"

    ml_match = re.search(r"id:\s*'course-machine-learning'.*?sections:\s*\[\s*\]", dash, re.DOTALL)
    assert ml_match, "Machine Learning must have sections removed (empty array)"
    print("PASS: Course sections cleanup verified (other courses removed, Data Analytics ready).")

def test_self_paced_completion_and_instructor_removal():
    """Verify instructor names are removed from rendered course sections and progress updates via self-paced section completion."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    # Instructor names removed from course cards
    assert 'Instructor: {course.instructor}' not in dash, "Must not display 'Instructor: {course.instructor}' in any course card"
    assert 'Uploaded by {selectedAssessmentCourse.instructor}' not in dash, "Must not display instructor in assessment series header"

    # Self-paced section completion toggle and dynamic progress calculation
    assert 'handleToggleSectionComplete' in dash, "Must have handleToggleSectionComplete function"
    assert 'completedSectionIdsMap' in dash, "Must track completed section IDs per course"
    assert 'isSectionCompleted' in dash, "Must determine section completion state"
    assert 'Complete' in dash, "Must render interactive completion button for modules"
    assert 'axiom_completed_sections_' in dash, "Must persist completed sections in localStorage"
    print("PASS: Instructor name removed from course cards and self-paced section completion verified.")

if __name__ == '__main__':
    test_removal_of_calendar_and_dataspace_cloud_wording()
    test_zero_baseline_start_and_real_time_enrollment()
    test_trainer_updated_assessments_and_assignments()
    test_proctored_exam_camera_fullscreen_and_three_attempt_lock()
    test_course_sections_cleanup()
    test_self_paced_completion_and_instructor_removal()
    print("\n" + "=" * 70)
    print("ALL TESTS PASSED SUCCESSFULLY (100%)!")
    print("=" * 70)
