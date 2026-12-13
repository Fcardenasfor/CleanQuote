---
name: accessibility-wcag22
description: "WCAG 2.2 AA requirements for CleanQuote. Use when designing, building or testing any UI."
user-invocable: false
---

# accessibility-wcag22

Shared by: ux-designer-apple-hig, ui-designer-apple-liquid-glass, qa-engineer, mobile-pwa-expert

- Labels for every input; `fieldset/legend` for groups; errors with `aria-invalid` + `aria-describedby` + error summary.
- Focus: visible `:focus-visible`; move focus to step heading on step change; no traps; dialogs close on Esc and return focus.
- Live regions: estimate total `aria-live="polite"` (once per change); chat announces completed messages, not tokens.
- Contrast 4.5:1 text, 3:1 UI; not colour alone.
- Target size ≥ 24×24 CSS px (we use 44×44 for primary).
- Reflow at 320 px and 200% zoom; never disable zoom.
- Reduced motion/transparency respected; `lang` set; tables for breakdowns with `<caption>`.
- Test: axe (zero serious/critical), keyboard-only run, VoiceOver + TalkBack.
