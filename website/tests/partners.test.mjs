// Run: npm test. /hvac-partners partner form (public/hvac-partners.html):
// visible labels and per-field errors like the homeowner form, the Formspree
// fallback when /api/lead fails (endpoint written in at build by
// scripts/prerender.mjs via partnerFallback), and the call/email message only
// when both fail. The page's own inline script runs under node:vm with a tiny
// fake DOM (tests/fakedom.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { El, fakeDocument, flush } from "./fakedom.mjs";
import { MESSAGES } from "../src/lib/leadForm.js";
import { partnerFallback } from "../src/lib/pages.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "public/hvac-partners.html"), "utf8");
const formHtml = html.match(/<form id="partner-form"[\s\S]*?<\/form>/)[0];
const script = html.match(/<script>\n(\/\/ Partner form[\s\S]*?)<\/script>/)[1];
const FS = "https://formspree.io/f/test123";
const NAMES = ["name", "company", "phone", "email", "license", "area", "model", "volume", "notes", "eg_hp"];
const GOOD = { name: "Pat Partner", company: "Cool Air LLC", phone: "(469) 555-0100", email: "pat@example.com", model: "Refer the job" };

// Builds the page, runs its script, fills `values` and submits.
// responses: what each fetch returns in order: a status number, or "net" (network error).
async function submit(values, { responses = [], endpoint = FS, apiJson = {} } = {}) {
  const doc = fakeDocument();
  const form = doc.getElementById("partner-form");
  form.elements = Object.fromEntries(NAMES.map((n) => { const e = new El(doc, "input"); e.name = n; return [n, e]; }));
  form.reset = () => NAMES.forEach((n) => { form.elements[n].value = ""; });
  form.setAttribute("data-fallback", endpoint);
  for (const [k, v] of Object.entries(values)) form.elements[k].value = v;
  const calls = [];
  const events = [];
  const fetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    const r = responses[calls.length - 1];
    if (r === "net" || r === undefined) throw new TypeError("Failed to fetch");
    return { ok: r >= 200 && r < 300, status: r, json: async () => apiJson };
  };
  const window = { va: (_, e) => events.push(e) };
  vm.runInNewContext(script, { document: doc, fetch, window, location: { href: "https://egcomfort.com/hvac-partners" }, Promise, Date, Object, Array, JSON, String });
  form.dispatch("submit");
  await flush();
  const status = doc.getElementById("status");
  return { doc, form, calls, events, status: status.textContent, statusFocused: doc.activeElement === status, focused: doc.activeElement, summary: doc.getElementById("pf-summary").textContent };
}

