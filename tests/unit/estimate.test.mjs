import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimate, formatMoney, DEFAULTS } from "../../public/js/estimate.js";

const rates = JSON.parse(readFileSync(new URL("../../public/data/rates.json", import.meta.url), "utf8"));
const us = { countryCode: "us" };
const mk = (o = {}) => ({ address: us, rooms: { bedroom: 2, bathroom: 2, kitchen: 1, living: 1 }, ...o });

test("ok estimate by rooms", () => {
  const e = estimate(mk(), rates);
  assert.equal(e.status, "ok");
  assert.equal(e.total, 190); // 50+70+45+25
  assert.deepEqual(e.range, { low: 167, high: 213 });
  assert.equal(e.crewHours, 4.22);
  assert.equal(e.validityDays, 14);
  assert.equal(e.ratesVersion, rates.version);
  assert.equal(e.lines[0].id, "base");
  assert.deepEqual(DEFAULTS, { type: "standard", condition: "normal", frequency: "once" });
});

test("not covered: non-US, missing country, no address", () => {
  for (const address of [{ countryCode: "ca" }, {}, undefined, { countryCode: "" }]) {
    const e = estimate(mk({ address }), rates);
    assert.equal(e.status, "not_covered");
    assert.deepEqual(e.lines, []);
    assert.equal(e.total, null); assert.equal(e.range, null); assert.equal(e.crewHours, null);
    assert.deepEqual(e.warnings, ["CleanQuote covers US addresses only for now."]);
  }
});

test("uppercase US accepted", () => {
  assert.equal(estimate(mk({ address: { countryCode: "US" } }), rates).status, "ok");
});

test("type, condition, frequency, add-ons", () => {
  const e = estimate(mk({ type: "deep", condition: "heavy", frequency: "weekly", addOns: { oven: 1, windows: 10 } }), rates);
  // 190*1.6*1.3=395.2 + 30 + 60 = 485.2; -15% = 412.42
  assert.equal(e.total, 412.42);
  assert.ok(e.lines.some((l) => l.id === "addon-windows" && l.amount === 60));
  assert.ok(e.lines.some((l) => l.id === "discount" && l.amount < 0));
});

test("area price wins when larger; area limits clamp", () => {
  assert.equal(estimate(mk({ areaSqFt: 2000 }), rates).total, 240);
  const big = estimate(mk({ areaSqFt: 50000 }), rates);
  assert.equal(big.total, 1200);
  assert.ok(big.warnings.some((w) => w.includes("10000")));
});

test("minimum charge and rounding", () => {
  const e = estimate({ address: us, rooms: { bedroom: 1 } }, rates);
  assert.equal(e.total, 120);
  assert.ok(e.lines.some((l) => l.id === "minimum"));
  assert.ok(Number.isInteger(e.range.low) && Number.isInteger(e.range.high));
  const odd = estimate(mk({ condition: "light", frequency: "monthly" }), rates);
  assert.equal(odd.total, Math.round(odd.total * 100) / 100);
});

test("input limits: negatives, max counts, unknown keys", () => {
  const e = estimate({ address: us, foo: 1, rooms: { bedroom: -3, bathroom: 99, spa: 2 }, addOns: { windows: 500, nope: 1, oven: 5 } }, rates);
  assert.equal(e.status, "ok");
  const line = (id) => e.lines.find((l) => l.id === id);
  assert.equal(line("addon-windows").amount, 240); // max 40
  assert.equal(line("addon-oven").amount, 30); // flat counts once
  assert.equal(line("base").amount, 350); // 10 bathrooms
  assert.ok(e.warnings.length >= 4);
});

test("unknown type falls back with warning", () => {
  const e = estimate(mk({ type: "bogus" }), rates);
  assert.equal(e.total, 190);
  assert.ok(e.warnings.some((w) => w.includes("bogus")));
});

test("formatMoney whole dollars", () => {
  assert.equal(formatMoney(1234.56), "$1,235");
});
