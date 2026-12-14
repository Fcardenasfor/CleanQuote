// Pure, config-driven cleaning estimate (no DOM, fetch or Date). All numbers come from rates.json.
export const DEFAULTS = { type: "standard", condition: "normal", frequency: "once" };

const KNOWN_KEYS = ["address", "type", "condition", "rooms", "areaSqFt", "addOns", "frequency"];
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const count = (v, max) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 0) return 0;
  return max == null ? n : Math.min(n, max);
};

export function formatMoney(amount, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}

export function estimate(input, rates) {
  input = input ?? {};
  const base = { currency: rates.currency, validityDays: rates.validityDays, ratesVersion: rates.version };
  const cc = String(input.address?.countryCode ?? "").toLowerCase();
  if (!rates.coverage.countryCodes.includes(cc)) {
    return { status: "not_covered", ...base, lines: [], total: null, range: null, crewHours: null,
      warnings: ["CleanQuote covers US addresses only for now."] };
  }

  const warnings = [];
  const lines = [];
  const add = (id, label, amount, detail) => lines.push({ id, label, amount: round2(amount), detail });

  for (const k of Object.keys(input)) if (!KNOWN_KEYS.includes(k)) warnings.push(`Ignored unknown input "${k}".`);
  const pick = (table, key, fallback, what) => {
    if (key == null) return fallback;
    if (Object.hasOwn(table, key)) return key;
    warnings.push(`Unknown ${what} "${key}"; using ${fallback}.`);
    return fallback;
  };
  const typeKey = pick(rates.types, input.type, DEFAULTS.type, "cleaning type");
  const condKey = pick(rates.conditions, input.condition, DEFAULTS.condition, "condition");
  const freqKey = pick(rates.frequencies, input.frequency, DEFAULTS.frequency, "frequency");

  let byRooms = 0;
  for (const [k, v] of Object.entries(input.rooms ?? {})) {
    const r = rates.rooms[k];
    if (!r) { warnings.push(`Ignored unknown room "${k}".`); continue; }
    const n = count(v, r.max);
    if (count(v) > n) warnings.push(`${r.label} limited to ${r.max}.`);
    byRooms += r.price * n;
  }
  let area = Number(input.areaSqFt);
  area = Number.isFinite(area) && area > 0 ? area : 0;
  if (area > 0 && area < rates.sqft.min) { warnings.push(`Area raised to the ${rates.sqft.min} sq ft minimum.`); area = rates.sqft.min; }
  if (area > rates.sqft.max) { warnings.push(`Area limited to ${rates.sqft.max} sq ft.`); area = rates.sqft.max; }
  const byArea = area * rates.perSqFt;
  const useArea = byArea > byRooms;
  const baseAmt = Math.max(byRooms, byArea);
  add("base", "Base clean", baseAmt, useArea ? `${area} sq ft × $${rates.perSqFt}/sq ft` : "Priced by rooms");
  if (baseAmt === 0) warnings.push("Add rooms or an area to get a price.");

  const type = rates.types[typeKey], cond = rates.conditions[condKey];
  const afterType = baseAmt * type.multiplier;
  add("type", `Cleaning type: ${type.label}`, afterType - baseAmt, `× ${type.multiplier}`);
  const adjusted = afterType * cond.multiplier;
  if (cond.multiplier !== 1) add("condition", `Condition: ${cond.label}`, adjusted - afterType, `× ${cond.multiplier}`);

  let addOnTotal = 0;
  for (const [k, v] of Object.entries(input.addOns ?? {})) {
    const a = rates.addOns[k];
    if (!a) { warnings.push(`Ignored unknown add-on "${k}".`); continue; }
    const n = count(v, a.perUnit ? a.max : 1);
    if (!n) continue;
    const amt = a.price * (a.perUnit ? n : 1);
    addOnTotal += amt;
    add(`addon-${k}`, a.label, amt, a.perUnit ? `${n} × $${a.price}` : "Flat fee");
  }

  const pct = rates.frequencies[freqKey].discount;
  let total = adjusted + addOnTotal;
  if (pct) {
    const d = total * pct;
    add("discount", `Recurring discount: ${rates.frequencies[freqKey].label}`, -d, `−${round2(pct * 100)}%`);
    total -= d;
  }
  if (total < rates.minimumCharge) {
    add("minimum", "Minimum charge adjustment", rates.minimumCharge - total, `Minimum charge $${rates.minimumCharge}`);
    total = rates.minimumCharge;
  }
  total = round2(total);
  return { status: "ok", ...base, lines, total,
    range: { low: Math.round(total * (1 - rates.rangePct)), high: Math.round(total * (1 + rates.rangePct)) },
    crewHours: round2(total / rates.hourlyRate), warnings };
}
