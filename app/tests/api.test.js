// Run: npm run test:api   (no network needed)
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { fakeCrm } = require("./fakeCrm");
const auth = require("../api/_lib/auth");
const { writeAppData, readAppData } = require("../api/_lib/appData");
const api = (name) => require("../api/" + name);

const LEE = { name: "Lee", code: "lee-code-123456" }, SAM = { name: "Sam", code: "sam-code-123456" };
let crm;
beforeEach(() => {
  process.env.APP_LOGINS = "Lee:lee-code-123456, Sam:sam-code-123456, Short:tooshort";
  process.env.GHL_TOKEN = "test-token"; process.env.GHL_LOCATION_ID = "loc1";
  crm = fakeCrm(); global.fetch = crm.fetch; console.error = () => {};
});

async function hit(name, { method = "POST", body, query, who = LEE, headers } = {}) {
  const out = { headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, status(s) { out.status = s; return this; }, json(j) { out.json = j; return this; } };
  await api(name)({ method, body, query, headers: Object.assign({ "x-eg-app": "1" }, who ? { cookie: auth.makeCookie(who).split(";")[0] } : {}, headers) }, res);
  return out;
}
const VISIT = {
  outcome: "sold", customer: { firstName: "Pat", lastName: "Example", phone: "(469) 555-0100", email: "Pat@Example.test", address: "12 Test Ln", city: "McKinney", state: "TX", zip: "75070" },
  notes: "Outcome: Going ahead", lineItems: [{ label: "First system", unitPrice: 3000, qty: 1 }, { label: "Additional", unitPrice: 400, qty: 1 }], makeEstimate: true,
  photos: [{ title: "Indoor unit", url: "https://files.example.test/1.jpg" }], sealDay: "Monday, January 4, 2027",
};

test("nothing works without signing in", async () => {
  for (const [name, method] of [["find", "POST"], ["visit", "POST"], ["visits", "GET"], ["photo", "POST"], ["summary", "POST"], ["crm-check", "GET"]]) {
    assert.equal((await hit(name, { method, who: null, body: {} })).status, 401, name);
    assert.equal((await hit(name, { method, who: { name: "Lee", code: "wrong-code-12345" }, body: {} })).status, 401, name);
  }
  assert.equal(crm.db.calls.length, 0);
});

test("sign-in: right code, wrong code, short codes, expiry, removed person, other sites", async () => {
  const ok = await hit("session", { who: null, body: { code: LEE.code } });
  assert.equal(ok.json.name, "Lee");
  assert.match(ok.headers["Set-Cookie"], /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await hit("session", { who: null, body: { code: "nope" } })).status, 401);
  assert.equal((await hit("session", { who: null, body: { code: "tooshort" } })).status, 401);
  const cookie = { headers: { cookie: auth.makeCookie(LEE).split(";")[0] } };
  assert.equal(auth.whoIs(cookie, process.env).name, "Lee");
  assert.equal(auth.whoIs(cookie, process.env, Date.now() + 31 * 864e5), null);
  assert.equal(auth.whoIs(cookie, { APP_LOGINS: "Sam:sam-code-123456" }), null);
  assert.equal((await hit("visit", { body: VISIT, headers: { "x-eg-app": "" } })).status, 403);
  process.env.APP_LOGINS = "";
  assert.equal((await hit("visits", { method: "GET" })).status, 503);
});

