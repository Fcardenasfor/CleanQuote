// Table-driven tests for estimate(). Run: node --test estimate.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimate, formatMoney } from "./estimate.mjs";

const rates = JSON.parse(readFileSync(new URL("./rates.example.json", import.meta.url)));

test("standard 2-bed/1-bath, inside free radius", () => {
  const r = estimate({ rooms: { bedroom: 2, bathroom: 1, kitchen: 1, living: 1 }, type: "standard", distanceKm: 10 }, rates);
  assert.equal(r.total, 155);                       // 2*25 + 35 + 45 + 25
});

test("deep clean multiplies base, adds per-unit windows and travel beyond 15 km", () => {
  const r = estimate({ rooms: { bedroom: 3, bathroom: 2, kitchen: 1, living: 1 }, type: "deep",
    addOns: { windows: 10, oven: 1 }, distanceKm: 25 }, rates);
  // base 3*25+2*35+45+25 = 215; ×1.6 = 344; add-ons 60+30 = 90; travel (25-15)*0.8 = 8 → 442
  assert.equal(r.total, 442);
  assert.deepEqual(r.range, { low: 388.96, high: 495.04 });
});

test("area beats rooms when larger; weekly discount applies before travel", () => {
  const r = estimate({ rooms: { bedroom: 1 }, areaSqFt: 2000, type: "standard", frequency: "weekly", distanceKm: 0 }, rates);
  // base max(25, 240) = 240; −15% = 204
  assert.equal(r.total, 204);
});

test("minimum charge and unknown location warning", () => {
  const r = estimate({ rooms: { bathroom: 1 }, type: "standard" }, rates);
  assert.equal(r.total, 120);
  assert.match(r.warnings[0], /to be confirmed/);
});

test("outside service area returns a custom-quote result with no price or range", () => {
  const r = estimate({ rooms: { kitchen: 3 }, type: "deep", addOns: { oven: 1 }, distanceKm: 80 }, rates);
  assert.equal(r.status, "custom_quote");
  assert.equal(r.total, null);
  assert.equal(r.range, null);
  assert.equal(r.crewHours, null);
  assert.deepEqual(r.lines, []);
  assert.match(r.warnings[0], /request a custom quote/);
});

test("exactly at the max radius is still priced", () => {
  const r = estimate({ rooms: { kitchen: 3 }, type: "standard", distanceKm: 60 }, rates);
  assert.equal(r.status, "estimate");
  assert.equal(r.total, 171);   // 3*45 + (60-15)*0.8
});

test("money formatting", () => assert.equal(formatMoney(442, "USD"), "$442"));
