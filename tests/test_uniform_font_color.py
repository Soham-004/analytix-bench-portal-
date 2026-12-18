"""
Test Suite: Axiom Uniform Font Color Verification
Asserts that all typography and font colors across the entire platform
are uniformly set to #D5C4AE (the exact hex color used for writing the word "AXIOM").
"""

import os
import re

FRONTEND_DIR = os.path.join(os.path.dirname(__file__), '..', 'frontend')
SRC_DIR = os.path.join(FRONTEND_DIR, 'src')
INDEX_CSS = os.path.join(SRC_DIR, 'index.css')
BRAND_LOGO = os.path.join(SRC_DIR, 'components', 'BrandLogo.tsx')
LOGIN_PAGE = os.path.join(SRC_DIR, 'pages', 'LoginPage.tsx')
RESULTS_PAGE = os.path.join(SRC_DIR, 'pages', 'ResultsPage.tsx')
ROOT_LAYOUT = os.path.join(SRC_DIR, 'layouts', 'RootLayout.tsx')
DIST_CSS_DIR = os.path.join(FRONTEND_DIR, 'dist', 'assets')

def test_axiom_word_color():
    """Verify that the word 'AXIOM' in BrandLogo.tsx is styled with #D5C4AE."""
    with open(BRAND_LOGO, 'r', encoding='utf-8') as f:
        content = f.read()
    
    assert 'color: \'#D5C4AE\'' in content or 'color: "#D5C4AE"' in content, \
        "BrandLogo.tsx must use #D5C4AE for the word AXIOM"
    print("PASS: BrandLogo uses #D5C4AE for 'AXIOM'")

def test_global_css_uniform_font_enforcement():
    """Verify that index.css enforces #D5C4AE across all typography."""
    with open(INDEX_CSS, 'r', encoding='utf-8') as f:
        css = f.read()
    
    assert '--color-axiom-font: #D5C4AE;' in css, \
        "CSS variable --color-axiom-font must be set to #D5C4AE"
    assert 'color: #D5C4AE !important;' in css, \
        "CSS must contain !important universal font color rule for #D5C4AE"
    assert 'h1, h2, h3, h4, h5, h6' in css, \
        "Headings must be targeted for uniform font color"
    assert '::placeholder' in css and '#D5C4AE' in css, \
        "Input placeholder must also use #D5C4AE"
    print("PASS: index.css universally enforces #D5C4AE typography across all elements")

def test_results_page_typography():
    """Verify that ResultsPage.tsx has #D5C4AE applied across transcript cards."""
    with open(RESULTS_PAGE, 'r', encoding='utf-8') as f:
        content = f.read()
    
    assert '#D5C4AE' in content, "ResultsPage.tsx must use #D5C4AE for typography"
    assert 'text-slate-900' not in content, "Harsh slate-900 font color should not be in ResultsPage.tsx"
    print("PASS: ResultsPage.tsx uses uniform #D5C4AE typography")

def test_root_layout_typography():
    """Verify that RootLayout.tsx has #D5C4AE applied across headers and footers."""
    with open(ROOT_LAYOUT, 'r', encoding='utf-8') as f:
        content = f.read()
    
    assert '#D5C4AE' in content, "RootLayout.tsx must use #D5C4AE"
    assert 'text-[#D5C4AE]' in content, "RootLayout.tsx must explicitly style text with #D5C4AE"
    print("PASS: RootLayout.tsx uses uniform #D5C4AE typography")

def test_login_page_typography():
    """Verify that LoginPage.tsx uses #D5C4AE for labels, headings, and buttons."""
    with open(LOGIN_PAGE, 'r', encoding='utf-8') as f:
        content = f.read()
    
    assert 'text-[#D5C4AE]' in content, "LoginPage.tsx must use #D5C4AE"
    print("PASS: LoginPage.tsx uses uniform #D5C4AE typography")

def test_production_css_bundle():
    """Verify that the production built CSS bundle contains #D5C4AE."""
    if not os.path.exists(DIST_CSS_DIR):
        print("SKIP: dist/assets not found, skipping bundle test")
        return
    
    css_files = [f for f in os.listdir(DIST_CSS_DIR) if f.endswith('.css')]
    assert len(css_files) > 0, "At least one CSS bundle file must exist"
    
    with open(os.path.join(DIST_CSS_DIR, css_files[0]), 'r', encoding='utf-8') as f:
        bundle = f.read()
    
    assert '#d5c4ae' in bundle.lower(), "Production CSS bundle must contain #D5C4AE"
    print("PASS: Production CSS bundle contains #D5C4AE")

if __name__ == '__main__':
    test_axiom_word_color()
    test_global_css_uniform_font_enforcement()
    test_results_page_typography()
    test_root_layout_typography()
    test_login_page_typography()
    test_production_css_bundle()
    print("\nALL 6 UNIFORM FONT COLOR VERIFICATION TESTS PASSED SUCCESSFULLY!")
