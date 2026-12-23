// Run: npm test. The Dec 2026 site reorganization: the same header in both
// markets, the compact menu order, the four-column footer, one "Get your
// price" destination per market, alias redirects and the Las Vegas swap on
// pages both markets share.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { MARKETS, NAV_LABELS, priceUrl } from "../src/lib/market.js";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "../src/lib/business.js";
import { generate, defaults, footer, header, TX_PAGES, SHARED_PAGES } from "../scripts/static-pages.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
const dist = f => root + "dist/" + f;
const built = existsSync(dist("index.html")) && existsSync(dist("las-vegas.html"));
const skip = built ? false : "run npm run build first";

test("header: the same four labels, in the same order, in both markets", () => {
  for (const k of ["TX", "NV"]) assert.deepEqual(MARKETS[k].nav.map(([l]) => l), NAV_LABELS, k);
  assert.deepEqual(NAV_LABELS, ["How it works", "Pricing", "Results", "FAQ"]);
  assert.equal(MARKETS.TX.nav[0][1], "/aeroseal-duct-sealing-dallas");
  assert.equal(MARKETS.NV.nav[0][1], "/las-vegas#how");
  for (const k of ["TX", "NV"]) assert.ok(!MARKETS[k].nav.some(([, h]) => h === "/hvac-partners"), `${k}: HVAC partners not in the main nav`);
  const labels = h => [...h.match(/<nav class="snav" aria-label="Main">([\s\S]*?)<\/nav>/)[1].matchAll(/>([^<]+)<\/a>/g)].map(m => m[1]);
  assert.deepEqual(labels(header("/pricing", "TX")), NAV_LABELS);
  assert.deepEqual(labels(header("/las-vegas/pricing", "NV")), NAV_LABELS);
});

test("React pages: the same header labels in both markets", { skip }, () => {
  for (const f of ["index.html", "las-vegas.html", "home-efficiency-score.html"]) {
    const nav = readFileSync(dist(f), "utf8").match(/<nav aria-label="Main" class="eg-nav">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...nav.matchAll(/>([^<]+)<\/a>/g)].map(m => m[1]), NAV_LABELS, f);
  }
});

test("compact menu: Get your price, locations, main links, Not sure yet?, For HVAC contractors, Call, Email", () => {
  const panel = header("/pricing", "TX").match(/<nav class="mnav-panel"[\s\S]*?<\/nav>/)[0];
  const order = ['class="btn btn-p"', 'class="mloc"', ">How it works<", ">FAQ<", '<p class="mnav-h">Not sure yet?</p>', ">Home Efficiency Score<", ">Savings Estimate<", ">For HVAC contractors<", ">Call (", ">Email "].map(s => panel.indexOf(s));
  assert.ok(order.every(i => i > 0), order.join());
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "in order");
  const nv = header("/las-vegas/faq", "NV").match(/<nav class="mnav-panel"[\s\S]*?<\/nav>/)[0];
  assert.ok(!nv.includes("Not sure yet?") && !nv.includes("/hvac-partners") && !nv.includes("/savings-estimate"), "Texas-only tools stay off Nevada");
});

test("footer: four columns on static and React pages, both phones, no one-line Locations strip", () => {
  const cols = h => [...h.matchAll(/<p class="fcol-h" id="fcol-[a-z]+-h">([^<]+)<\/p>/g)].map(m => m[1]);
  const check = (h, name) => {
    assert.deepEqual(cols(h), ["Duct sealing", "Locations", "Not sure yet?", "Company"], name);
    assert.ok(h.includes(PHONE_DISPLAY) && h.includes(PHONE_NV_DISPLAY), `${name}: both phones`);
    assert.ok(!h.includes("fmkts"), `${name}: old strip gone`);
    assert.match(h, /EG Comfort is an independent company\./);
  };
  check(footer("/pricing", "TX"), "static TX");
  check(footer("/las-vegas/faq", "NV"), "static NV");
  assert.ok(footer("/pricing", "TX").includes('<a href="/hvac-partners">For HVAC contractors</a>'));
  assert.ok(!footer("/las-vegas/faq", "NV").includes("/hvac-partners"));
  if (built) for (const f of ["index.html", "las-vegas.html"]) check(readFileSync(dist(f), "utf8").match(/<footer data-track-loc="footer"[\s\S]*?<\/footer>/)[0], f);
});

