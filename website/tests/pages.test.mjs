// Run: npm test. Covers the quick price check hand-off, the lead session
// restore helper and the prerendered pages (the dist checks need `npm run build`
// first and are skipped when dist/ is missing).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { signPhotoToken } from "../api/_photoToken.js";
import { zipFromSearch, prefillFromSearch, prefillSearch } from "../src/lib/leadForm.js";
import { leadSession, serializeLeadSession, restoreLeadSession } from "../src/lib/session.js";
import { PAGES, pageForPath, pageHead } from "../src/lib/pages.js";

const REF = "abc123xyz0";
const NOW = Date.UTC(2026, 11, 22, 12);
const tok = (over = {}, now = NOW) =>
  signPhotoToken({ ref: REF, cid: "c1", fn: "Jane", zip: "75070", sys: "2", ...over }, { PHOTO_TOKEN_SECRET: "s" }, now);

test("price check prefill: ?systems= and ?zip= parse, bad values are ignored", () => {
  assert.deepEqual(prefillFromSearch("?systems=2&zip=75070"), { acSystems: "2", zip: "75070" });
  assert.deepEqual(prefillFromSearch("?systems=5&zip=75070-1234"), { acSystems: "5+", zip: "75070-1234" });
  assert.deepEqual(prefillFromSearch("?systems=9&zip=7507"), { acSystems: "", zip: "" });
  assert.deepEqual(prefillFromSearch(""), { acSystems: "", zip: "" });
  for (const z of ["abc", "750701", "", "<script>"]) assert.equal(zipFromSearch(`?zip=${encodeURIComponent(z)}`), "", z);
  assert.equal(zipFromSearch("?zip=%2075070%20"), "75070");
});

test("price check prefill: the hand-off URL round-trips", () => {
  assert.equal(prefillSearch({ acSystems: "2", zip: "75070" }), "?systems=2&zip=75070");
  assert.equal(prefillSearch({ acSystems: "5+", zip: "" }), "?systems=5");
  assert.equal(prefillSearch({ acSystems: "", zip: "bad" }), "");
  for (const v of [{ acSystems: "1", zip: "75071" }, { acSystems: "5+", zip: "75070-1234" }, { acSystems: "3", zip: "" }]) {
    assert.deepEqual(prefillFromSearch(prefillSearch(v)), v);
  }
});

test("lead session: saves only the summary and restores it", () => {
  const t = tok();
  const s = leadSession({ token: t, name: "  Jane Q Homeowner ", acSystems: "2", zip: "75070-1234", phone: "4698636262", email: "j@x.com" }, NOW);
  assert.deepEqual(s, { token: t, firstName: "Jane", acSystems: "2", price: "$3,400", zip: "75070", ref: REF });
  const raw = serializeLeadSession(s);
  assert.ok(!raw.includes("4698636262") && !raw.includes("j@x.com") && !raw.includes("Homeowner"));
  assert.deepEqual(restoreLeadSession(raw, NOW + 60_000), s);
});

test("lead session: nothing to save without a usable token", () => {
  assert.equal(leadSession({ token: "", name: "Jane", acSystems: "2", zip: "75070" }, NOW), null);
  assert.equal(leadSession({ token: "garbage", name: "Jane" }, NOW), null);
  assert.equal(serializeLeadSession(null), "");
});

test("lead session: expired, tampered or malformed data is not restored", () => {
  const s = leadSession({ token: tok(), name: "Jane", acSystems: "2", zip: "75070" }, NOW);
  const raw = serializeLeadSession(s);
  assert.equal(restoreLeadSession(raw, NOW + 30 * 24 * 3600 * 1000), null, "expired");
  assert.equal(restoreLeadSession(JSON.stringify({ ...s, ref: "zzzzzzzzzz" }), NOW), null, "ref mismatch");
  for (const bad of [null, "", "{", "[]", "null", JSON.stringify({ token: 5 })]) assert.equal(restoreLeadSession(bad, NOW), null, String(bad));
  // Bad summary fields are cleaned, not trusted.
  const r = restoreLeadSession(JSON.stringify({ ...s, acSystems: "9", zip: "<b>", firstName: "A".repeat(80) }), NOW);
  assert.deepEqual([r.acSystems, r.price, r.zip, r.firstName.length], ["", "", "", 40]);
});

test("pages: path routing and head rewrite", () => {
  for (const p of ["/home-efficiency-score", "/home-efficiency-score/", "/home-efficiency-score.html"]) assert.equal(pageForPath(p), "score", p);
  for (const p of ["/", "", "/index.html", "/results"]) assert.equal(pageForPath(p), "home", p);
  const head = `<head><title>Home</title><meta name="description" content="x" /><link rel="canonical" href="https://egcomfort.com/" /><meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:url" content="https://egcomfort.com/" /><meta name="twitter:title" content="x" /></head>`;
  assert.equal(pageHead(head, "home"), head);
  const out = pageHead(head, "score");
  assert.match(out, /<title>Home Efficiency Score: 8 questions, about 1 minute \| EG Comfort<\/title>/);
  assert.match(out, /<link rel="canonical" href="https:\/\/egcomfort.com\/home-efficiency-score" \/>/);
  assert.match(out, /"@type":"BreadcrumbList"/);
  assert.throws(() => pageHead("<head></head>", "score"));
});

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const built = existsSync(`${dist}index.html`) && existsSync(`${dist}${PAGES.score.file}`);
test("prerender: both pages exist with one H1 and the right canonical", { skip: built ? false : "run npm run build first" }, () => {
  for (const [key, page] of Object.entries(PAGES)) {
    const html = readFileSync(`${dist}${page.file}`, "utf8");
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${page.file}: one H1`);
    const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(canon, [`https://egcomfort.com${page.path}`], `${page.file}: canonical`);
    assert.ok(html.includes('<div id="root"><'), `${page.file}: prerendered`);
    if (key === "home") assert.ok(!html.includes('"FAQPage"'), "homepage has no FAQPage schema");
    if (key === "score") {
      assert.ok(html.includes(`<title>${PAGES.score.title}</title>`));
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
    }
  }
});
