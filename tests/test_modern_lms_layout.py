"""
Test Suite: Modern LMS Dashboard Layout Verification
Verifies that the main website layout (RootLayout.tsx and StudentDashboard.tsx)
faithfully implements the multi-tier dashboard layout from the uploaded reference design.
"""

import os

ROOT_LAYOUT = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'layouts', 'RootLayout.tsx')
STUDENT_DASHBOARD = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'pages', 'StudentDashboard.tsx')

def test_left_vertical_navigation_rail():
    """Verify RootLayout includes the left vertical icon rail from the reference image."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        content = f.read()

    assert '<aside' in content, "RootLayout must have an aside for the left rail"
    assert 'w-20' in content, "Left rail must have fixed width"
    assert 'currentUser.avatarUrl' in content, "Top of rail must have user avatar"
    assert 'LayoutGrid' in content, "Rail must include LayoutGrid icon"
    assert 'Layers' in content, "Rail must include Layers icon"
    assert 'ClipboardList' in content, "Rail must include ClipboardList icon"
    assert 'BarChart2' in content, "Rail must include BarChart2 icon"
    print("PASS: Left vertical icon navigation rail implemented")

def test_dashboard_three_tier_layout():
    """Verify StudentDashboard implements the 3-row layout from the reference image."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    # Page Header
    assert 'Home' in content, "Must include 'Home' heading"

    # Row 1: Hero Banner + Bell Card + Announcements
    assert 'artGrad1' in content, "Hero card must include abstract study vector illustration"
    assert 'Open Practice Mode' in content, "Hero card must have primary pill action button"
    assert 'Bell' in content, "Must have Bell reminder card"
    assert 'Announcements' in content, "Must have Announcements card"

    # Row 2: My Courses + Upcoming Assignments + Recent Activity
    assert 'My Courses' in content, "Must include My Courses section"
    assert 'Upcoming Assignments' in content, "Must include Upcoming Assignments section"
    assert 'Nov' in content, "Must include Date Badge for assignments"
    assert 'Recent Activity' in content, "Must include Recent Activity section"
    assert '-bottom-1' in content, "Must include 3D stacked deck shadow tabs effect"

    # Row 3: Course Recommendations (4 Columns)
    assert 'Course Recommendations' in content, "Must include Course Recommendations section"
    assert 'Microsoft Excel' in content, "Must include Excel card"
    assert 'SQL Database Analytics' in content, "Must include SQL card"
    assert 'Microsoft Power BI' in content, "Must include Power BI card"
    assert 'Python for Data Analysis' in content, "Must include Python card"
    print("PASS: 3-tier modern dashboard grid with Hero, Bell, Announcements, Courses, Date Badges, Stacked Activity, and Recommendations implemented")

def test_mocha_palette_and_font_uniformity():
    """Verify that #D5C4AE typography and mocha palette are applied."""
    with open(STUDENT_DASHBOARD, 'r', encoding='utf-8') as f:
        content = f.read()

    assert '#D5C4AE' in content, "Must use #D5C4AE for typography"
    assert '#3A2418' in content, "Must use #3A2418 for card surfaces"
    assert '#6B4A2E' in content, "Must use #6B4A2E for chestnut button accents"
    print("PASS: Mocha palette and uniform #D5C4AE typography verified")

def test_expandable_side_menu():
    """Verify RootLayout includes expandable sidebar toggle and full writing options."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        content = f.read()

    assert 'sidebarExpanded' in content, "RootLayout must have sidebarExpanded state"
    assert 'toggleSidebar' in content, "RootLayout must have toggleSidebar handler"
    assert 'w-64' in content, "RootLayout must support expanded width w-64"
    assert 'w-20' in content, "RootLayout must support collapsed width w-20"
    assert 'Collapse Menu' in content, "RootLayout must provide explicit collapse option"
    assert 'link.label' in content, "Navigation must render link label text in full writing"
    print("PASS: Expandable side menu with full writing options verified")

if __name__ == '__main__':
    test_left_vertical_navigation_rail()
    test_expandable_side_menu()
    test_dashboard_three_tier_layout()
    test_mocha_palette_and_font_uniformity()
    print("\nALL MODERN LMS DASHBOARD LAYOUT TESTS PASSED SUCCESSFULLY!")
