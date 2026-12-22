import { newVisit, buildPlan, planTotal, priceGaps, lineItems, homeScore, lossEstimate, visitNotes, familySummary, todoFor, earliestSealDate, FLOWS, stepInfo, CONCERNS, STATIONS } from "./visit";

const visit = (patch) => ({ ...newVisit(), role: "closer", systemCount: 2, ...patch });
const sad = { comfort: "major", airflow: "weak", bills: "much", runtime: "long", dust: "some" };
const happy = { comfort: "fine", airflow: "fine", bills: "normal", runtime: "normal", dust: "none" };

test("score and loss need real answers, never defaults", () => {
  expect(homeScore(visit())).toBeNull();
  expect(lossEstimate(visit({ electricBill: 300 }))).toBeNull();
  expect(homeScore(visit({ answers: happy }))).toBeGreaterThanOrEqual(85);
  expect(homeScore(visit({ answers: sad }))).toBeLessThan(50);
  expect(lossEstimate(visit({ answers: sad, electricBill: 300 })).high).toBeLessThanOrEqual(360);
});

test("fit follows the evidence, including a home that doesn't need us", () => {
  expect(buildPlan(visit()).fit).toBe("unknown");
  expect(buildPlan(visit({ answers: happy })).fit).toBe("weak");
  expect(buildPlan(visit({ answers: sad })).fit).toBe("possible");
  expect(buildPlan(visit({ answers: sad, findings: { unitGaps: true } })).fit).toBe("strong");
  expect(buildPlan(visit({ answers: { ...sad, sealedBefore: "yes" }, findings: { unitGaps: true } })).fit).toBe("possible");
});

test("plan is ordered repair, cleaning, sealing, insulation", () => {
  const p = buildPlan(visit({ findings: { crushed: true, dustyDucts: true, thinInsulation: true } }));
  expect(p.steps.map((s) => s.id)).toEqual(["repair", "cleaning", "sealing", "insulation"]);
});

test("a dirty filter alone does not sell duct cleaning", () => {
  expect(buildPlan(visit({ findings: { dirtyFilter: true } })).cleaning).toBe(false);
});

test("totals and line items agree", () => {
  for (const v of [
    visit(), visit({ systemCount: 1 }), visit({ systemCount: 4 }),
    visit({ findings: { dustyDucts: true }, cleaning: { on: null, price: "700" } }),
    visit({ systemCount: 5, finalPrice: "4900" }),
  ]) {
    expect(lineItems(v).reduce((s, i) => s + i.unitPrice * i.qty, 0)).toBe(planTotal(v));
    expect(priceGaps(v)).toEqual([]);
  }
  expect(planTotal(visit())).toBe(3400);
});

test("no price without a system count, a quote, or a confirmed 5+ price", () => {
  expect(priceGaps(visit({ systemCount: null }))).toHaveLength(1);
  expect(priceGaps(visit({ systemCount: 5 }))).toHaveLength(1);
  expect(priceGaps(visit({ systemCount: 5, finalPrice: "3000" }))).toHaveLength(1);
  expect(priceGaps(visit({ findings: { dustyDucts: true } }))).toHaveLength(1);
  expect(priceGaps(visit({ findings: { dustyDucts: true }, cleaning: { on: false, price: "" } }))).toEqual([]);
});

test("sold needs payment, agreement and cancellation notice", () => {
  expect(todoFor(visit({ outcome: "sold" }), "decide")).toHaveLength(3);
  expect(todoFor(visit({ outcome: "sold", payment: "full", agreementSigned: true, cancelNotice: true }), "decide")).toEqual([]);
});

test("earliest sealing date clears three business days", () => {
  expect(earliestSealDate(new Date(2026, 5, 1))).toBe("2026-06-05"); // Mon -> Fri
  expect(earliestSealDate(new Date(2026, 5, 5))).toBe("2026-06-10"); // Fri -> Sat, Mon, Tue -> Wed
});

test("the family summary leaves out internal notes", () => {
  const v = visit({ answers: sad, concerns: { price: true }, findings: { crushed: true }, followUpReason: "partner unsure" });
  expect(visitNotes(v)).toContain("Concerns raised: It costs too much");
  expect(visitNotes(v)).toContain("BLOCKED");
  const s = familySummary(v);
  expect(s).not.toMatch(/costs too much|partner unsure|score/i);
  expect(familySummary(visit({ answers: happy }))).toContain("may not be what your home needs");
});

test("every step exists and copy makes no banned promises", () => {
  Object.values(FLOWS).flat().forEach((id) => expect(stepInfo(id).coach.say).toBeTruthy());
  const copy = JSON.stringify([CONCERNS, STATIONS, Object.keys(FLOWS.closer).map((i) => stepInfo(FLOWS.closer[i]).coach)]);
  expect(copy).not.toMatch(/guarantee|today only|47%|4%|pays for itself/i);
});
