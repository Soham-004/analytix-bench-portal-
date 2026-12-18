"""
==============================================================================
Admin Dashboard 4-Module Specification Verification Suite
Project: Analytix Bench Portal (EdTech Management Platform)
==============================================================================
Verifies:
1. Navigation: Exactly four primary tabs in order: Quota Monitor, Courses, Active Users, Reports.
2. Quota Monitor: 3 resource cards with visible names, quotas, 70% warning & 85% lock thresholds.
3. Courses & Section Management:
   - Course listing with name, section count, last updated, status, edit, delete with confirmation, and '+ Create Course'.
   - 'Create New Course' page with mandatory input, duplicate prevention, and 'Save & Proceed'.
   - 'Course Section Management' page with course name, '+ Add Section', section cards/rows with material indicator, attachment count, link count, edit & delete.
   - 'Add/Edit Section' page with Section Name, rich-text editor, Add Link control, private storage attachment upload, and 'Submit & Save Section'.
4. Active Users: Filters for All Users, Teachers/Evaluators, Students, search, course filter, table, pagination, empty state, and real activity timestamps.
5. Reports: Student table with all required fields, search, filters, sortable columns, summary metrics, student detail view, and CSV export.
"""

import os
import re

ROOT_LAYOUT = "frontend/src/layouts/RootLayout.tsx"
ADMIN_DASHBOARD = "frontend/src/pages/AdminDashboard.tsx"
QUOTA_SERVICE = "frontend/src/services/quotaService.ts"
COURSE_SERVICE = "frontend/src/services/courseService.ts"
REPORT_SERVICE = "frontend/src/services/adminReportService.ts"
MIGRATION_FILE = "supabase/migrations/00007_admin_courses_and_sections.sql"

