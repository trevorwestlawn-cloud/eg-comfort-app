import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { checkAccess, parseFiles } = require("../api/_lib/intake.js");
const readBillHandler = require("../api/read-bill.js");
const reviewHandler = require("../api/review-photos.js");

const env = { ESTIMATOR_ACCESS_CODE: "correct-horse-battery", ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "m" };
const jpg = { mediaType: "image/jpeg", data: "AAAA" };
const fake = (parsed_output, stop_reason = "end_turn") => {
  const calls = [];
  return { calls, beta: { messages: { parse: async (p) => { calls.push(p); return { stop_reason, parsed_output }; } } } };
};

test("access: closed until configured, then needs the right code", () => {
  const req = (code) => ({ headers: { "x-access-code": code } });
  assert.throws(() => checkAccess(req("x"), {}), { code: "not_configured" });
  assert.throws(() => checkAccess(req("short"), { ...env, ESTIMATOR_ACCESS_CODE: "short" }), { code: "not_configured" });
  assert.throws(() => checkAccess(req("nope"), env), { code: "bad_access_code" });
  assert.throws(() => checkAccess({ headers: {} }, env), { code: "bad_access_code" });
  assert.doesNotThrow(() => checkAccess(req(env.ESTIMATOR_ACCESS_CODE), env));
});

test("files: type, count and size limits", () => {
  assert.throws(() => parseFiles({}, {}), { code: "no_files" });
  assert.throws(() => parseFiles({ files: [{ mediaType: "text/html", data: "AAAA" }] }, { allowPdf: true }), { code: "bad_file" });
  assert.throws(() => parseFiles({ files: [{ mediaType: "application/pdf", data: "AAAA" }] }, { allowPdf: false }), { code: "bad_file" });
  assert.throws(() => parseFiles({ files: Array(11).fill(jpg) }, {}), { code: "too_many_files" });
  assert.throws(() => parseFiles({ files: [{ ...jpg, data: "A".repeat(4300001) }] }, {}), { code: "too_large" });
});

const service = { fuel: "electric", unit: "kWh", periodEnd: "2026-12-05", periodDays: 30, usage: 1000, currentCharges: 150, fixedCharges: 10, history: [], historySource: "none" };

test("bill: impossible values become null, and history is cleaned", async () => {
  const c = fake({ isUtilityBill: true, flags: ["estimated_reading", "estimated_reading"], services: [
    { ...service, usage: 999999, periodDays: 400, fixedCharges: 200, periodEnd: "Dec 5", history: [{ month: "2026-13", usage: 5 }, { month: "2026-02", usage: 900 }, { month: "2026-01", usage: 1100 }], historySource: "printed_numbers" },
    { ...service, unit: "CCF" },
  ] });
  const r = await readBillHandler.readBill({ files: [jpg] }, env, c);
  assert.equal(r.services.length, 1);
  assert.deepEqual([r.services[0].usage, r.services[0].periodDays, r.services[0].fixedCharges, r.services[0].periodEnd], [null, null, null, null]);
  assert.deepEqual(r.services[0].history.map((h) => h.month), ["2026-01", "2026-02"]);
  assert.deepEqual(r.flags, ["estimated_reading"]);
  assert.equal(c.calls[0].model, "m");
});

test("unfinished or refused answers are errors, not data", async () => {
  for (const stop of ["max_tokens", "refusal", "schema_enforcement_failed"]) {
    await assert.rejects(readBillHandler.readBill({ files: [jpg] }, env, fake({}, stop)), { code: "failed" });
  }
});

test("photos: findings about photos that weren't sent are dropped", async () => {
  const r = await reviewHandler.reviewPhotos({ files: [jpg] }, env, fake({
    photos: [{ photo: 1, shows: "ducts", usable: true }, { photo: 7, shows: "ducts", usable: true }],
    signs: [{ photo: 7, sign: "disconnected_duct", certainty: "clear", where: "other" }], ductLocation: "vented_attic", retake: [],
  }));
  assert.equal(r.photos.length, 1);
  assert.equal(r.signs.length, 0);
});

test("handler: GET is refused, and unconfigured POST says so", async () => {
  const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(s) { this.code = s; return this; }, json(b) { this.body = b; } });
  const a = res(); await readBillHandler({ method: "GET", headers: {} }, a); assert.equal(a.code, 405);
  const b = res(); await readBillHandler({ method: "POST", headers: {}, body: {} }, b); assert.equal(b.code, 503);
  assert.equal(b.headers["Cache-Control"], "no-store");
});
