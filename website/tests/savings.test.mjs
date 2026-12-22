import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateSavings, ductCondition, summaryText, spendText, coversText, rangeText, toBaseUnit, billLooksOff, BANDS, MAX_BAND, NUMBERS_OFF, DISCLAIMER } from "../src/lib/savings.js";

const hist = (year, values) => values.map((usage, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, usage }));

// The owner's home, from the public case study on egcomfort.com: usage in the
// year before sealing. The bills then fell by about 246 CCF (~$580), but that
// isn't weather-adjusted, so don't tune the bands to it.
const ownGas = { fuel: "gas", unit: "CCF", periodEnd: "2025-10-20", periodDays: 30, usage: 99, currentCharges: 99 * 2.36, fixedCharges: 0, history: hist(2025, [538, 462, 226, 170, 111, 35, 40, 31, 85, 99, 213, 347]) };
const ownElec = { fuel: "electric", unit: "kWh", periodEnd: "2025-10-05", periodDays: 30, usage: 2737, currentCharges: 25 + 2737 * 0.137, fixedCharges: 25, history: hist(2025, [1697, 2565, 1982, 1816, 1917, 2247, 2261, 3046, 3931, 2737, 1784]) };
const gasHome = { heating: "gas", sqft: 3700, pool: false };

test("sanity check: the owner's raw gas drop falls inside the range", () => {
  const r = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition: "typical" });
  const heat = r.parts.find((p) => p.key === "heating").savings;
  assert.ok(heat[0] < 580 && heat[1] > 580, `heating ${heat}`);
  assert.equal(r.confidence, "good");
});

test("never above 20% of heating and cooling cost, for any condition", () => {
  for (const c of Object.keys(BANDS)) {
    assert.ok(Math.max(...BANDS[c].cooling, ...BANDS[c].heating) <= MAX_BAND);
    const r = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition: c });
    assert.ok(r.high <= r.parts.reduce((a, p) => a + p.cap, 0) && r.low <= r.high && r.low >= 0);
  }
});

test("worse ducts never lower the estimate", () => {
  const f = (condition) => estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition });
  assert.ok(f("tight").high < f("typical").high && f("typical").low < f("leaky").low);
});

test("one January gas bill lands near the same home's 12-month answer", () => {
  const jan = { ...ownGas, periodEnd: "2025-01-20", usage: 538, currentCharges: 538 * 2.36, history: [] };
  const one = estimateSavings({ home: gasHome, gas: jan, condition: "typical" }).parts[0];
  const full = estimateSavings({ home: gasHome, gas: ownGas, condition: "typical" }).parts[0];
  assert.equal(one.method, "scaled");
  const mid = (r) => (r[0] + r[1]) / 2;
  assert.ok(Math.abs(mid(one.use) / mid(full.use) - 1) < 0.35, `${one.use} vs ${full.use}`);
});

test("a December electric bill can't size cooling by itself", () => {
  const dec = { fuel: "electric", unit: "kWh", periodEnd: "2026-12-10", periodDays: 30, usage: 900, currentCharges: 130, fixedCharges: 10, history: [] };
  const noSize = estimateSavings({ home: { heating: "gas" }, electric: dec, condition: "typical" });
  assert.equal(noSize.ok, false);
  assert.ok(noSize.notes.some((n) => n.includes("summer")));
  const sized = estimateSavings({ home: { heating: "gas", sqft: 2400 }, electric: dec, condition: "typical" });
  assert.equal(sized.confidence, "low");
});

test("all-electric home gets cooling and heating from one bill", () => {
  const e = { fuel: "electric", unit: "kWh", periodEnd: "2026-08-20", periodDays: 30, usage: 2400, currentCharges: 330, fixedCharges: 10, history: hist(2026, [2300, 2000, 1500, 1100, 1200, 1700, 2200, 2400]) .concat([{ month: "2025-09", usage: 2100 }, { month: "2025-10", usage: 1400 }, { month: "2025-11", usage: 1150 }, { month: "2025-12", usage: 1900 }]) };
  const r = estimateSavings({ home: { heating: "heatpump", sqft: 2400 }, electric: e, condition: "typical" });
  assert.deepEqual(r.parts.map((p) => p.key), ["cooling", "heating"]);
});

test("solar: electric is left out, gas still estimated", () => {
  const r = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, flags: ["solar_or_buyback"], condition: "typical" });
  assert.deepEqual(r.parts.map((p) => p.fuel), ["gas"]);
  assert.equal(r.complete, false);
});