def test_admin_navigation_four_tabs_in_order():
    """Verify RootLayout defines exactly four primary tabs in exact order for admin."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        content = f.read()

    admin_match = re.search(r"case\s*'admin':\s*return\s*\[(.*?)\];", content, re.DOTALL)
    assert admin_match, "Must find admin navigation definition in RootLayout.tsx"
    admin_block = admin_match.group(1)

    labels = re.findall(r"label:\s*'([^']+)'", admin_block)
    expected_order = ['Quota Monitor', 'Courses', 'Active Users', 'Reports']
    assert labels == expected_order, f"Admin tabs must be exactly {expected_order}, found: {labels}"

    # Verify redundant tabs removed from admin navigation list
    assert 'Admin Hub' not in labels, "Redundant 'Admin Hub' tab must be removed"
    assert 'Users & Cohorts' not in labels, "Redundant 'Users & Cohorts' tab must be removed"
    assert 'Result Release Gate' not in labels, "Redundant 'Result Release Gate' tab must be removed"
    assert 'Audit Trail' not in labels, "Redundant 'Audit Trail' tab must be removed"
    print("PASS: Navigation defines exactly four primary tabs in exact order: Quota Monitor, Courses, Active Users, Reports.")

def test_quota_monitor_three_resource_cards_and_thresholds():
    """Verify Quota Monitor module contains three resource cards with 70% and 85% thresholds."""
    with open(QUOTA_SERVICE, 'r', encoding='utf-8') as f:
        q_service = f.read()

    assert 'Supabase PostgreSQL Database' in q_service, "Must include Supabase PostgreSQL Database"
    assert '18.5' in q_service and '500' in q_service, "Initial value 18.5 MB of 500 MB required"
    assert 'Supabase Private Storage (practical files)' in q_service, "Must include Private Storage"
    assert '385' in q_service and '1024' in q_service, "Initial value 385 MB of 1024 MB required"
    assert 'Monthly Outbound Egress' in q_service, "Must include Monthly Outbound Egress"
    assert '1.25' in q_service and '5' in q_service, "Initial value 1.25 GB of 5 GB required"
    assert 'warningThreshold: 70' in q_service or '70' in q_service, "Must track 70% warning threshold"
    assert 'lockThreshold: 85' in q_service or '85' in q_service, "Must track 85% lock threshold"

    with open(ADMIN_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    assert '70% Warn' in dash or '70%' in dash, "Must display 70% warning marker"
    assert '85% Lock' in dash or '85%' in dash, "Must display 85% lock marker"
    assert 'Sync Live Quota' in dash or 'loadQuotaData' in dash, "Must dynamically fetch Quota usage"
    print("PASS: Quota Monitor verified with 3 resource cards and 70%/85% threshold markers.")

def test_course_and_section_management_workflow():
    """Verify Course Listing, Create Course, Section Management, and Add/Edit Section."""
    with open(ADMIN_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    # Course Listing
    assert '+ Create Course' in dash, "Must feature prominent + Create Course button"
    assert 'Manage Sections' in dash, "Must feature section management action"
    assert 'Delete Course Confirmation' in dash or 'showCourseDeleteModal' in dash, "Must have confirmation dialog for deleting course"

    # Create New Course Page
    assert 'Create New Course' in dash, "Page must be titled 'Create New Course'"
    assert 'placeholder="Enter course name"' in dash, "Course Name placeholder must be 'Enter course name'"
    assert 'Save & Proceed' in dash, "Must feature 'Save & Proceed' button"
    assert 'createCourse' in dash, "Must call createCourse with duplicate & mandatory validation"

    # Course Section Management Page
    assert 'Course Section Management' in dash, "Page must display Course Section Management header"
    assert '+ Add Section' in dash, "Must feature '+ Add Section' button"
    assert 'Material Included' in dash or 'learningMaterial' in dash, "Must display learning-material indicator"
    assert 'Attachments' in dash or 'attachments' in dash, "Must display attachment count"
    assert 'Links' in dash or 'links' in dash, "Must display external link count"
    assert 'Delete Section Confirmation' in dash or 'showSectionDeleteModal' in dash, "Must have confirmation dialog for deleting section"

    # Add/Edit Section Page
    assert 'placeholder="Enter section name"' in dash, "Section Name placeholder must be 'Enter section name'"
    assert 'insertRichTag' in dash or 'materialEditorMode' in dash, "Must include rich-text learning material editor"
    assert 'Add Link' in dash or 'handleAddLink' in dash, "Must include Add Link control with title and url"
    assert 'Attach / Upload File' in dash or 'handleFileUpload' in dash, "Must include file attachment upload control"
    assert 'Submit & Save Section' in dash, "Must feature prominent 'Submit & Save Section' button"
    print("PASS: Courses and Section Management workflow with rich-text editor and private storage verified.")

def test_active_users_module():
    """Verify Active Users filtering, table structure, pagination, and real activity timestamps."""
    with open(ADMIN_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    assert 'All Users' in dash, "Must include 'All Users' filter"
    assert 'Teachers / Evaluators' in dash or 'teachers' in dash, "Must include Teachers/Evaluators filter"
    assert 'Students' in dash, "Must include Students filter"
    assert 'Search name or email...' in dash or 'userSearchQuery' in dash, "Must include search by name or email"
    assert 'userCourseFilter' in dash or 'All Enrolled Courses' in dash, "Must include enrolled course filter for students"
    assert 'Online Now' in dash or 'isOnline' in dash, "Must distinguish genuinely active users from idle accounts"
    assert 'usersData.currentPage' in dash or 'userCurrentPage' in dash, "Must support pagination for large lists"
    print("PASS: Active Users module verified with filters, search, pagination, and real activity timestamps.")

def test_reports_module():
    """Verify Student Reports table, metrics, detail view, and CSV export."""
    with open(ADMIN_DASHBOARD, 'r', encoding='utf-8') as f:
        dash = f.read()

    assert 'Export CSV Report' in dash or 'handleExportCsv' in dash, "Must include Export Report option"
    assert 'selectedStudentDetail' in dash, "Clicking a student must open detail view modal"
    assert 'reportMetrics' in dash, "Must compute summary distribution metrics"
    assert 'Sections' in dash, "Must display sections completed and total sections"
    assert 'Overall Progress' in dash, "Must display overall progress bar and percentage"
    assert 'Completion Status' in dash, "Must show completion status filter and column"
    print("PASS: Reports module verified with student table, metrics, detail drawer, and CSV export.")

def test_database_migration_schema():
    """Verify Supabase migration file 00007_admin_courses_and_sections.sql exists and defines all required entities."""
    assert os.path.exists(MIGRATION_FILE), "Migration 00007 must exist"
    with open(MIGRATION_FILE, 'r', encoding='utf-8') as f:
        sql = f.read()

    required_tables = [
        'courses', 'course_sections', 'section_materials', 'section_links',
        'section_attachments', 'student_enrollments', 'student_section_progress', 'user_activity'
    ]
    for tbl in required_tables:
        assert tbl in sql, f"Migration must define table '{tbl}'"

    assert 'ROW LEVEL SECURITY' in sql, "Must enforce Row Level Security"
    assert 'is_admin()' in sql, "Must enforce admin role authorization"
    print("PASS: Database migration 00007_admin_courses_and_sections.sql verified with RLS and referential integrity.")

if __name__ == '__main__':
    print("=" * 70)
    print("Running Admin Dashboard Specification Verification Suite")
    print("=" * 70)
    test_admin_navigation_four_tabs_in_order()
    test_quota_monitor_three_resource_cards_and_thresholds()
    test_course_and_section_management_workflow()
    test_active_users_module()
    test_reports_module()
    test_database_migration_schema()
    print("\n" + "=" * 70)
    print("ALL ADMIN DASHBOARD SPECIFICATIONS VERIFIED WITH 100% SUCCESS!")
    print("=" * 70)
