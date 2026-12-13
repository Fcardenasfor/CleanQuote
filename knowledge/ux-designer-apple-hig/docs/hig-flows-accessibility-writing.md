# Apple HIG: layout, input, accessibility and writing
Sources: https://developer.apple.com/design/human-interface-guidelines/layout · https://developer.apple.com/design/human-interface-guidelines/accessibility · https://developer.apple.com/design/human-interface-guidelines/buttons · https://developer.apple.com/design/human-interface-guidelines/entering-data · https://developer.apple.com/design/human-interface-guidelines/writing · https://developer.apple.com/design/human-interface-guidelines/materials (read 2026-12-13)

- **Hierarchy:** controls and navigation sit in a distinct functional layer (Liquid Glass) above the content; group related items, put the most important content and actions where people expect them, and respect safe areas.
- **Hit targets:** at least **44x44 pt** for buttons and other controls.
- **Accessibility:** meet colour-contrast minimums; prefer system colours; support Dynamic Type (larger text sizes) without truncating essential content; give every control an accessible label; don't rely on colour alone; respect Reduce Motion / Reduce Transparency / Increase Contrast.
- **Entering data:** ask only for what you need; prefill and offer sensible defaults; use the right keyboard and content type for each field; validate gently and explain how to fix problems; prefer pickers/steppers/segmented controls over free typing when choices are known.
- **Buttons:** clear verb labels; one prominent primary action per view; destructive or irreversible actions need confirmation.
- **Writing:** be clear, concise and friendly; use plain words and consistent terms; describe what people can do, not what went wrong internally; sentence-case labels.

Web mapping for CleanQuote: `inputmode` and `autocomplete` (`street-address`, `postal-code`) for the right keyboard, `<input type="number">` + stepper buttons for counts, radio-group segmented control for cleaning type, WCAG 2.2 AA as the testable bar (see the `accessibility-wcag22` skill).
