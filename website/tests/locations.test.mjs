// Run: npm test. Locations: the ZIP helper (zipLocation in src/lib/market.js),
// the header location selector and compact-menu group (static and React
// markup, one shared stylesheet), and the /locations page. The launch-gate
// side (who shows the selector, noindex, sitemap) is in nevada-gate.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { fakeDocument } from "./fakedom.mjs";
import { zipLocation, LOCATIONS, NV_LIVE, SAME_PRICE_LINE, LOCATION_STORAGE_KEY } from "../src/lib/market.js";
import { LOCATION_CSS } from "../src/lib/locationSelect.js";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_TEL } from "../src/lib/business.js";
import { NV_CITIES } from "../src/lib/pages.js";
import { root, generate, defaults, locationSelect, mobileLocations, footerLocations, LOC_PAGE } from "../scripts/static-pages.mjs";

const read = f => readFileSync(join(root, f), "utf8");
const NOINDEX = '<meta name="robots" content="noindex,nofollow" />';
const PHONE_NOTE = "Texas office line; it also answers Las Vegas calls. A local 702 number is coming.";

test("zipLocation: which location serves a ZIP", () => {
  assert.deepEqual(zipLocation("75070"), { key: "TX", name: "North Texas", text: "North Texas serves that ZIP.", linkText: "Go to North Texas →", href: "/" });
  assert.deepEqual(zipLocation("89123"), { key: "NV", name: "Las Vegas Valley", text: "Las Vegas Valley serves that ZIP.", linkText: "Go to Las Vegas Valley →", href: "/las-vegas" });
  assert.deepEqual(zipLocation("10001"), { key: "other", text: "We don't serve that ZIP yet. We work in North Texas and the Las Vegas Valley." });
  for (const z of ["88901", "89149-1234", " 89002 "]) assert.equal(zipLocation(z).key, "NV", z);
  // Texas: only North DFW ZIPs are served; other Texas ZIPs get the call line.
  for (const z of ["75001", "75070", "75034", "75078", "75009", "75068", "75201", "76102", "76201"]) assert.equal(zipLocation(z).key, "TX", z);
  for (const z of ["77002", "78701", "79901", "79999", "88510"]) {
    assert.deepEqual(zipLocation(z), { key: "TX-out", text: "That ZIP is outside our North Texas service area. Call (469) 863-6262 to check." }, z);
  }
  for (const z of ["90210", "89201"]) assert.equal(zipLocation(z).key, "other", z);
  for (const z of ["", "8912", "abcde", null, undefined]) assert.equal(zipLocation(z), null, String(z));
});

test("locations data: the cities match the footer service areas and the Nevada schema", () => {
  for (const c of LOCATIONS.TX.cities) assert.ok(read("src/lib/market.js").includes(c));
  assert.deepEqual(NV_CITIES, LOCATIONS.NV.cities);
  assert.deepEqual([LOCATIONS.TX.home, LOCATIONS.NV.home], ["/", "/las-vegas"]);
});

test("header selector markup: link to /locations without JS, menu button with aria once JS runs", () => {
  for (const mk of ["TX", "NV", "ALL"]) {
    const h = locationSelect(mk);
    assert.match(h, /^<div class="loc">\n\s+<a class="loc-btn" id="loc-btn" href="\/locations" role="button" aria-haspopup="menu" aria-expanded="false" aria-controls="loc-menu">/, mk);
    assert.match(h, /<div class="loc-menu" id="loc-menu" role="menu" aria-labelledby="loc-btn" hidden>/, mk);
    assert.equal((h.match(/role="menuitemradio"/g) || []).length, 2, `${mk}: both locations`);
    assert.equal((h.match(/aria-checked="true"/g) || []).length, mk === "ALL" ? 0 : 1, `${mk}: current checked`);
    assert.match(h, /<a class="loc-all" role="menuitem" href="\/locations" tabindex="-1"[^>]*>.*All locations<\/span><\/a>/, mk);
    assert.equal((h.match(/tabindex="-1"/g) || []).length, 3, `${mk}: items reached by arrow keys`);
    assert.match(h, /<svg class="loc-pin"[^>]*aria-hidden="true">/, `${mk}: pin icon`);
  }
  assert.match(locationSelect("TX"), /<span class="sr-only">Location: <\/span><span class="loc-name">North Texas<\/span><span class="loc-short">Texas<\/span>/);
  assert.match(locationSelect("NV"), /<span class="sr-only">Location: <\/span><span class="loc-name">Las Vegas Valley<\/span><span class="loc-short">Las Vegas<\/span>/);
  assert.match(locationSelect("NV"), /<a role="menuitemradio" aria-checked="true" href="\/las-vegas" data-loc="NV" tabindex="-1">/);
  assert.match(locationSelect("ALL"), /<span class="loc-name">All locations<\/span>/);
  assert.match(locationSelect("ALL"), /<a class="loc-all" role="menuitem" href="\/locations" tabindex="-1" aria-current="page">/);
});

