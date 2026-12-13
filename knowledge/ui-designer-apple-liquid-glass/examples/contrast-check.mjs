// WCAG contrast check for tokens, including text on translucent glass over the worst-case background.
// Formula: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio. Run: node contrast-check.mjs
const hex = (h) => h.replace("#", "").match(/../g).map((x) => parseInt(x, 16));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const over = (fg, alpha, bg) => fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)));   // alpha compositing

const checks = [
  ["text on surface", hex("#111827"), hex("#ffffff"), 4.5],
  ["muted text on surface", hex("#4b5563"), hex("#ffffff"), 4.5],
  ["white on accent (button)", hex("#ffffff"), hex("#0f766e"), 4.5],
  // glass fill rgb(255 255 255 / .72) over the darkest content that can scroll under it (#000): text sits on the composite
  ["text on glass over black", hex("#111827"), over([255, 255, 255], 0.72, [0, 0, 0]), 4.5],
  ["accent focus ring vs surface (UI, 3:1)", hex("#0f766e"), hex("#ffffff"), 3],
];
let fail = 0;
for (const [name, fg, bg, min] of checks) {
  const r = ratio(fg, bg);
  if (r < min) fail++;
  console.log(`${r >= min ? "pass" : "FAIL"}  ${r.toFixed(2)}:1  (min ${min})  ${name}`);
}
process.exitCode = fail ? 1 : 0;
