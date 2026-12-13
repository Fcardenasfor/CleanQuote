# Money formatting and rounding in JavaScript
Sources: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat · https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/EPSILON · https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/round (read 2026-12-13)

- `new Intl.NumberFormat(locale, { style: "currency", currency: "USD" }).format(n)` formats money with the right symbol, grouping and decimals for the locale; `currency` is required with `style: "currency"`. Options: `maximumFractionDigits`, `minimumFractionDigits`, `currencyDisplay`, `notation`. Reuse one formatter instance for many numbers.
- JS numbers are IEEE-754 doubles: `0.1 + 0.2 !== 0.3`. Round only at defined points: `Math.round((n + Number.EPSILON) * 100) / 100` for 2 dp. `Number.EPSILON` is the gap between 1 and the next representable number (~2.22e-16).
- `Math.round` rounds .5 toward +∞ (`Math.round(-2.5) === -2`), so keep money positive or round magnitudes.
- Store and compare amounts in the minor unit (cents) or round consistently at each line; never compare floats with `===` without rounding.
- Display whole units in the estimate (it's a range), keep 2 dp internally and in the breakdown data.
