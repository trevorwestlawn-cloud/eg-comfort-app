import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFiles, checkOrigin, checkRate } from "../api/_intake.js";
import readBillHandler, { readBill } from "../api/read-bill.js";
import { reviewPhotos } from "../api/review-photos.js";

const env = { ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "m" };
const jpg = { mediaType: "image/jpeg", data: "AAAA" };
const fake = (parsed_output, stop_reason = "end_turn") => {
  const calls = [];
  return { calls, beta: { messages: { parse: async (p) => { calls.push(p); return { stop_reason, parsed_output }; } } } };
};

test("only our own pages can post, and one visitor can't post forever", () => {
  assert.doesNotThrow(() => checkOrigin({ origin: "https://egcomfort.com", host: "egcomfort.com" }));
  for (const origin of [undefined, "null", "https://evil.example"]) assert.throws(() => checkOrigin({ origin, host: "egcomfort.com" }), { code: "forbidden" });
  const t = Date.now();
  for (let i = 0; i < 12; i++) checkRate("1.2.3.4", t);
  assert.throws(() => checkRate("1.2.3.4", t), { code: "busy" });
  assert.doesNotThrow(() => checkRate("5.6.7.8", t));
  assert.doesNotThrow(() => checkRate("1.2.3.4", t + 3600001));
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
  const r = await readBill({ files: [jpg] }, env, c);
  assert.equal(r.services.length, 1);
  assert.deepEqual([r.services[0].usage, r.services[0].periodDays, r.services[0].fixedCharges, r.services[0].periodEnd], [null, null, null, null]);
  assert.deepEqual(r.services[0].history.map((h) => h.month), ["2026-01", "2026-02"]);
  assert.deepEqual(r.flags, ["estimated_reading"]);
  assert.equal(c.calls[0].model, "m");
});

test("unfinished or refused answers are errors, not data", async () => {
  for (const stop of ["max_tokens", "refusal", "schema_enforcement_failed"]) {
    await assert.rejects(readBill({ files: [jpg] }, env, fake({}, stop)), { code: "failed" });
  }
});

test("photos: findings about photos that weren't sent are dropped", async () => {
  const r = await reviewPhotos({ files: [jpg] }, env, fake({
    photos: [{ photo: 1, shows: "ducts", usable: true }, { photo: 7, shows: "ducts", usable: true }],
    signs: [{ photo: 7, sign: "disconnected_duct", certainty: "clear", where: "other" }], ductLocation: "vented_attic", retake: [],
  }));
  assert.equal(r.photos.length, 1);
  assert.equal(r.signs.length, 0);
});

test("handler: says it's off until configured, and refuses other methods", async () => {
  const call = async (method) => { const r = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; } }; await readBillHandler({ method, headers: {}, body: {} }, r); return r; };
  assert.deepEqual((await call("GET")).body, { enabled: false });
  assert.equal((await call("POST")).code, 503);
  assert.equal((await call("PUT")).code, 405);
});
