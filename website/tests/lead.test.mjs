// Run: npm test   (node's built-in test runner; no network access needed)
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleLead, normalizePhone, parseLead } from "../api/lead.js";

const FS = "https://formspree.io/f/abc";
const ENV = { GHL_TOKEN: "test-token", GHL_LOCATION_ID: "loc123", GHL_NOTIFY_WORKFLOW_ID: "wf1", FORMSPREE_ENDPOINT: FS, LEAD_EMAIL_COPY: "fallback" };
const LEAD = { name: "Jane Q Homeowner", phone: "(469) 555-0100", email: "Jane@Example.com", zip: "75070", issue: "highBills", message: "Upstairs is hot", smsService: true, smsMarketing: false, fillMs: 30000, pageUrl: "https://egcomfort.com/#cta" };
const META = { ip: "203.0.113.7", userAgent: "TestBrowser/1.0" };

let calls, responder, realFetch;
const byPath = (frag) => calls.filter((c) => c.url.includes(frag));
beforeEach(() => {
  calls = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const call = { url, opts, body: opts.body ? JSON.parse(opts.body) : null };
    calls.push(call);
    const { status = 200, json = {} } = responder(call) || {};
    return new Response(JSON.stringify(json), { status });
  };
  responder = (c) => (c.url.endsWith("/contacts/upsert") ? { json: { new: true, contact: { id: "c1" } } } : { json: {} });
});
afterEach(() => { globalThis.fetch = realFetch; });

test("normalizePhone", () => {
  assert.equal(normalizePhone("(469) 555-0100"), "+14695550100");
  assert.equal(normalizePhone("1-469-555-0100"), "+14695550100");
  assert.equal(normalizePhone("555-0100"), null);
});

test("validation errors return 400 and call nothing", async () => {
  const r = await handleLead({ name: "", phone: "12", email: "nope" }, ENV);
  assert.equal(r.status, 400);
  assert.deepEqual(r.json.fields.sort(), ["email", "name", "phone"]);
  assert.equal(calls.length, 0);
});

test("happy path: upsert WITHOUT tags, then merge tags, note, notify workflow", async () => {
  const r = await handleLead(LEAD, ENV, META);
  assert.equal(r.status, 200);
  const [up] = byPath("/contacts/upsert");
  assert.equal(up.opts.headers.Authorization, "Bearer test-token");
  assert.equal(up.opts.headers.Version, "2021-07-28");
  assert.equal(up.body.tags, undefined, "upsert must not send tags (would replace existing tags)");
  assert.equal(up.body.locationId, "loc123");
  assert.equal(up.body.firstName, "Jane");
  assert.equal(up.body.lastName, "Q Homeowner");
  assert.equal(up.body.phone, "+14695550100");
  assert.equal(up.body.email, "jane@example.com");

  const [tags] = byPath("/contacts/c1/tags");
  assert.deepEqual(tags.body.tags, ["website-lead", "sms-consent-service", "market-tx"]);

  const [wf] = byPath("/contacts/c1/workflow/wf1");
  assert.ok(wf, "team-alert workflow enrollment on every submission");

  const [note] = byPath("/notes?locationId=loc123");
  assert.deepEqual(note.body.relations, [{ objectKey: "contact", recordId: "c1" }]);
  assert.match(note.body.body, /High energy bills/);
  assert.match(note.body.body, /Service texts: YES/);
  assert.match(note.body.body, /Marketing texts: NO/);
  assert.match(note.body.body, /IP: 203\.0\.113\.7/);
  assert.match(note.body.body, /form version \d{4}-\d{2}-\d{2}/);

  assert.equal(byPath("formspree").length, 0, "fallback mode + all ok = no email");
});

test("repeat submission still enrolls the team-alert workflow", async () => {
  responder = (c) => (c.url.endsWith("/contacts/upsert") ? { json: { new: false, contact: { id: "c1" } } } : { json: {} });
  await handleLead(LEAD, ENV, META);
  assert.equal(byPath("/workflow/wf1").length, 1);
});

test("no consent: only website-lead and market tags", async () => {
  await handleLead({ ...LEAD, smsService: false }, ENV);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "market-tx"]);
});

test("marketing consent adds its own tag", async () => {
  await handleLead({ ...LEAD, smsMarketing: true }, ENV);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "sms-consent-marketing", "market-tx"]);
});

test("consent must be literal true", async () => {
  await handleLead({ ...LEAD, smsService: "true" }, ENV);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "market-tx"]);
});

test("version header is configurable", async () => {
  await handleLead(LEAD, { ...ENV, GHL_API_VERSION: "2021-07-28" });
  assert.equal(calls[0].opts.headers.Version, "2021-07-28");
});

test("LEAD_EMAIL_COPY defaults to always: email sent even when GHL is fine", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  await handleLead(LEAD, env);
  const [fs] = byPath("formspree");
  assert.equal(fs.body._subject, "New website lead");
  assert.equal(fs.body.ghlStatus, "ok");
});

