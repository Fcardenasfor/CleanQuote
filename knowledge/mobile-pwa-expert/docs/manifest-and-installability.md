# Manifest and installability
Sources: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable · https://web.dev/articles/install-criteria · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest (read 2026-12-13)

- MDN: "For a web app to be a PWA it must be installable, and for it to be installable it must include a manifest." Link it: `<link rel="manifest" href="/manifest.webmanifest">`.
- Required members (MDN): `name` or `short_name`; **`icons` with a 192px and a 512px icon**; `start_url`; `display` and/or `display_override`; `prefer_related_applications` must be `false` or absent.
- Must be served over **HTTPS** (or localhost).
- Chromium install criteria (web.dev): not already installed; manifest with `short_name` or `name`, 192 + 512 icons, `start_url`, `display` one of `fullscreen`, `standalone`, `minimal-ui`, `window-controls-overlay`; `prefer_related_applications` not true; user engagement heuristics.
- Useful extras: `id` (stable app identity), `scope`, `theme_color`, `background_color`, `description` and `screenshots` (richer install UI), maskable icon (`"purpose": "maskable"`).
- Serve as `application/manifest+json`.
