// Pure, config-driven cleaning estimate. No DOM, no fetch, no Date. Run tests: node --test estimate.test.mjs
export function estimate(input, rates) {
  // Outside the service area: no price, no range, no hours. The UI shows only "Request a custom quote" (D11).
  if (input.distanceKm != null && input.distanceKm > rates.travel.maxRadiusKm) {
    return { status: "custom_quote", currency: rates.currency, lines: [], total: null, range: null, crewHours: null,
      warnings: ["Outside service area: request a custom quote."], ratesVersion: rates.version };
  }
  const lines = [];
  const add = (label, amount, detail) => lines.push({ label, amount: round2(amount), detail });

  const byRooms = Object.entries(input.rooms ?? {}).reduce((s, [k, n]) => s + (rates.rooms[k] ?? 0) * n, 0);
  const byArea = (input.areaSqFt ?? 0) * rates.perSqFt;
  const base = Math.max(byRooms, byArea);
  add("Base", base, byArea > byRooms ? `${input.areaSqFt} sq ft × ${rates.perSqFt}` : "per room");

  const typeMult = rates.typeMultiplier[input.type] ?? 1;
  const condMult = rates.conditionMultiplier[input.condition ?? "normal"] ?? 1;
  const adjusted = base * typeMult * condMult;
  add(`Cleaning type: ${input.type}`, base * typeMult - base, `× ${typeMult}`);
  if (condMult !== 1) add(`Condition: ${input.condition}`, base * typeMult * (condMult - 1), `× ${condMult}`);

  let addOns = 0;
  for (const [key, qty] of Object.entries(input.addOns ?? {})) {
    const a = rates.addOns[key];
    if (!a || !qty) continue;
    const amt = a.price * (a.perUnit ? qty : 1);
    addOns += amt;
    add(`Add-on: ${a.label}`, amt, a.perUnit ? `${qty} × ${a.price}` : "flat");
  }

  const discountPct = rates.frequencyDiscount[input.frequency ?? "once"] ?? 0;
  const discount = -(adjusted + addOns) * discountPct;
  if (discount) add(`Recurring discount (${input.frequency})`, discount, `−${discountPct * 100}%`);

  let travel = 0, warnings = [];
  if (input.distanceKm == null) warnings.push("Travel fee to be confirmed (address not located).");
  else travel = Math.max(0, input.distanceKm - rates.travel.freeRadiusKm) * rates.travel.perKm;
  if (travel) add("Travel", travel, `${round2(input.distanceKm)} km`);

  let total = adjusted + addOns + discount + travel;
  if (total < rates.minimumCharge) { add("Minimum charge adjustment", rates.minimumCharge - total, `minimum ${rates.minimumCharge}`); total = rates.minimumCharge; }
  total = round2(total);
  const hours = round2((total / rates.hourlyRate));
  return { status: "estimate", currency: rates.currency, lines, total,
    range: { low: round2(total * (1 - rates.rangePct)), high: round2(total * (1 + rates.rangePct)) },
    crewHours: hours, warnings, ratesVersion: rates.version };
}
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const formatMoney = (n, currency, locale = "en-US") =>
  new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