test("a failed follow-up step (note/tags/notify) triggers the email copy", async () => {
  responder = (c) => (c.url.endsWith("/contacts/upsert") ? { json: { contact: { id: "c1" } } }
    : c.url.includes("/notes") ? { status: 401, json: { message: "scope notes.write missing" } } : { json: {} });
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 200);
  const [fs] = byPath("formspree");
  assert.equal(fs.body._subject, "New website lead (GHL needs attention)");
  assert.match(fs.body.ghlStatus, /note: GHL \/notes 401: scope notes.write missing/);
});

test("missing notify workflow id is reported, lead still saved", async () => {
  const { GHL_NOTIFY_WORKFLOW_ID: _omit, ...env } = ENV;
  const r = await handleLead(LEAD, env);
  assert.equal(r.status, 200);
  assert.match(byPath("formspree")[0].body.ghlStatus, /GHL_NOTIFY_WORKFLOW_ID not set/);
});

test("GHL contact failure falls back to email", async () => {
  responder = (c) => (c.url.includes("leadconnectorhq") ? { status: 401, json: { message: "Invalid JWT" } } : { json: {} });
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 200);
  assert.equal(byPath("leadconnectorhq").length, 1, "no follow-up calls without a contact");
  assert.match(byPath("formspree")[0].body.ghlStatus, /contact: GHL \/contacts\/upsert 401/);
});

test("GHL not configured goes straight to email (VITE_ name accepted)", async () => {
  const r = await handleLead(LEAD, { VITE_FORMSPREE_ENDPOINT: FS, LEAD_EMAIL_COPY: "fallback" });
  assert.equal(r.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FS);
  assert.equal(calls[0].body._subject, "New website lead");
  assert.equal(calls[0].body.ghlStatus, "not connected (email only)");
});

test("no CRM and email down returns 502", async () => {
  responder = () => ({ status: 500 });
  const r = await handleLead(LEAD, { FORMSPREE_ENDPOINT: FS });
  assert.equal(r.status, 502);
});

test("everything down returns 502", async () => {
  responder = () => ({ status: 500 });
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 502);
});

test("GHL saved but email down still returns 200", async () => {
  responder = (c) => (c.url.endsWith("/contacts/upsert") ? { json: { contact: { id: "c1" } } }
    : c.url.includes("formspree") ? { status: 500 } : { json: {} });
  const r = await handleLead(LEAD, { ...ENV, LEAD_EMAIL_COPY: "always" });
  assert.equal(r.status, 200);
});

test("honeypot: never reaches GHL, flagged email copy, fake success", async () => {
  const r = await handleLead({ ...LEAD, eg_hp: "x" }, ENV);
  assert.equal(r.status, 200);
  assert.equal(byPath("leadconnectorhq").length, 0);
  assert.match(byPath("formspree")[0].body._subject, /^\[Suspected spam: hidden field filled\]/);
});

test("too-fast submission treated as suspected spam", async () => {
  await handleLead({ ...LEAD, fillMs: 400 }, ENV);
  assert.equal(byPath("leadconnectorhq").length, 0);
  assert.match(byPath("formspree")[0].body._subject, /Suspected spam: submitted 400ms/);
});

test("token never appears in email payload", async () => {
  responder = (c) => (c.url.includes("leadconnectorhq") ? { status: 500 } : { json: {} });
  await handleLead(LEAD, ENV);
  assert.ok(!JSON.stringify(byPath("formspree")[0].body).includes("test-token"));
});

test("parseLead caps lengths", () => {
  const { lead } = parseLead({ ...LEAD, message: "x".repeat(5000) });
  assert.equal(lead.message.length, 2000);
});

test("HVAC partner inquiry gets the partner tag, not the homeowner tag, and its own email subject", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  await handleLead({ ...LEAD, issue: "hvacPartner", smsService: false }, env);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["hvac-partner-lead", "market-tx"]);
  assert.equal(byPath("/workflow/wf1").length, 1);
  assert.equal(byPath("formspree")[0].body._subject, "New HVAC partner inquiry");
});

test("quotedPrice: $3,250 first system + $500 each additional", async () => {
  const { quotedPrice } = await import("../api/lead.js");
  assert.equal(quotedPrice("1"), "$3,250");
  assert.equal(quotedPrice("2"), "$3,750");
  assert.equal(quotedPrice("3"), "$4,250");
  assert.equal(quotedPrice("5+"), "$5,250+");
  assert.equal(quotedPrice(""), "");
  assert.equal(quotedPrice("9"), "");
});

