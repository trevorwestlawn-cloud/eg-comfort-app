// Run: npm test   (node's built-in test runner; no network access needed)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateLead, normalizePhone, quotedPrice, priceLine, systemsFromSearch,
  mapApiErrors, photoMailto, firstInvalid, PHONE_PATTERN, ZIP_PATTERN, MESSAGES,
  PRICE_FIRST, PRICE_EXTRA,
} from "../src/lib/leadForm.js";
import * as api from "../api/lead.js";

const GOOD = { acSystems: "2", zip: "75070", name: "Jane Q Homeowner", phone: "(469) 863-6262", email: "jane@example.com" };
// Browsers compile pattern attributes with the v flag, anchored.
const htmlPattern = (p) => new RegExp(`^(?:${p})$`, "v");

test("a complete lead is valid", () => {
  assert.deepEqual(validateLead(GOOD), {});
});

test("phone: common US formats are valid, short or long numbers are not", () => {
  for (const p of ["(469) 863-6262", "469.863.6262", "469-863-6262", "4698636262", "+1 469 863 6262", "1-469-863-6262", "1 (469) 863-6262", "1234567890"]) {
    assert.equal(validateLead({ ...GOOD, phone: p }).phone, undefined, p);
    assert.ok(htmlPattern(PHONE_PATTERN).test(p), `pattern should accept ${p}`);
  }
  for (const p of ["123", "", "863-6262", "469 863 626", "2469 863 6262", "+44 20 7946 0958", "469-863-62621"]) {
    assert.equal(validateLead({ ...GOOD, phone: p }).phone, MESSAGES.phone, p);
  }
  assert.equal(normalizePhone("+1 469 863 6262"), "+14698636262");
  assert.equal(normalizePhone("469.863.6262"), "+14698636262");
});

test("ZIP: required, 5 digits or ZIP+4", () => {
  for (const z of ["75070", "75070-1234", " 75070 "]) assert.equal(validateLead({ ...GOOD, zip: z }).zip, undefined, z);
  for (const z of ["abc", "7507", "750701", "75070-12", "", undefined]) assert.equal(validateLead({ ...GOOD, zip: z }).zip, MESSAGES.zip, String(z));
  const zp = htmlPattern(ZIP_PATTERN);
  assert.ok(zp.test("75070") && zp.test("75070-1234"));
  assert.ok(!zp.test("7507") && !zp.test("abc"));
});

test("email, name and AC systems", () => {
  assert.equal(validateLead({ ...GOOD, email: "a@b" }).email, MESSAGES.email);
  assert.equal(validateLead({ ...GOOD, email: "a b@c.com" }).email, MESSAGES.email);
  assert.equal(validateLead({ ...GOOD, email: " Jane@Example.COM " }).email, undefined);
  assert.equal(validateLead({ ...GOOD, name: "   " }).name, MESSAGES.name);
  assert.equal(validateLead({ ...GOOD, acSystems: "" }).acSystems, MESSAGES.acSystems);
  assert.equal(validateLead({ ...GOOD, acSystems: "6" }).acSystems, MESSAGES.acSystems);
  assert.equal(validateLead({ ...GOOD, acSystems: "5+" }).acSystems, undefined);
});

test("an empty form reports every required field, first invalid is AC systems", () => {
  const e = validateLead({});
  assert.deepEqual(Object.keys(e).sort(), ["acSystems", "email", "name", "phone", "zip"]);
  assert.equal(firstInvalid(e), "acSystems");
  assert.equal(firstInvalid({ phone: "x", email: "y" }), "phone");
  assert.equal(firstInvalid({}), null);
});

test("systems from the query string: 1..5 preselect, anything else is ignored", () => {
  assert.equal(systemsFromSearch("?systems=1"), "1");
  assert.equal(systemsFromSearch("?systems=2"), "2");
  assert.equal(systemsFromSearch("systems=3&utm_source=x"), "3");
  assert.equal(systemsFromSearch("?systems=4"), "4");
  assert.equal(systemsFromSearch("?systems=5"), "5+");
  for (const s of ["?systems=0", "?systems=6", "?systems=abc", "?systems=2.5", "?systems=", "?systems=-1", "?systems=22", "", "?other=2", undefined]) {
    assert.equal(systemsFromSearch(s), "", String(s));
  }
});

test("price line for 1, 2, 3 and 5+ systems", () => {
  assert.match(priceLine("1"), /^\$3,250 for 1 system\. Includes before\/after leakage tests and a written report\. Changes only if your photos show a repair or cleaning is needed first, quoted before any work\.$/);
  assert.match(priceLine("2"), /^\$3,750 for 2 systems\./);
  assert.match(priceLine("3"), /^\$4,250 for 3 systems\./);
  assert.match(priceLine("5+"), /^\$5,250\+ for 5 or more systems\./);
  assert.equal(priceLine(""), "");
  assert.equal(priceLine("6"), "");
});