test("bill-credit plans and unusual (but possible) rates fall back to a typical rate", () => {
  const plan = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, flags: ["bill_credit_or_tiered_plan"], condition: "typical" });
  assert.equal(plan.parts[0].rateFromBill, false);
  // $0.35/kWh: possible, but outside the rates the estimate trusts.
  const odd = estimateSavings({ home: gasHome, electric: { ...ownElec, currentCharges: 25 + 2737 * 0.35 }, gas: ownGas, condition: "typical" });
  assert.equal(odd.ok, true);
  assert.equal(odd.parts[0].rateFromBill, false);
});

test("impossible numbers: no result, just a check-your-numbers message", () => {
  const off = (over, fuel = "electric", sqft = 3700) => billLooksOff({ ...(fuel === "gas" ? ownGas : ownElec), ...over }, fuel, sqft);
  // Days in the period: 10–45 only.
  for (const d of [0, 5, 9, 46, 90]) assert.equal(off({ periodDays: d }), true, `days ${d}`);
  for (const d of [10, 30, 45, null]) assert.equal(off({ periodDays: d }), false, `days ${d}`);
  // More than 8 kWh per sq ft in a month (on the bill or any month of history).
  assert.equal(off({ usage: 2737 }, "electric", 300), true);
  assert.equal(off({ history: [{ month: "2025-07", usage: 40000 }] }, "electric", 3700), true);
  assert.equal(off({ usage: 2737 }, "electric", null), false, "no size, no size check");
  // Price per unit: $0.05–$0.40/kWh, $0.80–$4/CCF.
  assert.equal(off({ currentCharges: 4000 }), true, "$1.45/kWh");
  assert.equal(off({ currentCharges: 100 }), true, "$0.04/kWh");
  assert.equal(off({ currentCharges: 99 * 5, fixedCharges: 0 }, "gas"), true, "$5/CCF");
  assert.equal(off({ currentCharges: 50, fixedCharges: 0 }, "gas"), true, "$0.51/CCF");
  // A small summer gas bill is mostly fixed charges: not flagged.
  assert.equal(off({ usage: 8, currentCharges: 49.4, fixedCharges: null }, "gas"), false);
  const r = estimateSavings({ home: gasHome, electric: { ...ownElec, periodDays: 90 }, gas: ownGas, condition: "typical" });
  assert.equal(r.ok, false);
  assert.equal(r.implausible, true);
  assert.deepEqual(r.notes, [NUMBERS_OFF]);
  assert.equal(NUMBERS_OFF, "These numbers look off. Check the usage and the days in the period.");
  assert.equal(summaryText(r), "");
});

test("result note: a rough range, not a promise, and no comparison with the price", () => {
  assert.equal(DISCLAIMER, "This is a rough range, not a promise. The only way to know your leakage is to measure it, which is part of every sealing job.");
  const text = summaryText(estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition: "typical" }));
  assert.doesNotMatch(text, /3,000|3,250|3,400|3,750|4,250|pays? (for )?itself|payback|price/i);
});

test("units: MCF and therms match CCF", () => {
  assert.equal(toBaseUnit(2, "MCF"), 20);
  assert.ok(Math.abs(toBaseUnit(103.6, "therms") - 100) < 1e-9);
});

test("ducts: answers win, photos only help place them, and never raise the number", () => {
  const leakyPhoto = { ductLocation: "vented_attic", signs: [{ sign: "disconnected_duct", certainty: "clear" }] };
  const c = (ducts, history, review = null) => ductCondition({ ducts, history, review });
  assert.equal(c("attic", "never"), "typical");
  assert.equal(c("unknown", "unknown"), "unknown");
  assert.equal(c("unknown", "unknown", leakyPhoto), "typical");
  assert.equal(c("inside", "never", leakyPhoto), "tight");
  assert.equal(c("attic", "sealed"), "tight");
  assert.equal(c("attic", "replaced"), "newer");
  assert.equal(c("attic", "leaks_found"), "leaky");
});

test("copied summary: a range, no promise", () => {
  const r = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition: "typical" });
  assert.match(summaryText(r), /not a promise/);
  assert.doesNotMatch(summaryText(r), /guarantee|will save/i);
  assert.equal(rangeText({ low: 0, high: 0 }), "Little or none");
});

