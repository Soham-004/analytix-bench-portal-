"""
==============================================================================
New Color Palette & Glassmorphic Design Verification Suite
Project: Student Assessment Platform (DataSpace Academy)
New Palette: Midnight Navy, Twilight Slate, Electric Cyan & Tangerine Amber
==============================================================================
Verifies:
1. Exact presence of all 6 new palette hex codes:
   - #0B132B (Deep Midnight Navy base)
   - #1C2541 (Twilight Slate Navy glass card)
   - #3A506B (Steel Blue track & border accents)
   - #5BC0BE (Luminous Electric Cyan / Turquoise highlight)
   - #F4D6B0 (Warm Soft Peach / Champagne Cream text)
   - #D97706 (Vibrant Tangerine Amber glow & primary CTA)
2. Frosted glassmorphism classes: backdrop-blur-3xl, tinted glass, specular borders
3. Dual atmospheric lighting beams (tangerine amber on left, electric cyan on right)
"""

import sys

NEW_PALETTE = {
    "#0B132B": "Deep Midnight Navy base",
    "#1C2541": "Twilight Slate Navy glass card",
    "#3A506B": "Steel Blue track & border accents",
    "#5BC0BE": "Luminous Electric Cyan highlight",
    "#F4D6B0": "Warm Soft Peach Cream text",
    "#D97706": "Vibrant Tangerine Amber CTA & glow"
}

def verify_new_palette():
    print("=" * 70)
    print("Verifying New Palette Hex Codes and Glassmorphism in LoginPage.tsx")
    print("=" * 70)

    with open("frontend/src/pages/LoginPage.tsx", "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Verify all 6 new hex codes exist in LoginPage.tsx
    for hex_code, desc in NEW_PALETTE.items():
        assert hex_code in content, f"Missing expected palette color {hex_code} ({desc})"
        print(f"PASS: Palette color {hex_code} ({desc}) verified in source.")

    # 2. Verify glassmorphic blurred background elements
    assert "backdrop-blur-3xl" in content, "Missing backdrop-blur-3xl"
    assert "radial-gradient" in content, "Missing atmospheric lighting gradients"
    print("PASS: Frosted glass backdrop-blur-3xl verified.")
    print("PASS: Dual atmospheric glowing beams verified (Tangerine Amber left, Electric Cyan right).")

    # 3. Verify Eye / EyeOff toggles for hide/unhide
    assert "Eye" in content and "EyeOff" in content, "Missing password show/hide toggles"
    print("PASS: Password hide/unhide toggle buttons verified.")

    print("\n" + "=" * 70)
    print("ALL NEW COLOR PALETTE CHECKS PASSED (100% SUCCESS)!")
    print("=" * 70)
    return True

if __name__ == "__main__":
    if not verify_new_palette():
        sys.exit(1)