test("mapApiErrors turns api/lead.js field names into inline messages", () => {
  assert.deepEqual(mapApiErrors(["phone", "zip"]), { phone: MESSAGES.phone, zip: MESSAGES.zip });
  assert.deepEqual(mapApiErrors(["name", "email"]), { name: MESSAGES.name, email: MESSAGES.email });
  assert.deepEqual(mapApiErrors(["bogus", "__proto__", "toString"]), {});
  assert.deepEqual(mapApiErrors(undefined), {});
  assert.deepEqual(mapApiErrors("phone"), {});
});

test("mapApiErrors covers every field the API can reject", async () => {
  const r = await api.handleLead({ name: "", phone: "1", email: "x", zip: "abc" }, {});
  assert.equal(r.status, 400);
  const mapped = mapApiErrors(r.json.fields);
  assert.deepEqual(Object.keys(mapped).sort(), [...r.json.fields].sort());
});

test("photo mailto: encoded subject with first name and ZIP only, 4-photo body", () => {
  const href = photoMailto({ name: "Jane Q Homeowner", zip: "75070", acSystems: "2", phone: "4698636262", email: "jane@example.com" });
  assert.ok(href.startsWith("mailto:admin@egcomfort.com?subject="));
  const url = new URL(href);
  const subject = url.searchParams.get("subject");
  const body = url.searchParams.get("body");
  assert.equal(subject, "Photos – Jane – 75070");
  assert.ok(!/ /.test(href.split("?")[1]), "no raw spaces in the query");
  assert.ok(!href.includes("+"), "spaces encoded as %20, not +");
  for (const pii of ["4698636262", "863", "jane@example.com", "Homeowner"]) assert.ok(!href.includes(encodeURIComponent(pii)) && !href.includes(pii), `no ${pii}`);
  assert.match(body, /1\. Indoor unit \(furnace or air handler\)/);
  assert.match(body, /4\. Attic ducts \(only if you can safely reach them\)/);
  assert.match(body, /\$3,750/);
  // Missing pieces degrade gracefully.
  assert.equal(new URL(photoMailto({ name: "", zip: "" })).searchParams.get("subject"), "Photos");
  assert.equal(new URL(photoMailto({ name: "Al", zip: "7507" })).searchParams.get("subject"), "Photos – Al");
  assert.equal(new URL(photoMailto({ name: "Al", zip: "75070-1234" })).searchParams.get("subject"), "Photos – Al – 75070");
});

test("prices match api/lead.js", () => {
  assert.equal(PRICE_FIRST, api.PRICE_FIRST);
  assert.equal(PRICE_EXTRA, api.PRICE_EXTRA);
  for (const v of ["1", "2", "3", "4", "5+", "", "0", "6", "abc", undefined]) assert.equal(quotedPrice(v), api.quotedPrice(v), String(v));
});

test("client validation agrees with api/lead.js (client only adds the required ZIP and AC systems)", () => {
  const phones = ["(469) 863-6262", "469.863.6262", "+1 469 863 6262", "1234567890", "123", "", "1-469-863-6262", "2469 863 6262", "469-863-62621", "+44 20 7946 0958", null];
  const emails = ["jane@example.com", "a@b", "a b@c.com", " J@E.CO ", "", "x@y.z"];
  const names = ["Jane", "", "  ", "A"];
  const zips = ["75070", "75070-1234", "abc", "7507", ""];
  for (const phone of phones) for (const email of emails) for (const name of names) for (const zip of zips) {
    const fields = { ...GOOD, phone, email, name, zip };
    const apiFields = new Set(api.parseLead(fields).errors);
    const client = validateLead(fields);
    for (const k of ["name", "phone", "email"]) assert.equal(Boolean(client[k]), apiFields.has(k), `${k}: ${JSON.stringify(fields)}`);
    // ZIP: the client requires it; otherwise it agrees with the API.
    if (zip) assert.equal(Boolean(client.zip), apiFields.has("zip"), `zip ${zip}`);
    else assert.ok(client.zip && !apiFields.has("zip"));
    // Everything the client accepts, the API accepts.
    if (!Object.keys(client).length) assert.equal(apiFields.size, 0, JSON.stringify(fields));
  }
  for (const p of phones) assert.equal(normalizePhone(p), api.normalizePhone(p), String(p));
});
