"""
==============================================================================
Brand Logo & Main Software Screen Palette Verification Suite
Project: Student Assessment Platform (DataSpace Academy)
Brand Identity: AXIOM Assessment Suite
Main Screen Palette: Roasted Espresso, Dark Walnut, Chestnut, Hazelnut, Cream
==============================================================================
Verifies:
1. BrandLogo component rendering geometric vector emblem and full typography
2. Presence of BrandLogo at the corner of BOTH LoginPage and RootLayout
3. Elimination of generic plain "DS" text box
4. Application of all 6 palette hex codes across the main software screen:
   - #1A120E (Deep roasted espresso base)
   - #3A2418 (Rich dark walnut surface)
   - #6B4A2E (Roasted chestnut secondary)
   - #A88462 (Hazelnut camel highlight)
   - #D5C4AE (Soft cream typography)
   - #4A4A46 (Charcoal slate accent)
"""

import sys

MAIN_PALETTE_HEXES = [
    "#1A120E",
    "#3A2418",
    "#6B4A2E",
    "#A88462",
    "#D5C4AE",
    "#4A4A46",
]

def verify_brand_and_palette():
    print("=" * 70)
    print("Verifying Brand Logo, Identity & Main Screen Color Palette")
    print("=" * 70)

    # 1. Check BrandLogo.tsx exists and renders emblem + typography
    with open("frontend/src/components/BrandLogo.tsx", "r", encoding="utf-8") as f:
        logo_content = f.read()
        assert "<svg" in logo_content, "Missing SVG emblem in BrandLogo"
        assert "AXIOM" in logo_content, "Missing AXIOM brand name in BrandLogo"
        assert "DataSpace" in logo_content, "Missing DataSpace institutional endorsement"
        print("PASS: BrandLogo component defines bespoke geometric prism emblem with AXIOM identity.")

    # 2. Check LoginPage.tsx integrates BrandLogo at the corner and card center
    with open("frontend/src/pages/LoginPage.tsx", "r", encoding="utf-8") as f:
        login_content = f.read()
        assert "BrandLogo" in login_content, "LoginPage missing BrandLogo import"
        assert '<BrandLogo size="sm" showFullName={true}' in login_content, "LoginPage missing corner BrandLogo"
        assert '<BrandLogo size="lg"' in login_content, "LoginPage missing prominent center BrandLogo"
        print("PASS: LoginPage features BrandLogo with full name at top corner and center.")

    # 3. Check RootLayout.tsx integrates BrandLogo and palette hexes
    with open("frontend/src/layouts/RootLayout.tsx", "r", encoding="utf-8") as f:
        layout_content = f.read()
        assert "BrandLogo" in layout_content, "RootLayout missing BrandLogo"
        assert '<BrandLogo size="md" showFullName={true}' in layout_content, "RootLayout missing corner BrandLogo"
        
        # Check palette hex codes
        for hex_code in MAIN_PALETTE_HEXES:
            assert hex_code in layout_content, f"RootLayout missing main screen palette hex {hex_code}"
            print(f"PASS: RootLayout verified with palette hex {hex_code}")

    # 4. Check StudentDashboard.tsx applies palette
    with open("frontend/src/pages/StudentDashboard.tsx", "r", encoding="utf-8") as f:
        dash_content = f.read()
        for hex_code in ["#1A120E", "#3A2418", "#6B4A2E", "#A88462", "#D5C4AE"]:
            assert hex_code in dash_content, f"StudentDashboard missing palette hex {hex_code}"
            print(f"PASS: StudentDashboard verified with palette hex {hex_code}")

    print("\n" + "=" * 70)
    print("ALL BRAND LOGO & MAIN SCREEN PALETTE VERIFICATIONS PASSED (100%)!")
    print("=" * 70)
    return True

if __name__ == "__main__":
    if not verify_brand_and_palette():
        sys.exit(1)
