import { isSameCustomer } from "../api/_lib/hcpClient";
import { applyPatch, visitFromFile, newVisit, buildPlan, planTotal, priceGaps, lineItems, homeScore, lossEstimate, visitNotes, familySummary, todoFor, earliestSealDate, FLOWS, stepInfo, CONCERNS, STATIONS } from "./visit";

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
    visit({ systemCount: 5, exactSystems: "7" }), visit({ systemCount: 5, exactSystems: "5", finalPrice: "4900.4" }),
  ]) {
    expect(lineItems(v).reduce((s, i) => s + i.unitPrice * i.qty, 0)).toBe(planTotal(v));
    expect(priceGaps(v)).toEqual([]);
  }
  expect(planTotal(visit())).toBe(3400);
});

test("no price without a system count, a quote, or a confirmed 5+ price", () => {
  expect(priceGaps(visit({ systemCount: null }))).toHaveLength(1);
  expect(priceGaps(visit({ systemCount: 5 }))).toHaveLength(1);
  expect(priceGaps(visit({ systemCount: 5, exactSystems: "7", finalPrice: "4600" }))).toHaveLength(1);
  expect(planTotal(visit({ systemCount: 5, exactSystems: "7" }))).toBe(5400);
  expect(priceGaps(visit({ cleaning: { on: true, price: "99999999" } }))).toHaveLength(1);
  expect(priceGaps(visit({ findings: { dustyDucts: true } }))).toHaveLength(1);
  expect(priceGaps(visit({ findings: { dustyDucts: true }, cleaning: { on: false, price: "" } }))).toEqual([]);
});

test("sold needs payment, agreement and cancellation notice", () => {
  expect(todoFor(visit({ outcome: "sold" }), "decide")).toHaveLength(4);
  expect(todoFor(visit({ outcome: "sold", payment: "full", sealDateLater: true, agreementSigned: true, cancelNotice: true }), "decide")).toEqual([]);
});

test("earliest sealing date clears three business days", () => {
  expect(earliestSealDate(new Date(2026, 5, 1))).toBe("2026-06-05"); // Mon -> Fri
  expect(earliestSealDate(new Date(2026, 11, 23))).toBe("2026-12-29"); // Christmas and a Sunday
  expect(earliestSealDate(new Date(2026, 6, 1))).toBe("2026-07-08"); // July 4 on a Saturday, observed Friday
  expect(earliestSealDate(new Date(2026, 10, 24))).toBe("2026-11-29"); // Thanksgiving
  expect(earliestSealDate(new Date(2026, 5, 5))).toBe("2026-06-10"); // Fri -> Sat, Mon, Tue -> Wed
});

test("the family summary leaves out internal notes", () => {
  const v = visit({ answers: sad, concerns: { price: true }, findings: { crushed: true }, followUpReason: "partner unsure" });
  expect(visitNotes(v)).toContain("Concerns raised: It costs too much");
  expect(visitNotes(v)).toContain("BLOCKED");
  const s = familySummary(v);
  expect(s).not.toMatch(/costs too much|partner unsure|score/i);
  const weak = familySummary(visit({ answers: happy }));
  expect(weak).toContain("may not be what your home needs");
  expect(weak).not.toContain("$");
  expect(familySummary(visit({ answers: sad, outcome: "notfit" }))).not.toContain("$");
  expect(familySummary(visit({ answers: happy, role: "setter" }))).not.toContain("$");
  const sold = familySummary(visit({ answers: happy, wantsAnyway: true, outcome: "sold", sealDate: "2027-01-05" }));
  expect(sold).toContain("$3,400"); expect(sold).toContain("You can cancel until midnight"); expect(sold).toContain("January 5, 2027");
  expect(familySummary(visit({ answers: sad, outcome: "followup", followUpAt: "2027-01-05T18:00" }))).toContain("We'll talk again: Tuesday, January 5, 2027");
});

test("every step exists and copy makes no banned promises", () => {
  Object.values(FLOWS).flat().forEach((id) => expect(stepInfo(id).coach.say).toBeTruthy());
  const copy = JSON.stringify([CONCERNS, STATIONS, Object.keys(FLOWS.closer).map((i) => stepInfo(FLOWS.closer[i]).coach)]);
  expect(copy).not.toMatch(/guarantee|today only|47%|4%|pays for itself/i);
});

test("damage is never called a weak fit, and vent symptoms alone are not strong", () => {
  expect(buildPlan(visit({ answers: happy, findings: { disconnected: true } })).fit).toBe("possible");
  expect(buildPlan(visit({ answers: sad, findings: { weakVent: true, dustLines: true } })).fit).toBe("possible");
});

test("a setter's visit opens as a fresh advisor visit; junk is refused", () => {
  const setter = visit({ role: "setter", advisor: "Sam", answers: sad, sent: { id: "est_1" }, followUpAt: "2027-01-05T18:00", outcome: "sold", agreementSigned: true });
  const v = visitFromFile({ app: "eg-comfort-visit", visit: { ...setter, evil: 1, photos: "x", systemCount: 99 } }, "Lee");
  expect(v).toMatchObject({ role: "closer", advisor: "Lee", setBy: "Sam", setterEstimate: "est_1", outcome: null, agreementSigned: false, sent: null, photos: [], systemCount: null, answers: sad });
  expect(v.evil).toBeUndefined();
  expect(() => visitFromFile({ hello: 1 }, "Lee")).toThrow("visit file");
});

test("changing the price clears signed paperwork; other edits don't", () => {
  const signed = visit({ agreementSigned: true, cancelNotice: true });
  expect(applyPatch(signed, { systemCount: 4 })).toMatchObject({ agreementSigned: false, cancelNotice: false });
  expect(applyPatch(signed, { payment: "full" })).toMatchObject({ agreementSigned: true, cancelNotice: true });
});

test("only the same street, ZIP and last name reuse a Housecall Pro customer", () => {
  const c = { last_name: "Example", addresses: [{ street: "12 Test Lane", zip: "75070" }] };
  expect(isSameCustomer(c, "12 test ln.", "75070-1234", "example")).toBe(true);
  expect(isSameCustomer(c, "112 Test Ln", "75070")).toBe(false);
  expect(isSameCustomer(c, "12 Test Ln", "75071")).toBe(false);
  expect(isSameCustomer(c, "12 Test Ln", "75070", "Newowner")).toBe(false);
  expect(isSameCustomer({ last_name: "Example" }, "12 Test Ln")).toBe(false);
});