test("spend: shown for the parts we estimated, and named that way", () => {
  const both = estimateSavings({ home: gasHome, electric: ownElec, gas: ownGas, condition: "typical" });
  assert.equal(coversText(both), "heating and cooling");
  assert.ok(Math.abs(both.spend[0] - both.parts.reduce((a, p) => a + p.cost[0], 0)) <= 25);
  assert.ok(both.spend[0] > both.high);
  assert.match(summaryText(both), new RegExp(spendText(both).replace(/\$/g, "\\$")));
  const one = estimateSavings({ home: gasHome, electric: ownElec, condition: "typical" });
  assert.equal(coversText(one), "cooling");
  assert.ok(one.spend[1] < both.spend[1]);
});

test("an old gas bill is flagged, because gas rates have changed", () => {
  const notes = (periodEnd) => estimateSavings({ home: gasHome, gas: { ...ownGas, periodEnd }, condition: "typical" }).notes.join(" ");
  assert.match(notes("2026-03-20"), /before October 2026/);
  assert.doesNotMatch(notes("2026-11-20"), /before October 2026/);
});

test("AC age only matters when no bill covers summer", () => {
  const dec = { unit: "kWh", periodEnd: "2026-12-10", periodDays: 30, usage: 900, currentCharges: 130, fixedCharges: 10, history: [] };
  const run = (acAge, electric) => estimateSavings({ home: { heating: "other", sqft: 2400, acAge }, electric, condition: "typical" }).parts[0].use;
  assert.ok(run("old", dec)[1] > run("new", dec)[1]);
  assert.deepEqual(run("old", ownElec), run("new", ownElec));
});

test("all-electric: a summer month isn't mistaken for the heating baseline", () => {
  const e = { unit: "kWh", periodEnd: "2026-01-20", periodDays: 30, usage: 3000, currentCharges: 400, fixedCharges: 10, history: [] };
  const heat = (history) => estimateSavings({ home: { heating: "heatpump" }, electric: { ...e, history }, condition: "typical" }).parts.find((p) => p.key === "heating").use;
  assert.deepEqual(heat([{ month: "2025-08", usage: 2800 }]), heat([]));
});

test("all-electric history recovers known cooling and heating loads", () => {
  // 900 kWh/mo baseload, 4,300 cooling, 2,900 heating, spread by bill-month degree days.
  const HDD = [582, 413, 246, 82, 10, 0, 0, 0, 3, 69, 285, 528], CDD = [2, 8, 35, 102, 290, 506, 642, 643, 410, 154, 27, 4];
  const at = (t, i) => (t[i] + t[(i + 11) % 12]) / 2;
  const total = (t) => t.reduce((a, b) => a + b, 0);
  const history = hist(2026, HDD.map((_, i) => 900 + (4300 * at(CDD, i)) / total(CDD) + (2900 * at(HDD, i)) / total(HDD)));
  const r = estimateSavings({ home: { heating: "heatpump" }, electric: { unit: "kWh", history }, condition: "typical" });
  const [cool, heat] = r.parts.map((p) => p.use);
  assert.ok(cool[0] < 4300 && cool[1] > 4300 && heat[0] < 2900 && heat[1] > 2900, `${cool} ${heat}`);
});

test("empty-house months don't inflate cooling", () => {
  const normal = hist(2026, [900, 900, 900, 950, 1200, 1700, 2000, 2000, 1600, 1100, 900, 900]);
  const vacant = normal.map((h, i) => (i === 2 ? { ...h, usage: 0 } : h));
  const use = (history) => estimateSavings({ home: { heating: "other" }, electric: { unit: "kWh", history }, condition: "typical" }).parts[0].use[1];
  assert.ok(Math.abs(use(vacant) / use(normal) - 1) < 0.1);
});

test("a tiny gas bill with unknown fixed charges doesn't set the rate", () => {
  const g = { ...ownGas, periodEnd: "2025-08-20", usage: 8, currentCharges: 49.4, fixedCharges: null };
  assert.equal(estimateSavings({ home: gasHome, gas: g, condition: "typical" }).parts[0].rateFromBill, false);
});

test("shaky readings can't be marked good, and an undated bill is called out", () => {
  const base = { home: gasHome, electric: ownElec, gas: ownGas, condition: "typical" };
  assert.equal(estimateSavings({ ...base, flags: ["hard_to_read"] }).confidence, "medium");
  assert.ok(estimateSavings({ ...base, gas: { ...ownGas, periodEnd: null } }).notes.some((n) => n.includes("no end date")));
});