test("compact menu: a Location group with both locations as rows, the current one marked", () => {
  for (const mk of ["TX", "NV"]) {
    const m = mobileLocations(mk);
    assert.match(m, /^<div class="mloc" role="group" aria-labelledby="mloc-h">\n\s+<p class="mloc-h" id="mloc-h">Location<\/p>/);
    assert.equal((m.match(/class="mloc-row"/g) || []).length, 2);
    assert.equal((m.match(/aria-current="true"/g) || []).length, 1);
    assert.match(m, new RegExp(`<a class="mloc-row" href="${LOCATIONS[mk].home}" data-loc="${mk}" aria-current="true">`));
  }
  assert.ok(!mobileLocations("ALL").includes("aria-current"));
  // Footer Locations column: own market first, each with its phone and cities, then All service areas.
  const f = footerLocations("NV");
  assert.match(f, /^      <nav class="fcol fcol-locs" aria-labelledby="fcol-locs-h">\n\s+<p class="fcol-h" id="fcol-locs-h">Locations<\/p>/);
  assert.deepEqual([...f.matchAll(/<a class="floc-name" href="([^"]+)" data-loc="(\w+)"/g)].map(m => [m[1], m[2]]), [["/las-vegas", "NV"], ["/", "TX"]]);
  assert.match(f, /<a class="floc-name" href="\/las-vegas" data-loc="NV" aria-current="true">Las Vegas Valley<\/a><a class="floc-tel" href="tel:\+1\d{10}">\(\d{3}\) \d{3}-\d{4}<\/a><p class="floc-cities">Las Vegas · Henderson · /);
  assert.match(f, /<a href="\/locations">All service areas →<\/a>/);
  assert.match(footerLocations("ALL"), /<a href="\/locations" aria-current="page">All service areas →<\/a>/);
  assert.equal((footerLocations("TX", { ...defaults(), live: false }).match(/class="floc"/g) || []).length, 1, "Texas only before launch");
});

test("one stylesheet for the selector: page.css carries it, the React header injects it", () => {
  assert.ok(read("public/page.css").includes(LOCATION_CSS), "page.css (run npm run pages)");
  assert.equal((read("public/page.css").match(/\.mkt\b/g) || []).length, 0, "old Texas | Nevada switch styles gone");
  const src = read("src/EGComfortWebsite.jsx");
  assert.match(src, /import \{ LOCATION_CSS[^}]*\} from "\.\/lib\/locationSelect\.js"/);
  assert.ok(src.includes("${LOCATION_CSS}"));
  assert.ok(!/MarketSwitch|eg-mkt\b|MARKET_SWITCH/.test(src), "old switch gone");
  // 40px button in the 72px header: the header height doesn't change.
  assert.match(LOCATION_CSS, /\.loc-btn\{[^}]*height:40px/);
});

