// Run: npm test   (node's built-in test runner; no network access needed)
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleLead, normalizePhone, parseLead } from "../api/lead.js";

const ENV = { GHL_TOKEN: "test-token", GHL_LOCATION_ID: "loc123", VITE_FORMSPREE_ENDPOINT: "https://formspree.io/f/abc" };
const LEAD = { name: "Jane Q Homeowner", phone: "(469) 555-0100", email: "Jane@Example.com", zip: "75070", issue: "highBills", message: "Upstairs is hot", smsConsent: true };

let calls, responder, realFetch;
beforeEach(() => {
  calls = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const call = { url, opts, body: opts.body ? JSON.parse(opts.body) : null };
    calls.push(call);
    const { status = 200, json = {} } = responder(call) || {};
    return new Response(JSON.stringify(json), { status });
  };
  responder = (c) => c.url.endsWith("/contacts/upsert")
    ? { json: { new: true, contact: { id: "c1" } } }
    : { json: {} };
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

test("honeypot silently succeeds without sending", async () => {
  const r = await handleLead({ ...LEAD, company: "Spam LLC" }, ENV);
  assert.equal(r.status, 200);
  assert.equal(calls.length, 0);
});

test("happy path: upsert with tags, then note", async () => {
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 200);
  assert.equal(calls.length, 2);
  const [up, note] = calls;
  assert.equal(up.url, "https://services.leadconnectorhq.com/contacts/upsert");
  assert.equal(up.opts.headers.Authorization, "Bearer test-token");
  assert.equal(up.opts.headers.Version, "2021-07-28");
  assert.deepEqual(up.body.tags, ["website-lead", "sms-consent"]);
  assert.equal(up.body.locationId, "loc123");
  assert.equal(up.body.firstName, "Jane");
  assert.equal(up.body.lastName, "Q Homeowner");
  assert.equal(up.body.phone, "+14695550100");
  assert.equal(up.body.email, "jane@example.com");
  assert.equal(note.url, "https://services.leadconnectorhq.com/contacts/c1/notes");
  assert.match(note.body.body, /High energy bills/);
  assert.match(note.body.body, /SMS consent: YES/);
});

test("no consent: no sms-consent tag", async () => {
  await handleLead({ ...LEAD, smsConsent: false }, ENV);
  assert.deepEqual(calls[0].body.tags, ["website-lead"]);
  assert.match(calls[1].body.body, /SMS consent: NO/);
});

test("smsConsent must be literal true", async () => {
  await handleLead({ ...LEAD, smsConsent: "true" }, ENV);
  assert.deepEqual(calls[0].body.tags, ["website-lead"]);
});

test("version header is configurable", async () => {
  await handleLead(LEAD, { ...ENV, GHL_API_VERSION: "v3" });
  assert.equal(calls[0].opts.headers.Version, "v3");
});

test("note failure still counts as success", async () => {
  responder = (c) => c.url.endsWith("/contacts/upsert")
    ? { json: { contact: { id: "c1" } } } : { status: 500, json: { message: "boom" } };
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 200);
  assert.equal(calls.length, 2);
});

test("GHL failure falls back to Formspree", async () => {
  responder = (c) => c.url.includes("leadconnectorhq") ? { status: 401, json: { message: "Invalid JWT" } } : { json: { ok: true } };
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 200);
  const fs = calls.at(-1);
  assert.equal(fs.url, "https://formspree.io/f/abc");
  assert.equal(fs.body.smsConsent, "yes");
});

test("GHL not configured goes straight to Formspree", async () => {
  const r = await handleLead(LEAD, { VITE_FORMSPREE_ENDPOINT: "https://formspree.io/f/abc" });
  assert.equal(r.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://formspree.io/f/abc");
});

test("everything down returns 502", async () => {
  responder = () => ({ status: 500 });
  const r = await handleLead(LEAD, ENV);
  assert.equal(r.status, 502);
});

test("token never appears in Formspree payload", async () => {
  responder = (c) => c.url.includes("leadconnectorhq") ? { status: 500 } : { json: {} };
  await handleLead(LEAD, ENV);
  assert.ok(!JSON.stringify(calls.at(-1).body).includes("test-token"));
});

test("parseLead trims and caps lengths", () => {
  const { lead } = parseLead({ ...LEAD, message: "x".repeat(5000) });
  assert.equal(lead.message.length, 2000);
});