test("partner form: every field has a visible <label for>, not placeholder-only", () => {
  const ids = [...formHtml.matchAll(/<(?:input|select|textarea) id="(pf-[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["pf-name", "pf-company", "pf-phone", "pf-email", "pf-license", "pf-area", "pf-model", "pf-volume", "pf-notes"]);
  for (const id of ids) assert.match(formHtml, new RegExp(`<label for="${id}">[^<]+`), id);
  assert.ok(!/aria-label="(Your name|Company|Phone|Email)"/.test(formHtml), "labels replace the old aria-label-only fields");
  assert.ok(!/placeholder="[^"]*\*/.test(formHtml), "no 'Name *' placeholders standing in for labels");
  for (const n of ["name", "company", "phone", "email"]) {
    assert.match(formHtml, new RegExp(`<div class="ferr" id="pf-${n}-err" hidden></div>`), `${n} error slot`);
  }
  assert.match(formHtml, /data-fallback=""/, "fallback endpoint slot, filled at build");
});

test("partner form: empty submit shows each message, marks fields invalid and focuses the first", async () => {
  const r = await submit({});
  assert.equal(r.calls.length, 0, "nothing sent");
  for (const n of ["name", "company", "phone", "email"]) {
    const input = r.form.elements[n];
    assert.equal(input.getAttribute("aria-invalid"), "true", n);
    assert.equal(input.getAttribute("aria-describedby"), `pf-${n}-err`, n);
    assert.equal(r.doc.getElementById(`pf-${n}-err`).hidden, false, n);
  }
  assert.equal(r.doc.getElementById("pf-name-err").textContent, MESSAGES.name, "same wording as the homeowner form");
  assert.equal(r.doc.getElementById("pf-phone-err").textContent, MESSAGES.phone);
  assert.equal(r.doc.getElementById("pf-email-err").textContent, MESSAGES.email);
  assert.equal(r.doc.getElementById("pf-company-err").textContent, "Please enter your company name.");
  assert.equal(r.summary, "Please fix the 4 highlighted fields above.");
  assert.equal(r.focused, r.form.elements.name);
});

test("partner form: phone must be 10 digits (or 11 starting with 1); first invalid field gets focus", async () => {
  for (const phone of ["555-0100", "469555010", "24695550100", "abc"]) {
    const r = await submit({ ...GOOD, phone });
    assert.equal(r.calls.length, 0, phone);
    assert.equal(r.focused, r.form.elements.phone, phone);
    assert.equal(r.summary, "Please fix the highlighted field above.");
    assert.equal(r.form.elements.name.getAttribute("aria-invalid"), null);
  }
  for (const phone of ["4695550100", "(469) 555-0100", "+1 469 555 0100", "1-469-555-0100"]) {
    const r = await submit({ ...GOOD, phone }, { responses: [200] });
    assert.equal(r.calls.length, 1, phone);
  }
});

test("partner form: typing in a flagged field clears its error", async () => {
  const r = await submit({ ...GOOD, email: "nope" });
  const email = r.form.elements.email;
  assert.equal(email.getAttribute("aria-invalid"), "true");
  email.value = "pat@example.com";
  email.dispatch("input");
  assert.equal(email.getAttribute("aria-invalid"), null);
  assert.equal(r.doc.getElementById("pf-email-err").hidden, true);
  assert.equal(r.doc.getElementById("pf-summary").textContent, "");
});

test("partner form: /api/lead ok -> thanks, no Formspree", async () => {
  const r = await submit(GOOD, { responses: [200] });
  assert.deepEqual(r.calls.map((c) => c.url), ["/api/lead"]);
  assert.equal(r.calls[0].body.issue, "hvacPartner");
  assert.match(r.calls[0].body.message, /Company: Cool Air LLC/);
  assert.equal(r.status, "Thanks! We'll call you within one business day.");
  assert.equal(r.events[0].name, "partner_inquiry");
  assert.equal(r.form.elements.name.value, "", "form reset");
});

for (const fail of [500, 502, 404, "net"]) {
  test(`partner form: /api/lead ${fail} -> Formspree fallback succeeds`, async () => {
    const r = await submit(GOOD, { responses: [fail, 200] });
    assert.deepEqual(r.calls.map((c) => c.url), ["/api/lead", FS]);
    const fs = r.calls[1].body;
    assert.equal(fs._subject, "New HVAC partner inquiry");
    assert.equal(fs.name, "Pat Partner");
    assert.equal(fs.company, "Cool Air LLC");
    assert.equal(fs.email, "pat@example.com");
    assert.equal(fs.model, "Refer the job");
    assert.match(fs.message, /HVAC PARTNER INQUIRY/);
    assert.equal(r.status, "Thanks! We'll call you within one business day.");
  });
}

test("partner form: both fail -> call/email message, focused", async () => {
  for (const second of [500, "net"]) {
    const r = await submit(GOOD, { responses: [503, second] });
    assert.equal(r.calls.length, 2);
    assert.equal(r.status, "Couldn't send. Please call (469) 863-6262 or email admin@egcomfort.com.");
    assert.ok(r.statusFocused);
    assert.equal(r.form.elements.name.value, "Pat Partner", "what they typed is kept");
  }
});

test("partner form: no fallback endpoint in this build -> call/email message after /api/lead fails", async () => {
  const r = await submit(GOOD, { responses: [500], endpoint: "" });
  assert.equal(r.calls.length, 1);
  assert.match(r.status, /^Couldn't send\. Please call/);
});

test("partner form: 400 with field errors shows them on the fields (no fallback)", async () => {
  const r = await submit(GOOD, { responses: [400], apiJson: { ok: false, fields: ["phone"] } });
  assert.equal(r.calls.length, 1, "no Formspree for invalid fields");
  assert.equal(r.form.elements.phone.getAttribute("aria-invalid"), "true");
  assert.equal(r.doc.getElementById("pf-phone-err").textContent, MESSAGES.phone);
  assert.equal(r.focused, r.form.elements.phone);
  assert.equal(r.status, "");
});

test("partner form: 400 without known fields -> call/email message", async () => {
  const r = await submit(GOOD, { responses: [400], apiJson: { ok: false, fields: ["zip"] } });
  assert.equal(r.calls.length, 1);
  assert.match(r.status, /^Couldn't send\./);
});

test("partnerFallback writes the build's Formspree endpoint into the page, https only", () => {
  const out = partnerFallback(html, FS);
  assert.ok(out.includes(`data-fallback="${FS}"`));
  assert.equal(partnerFallback(html, ""), html);
  assert.equal(partnerFallback(html, undefined), html);
  assert.equal(partnerFallback(html, 'javascript:alert(1)'), html);
  assert.equal(partnerFallback(html, 'https://x.io/"><script>'), html);
  assert.throws(() => partnerFallback("<form>", FS), /marker not found/);
  const prerender = readFileSync(join(root, "scripts/prerender.mjs"), "utf8");
  assert.match(prerender, /loadEnv\('production', root, 'VITE_'\)/);
  assert.match(prerender, /partnerFallback\(readFileSync\(partners, 'utf8'\), env\.VITE_FORMSPREE_ENDPOINT\)/);
});

// ── Static pages' sticky bar (public/site.js) ──
function runSiteJs({ forms }) {
  const doc = fakeDocument();
  const bar = new El(doc, "nav");
  const formEls = Array.from({ length: forms }, () => new El(doc, "form"));
  doc.querySelector = (q) => (q === ".mbar" ? bar : null);
  doc.querySelectorAll = (q) => (q === "main form" ? formEls : []);
  const observers = [];
  class IntersectionObserver {
    constructor(cb, opts) { this.cb = cb; this.opts = opts; this.targets = []; observers.push(this); }
    observe(t) { this.targets.push(t); }
  }
  const window = { addEventListener() {} };
  vm.runInNewContext(readFileSync(join(root, "public/site.js"), "utf8"), {
    document: doc, window, location: { hash: "", pathname: "/hvac-partners" }, localStorage: { getItem: () => null },
    IntersectionObserver, Map, Array, decodeURIComponent,
  });
  const see = (el, on) => observers[0].cb([{ target: el, isIntersecting: on }]);
  return { bar, formEls, observers, see };
}

test("site.js: the sticky bar steps aside while a form on the page is in view", () => {
  const { bar, formEls, observers, see } = runSiteJs({ forms: 1 });
  assert.equal(observers.length, 1);
  assert.deepEqual(observers[0].targets, formEls, "observes main form");
  assert.equal(observers[0].opts.threshold, 0);
  assert.equal(bar.classList.contains("mbar-off"), false);
  see(formEls[0], true);
  assert.ok(bar.classList.contains("mbar-off"));
  assert.equal(bar.getAttribute("aria-hidden"), "true");
  assert.ok(bar.hasAttribute("inert"), "hidden bar can't be tabbed to");
  see(formEls[0], false);
  assert.equal(bar.classList.contains("mbar-off"), false);
  assert.equal(bar.getAttribute("aria-hidden"), null);
  assert.equal(bar.hasAttribute("inert"), false);
});

test("site.js: with two forms, the bar stays hidden while either is in view", () => {
  const { bar, formEls, see } = runSiteJs({ forms: 2 });
  see(formEls[0], true); see(formEls[1], true); see(formEls[0], false);
  assert.ok(bar.classList.contains("mbar-off"));
  see(formEls[1], false);
  assert.equal(bar.classList.contains("mbar-off"), false);
});

test("site.js: no form on the page -> no observer; page.css hides .mbar-off", () => {
  assert.equal(runSiteJs({ forms: 0 }).observers.length, 0);
  const css = readFileSync(join(root, "public/page.css"), "utf8");
  assert.match(css, /\.mbar-off\{opacity:0;visibility:hidden;pointer-events:none\}/);
  assert.match(html, /<main[\s\S]*<form id="partner-form"[\s\S]*<\/main>/, "#partner-form sits in <main>");
  assert.match(html, /<nav class="mbar"/);
});
