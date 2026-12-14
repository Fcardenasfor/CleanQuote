// Table-driven tests for estimate(). Run: node --test estimate.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimate, formatMoney } from "./estimate.mjs";

const rates = JSON.parse(readFileSync(new URL("./rates.example.json", import.meta.url)));
const US = "us";

test("standard 2-bed/1-bath, US address", () => {
  const r = estimate({ rooms: { bedroom: 2, bathroom: 1, kitchen: 1, living: 1 }, type: "standard", countryCode: US }, rates);
  assert.equal(r.status, "estimate");
  assert.equal(r.total, 155);                       // 2*25 + 35 + 45 + 25
});

test("deep clean multiplies base, adds per-unit windows; no travel line", () => {
  const r = estimate({ rooms: { bedroom: 3, bathroom: 2, kitchen: 1, living: 1 }, type: "deep",
    addOns: { windows: 10, oven: 1 }, countryCode: US }, rates);
  // base 3*25+2*35+45+25 = 215; ×1.6 = 344; add-ons 60+30 = 90 → 434
  assert.equal(r.total, 434);
  assert.deepEqual(r.range, { low: 381.92, high: 486.08 });
  assert.ok(!r.lines.some((l) => /travel/i.test(l.label)));
});

test("area beats rooms when larger; weekly discount", () => {
  const r = estimate({ rooms: { bedroom: 1 }, areaSqFt: 2000, type: "standard", frequency: "weekly", countryCode: US }, rates);
  // base max(25, 240) = 240; −15% = 204
  assert.equal(r.total, 204);
});

test("minimum charge; manual US entry has no warnings", () => {
  const r = estimate({ rooms: { bathroom: 1 }, type: "standard", countryCode: US }, rates);
  assert.equal(r.total, 120);
  assert.deepEqual(r.warnings, []);
});

test("country code is case-insensitive", () => {
  const r = estimate({ rooms: { kitchen: 3 }, type: "standard", countryCode: "US" }, rates);
  assert.equal(r.status, "estimate");
  assert.equal(r.total, 135);   // 3*45
});

for (const [name, countryCode] of [["non-US address", "ca"], ["missing countryCode", undefined]]) {
  test(`${name} → not_covered with no price, range or hours`, () => {
    const r = estimate({ rooms: { kitchen: 3 }, type: "deep", addOns: { oven: 1 }, countryCode }, rates);
    assert.equal(r.status, "not_covered");
    assert.equal(r.total, null);
    assert.equal(r.range, null);
    assert.equal(r.crewHours, null);
    assert.deepEqual(r.lines, []);
    assert.match(r.warnings[0], /US addresses only/);
  });
}

test("money formatting", () => assert.equal(formatMoney(434, "USD"), "$434"));