test("priceShown: 5+ systems are quoted on the call (from $5,250), in the lead email and the CRM note", async () => {
  const { priceShown } = await import("../api/lead.js");
  assert.equal(priceShown("5+"), "Quoted (from $5,250)");
  assert.equal(priceShown("2"), "$3,750");
  assert.equal(priceShown(""), "");
  await handleLead({ ...LEAD, acSystems: "5+" }, { ...ENV, LEAD_EMAIL_COPY: "always" }, META);
  assert.equal(byPath("formspree")[0].body.priceShown, "Quoted (from $5,250)");
  assert.match(byPath("/notes?locationId=loc123")[0].body.body, /Price shown: Quoted \(from \$5,250\)/);
});

test("parseLead keeps only known AC-system answers", () => {
  assert.equal(parseLead({ ...LEAD, acSystems: "2" }).lead.acSystems, "2");
  assert.equal(parseLead({ ...LEAD, acSystems: "<script>" }).lead.acSystems, "");
});

test("parseLead keeps the one-room issue from the homepage form", () => {
  assert.equal(parseLead({ ...LEAD, issue: "oneRoom" }).lead.issue, "One room is too hot or too cold");
  assert.equal(parseLead({ ...LEAD, issue: "nope" }).lead.issue, "");
});

test("market: Nevada leads get the market-nv tag, a Market line and an [NV] subject", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  const r = await handleLead({ ...LEAD, zip: "89052", market: "NV" }, env, META);
  assert.equal(r.status, 200);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "market-nv"]);
  assert.match(byPath("/notes")[0].body.body, /^Market: Nevada$/m);
  const [fs] = byPath("formspree");
  assert.equal(fs.body._subject, "[NV] New website lead");
  assert.equal(fs.body.market, "Nevada");
});

test("market: Texas is the default and is labelled in the email and note", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  await handleLead(LEAD, env, META);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "market-tx"]);
  assert.match(byPath("/notes")[0].body.body, /^Market: Texas$/m);
  const [fs] = byPath("formspree");
  assert.equal(fs.body._subject, "New website lead");
  assert.equal(fs.body.market, "Texas");
  await handleLead({ ...LEAD, market: "TX" }, env, META);
  assert.deepEqual(byPath("/tags")[1].body.tags, ["website-lead", "sms-consent-service", "market-tx"]);
});

test("market: unknown values are accepted as Texas and noted; case and spaces are forgiven", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  for (const bad of ["CA", "nevada", 5, {}, "<b>"]) {
    calls.length = 0;
    const r = await handleLead({ ...LEAD, market: bad }, env, META);
    assert.equal(r.status, 200, String(bad));
    assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "market-tx"], String(bad));
    const note = byPath("/notes")[0].body.body;
    assert.match(note, /^Market: Texas$/m);
    assert.match(note, /^Market check: Market value .* not recognized; treated as Texas$/m, String(bad));
    assert.match(byPath("formspree")[0].body.marketCheck, /not recognized; treated as Texas/);
  }
  assert.equal(parseLead({ ...LEAD, market: "x".repeat(500) }).lead.marketNotes[0].length < 80, true, "note stays short");
  assert.equal(parseLead({ ...LEAD, market: " nv " }).lead.market, "NV");
  assert.equal(parseLead({ ...LEAD, market: null }).lead.market, "TX");
  assert.deepEqual(parseLead({ ...LEAD, market: "TX" }).lead.marketNotes, []);
});

test("market: a Nevada ZIP on a Texas lead is accepted, noted and tagged market-check", async () => {
  const { LEAD_EMAIL_COPY: _omit, ...env } = ENV;
  for (const zip of ["89052", "88901", "89149-1234"]) {
    calls.length = 0;
    const r = await handleLead({ ...LEAD, zip }, env, META);
    assert.equal(r.status, 200, zip);
    assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "market-tx", "market-check"], zip);
    assert.match(byPath("/notes")[0].body.body, /^Market check: ZIP looks like Nevada$/m);
    assert.equal(byPath("formspree")[0].body.marketCheck, "ZIP looks like Nevada");
  }
  // Nevada leads with Nevada ZIPs and Texas leads with Texas ZIPs: no check.
  calls.length = 0;
  await handleLead({ ...LEAD, zip: "89052", market: "NV" }, env, META);
  assert.deepEqual(byPath("/tags")[0].body.tags, ["website-lead", "sms-consent-service", "market-nv"]);
  assert.doesNotMatch(byPath("/notes")[0].body.body, /Market check/);
  assert.equal(byPath("formspree")[0].body.marketCheck, undefined);
  assert.equal(parseLead(LEAD).lead.marketCheck, false);
});

test("market: Nevada problems and spam copies keep the [NV] prefix", async () => {
  responder = (c) => (c.url.includes("leadconnectorhq") ? { status: 500 } : { json: {} });
  await handleLead({ ...LEAD, market: "NV" }, ENV);
  assert.equal(byPath("formspree")[0].body._subject, "[NV] New website lead (GHL needs attention)");
  calls.length = 0;
  await handleLead({ ...LEAD, market: "NV", eg_hp: "x" }, ENV);
  assert.match(byPath("formspree")[0].body._subject, /^\[NV\] \[Suspected spam/);
});