test("site.js: selector opens and closes (Esc returns focus) and remembers a pick, never redirects", () => {
  const js = read("public/site.js");
  assert.match(js, /getElementById\("loc-btn"\)/);
  assert.match(js, /e\.key === "Escape" && isOpen\(\)\) \{ e\.preventDefault\(\); setOpen\(false, "button"\)/);
  assert.ok(js.includes(`localStorage.setItem("${LOCATION_STORAGE_KEY}"`));
  assert.ok(!/location\.(href|assign|replace)\s*[=(]/.test(js), "no redirects");
});

test("/locations: both cards, same price, ZIP helper, head", () => {
  const html = read(LOC_PAGE);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(html, /<h1>Where we work<\/h1>/);
  const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, "&");
  assert.equal(title, "Where We Work: North Texas & Las Vegas Valley | EG Comfort");
  assert.ok(title.length <= 60);
  assert.ok(html.match(/<meta name="description" content="([^"]*)"/)[1].replace(/&amp;/g, "&").length <= 155);
  assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]), ["https://egcomfort.com/locations"]);
  assert.equal(html.includes(NOINDEX), !NV_LIVE, "noindex until Nevada is live");
  // Schema: a BreadcrumbList and nothing else.
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  assert.equal(ld.length, 1);
  assert.deepEqual(ld[0]["@graph"].map(o => o["@type"]), ["BreadcrumbList"]);
  assert.deepEqual(ld[0]["@graph"][0].itemListElement.map(i => i.item), ["https://egcomfort.com/", "https://egcomfort.com/locations"]);
  // Cards.
  const card = k => html.match(new RegExp(`<article class="card lcard" id="loc-${k}"[\\s\\S]*?</article>`))[0];
  const tx = card("TX"), nv = card("NV");
  assert.match(tx, /<h2 id="loc-TX-h">North Texas<\/h2>\n\s+<p class="lcard-sub">McKinney &amp; North Dallas–Fort Worth<\/p>/);
  assert.match(nv, /<h2 id="loc-NV-h">Las Vegas Valley, Nevada<\/h2>\n\s+<p class="lcard-sub">Las Vegas, Henderson &amp; nearby<\/p>/, "both cards have a subline");
  for (const c of LOCATIONS.TX.cities) assert.ok(tx.includes(`<li>${c}</li>`), c);
  for (const c of LOCATIONS.NV.cities) assert.ok(nv.includes(`<li>${c}</li>`), c);
  assert.ok(tx.includes(`<a href="tel:${PHONE_TEL}">Call ${PHONE_DISPLAY}</a>`));
  assert.ok(nv.includes(`href="tel:${PHONE_NV_TEL}"`));
  assert.equal(nv.includes(PHONE_NOTE), PHONE_NV_TEL === PHONE_TEL, "placeholder note while the Nevada number is the Texas one");
  assert.ok(!tx.includes(PHONE_NOTE));
  assert.match(tx, /<a class="btn btn-p" href="\/#price" data-loc="TX">Get your price<\/a>\n\s+<a class="btn btn-g" href="\/" data-loc="TX">Texas home page<\/a>/);
  assert.match(nv, /<a class="btn btn-p" href="\/las-vegas#price" data-loc="NV">Get your price<\/a>\n\s+<a class="btn btn-g" href="\/las-vegas" data-loc="NV">Las Vegas home page<\/a>/);
  assert.ok(html.indexOf('id="loc-TX"') < html.indexOf('id="loc-NV"'));
  // Under the cards.
  assert.equal(SAME_PRICE_LINE, "Same price in both: $3,250 for the first AC system, $500 for each additional.");
  assert.ok(html.indexOf(`<p class="same-price">${SAME_PRICE_LINE}</p>`) > html.indexOf("</article>"));
  assert.match(html, /<label for="loc-zip">Not sure\? Enter your ZIP<\/label>/);
  assert.match(html, /<p id="loc-zip-out" class="zipout" role="status" aria-live="polite"><\/p>/);
  assert.match(html, /<header data-shared[^>]*>[\s\S]*<span class="loc-name">All locations<\/span>[\s\S]*<\/header>/);
  // No network from the page's own script.
  const script = html.match(/<script>\n\(function \(\) \{\n  var LOCATIONS[\s\S]*?<\/script>/)[0];
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|\/api\//.test(script));
  assert.ok(script.includes(`localStorage.getItem("${LOCATION_STORAGE_KEY}")`));
});

test("/locations: the inline ZIP helper is market.js's zipLocation and answers the same", () => {
  const script = read(LOC_PAGE).match(/<script>\n(\(function \(\) \{\n  var LOCATIONS[\s\S]*?)<\/script>/)[1];
  const fns = script.slice(script.indexOf("var LOCATIONS"), script.indexOf("var form ="));
  const ctx = {};
  vm.runInNewContext(`${fns}\nthis.zipLocation = zipLocation;`, ctx);
  for (const z of ["75070", "76102", "77002", "89123", "10001", "", "8912", "89149-1234", "88510"]) {
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.zipLocation(z))), JSON.parse(JSON.stringify(zipLocation(z))), z);
  }
  assert.equal(ctx.zipLocation("75070").name, "North Texas");
  assert.equal(ctx.zipLocation("89123").name, "Las Vegas Valley");
  assert.match(ctx.zipLocation("10001").text, /^We don't serve that ZIP yet\./);
});

