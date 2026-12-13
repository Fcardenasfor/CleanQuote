# Apple HIG: Liquid Glass, materials, colour, buttons
Sources: https://developer.apple.com/design/human-interface-guidelines/materials · https://developer.apple.com/design/human-interface-guidelines/color · https://developer.apple.com/design/human-interface-guidelines/buttons · https://developer.apple.com/design/human-interface-guidelines/layout · https://developer.apple.com/design/human-interface-guidelines/accessibility · https://developer.apple.com/videos/play/wwdc2025/219/ (Meet Liquid Glass) (read 2026-12-13)

**Liquid Glass (Materials page)**
- "Liquid Glass forms a distinct functional layer for **controls and navigation elements** (like tab bars and sidebars) that floats above the content layer."
- **"Don't use Liquid Glass in the content layer."** Use standard materials (iOS: ultra-thin, thin, regular, thick) for content-layer separation, e.g. app backgrounds. Exception: transient controls (sliders, toggles) take on glass while being used.
- Don't overuse it in many custom controls; it should bring attention to the content beneath. WWDC25: don't put glass on top of other glass.
- Two variants, never mixed: **regular** (blurs and adjusts luminosity for legibility; use for text-heavy components such as alerts, sidebars, popovers) and **clear** (highly translucent; for media-rich backgrounds). With clear over bright content, add a **dark dimming layer of 35% opacity**.
- Tinting: use selectively, only for primary elements and actions. Small glyphs flip light/dark to stay visible.
- Accessibility settings (Reduce Transparency, Increase Contrast, Reduce Motion) modify the material automatically. On the web we must do it ourselves with media queries.

**Colour and contrast (Accessibility, Color)**
- "Strive to meet color contrast minimum standards"; prefer system-defined colours; be judicious with colour in controls so content shines through. Don't rely on colour alone.

**Buttons and layout**
- "A button needs a hit region of at least **44x44 pt**" (60x60 pt in visionOS).
- Layout: use Liquid Glass for controls to give them a distinct appearance; keep a clear visual hierarchy; respect safe areas.

**Web translation:** `backdrop-filter: blur() saturate()` + semi-transparent fill ≈ regular glass; provide `@supports not (backdrop-filter…)`, `prefers-reduced-transparency`, `prefers-contrast: more` and `prefers-reduced-motion` fallbacks. Check text contrast against the worst background that can scroll beneath.