test("a sale writes contact, tags, card, task, draft estimate and note", async () => {
  const r = await hit("visit", { body: VISIT });
  assert.deepEqual(r.json.problems, []);
  const { contacts: [c], cards: [card], tasks: [task], estimates: [est], notes, emails } = crm.db;
  assert.equal(c.phone, "+14695550100");
  assert.deepEqual(c.tags, ["home-visit", "visit-sold"]);
  assert.deepEqual([card.pipelineStageId, card.status, card.monetaryValue, card.assignedTo], ["stage3", "won", 3400, "user1"]);
  assert.match(task.title, /Book the sealing technicians: Pat Example \(wants Monday/);
  assert.equal(est.total, 3400);
  assert.equal(est.sendEstimateDetails, undefined);
  assert.equal(notes.length, 1);
  assert.match(notes[0].body, /Saved by Lee.*files\.example\.test\/1\.jpg/);
  assert.equal(emails.length, 0, "nothing goes to the family");
  assert.ok(!c.tags.some((t) => t.startsWith("sms-consent")), "a visit is not texting consent");
});

test("saving again updates instead of duplicating", async () => {
  const a = (await hit("visit", { body: VISIT })).json;
  crm.db.cards[0].pipelineStageId = "stage5"; // someone moved it to Sealed
  const b = (await hit("visit", { body: Object.assign({}, VISIT, { contactId: a.contactId, ids: a.ids, skipNote: true }) })).json;
  assert.deepEqual([b.problems, b.ids], [[], a.ids]);
  const { contacts, cards, tasks, estimates, notes } = crm.db;
  assert.deepEqual([contacts, cards, tasks, estimates, notes].map((x) => x.length), [1, 1, 1, 1, 1]);
  assert.equal(cards[0].pipelineStageId, "stage5", "a card never moves back");
});

test("setter to advisor: booked on the calendar, reopened with everything", async () => {
  const appData = { role: "setter", advisor: "Sam", rooms: "Upstairs <b>& back</b> “room”", photos: [{ station: "rooms", url: "https://files.example.test/1.jpg" }] };
  const at = new Date(Date.now() + 864e5).toISOString();
  const r = await hit("visit", { who: SAM, body: Object.assign({}, VISIT, { outcome: "booked", makeEstimate: false, at, appData }) });
  assert.deepEqual(r.json.problems, []);
  assert.deepEqual([crm.db.appointments.length, crm.db.tasks.length, crm.db.estimates.length], [1, 0, 0]);
  assert.equal(crm.db.cards[0].pipelineStageId, "stage2");
  const list = (await hit("visits", { method: "GET" })).json.visits;
  assert.equal(list[0].contactId, r.json.contactId);
  const open = (await hit("find", { body: { contactId: list[0].contactId } })).json;
  assert.deepEqual(open.visit, Object.assign({}, appData, { crmIds: {} }));
  assert.equal(open.family.address, "12 Test Ln");
});

test("a different family's phone number asks first, and never overwrites", async () => {
  crm.db.contacts.push({ id: "contactOld", firstName: "Old", lastName: "Owner", phone: "+14695550100", tags: [] });
  const r = await hit("visit", { body: VISIT });
  assert.equal(r.status, 409);
  assert.deepEqual(r.json.match, { contactId: "contactOld", name: "Old Owner" });
  assert.equal(crm.db.contacts[0].lastName, "Owner");
  const ok = await hit("visit", { body: Object.assign({}, VISIT, { contactId: "contactOld" }) });
  assert.equal(ok.json.contactId, "contactOld");
});

test("a website lead is reused, keeps its tags, and shows what they asked", async () => {
  crm.db.contacts.push({ id: "contactWeb", firstName: "Pat", lastName: "Example", phone: "+14695550100", email: "pat@example.test", tags: ["website-lead", "sms-consent-service"] });
  crm.db.notes.push({ contactId: "contactWeb", dateAdded: "2026-12-01", body: "Website lead (egcomfort.com form)<br>AC systems: 2<br>Price shown: $3,400<br>Main issue: High energy bills<br>ZIP: 75070<br>Message: (none)" });
  assert.deepEqual((await hit("find", { body: { contactId: "contactWeb" } })).json.lead, { systems: 2, issue: "High energy bills", message: "", priceShown: "$3,400" });
  assert.equal((await hit("find", { body: { query: "469-555-0100" } })).json.families.length, 1);
  await hit("visit", { body: VISIT });
  assert.equal(crm.db.contacts.length, 1);
  assert.deepEqual(crm.db.contacts[0].tags, ["website-lead", "sms-consent-service", "home-visit", "visit-sold"]);
});

test("not for us: card lost, open task closed, no estimate; a sold job stays sold", async () => {
  const f = (await hit("visit", { body: Object.assign({}, VISIT, { outcome: "followup", at: new Date().toISOString() }) })).json;
  assert.equal(crm.db.cards[0].status, "open");
  await hit("visit", { body: Object.assign({}, VISIT, { outcome: "notfit", lineItems: [], makeEstimate: true, contactId: f.contactId, ids: f.ids }) });
  assert.deepEqual([crm.db.cards[0].status, crm.db.cards[0].pipelineStageId, crm.db.tasks[0].completed, crm.db.estimates.length], ["lost", "stage7", true, 1]);
  assert.deepEqual(crm.db.contacts[0].tags, ["home-visit", "visit-not-fit"]);
  crm.db.cards[0].status = "won";
  await hit("visit", { body: Object.assign({}, VISIT, { outcome: "followup", at: new Date().toISOString(), contactId: f.contactId }) });
  assert.equal(crm.db.cards[0].status, "won");
});

test("one broken step is reported and the rest still saves", async () => {
  crm.fail["POST /invoices"] = 401; crm.pipelines = []; crm.calendars = [];
  const r = await hit("visit", { body: Object.assign({}, VISIT, { outcome: "booked", at: new Date().toISOString() }) });
  assert.equal(r.status, 200, "a CRM 401 must not sign the person out");
  assert.equal(r.json.problems.length, 3);
  assert.match(r.json.problems.sort().join(" "), /no calendar called "Home visits".*invoices\/estimate\.write.*no pipeline called "Aeroseal Jobs"/);
  assert.match(crm.db.tasks[0].title, /add to calendar/, "the booking isn't lost");
  assert.equal(crm.db.notes.length, 1);
});

test("contact step: no answer is 'unsure', a bad token isn't, bad input is refused", async () => {
  crm.fail["POST /contacts/upsert"] = "timeout";
  assert.equal((await hit("visit", { body: VISIT })).json.unsure, true);
  crm.fail = { "GET /contacts/search/duplicate": 401 };
  const r = await hit("visit", { body: VISIT });
  assert.deepEqual([r.status, r.json.unsure], [502, false]);
  for (const bad of [{ outcome: "x" }, { customer: { firstName: "A" } }, { customer: { firstName: "A", phone: "12" } }, { lineItems: [{ label: "x", unitPrice: -1 }] }]) assert.equal((await hit("visit", { body: Object.assign({}, VISIT, bad) })).status, 400);
});

test("an estimate total that doesn't match is flagged", async () => {
  crm.oddTotal = 34;
  assert.match((await hit("visit", { body: VISIT })).json.problems.join(), /total doesn't match/);
});

test("photos must be JPEGs; the summary email is escaped; the setup check reads only", async () => {
  assert.equal((await hit("photo", { body: Buffer.from("<html>") })).status, 400);
  assert.match((await hit("photo", { body: Buffer.from([0xff, 0xd8, 0xff]), query: { name: "visit-1" } })).json.url, /^https:/);
  await hit("summary", { body: { contactId: "contact1", text: "Hi <script>\nBye" } });
  assert.equal(crm.db.emails[0].html, "<p>Hi &lt;script&gt;<br>Bye</p>");
  crm.db.calls = [];
  const c = (await hit("crm-check", { method: "GET" })).json.checks;
  assert.ok(c.every((x) => x.ok), JSON.stringify(c));
  assert.ok(crm.db.calls.every((x) => x.startsWith("GET") || x === "POST /contacts/search"));
});

test("app data survives, and an oversized copy is skipped", () => {
  assert.deepEqual(readAppData(writeAppData({ a: "é & <b>" })), { a: "é & <b>" });
  assert.equal(writeAppData({ a: "x".repeat(60000) }), null);
  assert.equal(readAppData("hello"), null);
});