test("Get your price: one destination per market, carrying ?systems= and ?zip=", () => {
  assert.equal(priceUrl("TX"), "/#price");
  assert.equal(priceUrl("NV"), "/las-vegas#price");
  assert.equal(priceUrl("TX", { systems: 2 }), "/?systems=2#price");
  assert.equal(priceUrl("NV", { systems: 5, zip: "89123" }), "/las-vegas?systems=5&zip=89123#price");
  const files = [...readdirSync(root + "public").filter(f => f.endsWith(".html")).map(f => "public/" + f), "savings-estimate.html", "public/las-vegas/pricing.html", "public/las-vegas/faq.html"];
  for (const f of files) {
    const html = read(f);
    // The only #cta link left is the SMS terms pointing at the form itself.
    for (const m of html.matchAll(/href="([^"]*#cta)"/g)) assert.equal(`${f} ${m[1]}`, "public/terms.html https://egcomfort.com/#cta");
    for (const m of html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>Get your price<\/a>/g)) assert.match(m[1], /^\/(las-vegas)?(\?[^#]*)?#price$/, `${f}: ${m[1]}`);
  }
  assert.ok(read("src/SavingsEstimator.jsx").includes("`/?systems=${n}#price`"));
  for (const n of [1, 2, 3, 4, 5]) assert.ok(read("public/pricing.html").includes(`href="/?systems=${n}#price"`), `/pricing systems=${n}`);
});

test("alias redirects: permanent, and never from a real page", () => {
  const v = JSON.parse(read("vercel.json"));
  const r = Object.fromEntries(v.redirects.map(x => [x.source, x]));
  const want = { "/contact": "/#price", "/get-your-price": "/#price", "/quote": "/#price", "/cost": "/pricing", "/price": "/pricing", "/reviews": "/results", "/case-study": "/results", "/service-areas": "/locations", "/areas": "/locations", "/aeroseal": "/aeroseal-duct-sealing-dallas", "/duct-sealing": "/aeroseal-duct-sealing-dallas", "/duct-leakage-test": "/duct-leakage-testing-dallas", "/vegas": "/las-vegas", "/lv": "/las-vegas", "/henderson": "/las-vegas", "/las-vegas/how-it-works": "/las-vegas#how", "/las-vegas/results": "/las-vegas#results", "/contractors": "/hvac-partners", "/partners": "/hvac-partners", "/quiz": "/home-efficiency-score", "/how-it-works": "/aeroseal-duct-sealing-dallas", "/about": "/" };
  for (const [from, to] of Object.entries(want)) {
    assert.ok(r[from], from);
    assert.equal(r[from].destination, to, from);
    assert.equal(r[from].permanent, true, from);
  }
  const pages = new Set(["/", "/las-vegas", "/las-vegas/pricing", "/las-vegas/faq", "/home-efficiency-score", "/savings-estimate", ...readdirSync(root + "public").filter(f => f.endsWith(".html")).map(f => "/" + f.replace(/\.html$/, ""))]);
  for (const x of v.redirects) assert.ok(!pages.has(x.source), `redirect from existing page ${x.source}`);
});

// Run site.js's shared-page swap against the anchors of a generated page.
function swap(file, saved) {
  const html = generate()[file];
  const anchors = [];
  const zone = i => (i < html.indexOf("</header>") ? "header" : html.lastIndexOf('<nav class="mbar"', i) > html.lastIndexOf("</nav>", i) ? "mbar" : "body");
  for (const m of html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)) {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? ""]));
    anchors.push({ zone: zone(m.index), attrs, textContent: m[2].replace(/<[^>]+>/g, ""),
      getAttribute(n) { return this.attrs[n] ?? null; }, setAttribute(n, v) { this.attrs[n] = v; }, hasAttribute(n) { return n in this.attrs; } });
  }
  const head = html.match(/<header([^>]*)>/)[1];
  const hattrs = Object.fromEntries([...head.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? ""]));
  const document = {
    querySelector: q => (q === "header[data-shared]" && "data-shared" in hattrs ? { getAttribute: n => hattrs[n] ?? null } : null),
    querySelectorAll: q => {
      if (q.startsWith("header a[href^=\"tel:\"]")) return anchors.filter(a => a.zone !== "body" && a.attrs.href?.startsWith("tel:"));
      if (q.startsWith("a[href^=\"/#price\"]")) return anchors.filter(a => /^\/(#price|\?)/.test(a.attrs.href || ""));
      return [];
    },
  };
  const js = read("public/site.js");
  const code = js.slice(js.indexOf("// Pages both markets share"));
  vm.runInNewContext(code, { document, localStorage: { getItem: () => saved } });
  return anchors;
}

test("shared pages: site.js swaps phone and Get your price to Las Vegas for a saved NV location", () => {
  for (const f of Object.keys(TX_PAGES)) assert.equal(header("/x", "TX", defaults(), SHARED_PAGES.includes(f)).includes("data-shared"), SHARED_PAGES.includes(f), f);
  for (const f of SHARED_PAGES) assert.match(generate()[f], new RegExp(`<header data-shared data-nv-tel="\\${PHONE_NV_TEL}" data-nv-phone="\\(702\\)`), f);
  assert.ok(!generate()["public/pricing.html"].includes("data-shared"), "Texas pages are not shared");

  const tx = swap("public/results.html", "TX");
  assert.ok(tx.filter(a => a.zone === "header" && a.attrs.href.startsWith("tel:")).every(a => a.attrs.href === `tel:${PHONE_TEL}`), "Texas stays Texas");
  for (const file of ["public/results.html", "public/privacy.html", "public/404.html", "public/locations.html"]) {
    const nv = swap(file, "NV");
    const tels = nv.filter(a => a.zone !== "body" && a.attrs.href.startsWith("tel:"));
    assert.ok(tels.length >= 2, `${file}: header and menu phones`);
    for (const a of tels) {
      assert.equal(a.attrs.href, `tel:${PHONE_NV_TEL}`, file);
      assert.ok(!a.textContent.includes(PHONE_DISPLAY), `${file}: ${a.textContent}`);
    }
    for (const a of nv.filter(a => a.textContent === "Get your price" && !("data-loc" in a.attrs))) assert.equal(a.attrs.href, "/las-vegas#price", file);
    // The footer keeps both locations, each with its own phone.
    assert.ok(nv.some(a => a.zone === "body" && a.attrs.href === `tel:${PHONE_TEL}`), `${file}: footer Texas phone untouched`);
    if (file === "public/locations.html") assert.ok(nv.some(a => a.attrs["data-loc"] === "TX" && a.attrs.href === "/#price"), "the Texas card keeps its own link");
  }
});
