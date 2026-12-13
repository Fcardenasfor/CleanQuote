---
name: liquid-glass-visual-design
description: "Apple Liquid Glass-style visual design for the web: translucent materials, depth, light, motion \u2014 with accessible fallbacks. Use when styling UI."
user-invocable: false
---

# liquid-glass-visual-design

Shared by: ui-designer-apple-liquid-glass, ux-designer-apple-hig

- Material: `backdrop-filter: blur(20px) saturate(180%)` on semi-transparent surfaces, 1px light inner border, soft shadow, large radii (16–28px). Use for nav bars, sheets, cards over content — not for body text blocks.
- Layering: content layer (solid, readable) under a functional glass layer (controls). Never put small text on busy glass.
- Colour: neutral glass + one accent (teal `#0f766e` default); check contrast **on the worst background behind the glass** (4.5:1 text, 3:1 UI).
- Fallbacks: `@supports not (backdrop-filter: blur(1px))` → solid surface; `prefers-reduced-transparency` → solid; `prefers-reduced-motion` → no parallax/spring.
- Motion: short spring-like transitions (150–300 ms), purposeful only.
- Performance: limit blurred layers on mobile (≤ 2–3 on screen).
- Tokens live in `public/css/tokens.css`.
