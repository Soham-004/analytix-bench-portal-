"""
Test Suite: Login Page Scenic Landscape Design Verification
Verifies that LoginPage.tsx faithfully implements the dual-panel illustration
design from the reference image using the login palette.
"""

import os

LOGIN_PAGE_PATH = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src', 'pages', 'LoginPage.tsx')

def test_scenic_svg_elements():
    with open(LOGIN_PAGE_PATH, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Background landscape artwork
    assert 'largeMoonGrad' in content, "Must include the large celestial sphere gradient"
    assert 'smallMoonGrad' in content, "Must include the second glowing moon gradient"
    assert 'pineTreeSilhouette' in content, "Must include conifer / pine tree silhouettes"
    assert 'skyGrad' in content, "Must include night sky gradient"
    print("PASS: Atmospheric background SVG with twin moons and pine trees present")

def test_dual_panel_card_structure():
    with open(LOGIN_PAGE_PATH, 'r', encoding='utf-8') as f:
        content = f.read()

    # Top half: Landscape banner with Welcome text and Create Account button
    assert 'WELCOME TO THE' in content, "Top section must have WELCOME TO THE"
    assert 'AXIOM' in content, "Top section must display brand name AXIOM"
    assert 'Create Account' in content, "Top section must have Create Account action button"

    # Bottom half: User Login, pill inputs, remember me, anchored login button
    assert 'USER LOGIN' in content, "Bottom section must have USER LOGIN heading"
    assert 'Welcome back' in content, "Bottom section must have Welcome back sub-caption"
    assert 'rounded-full' in content, "Must use pill-shaped capsule inputs"
    assert 'Remember' in content, "Must include Remember checkbox"
    assert 'Forgot password ?' in content, "Must include Forgot password link"
    assert 'LOGIN' in content, "Must include centered anchored LOGIN button"
    print("PASS: Dual-panel card structure with pill inputs and bottom LOGIN button present")

def test_login_palette_colors():
    with open(LOGIN_PAGE_PATH, 'r', encoding='utf-8') as f:
        content = f.read()

    # Verify key palette hex codes
    assert '#0B132B' in content, "Must use Midnight Navy #0B132B"
    assert '#1C2541' in content, "Must use Twilight #1C2541"
    assert '#3A506B' in content, "Must use Steel Slate #3A506B"
    assert '#5BC0BE' in content, "Must use Electric Cyan #5BC0BE"
    assert '#D5C4AE' in content, "Must use Warm Oat #D5C4AE"
    print("PASS: Exact login color palette faithfully applied")

if __name__ == '__main__':
    test_scenic_svg_elements()
    test_dual_panel_card_structure()
    test_login_palette_colors()
    print("\nALL LOGIN SCENIC DESIGN TESTS PASSED SUCCESSFULLY!")
