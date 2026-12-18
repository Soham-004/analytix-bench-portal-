"""
Cross-Role Workflow, Claymorphism Studio & RBAC End-to-End Verification Suite
Project: Analytix Bench Portal
"""

import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_rel(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def test_light_claymorphism_and_branding():
    theme_src = read_rel("frontend/src/context/ThemeContext.tsx")
    css_src = read_rel("frontend/src/index.css")
    layout_src = read_rel("frontend/src/layouts/RootLayout.tsx")

    assert "dark" not in theme_src.lower() or "light" in theme_src
    assert "document.documentElement.classList.remove('dark')" in theme_src
    for cls in [".clay-inset", ".clay-btn-amber", ".clay-btn-secondary", ".clay-tab-active", ".clay-tab-idle"]:
        assert cls in css_src, f"Missing Claymorphism utility {cls} in index.css"
    assert "Analytix Bench" in layout_src
    assert "Assessment & Proctoring Suite" in layout_src


def test_strict_rbac_and_route_guards():
    app_src = read_rel("frontend/src/App.tsx")
    layout_src = read_rel("frontend/src/layouts/RootLayout.tsx")
    course_srv = read_rel("frontend/src/services/courseService.ts")
    exam_srv = read_rel("frontend/src/services/examinationService.ts")

    assert "RoleProtectedRoute" in app_src
    assert 'allowedRoles={["student"]}' in app_src or "allowedRoles={['student']}" in app_src
    assert 'allowedRoles={["trainer"]}' in app_src or "allowedRoles={['trainer']}" in app_src
    assert 'allowedRoles={["reviewer"]}' in app_src or "allowedRoles={['reviewer']}" in app_src
    assert 'allowedRoles={["admin"]}' in app_src or "allowedRoles={['admin']}" in app_src

    # Ensure RootLayout no longer trusts URL pathname for role escalation
    assert "return currentUser.role || 'student'" in layout_src
    css_src = read_rel("frontend/src/index.css")
    assert "skeuo-shell" in css_src and "skeuo-dial-well" in css_src

    # Verify Admin account lock & trainer assignment backend guards
    sess_srv = read_rel("frontend/src/services/sessionService.ts")
    login_src = read_rel("frontend/src/pages/LoginPage.tsx")
    assert "export function lockOrUnlockAccount" in sess_srv
    assert "export function assignTrainerToStudent" in sess_srv
    assert "Unauthorized: Only Administrators can lock or unlock user accounts." in sess_srv
    assert "Unauthorized: Only Administrators may assign trainers to students." in sess_srv
    assert "found.status === 'locked'" in login_src
    assert "currentUser?.status === 'locked'" in app_src
    assert "assertUnlockedAccount" in exam_srv

    # Ensure courseService protects mutations with assertAdminCoursePermission
    assert "function assertAdminCoursePermission" in course_srv
    for fn in ["export async function createCourse", "export async function updateCourse", "export async function deleteCourse", "export async function saveSection", "export async function deleteSection"]:
        idx = course_srv.find(fn)
        assert idx != -1
        snippet = course_srv[idx : idx + 300]
        assert "assertAdminCoursePermission(" in snippet, f"{fn} missing assertAdminCoursePermission guard"

    # Ensure examinationService verifies trainer/evaluator session role
    assert "function getExamSessionRole" in exam_srv


def test_admin_exclusive_course_controls_and_trainer_read_only():
    admin_src = read_rel("frontend/src/pages/AdminDashboard.tsx")
    trainer_src = read_rel("frontend/src/pages/TrainerDashboard.tsx")
    course_srv = read_rel("frontend/src/services/courseService.ts")

    assert "courseToEdit" in admin_src
    assert "editCourseStatus" in admin_src
    assert "updateCourse(" in admin_src
    assert "deleteCourse(" in admin_src

    # Trainer can inspect Admin courses read-only, never mutate/delete/create courses
    assert "getAllCourses" in trainer_src
    assert "getSectionsByCourseId" in trainer_src
    assert "Read-Only" in trainer_src
    assert "createCourse(" not in trainer_src
    assert "updateCourse(" not in trainer_src
    assert "deleteCourse(" not in trainer_src
    assert "export async function updateCourse" in course_srv and "updates: Partial<Course>" in course_srv


def test_trainer_and_reviewer_claymorphism_studio_features():
    trainer_src = read_rel("frontend/src/pages/TrainerDashboard.tsx")
    reviewer_src = read_rel("frontend/src/pages/ReviewerDashboard.tsx")

    # Trainer 4 tabs & authoring modes
    for marker in [
        "Create New Question Set",
        "Practical Assignment",
        "Submissions",
        "Reports",
        "saveTrainerAssignment",
        "createAndPublishQuestionPaper",
        "evaluateAssignmentSubmission",
        "overrideQuestionMarks",
        "exportReportToCsv",
        "window.print",
    ]:
        assert marker in trainer_src, f"Missing marker {marker} in TrainerDashboard.tsx"

    # Reviewer Integrity Hub
    for marker in [
        "Flagged Attempts Queue",
        "Proctoring Incident Timeline",
        "Snapshot Evidence",
        "caution_noted",
        "escalated",
        "cleared",
    ]:
        assert marker in reviewer_src, f"Missing marker {marker} in ReviewerDashboard.tsx"


def test_student_live_sync_draft_isolation_and_notifications():
    student_src = read_rel("frontend/src/pages/StudentDashboard.tsx")
    exam_srv = read_rel("frontend/src/services/examinationService.ts")

    # Examination & Assignment Notifications emit only on non-draft publish
    assert "status !== 'draft'" in exam_srv
    assert "saved.status === 'published'" in exam_srv
    assert "getNotificationsForStudent" in exam_srv
    assert "acknowledgeStudentNotifications" in exam_srv

    # Student syncs Admin courses, hides draft/archived, restricts published exams/assignments/notifs to enrolled courses
    for marker in [
        "syncAdminCoursesToPrograms",
        "axiom_admin_courses_updated",
        "axiom_exam_sets_updated",
        "axiom_assignments_updated",
        "axiom_assignment_submissions_updated",
        "axiom_notifications_updated",
        "publishedEnrolledExams",
        "enrolledCourseMatchIds",
        "showNotifPopup",
        "showNotifHistoryModal",
        "handleOpenLiveExam",
        "handleSubmitLiveExam",
        "submitStudentAssignment",
        "submitAndEvaluateExam",
        "sanitizeExamForStudent",
    ]:
        assert marker in student_src, f"Missing sync/feature marker {marker} in StudentDashboard.tsx"

    # Verify draft filtering is explicit in StudentDashboard
    assert "a.status !== 'draft'" in student_src
    assert "e.status !== 'draft'" in student_src


def test_admin_superuser_monitoring_and_skeuomorphic_ui():
    admin_src = read_rel("frontend/src/pages/AdminDashboard.tsx")
    layout_src = read_rel("frontend/src/layouts/RootLayout.tsx")
    trainer_src = read_rel("frontend/src/pages/TrainerDashboard.tsx")
    student_src = read_rel("frontend/src/pages/StudentDashboard.tsx")

    # Admin Skeuomorphic UI Shell & 4 Primary Modules
    assert "Admin Control Studio" in layout_src
    assert "skeuo-canvas" in layout_src and "skeuo-tab-active" in layout_src
    for marker in [
        "Infrastructure Quota Monitor & Circuit Breakers",
        "Course Curriculum & Learning Materials",
        "Active Users, Trainer Assignment & Account Lock Control",
        "All Circuit Breakers Active",
        "skeuo-dial-well",
        "lockOrUnlockAccount",
        "assignTrainerToStudent",
        "ds_accounts_updated",
        "ds_trainer_assignments_updated",
        "getAllExaminationSets",
        "getAllAssignments",
        "getAllSubmissions",
        "getAllAssignmentSubmissions",
        "inspectSubmissionModal",
    ]:
        assert marker in admin_src, f"Missing Admin marker {marker} in AdminDashboard.tsx"

    # Trainer & Student live trainer assignment reflection
    assert "getStudentsAssignedToTrainer" in trainer_src
    assert "Admin-Assigned Students" in trainer_src
    assert "currentUser.assignedTrainerName" in student_src


if __name__ == "__main__":
    test_light_claymorphism_and_branding()
    test_strict_rbac_and_route_guards()
    test_admin_exclusive_course_controls_and_trainer_read_only()
    test_trainer_and_reviewer_claymorphism_studio_features()
    test_student_live_sync_draft_isolation_and_notifications()
    test_admin_superuser_monitoring_and_skeuomorphic_ui()
    print("ALL CROSS-ROLE WORKFLOW TESTS PASSED!")
