// Run: npm test. Covers the quick price check hand-off, the lead session
// restore helper and the prerendered pages (the dist checks need `npm run build`
// first and are skipped when dist/ is missing).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { signPhotoToken } from "../api/_photoToken.js";
import { zipFromSearch, prefillFromSearch, prefillSearch } from "../src/lib/leadForm.js";
import { leadSession, serializeLeadSession, restoreLeadSession, sessionForMarket } from "../src/lib/session.js";
import { PAGES, pageForPath, pageHead } from "../src/lib/pages.js";
import { NV_LIVE } from "../src/lib/market.js";
import { PHONE_NV_DISPLAY } from "../src/lib/business.js";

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
  assert.deepEqual(s, { token: t, firstName: "Jane", acSystems: "2", price: "$3,750", zip: "75070", market: "TX", ref: REF });
  const raw = serializeLeadSession(s);
  assert.ok(!raw.includes("4698636262") && !raw.includes("j@x.com") && !raw.includes("Homeowner"));
  assert.deepEqual(restoreLeadSession(raw, NOW + 60_000), s);
});

test("lead session: remembers the market and only restores on that market's page", () => {
  const nv = leadSession({ token: tok({ zip: "89052" }), name: "Jane", acSystems: "1", zip: "89052", market: "NV" }, NOW);
  assert.equal(nv.market, "NV");
  const back = restoreLeadSession(serializeLeadSession(nv), NOW);
  assert.equal(back.market, "NV");
  assert.equal(sessionForMarket(back, "NV"), back);
  assert.equal(sessionForMarket(back, "TX"), null, "a Nevada lead doesn't reopen on the Texas page");
  const tx = restoreLeadSession(serializeLeadSession(leadSession({ token: tok(), name: "Jane", acSystems: "1", zip: "75070" }, NOW)), NOW);
  assert.equal(sessionForMarket(tx, "NV"), null, "a Texas lead doesn't reopen on the Nevada page");
  assert.equal(sessionForMarket(tx, "TX"), tx);
  assert.equal(sessionForMarket(tx), tx, "default market is Texas");
  // Saved before markets existed: Texas. Unknown values: Texas.
  const { market: _m, ...old } = tx;
  assert.equal(restoreLeadSession(JSON.stringify(old), NOW).market, "TX");
  assert.equal(restoreLeadSession(JSON.stringify({ ...tx, market: "CA" }), NOW).market, "TX");
  assert.equal(sessionForMarket(null, "TX"), null);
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
  for (const p of ["/las-vegas", "/las-vegas/", "/las-vegas.html"]) assert.equal(pageForPath(p), "lv", p);
  for (const p of ["/", "", "/index.html", "/results", "/las-vegas/faq", "/las-vegas/pricing"]) assert.equal(pageForPath(p), "home", p);
  const head = `<head><title>Home</title><meta name="description" content="x" /><link rel="canonical" href="https://egcomfort.com/" /><meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:url" content="https://egcomfort.com/" /><meta name="twitter:title" content="x" /></head>`;
  assert.equal(pageHead(head, "home"), head);
  const out = pageHead(head, "score");
  assert.match(out, /<title>Home Efficiency Score: 8 Quick Questions \| EG Comfort<\/title>/);
  assert.match(out, /<link rel="canonical" href="https:\/\/egcomfort.com\/home-efficiency-score" \/>/);
  assert.match(out, /"@type":"BreadcrumbList"/);
  assert.throws(() => pageHead("<head></head>", "score"));
});