// Runs the page's inline script with ?zip=<q>; returns the live region's text.
function locationsWithZip(search) {
  const script = read(LOC_PAGE).match(/<script>\n(\(function \(\) \{\n  var LOCATIONS[\s\S]*?)<\/script>/)[1];
  const doc = fakeDocument();
  const store = { getItem: () => null };
  vm.runInNewContext(script, { document: doc, location: { search }, localStorage: store, URLSearchParams, JSON, String });
  return { out: doc.getElementById("loc-zip-out"), input: doc.getElementById("loc-zip"), form: doc.getElementById("loc-zip-form") };
}

test("/locations?zip=: a bad or empty ZIP asks for a 5-digit ZIP in the live region; a good one answers", () => {
  for (const q of ["?zip=bad", "?zip=7507", "?zip=", "?zip=%3Cscript%3E"]) {
    assert.equal(locationsWithZip(q).out.textContent, "Enter a 5-digit ZIP code.", q);
  }
  const ok = locationsWithZip("?zip=75070");
  assert.equal(ok.input.value, "75070");
  assert.equal(ok.out.textContent, "North Texas serves that ZIP. Go to North Texas →");
  assert.equal(locationsWithZip("").out.textContent, "", "no ?zip=: nothing shown");
  // Submit gives the same answer as the prefill.
  const r = locationsWithZip("");
  r.input.value = "abc";
  r.form.dispatch("submit");
  assert.equal(r.out.textContent, "Enter a 5-digit ZIP code.");
  // Typing an unfinished ZIP stays quiet.
  r.input.value = "750";
  r.input.dispatch("input");
  assert.equal(r.out.textContent, "");
});

test("/locations: the Nevada card drops the placeholder note once the Nevada number is its own", () => {
  const o = defaults();
  const own = generate({ ...o, phones: { ...o.phones, NV: { display: "(702) 555-0123", tel: "+17025550123" } } })[LOC_PAGE];
  const nv = own.match(/<article class="card lcard" id="loc-NV"[\s\S]*?<\/article>/)[0];
  assert.ok(nv.includes('<a href="tel:+17025550123">Call (702) 555-0123</a>'));
  assert.ok(!own.includes(PHONE_NOTE));
  assert.ok(own.match(/<article class="card lcard" id="loc-TX"[\s\S]*?<\/article>/)[0].includes(`tel:${PHONE_TEL}`));
});

const lv = join(root, "dist/las-vegas.html");
test("React /las-vegas: same selector markup as the static pages", { skip: existsSync(lv) ? false : "run npm run build first" }, () => {
  const html = readFileSync(lv, "utf8");
  assert.match(html, /<div class="loc"><a class="loc-btn" id="loc-btn" href="\/locations" role="button" aria-haspopup="menu" aria-expanded="false" aria-controls="loc-menu">/);
  assert.match(html, /<div class="loc-menu" id="loc-menu" role="menu" aria-labelledby="loc-btn" hidden="">/);
  assert.match(html, /<a role="menuitemradio" aria-checked="false" href="\/" data-loc="TX" tabindex="-1">/);
  assert.match(html, /<a role="menuitemradio" aria-checked="true" href="\/las-vegas" data-loc="NV" tabindex="-1">/);
  assert.match(html, /<a class="loc-all" role="menuitem" href="\/locations" tabindex="-1">/);
  assert.match(html, /<div class="mloc" role="group" aria-labelledby="mloc-h"><p class="mloc-h" id="mloc-h">Location<\/p>/);
  assert.match(html, /<nav class="fcol fcol-locs" aria-labelledby="fcol-locs-h"><p class="fcol-h" id="fcol-locs-h">Locations<\/p><div class="floc"><a class="floc-name" href="\/las-vegas" data-loc="NV" aria-current="true">Las Vegas Valley<\/a>/);
  const dist = readFileSync(join(root, "dist/locations.html"), "utf8");
  assert.equal(dist, read(LOC_PAGE), "dist/locations.html is the generated page");
});