// The compact menu, without the market switch nested at its top.
const mobileMenu = html => html.match(/<nav id="eg-mobile-menu"[\s\S]*?<\/nav><\/div>/)[0].replace(/<nav aria-label="Market \(menu\)"[\s\S]*?<\/nav>/, "");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const built = Object.values(PAGES).every(p => existsSync(`${dist}${p.file}`));
test("prerender: every page exists with one H1 and the right canonical", { skip: built ? false : "run npm run build first" }, () => {
  for (const [key, page] of Object.entries(PAGES)) {
    const html = readFileSync(`${dist}${page.file}`, "utf8");
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${page.file}: one H1`);
    const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(canon, [`https://egcomfort.com${page.path}`], `${page.file}: canonical`);
    assert.ok(html.includes('<div id="root"><'), `${page.file}: prerendered`);
    const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, "&");
    const desc = html.match(/<meta name="description" content="([^"]*)"/)[1].replace(/&amp;/g, "&");
    assert.ok(title.length <= 60, `${page.file}: title ${title.length} chars`);
    assert.ok(desc.length <= 155, `${page.file}: description ${desc.length} chars`);
    assert.doesNotMatch(html, /Flat Price/i, `${page.file}: no "Flat Price"`);
    if (key === "home") {
      assert.ok(!html.includes('"FAQPage"'), "homepage has no FAQPage schema");
      assert.equal(title, "Aeroseal Duct Sealing in McKinney & North DFW | EG Comfort");
      // The H1's two lines need a space between them in the HTML text.
      const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<!--.*?-->/g, "").replace(/<br\/?>/g, "").replace(/<[^>]+>/g, "");
      assert.equal(h1, "Hot or cold rooms? High bills? Dusty house? Your leaky ducts are losing the air you pay for.");
      // Price in the hero price line, the quick price check, the first-step
      // options and the form (the full comparison is on /pricing#compare).
      const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
      const sections = [...main.matchAll(/<section id="([^"]+)"[\s\S]*?<\/section>/g)];
      const withPrice = sections.filter(m => /\$3,250/.test(m[0])).map(m => m[1]);
      assert.deepEqual(withPrice, ["hero", "price", "first-step", "cta"], `price shown in ${withPrice}`);
      // Shared navigation: same order as the static pages, Get your price -> /#price.
      assert.match(html, /<nav aria-label="Main"[^>]*><a href="\/aeroseal-duct-sealing-dallas"[^>]*>How it works<\/a><a href="\/pricing"[^>]*>Pricing<\/a><a href="\/results"[^>]*>Results<\/a><a href="\/faq"[^>]*>FAQ<\/a><\/nav>/);
      assert.ok(!/<a [^>]*aria-current="page"/.test(html), "no current page on the homepage");
      // The location selector (once Nevada is live) marks North Texas as the current location.
      if (NV_LIVE) assert.match(html, /<a role="menuitemradio" aria-checked="true" href="\/" data-loc="TX" tabindex="-1">/);
      else {
        const body = html.slice(html.indexOf("<body"));
        assert.ok(!body.includes("/las-vegas") && !body.includes("/locations") && !body.includes('class="loc"'), "homepage doesn't link to Nevada or /locations before launch");
      }
    }
    if (key === "score") {
      const menu = mobileMenu(html);
      assert.match(menu, /<a href="\/home-efficiency-score" aria-current="page">Home Efficiency Score<\/a>/);
      const main = html.match(/<nav aria-label="Main"[\s\S]*?<\/nav>/)[0];
      assert.doesNotMatch(main, /aria-current/);
    }
    const menuLabels = [...mobileMenu(html).matchAll(/<a [^>]*>([^<]*(?:<!-- -->[^<]*)*)<\/a>/g)].map(m => m[1].replace(/<!-- -->/g, ""));
    // Compact menu order: Get your price, locations, the four main links, "Not
    // sure yet?" tools, For HVAC contractors (Texas only), Call, Email.
    if (key !== "lv") assert.deepEqual(menuLabels, ["Get your price", "How it works", "Pricing", "Results", "FAQ", "Home Efficiency Score", "Savings Estimate", "For HVAC contractors", "Call (469) 863-6262", "Email admin@egcomfort.com"], `${page.file}: menu`);
    else assert.deepEqual(menuLabels, ["Get your price", "How it works", "Pricing", "Results", "FAQ", `Call ${PHONE_NV_DISPLAY}`, "Email admin@egcomfort.com"], `${page.file}: menu`);
    const menu = mobileMenu(html);
    if (NV_LIVE) assert.ok(menu.indexOf("eg-mcta") < menu.indexOf('class="mloc"') && menu.indexOf('class="mloc"') < menu.indexOf(">How it works<"), `${page.file}: Get your price, then locations, then links`);
    assert.equal(menu.includes('<p class="mnav-h">Not sure yet?</p>'), key !== "lv", `${page.file}: Not sure yet? heading`);
    if (key === "score") {
      assert.ok(html.includes(`<title>${PAGES.score.title}</title>`));
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
    }
  }
});

test("React mobile menu: an outside click or tap closes it and focus returns to the menu button", () => {
  const src = readFileSync(new URL("../src/EGComfortWebsite.jsx", import.meta.url), "utf8");
  const header = src.slice(src.indexOf("function Header("), src.indexOf("\n  return (", src.indexOf("function Header(")));
  assert.match(header, /if \(hamRef\.current\?\.contains\(e\.target\) \|\| panelRef\.current\?\.contains\(e\.target\)\) return;\n\s+setOpen\(false\);/);
  assert.match(header, /if \(!a \|\| a === document\.body \|\| panelRef\.current\?\.contains\(a\)\) hamRef\.current\?\.focus\(\);/);
  assert.match(header, /document\.addEventListener\("click", onClick\);/);
  assert.match(header, /document\.removeEventListener\("click", onClick\);/, "listener removed when the menu closes");
});
