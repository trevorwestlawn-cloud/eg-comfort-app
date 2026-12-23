// Run: npm test. The Nevada (Las Vegas Valley) section: market helpers, the
// separate Nevada phone number and set-phone --nv, the static Nevada pages
// (public/las-vegas/) and the prerendered /las-vegas page (dist checks need
// `npm run build` first and are skipped when dist/ is missing). The launch
// gate (NV_LIVE) has its own file: nevada-gate.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zipMarket, zipNote, zipNoteText, zipTxServed, MARKETS, NV_LIVE, nvPhoneNote } from "../src/lib/market.js";
import { FAQS_NV, FAQ_NV_HOME, WARRANTY_ANSWER, WARRANTY_ANSWER_NV } from "../src/lib/faqNv.js";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "../src/lib/business.js";
import { formats, currentDigits, siteFiles, nvFiles, segments, applyPhone } from "../scripts/set-phone.mjs";
import { PAGES, NV_PLACES } from "../src/lib/pages.js";
import { generate, defaults } from "../scripts/static-pages.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = f => readFileSync(f, "utf8");
const phoneLike = /(?:\+1|1-)?\(?\b[2-9]\d{2}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g;
const digits = m => m.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const NV_STATIC = ["pricing.html", "faq.html"].map(f => `${root}public/las-vegas/${f}`);
const ldBlocks = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const flat = o => (o["@graph"] ? o["@graph"] : [o]);
// Words we may not use about ourselves in Nevada until the owner confirms them.
const NO_CLAIMS = /\b(licen[cs]ed|licen[cs]e|insured|insurance|bonded)\b/i;
const stripComments = html => html.replace(/<!--[\s\S]*?-->/g, "");
// llms.txt as it will be once Nevada is live (generated in memory).
const llmsLive = () => generate({ ...defaults(), live: true })["public/llms.txt"];
const PHONE_NOTE = "Texas office line; it also answers Las Vegas calls. A local 702 number is coming.";

test("ZIP market: 889–891 is Nevada, Texas ranges are Texas", () => {
  for (const z of ["89101", "89052", "88901", "89149-1234", " 89002 "]) assert.equal(zipMarket(z), "NV", z);
  for (const z of ["75070", "75001", "79999", "88510"]) assert.equal(zipMarket(z), "TX", z);
  for (const z of ["10001", "90210", "89201", "88801"]) assert.equal(zipMarket(z), "other", z);
  for (const z of ["", "8910", "abcde", null]) assert.equal(zipMarket(z), "", String(z));
});

test("ZIP: North Texas service area is North DFW (750, 751, 752, 754, 760, 761, 762)", () => {
  const cases = { "75070": ["TX", true], "76102": ["TX", true], "77002": ["TX", false], "89123": ["NV", false], "10001": ["other", false] };
  for (const [z, [m, served]] of Object.entries(cases)) {
    assert.equal(zipMarket(z), m, z);
    assert.equal(zipTxServed(z), served, z);
  }
  // The service-area cities' ZIPs: McKinney, Frisco, Allen, Plano, Prosper, Celina, Fairview, Lucas, Little Elm, Dallas, Fort Worth.
  for (const z of ["75069", "75070", "75071", "75072", "75033", "75034", "75035", "75002", "75013", "75023", "75093", "75078", "75009", "75068", "75201", "75252", "76102", "76137", "75070-1234"]) assert.ok(zipTxServed(z), z);
  for (const z of ["77002", "78701", "79901", "75501", "", "750", null]) assert.ok(!zipTxServed(z), String(z));
});

test("ZIP note: gentle, only for ZIPs outside the page's market, never on partial input", () => {
  for (const live of [false, true]) {
    assert.equal(zipNote("NV", "89101", live), null);
    assert.equal(zipNote("NV", "891", live), null);
    assert.deepEqual(zipNote("NV", "75070", live), { text: "That ZIP looks outside the Las Vegas Valley. Texas homes: see ", linkText: "egcomfort.com", href: "/?zip=75070#price" });
    assert.deepEqual(zipNote("NV", "10001", live), { text: "We currently serve the Las Vegas Valley and North Texas." });
    assert.equal(zipNote("TX", "75070", live), null);
    assert.equal(zipNote("TX", "76102", live), null, "Fort Worth is North DFW");
    for (const z of ["77002", "78701", "79901"]) assert.deepEqual(zipNote("TX", z, live), { text: "That ZIP is outside our North Texas service area. Call (469) 863-6262 to check." }, z);
  }
  // Texas pages: non-Texas, non-Nevada ZIPs get the "where we work" line (non-blocking).
  assert.deepEqual(zipNote("TX", "10001", true), { text: "We currently serve North Texas and the Las Vegas Valley." });
  assert.deepEqual(zipNote("TX", "10001", false), { text: "We currently serve North Texas." });
  // Texas pages point Nevada ZIPs to /las-vegas only once Nevada is live.
  assert.deepEqual(zipNote("TX", "89052", true), { text: "That ZIP looks like Nevada. Nevada homes: see ", linkText: "egcomfort.com/las-vegas", href: "/las-vegas?zip=89052#price" }, "carries the ZIP to the Las Vegas price check");
  assert.deepEqual(zipNote("TX", "89052", false), { text: "That ZIP looks outside our North Texas service area." });
  assert.deepEqual(zipNote(undefined, "89052"), zipNote("TX", "89052", NV_LIVE), "default market is Texas, default gate is NV_LIVE");
  assert.equal(zipNoteText(zipNote("TX", "89052", false)), "That ZIP looks outside our North Texas service area.");
  assert.equal(zipNoteText(zipNote("NV", "75070")), "That ZIP looks outside the Las Vegas Valley. Texas homes: see egcomfort.com.");
  assert.equal(zipNoteText(null), "");
});

test("Nevada phone note: shown while the Nevada number is the Texas placeholder, gone once they differ", () => {
  assert.equal(nvPhoneNote("+14698636262", "+14698636262"), PHONE_NOTE);
  assert.equal(nvPhoneNote("+17025550123", "+14698636262"), "");
  const placeholder = PHONE_NV_TEL === PHONE_TEL;
  assert.equal(nvPhoneNote(), placeholder ? PHONE_NOTE : "");
  for (const file of NV_STATIC) {
    const html = read(file);
    assert.equal((html.match(/Texas office line; it also answers Las Vegas calls/g) || []).length, placeholder ? 2 : 0, `${file}: under the call button and in the footer`);
  }
  for (const f of readdirSync(`${root}public`).filter(f => f.endsWith(".html") && f !== "locations.html")) assert.ok(!read(`${root}public/${f}`).includes("Texas office line"), `${f}: Texas pages never show it`);
  // /locations: once, on the Nevada card.
  assert.equal((read(`${root}public/locations.html`).match(/Texas office line; it also answers Las Vegas calls/g) || []).length, placeholder ? 1 : 0, "locations.html");
});

test("Nevada phone: its own setting in business.js, used by the Nevada market", () => {
  assert.equal(formats(currentDigits("NV")).display, PHONE_NV_DISPLAY);
  assert.equal(formats(currentDigits("NV")).tel, PHONE_NV_TEL);
  assert.equal(MARKETS.NV.phoneDisplay, PHONE_NV_DISPLAY);
  assert.equal(MARKETS.TX.phoneDisplay, PHONE_DISPLAY);
  assert.notEqual(PHONE_NV_TEL, PHONE_TEL, "Nevada has its own number");
});

test("every phone on the Nevada pages and in llms.txt's Nevada section is the Nevada number", () => {
  const nv = currentDigits("NV");
  const tx = currentDigits("TX");
  assert.deepEqual(nvFiles().sort(), NV_STATIC.slice().sort());
  for (const file of nvFiles()) {
    // The footer's Locations column lists both markets, each with its own phone.
    const html = read(file);
    const locs = html.match(/<nav class="fcol fcol-locs"[\s\S]*?<\/nav>/)[0];
    assert.ok(locs.includes(`tel:${PHONE_NV_TEL}`) && (!NV_LIVE || locs.includes(`tel:${PHONE_TEL}`)), `${file}: footer locations`);
    const found = html.replace(locs, "").match(phoneLike) || [];
    assert.ok(found.length > 0, `${file}: has a phone number`);
    for (const m of found) assert.equal(digits(m), nv, `${file}: ${m}`);
  }
  // llms.txt has a Nevada section only once Nevada is live; check it as generated then.
  const parts = segments(llmsLive(), "llms.txt");
  assert.deepEqual(parts.map(p => p.market), ["TX", "NV"], "llms.txt (live): one Nevada section, at the end");
  assert.deepEqual(segments(read(`${root}public/llms.txt`), "llms.txt").map(p => p.market), NV_LIVE ? ["TX", "NV"] : ["TX"]);
  for (const p of parts) for (const m of p.text.match(phoneLike) || []) assert.equal(digits(m), p.market === "NV" ? nv : tx, m);
  assert.ok(!siteFiles().some(f => f.includes("/las-vegas/")), "Texas files never include the Nevada folder");
});

test("set-phone --nv changes only the Nevada number; the Texas run leaves Nevada alone", () => {
  const txCur = formats(currentDigits("TX"));
  const nvCur = formats(currentDigits("NV"));
  const nvNew = formats("7025550123");
  const txNew = formats("2145550123");
  const esc = t => t.replace(/[()+]/g, "\\$&");
  const biz = read(`${root}src/lib/business.js`);
  const bizNv = applyPhone(biz, `${root}src/lib/business.js`, "NV", nvCur, nvNew);
  assert.match(bizNv, /PHONE_NV_DISPLAY = "\(702\) 555-0123"/);
  assert.match(bizNv, /PHONE_NV_TEL = "\+17025550123"/);
  assert.match(bizNv, new RegExp(`PHONE_DISPLAY = "${esc(txCur.display)}"`));
  assert.equal(currentDigits("NV", bizNv), "7025550123");
  assert.equal(currentDigits("TX", bizNv), currentDigits("TX"));
  const bizTx = applyPhone(biz, `${root}src/lib/business.js`, "TX", txCur, txNew);
  assert.equal(currentDigits("TX", bizTx), "2145550123");
  assert.equal(currentDigits("NV", bizTx), currentDigits("NV"));

  const llms = llmsLive();
  const llmsNv = applyPhone(llms, `${root}public/llms.txt`, "NV", nvCur, nvNew);
  const [txPart, nvPart] = segments(llmsNv, "llms.txt");
  assert.ok(nvPart.text.includes("(702) 555-0123") && !nvPart.text.includes(nvCur.display));
  assert.ok(txPart.text.includes(txCur.display) && !txPart.text.includes("555-0123"));
  const llmsTx = applyPhone(llms, `${root}public/llms.txt`, "TX", txCur, txNew);
  assert.ok(segments(llmsTx, "llms.txt")[1].text.includes(nvCur.display), "Texas run leaves the Nevada section");

  const faq = read(NV_STATIC[1]);
  const faqNv = applyPhone(faq, NV_STATIC[1], "NV", nvCur, nvNew);
  assert.ok(faqNv.includes('href="tel:+17025550123"') && faqNv.includes("(702) 555-0123") && !faqNv.includes(nvCur.display));
  assert.equal(applyPhone(faq, NV_STATIC[1], "TX", txCur, txNew), faq, "Texas run never touches Nevada pages");
  const txPricing = read(`${root}public/pricing.html`);
  assert.equal(applyPhone(txPricing, `${root}public/pricing.html`, "NV", nvCur, nvNew), txPricing, "Nevada run never touches Texas pages");
});

test("Nevada FAQ: every question and answer is on /las-vegas/faq, in order, in the FAQPage schema too", () => {
  const html = read(NV_STATIC[1]);
  const fp = ldBlocks(html).flatMap(flat).find(o => o["@type"] === "FAQPage");
  assert.deepEqual(fp.mainEntity.map(q => q.name), FAQS_NV.map(f => f.q));
  assert.deepEqual(fp.mainEntity.map(q => q.acceptedAnswer.text), FAQS_NV.map(f => f.a));
  const shown = [...html.matchAll(/<details id="([^"]+)"><summary>([^<]+)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)]
    .map(m => [m[1], m[2], m[3].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&")]);
  assert.deepEqual(shown, FAQS_NV.map(f => [f.id, f.q, f.a]));
  for (const q of FAQ_NV_HOME) assert.ok(FAQS_NV.some(f => f.q === q), q);
  assert.equal(FAQS_NV.length, 14);
  assert.equal(FAQ_NV_HOME.length, 7);
  assert.ok(FAQ_NV_HOME.includes("Is this the same as the $99 duct cleaning ads?"));
  assert.equal(FAQS_NV.find(f => f.id === "duct-cleaning-ads").a, "No. Duct cleaning removes dust from inside the ducts; it doesn't close a single leak. Aeroseal seals the leaks from the inside, and we measure the leakage before and after so you see the difference in writing. If your ducts also need cleaning, we'll tell you after your photos.");
  // Warranty: the site's standard facts, restated for Nevada.
  assert.equal(FAQS_NV.find(f => f.id === "warranty").a, WARRANTY_ANSWER_NV);
  assert.equal(WARRANTY_ANSWER_NV, "Aeroseal's 10-year limited warranty on the seal in residential duct systems is passed on to you, the same as in Texas. It covers the seal itself. It doesn't cover later damage to the ducts or ductwork that's changed or replaced after sealing. We'll send you the warranty terms before you book; you also get them with your report.");
  assert.ok(read(`${root}public/faq.html`).includes(WARRANTY_ANSWER), "Texas FAQ keeps its wording");
  for (const part of ["It covers the seal itself.", "It doesn't cover later damage to the ducts or ductwork that's changed or replaced after sealing."]) {
    assert.ok(WARRANTY_ANSWER.includes(part) && WARRANTY_ANSWER_NV.includes(part), part);
  }
  assert.match(FAQS_NV.find(f => f.id === "hot-room").a, /If your attic is spray-foamed under the roof, leaky ducts matter less for heat, and we'll tell you so\./);
});

test("Nevada FAQ answers are not word for word Texas answers", () => {
  // Texas answer text: every Texas FAQPage answer on the static pages, plus the homepage FAQ source.
  const tx = [];
  for (const f of readdirSync(`${root}public`).filter(f => f.endsWith(".html"))) {
    for (const o of ldBlocks(read(`${root}public/${f}`)).flatMap(flat)) if (o["@type"] === "FAQPage") o.mainEntity.forEach(q => tx.push(q.acceptedAnswer.text));
  }
  tx.push(read(`${root}src/EGComfortWebsite.jsx`));
  const all = tx.join("\n");
  for (const f of FAQS_NV) {
    const sentences = (f.a.match(/[^.!?]+[.!?]+/g) || []).map(x => x.trim());
    assert.ok(sentences.some(x => !all.includes(x)), `${f.id}: at least one sentence is Nevada's own`);
    assert.ok(!all.includes(f.a), `${f.id}: whole answer copied from Texas`);
  }
});

test("Nevada FAQPage questions never repeat a Texas FAQPage question", () => {
  const txNames = new Set();
  for (const f of readdirSync(`${root}public`).filter(f => f.endsWith(".html"))) {
    for (const o of ldBlocks(read(`${root}public/${f}`)).flatMap(flat)) {
      if (o["@type"] === "FAQPage") o.mainEntity.forEach(q => txNames.add(q.name.trim().toLowerCase()));
    }
  }
  assert.ok(txNames.size > 5);
  for (const f of FAQS_NV) assert.ok(!txNames.has(f.q.trim().toLowerCase()), `duplicate question: ${f.q}`);
});

test("static Nevada pages: head, schema, links and claims", () => {
  const urls = { "pricing.html": "https://egcomfort.com/las-vegas/pricing", "faq.html": "https://egcomfort.com/las-vegas/faq" };
  for (const file of NV_STATIC) {
    const html = read(file);
    const name = file.split("/").pop();
    const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, "&");
    const desc = html.match(/<meta name="description" content="([^"]*)"/)[1].replace(/&amp;/g, "&");
    assert.ok(title.length <= 60, `${name}: title ${title.length}`);
    assert.ok(desc.length <= 155, `${name}: description ${desc.length}`);
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [urls[name]]);
    assert.match(html, new RegExp(`<meta property="og:url" content="${urls[name]}" />`));
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${name}: one H1`);
    const ld = ldBlocks(html).flatMap(flat);
    const crumbs = ld.find(o => o["@type"] === "BreadcrumbList");
    assert.deepEqual(crumbs.itemListElement.map(i => i.item), ["https://egcomfort.com/", "https://egcomfort.com/las-vegas", urls[name]]);
    for (const o of ld) if (o.provider) assert.equal(o.provider["@id"], "https://egcomfort.com/las-vegas#business");
    assert.ok(!html.includes("https://egcomfort.com/#business"), `${name}: not the Texas business`);
    for (const o of ld) for (const a of o.areaServed || []) {
      const town = a.name.replace(/, NV$/, "");
      if (NV_PLACES.includes(town)) assert.equal(a["@type"], "Place", a.name);
    }
    // Nevada header: no HVAC Partners, Nevada links, Nevada price link, location selector with Nevada current.
    const head = html.match(/<header>[\s\S]*?<\/header>/)[0];
    const main = head.match(/<nav class="snav" aria-label="Main">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...main.matchAll(/href="([^"]+)"/g)].map(m => m[1]), ["/las-vegas#how", "/las-vegas/pricing", "/las-vegas#results", "/las-vegas/faq"]);
    assert.ok(!head.includes("/hvac-partners") && !head.includes('href="/#price"') && !head.includes("Not sure yet?"), "no Texas-only menu items");
    // The selector shows on Nevada pages even before launch (the owner can get back to Texas).
    assert.match(head, /<span class="sr-only">Location: <\/span><span class="loc-name">Las Vegas Valley<\/span>/);
    assert.match(head, /<a role="menuitemradio" aria-checked="false" href="\/" data-loc="TX" tabindex="-1">/);
    assert.match(head, /<a role="menuitemradio" aria-checked="true" href="\/las-vegas" data-loc="NV" tabindex="-1">/);
    assert.match(head, /<a class="mloc-row" href="\/las-vegas" data-loc="NV" aria-current="true">/, "compact menu: Nevada current");
    assert.equal((html.match(/id="loc-btn"/g) || []).length, 1, "one selector");
    const foot = html.match(/<footer>[\s\S]*?<\/footer>/)[0];
    if (!NV_LIVE) assert.match(foot, /<!-- OWNER-APPROVAL: Nevada contractor license number to display -->/);
    assert.match(foot, /Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley\./);
    assert.ok(!foot.includes("/hvac-partners"), "no HVAC Partners in the Nevada footer");
    assert.match(foot, /<a href="\/las-vegas#results">Results<\/a>/);
    // Shared-page rules for Nevada.
    const body = stripComments(html);
    if (!NV_LIVE) assert.doesNotMatch(body, NO_CLAIMS, `${name}: no license/insurance claims`);
    assert.ok(!/140\s*°F|140°/.test(body), `${name}: no 140°F claim`);
    assert.ok(!body.includes("/savings-estimate"), `${name}: no North Texas savings estimate link`);
    assert.ok(!body.includes("/aeroseal-duct-sealing-dallas"), `${name}: no Texas-titled page link`);
    assert.ok(!/Stonebridge|\$580|\$860|less gas/.test(body), `${name}: no McKinney bill result or testimonial`);
    for (const m of body.matchAll(/href="(\/[^"#?]*)[^"]*"/g)) {
      const p = m[1];
      if (p.startsWith("/las-vegas") || ["/", "/locations", "/results", "/hvac-partners", "/privacy", "/terms", "/page.css", "/site.js", "/favicon.svg", "/logo-192.webp"].includes(p)) continue;
      assert.fail(`${name}: unexpected link ${p}`);
    }
  }
  // Price table rows go to the Nevada price check, prefilled.
  const pricing = read(NV_STATIC[0]);
  for (const n of [1, 2, 3, 4, 5]) assert.ok(pricing.includes(`href="/las-vegas?systems=${n}#price"`), `systems=${n}`);
  assert.ok(!pricing.includes("#cta"), "no deep links to the form");
  assert.match(pricing, /Efficiency figure: <a href="https:\/\/www\.energystar\.gov\/saveathome\/heating-cooling\/duct-sealing">ENERGY STAR, Duct Sealing<\/a>\./);
});

test("location selector and footer Locations column: Nevada pages and /locations always, Texas pages only once live", () => {
  const files = [...readdirSync(`${root}public`).filter(f => f.endsWith(".html") && !f.startsWith("google")).map(f => `${root}public/${f}`), `${root}savings-estimate.html`, ...NV_STATIC];
  for (const file of files) {
    const html = read(file);
    const nv = file.includes("/las-vegas/");
    const all = file.endsWith("/locations.html");
    const shown = nv || all || NV_LIVE;
    assert.equal((html.match(/<div class="loc">/g) || []).length, shown ? 1 : 0, `${file}: header selector`);
    assert.equal((html.match(/<div class="mloc" role="group" aria-labelledby="mloc-h">/g) || []).length, shown ? 1 : 0, `${file}: compact menu group`);
    const locs = html.match(/<nav class="fcol fcol-locs"[\s\S]*?<\/nav>/)[0];
    assert.equal((locs.match(/class="floc"/g) || []).length, shown ? 2 : 1, `${file}: footer locations`);
    assert.equal(locs.includes('href="/locations"'), shown, `${file}: All service areas`);
    if (shown && !all) {
      assert.match(html, new RegExp(`<a role="menuitemradio" aria-checked="true" href="${nv ? "/las-vegas" : "/"}" data-loc="${nv ? "NV" : "TX"}"`), file);
      assert.match(locs, new RegExp(`<a class="floc-name" href="${nv ? "/las-vegas" : "/"}" data-loc="${nv ? "NV" : "TX"}" aria-current="true">${nv ? "Las Vegas Valley" : "North Texas"}</a>`), `${file}: footer current`);
      // The page's own market is listed first.
      assert.ok(locs.indexOf(`data-loc="${nv ? "NV" : "TX"}"`) < locs.indexOf(`data-loc="${nv ? "TX" : "NV"}"`), `${file}: own market first`);
    }
  }
});

test("routing: Vercel serves the Nevada pages at clean URLs", () => {
  const v = JSON.parse(read(`${root}vercel.json`));
  assert.equal(v.cleanUrls, true);
  const rw = Object.fromEntries((v.rewrites || []).map(r => [r.source, r.destination]));
  assert.equal(rw["/las-vegas"], "/las-vegas.html");
  assert.equal(rw["/las-vegas/pricing"], "/las-vegas/pricing.html");
  assert.equal(rw["/las-vegas/faq"], "/las-vegas/faq.html");
  assert.equal(PAGES.lv.file, "las-vegas.html");
  for (const f of NV_STATIC) assert.ok(existsSync(f), f);
  const sitemap = read(`${root}public/sitemap.xml`);
  for (const u of ["/las-vegas", "/las-vegas/pricing", "/las-vegas/faq"]) assert.equal(sitemap.includes(`<loc>https://egcomfort.com${u}</loc>`), NV_LIVE, u);
});

const lvFile = `${root}dist/${PAGES.lv.file}`;
test("prerender: /las-vegas is Nevada through and through", { skip: existsSync(lvFile) ? false : "run npm run build first" }, () => {
  const html = read(lvFile);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<!--.*?-->/g, "").replace(/<br\/?>/g, "").replace(/<[^>]+>/g, "");
  assert.equal(h1, "Hot rooms? Huge summer bills? Dust everywhere? Check the ducts before you replace anything.");
  assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]), ["https://egcomfort.com/las-vegas"]);
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(title, "Aeroseal Duct Sealing in the Las Vegas Valley | EG Comfort");
  assert.ok(title.length <= 60);
  assert.ok(html.match(/<meta name="description" content="([^"]*)"/)[1].length <= 155);
  const ld = ldBlocks(html).flatMap(flat);
  const biz = ld.find(o => o["@id"] === "https://egcomfort.com/las-vegas#business");
  assert.ok(biz, "Nevada business JSON-LD");
  assert.deepEqual(biz.address, { "@type": "PostalAddress", addressRegion: "NV", addressCountry: "US" }, "state and country only, no street");
  assert.deepEqual(biz.parentOrganization, { "@id": "https://egcomfort.com/#business" });
  for (const a of biz.areaServed) assert.equal(a["@type"], NV_PLACES.includes(a.name.replace(/, NV$/, "")) || a.name === "Las Vegas Valley, Nevada" ? "Place" : "City", a.name);
  assert.equal(biz.areaServed.find(a => a.name === "Summerlin, NV")["@type"], "Place");
  assert.equal(biz.telephone, PHONE_NV_TEL.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1-$1-$2-$3"));
  assert.ok(biz.areaServed.some(a => a.name === "Henderson, NV"));
  assert.ok(!ld.some(o => o["@id"] === "https://egcomfort.com/#business"), "no Texas business on /las-vegas");
  assert.deepEqual(ld.find(o => o["@type"] === "BreadcrumbList").itemListElement.map(i => i.item), ["https://egcomfort.com/", "https://egcomfort.com/las-vegas"]);
  // Sections in the spec's order; the price check is #price.
  const ids = [...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ["hero", "price", "first-step", "results", "how", "trust", "faq", "cta"]);
  // Nevada navigation, phone and price links.
  assert.equal(html.includes('<meta name="robots" content="noindex,nofollow" />'), !NV_LIVE, "noindex until Nevada is live");
  assert.match(html, /<nav aria-label="Main" class="eg-nav"><a href="\/las-vegas#how">How it works<\/a><a href="\/las-vegas\/pricing">Pricing<\/a><a href="\/las-vegas#results">Results<\/a><a href="\/las-vegas\/faq">FAQ<\/a><\/nav>/);
  assert.match(html, /<span class="sr-only">Location: <\/span><span class="loc-name">Las Vegas Valley<\/span><span class="loc-short">Las Vegas<\/span>/);
  assert.match(html, /<a role="menuitemradio" aria-checked="true" href="\/las-vegas" data-loc="NV" tabindex="-1">/);
  assert.ok(!html.includes('href="/#price"'), "every Get your price stays on /las-vegas");
  // Every phone is the Nevada one, except the footer's list of both locations.
  const locs = html.match(/<nav class="fcol fcol-locs"[\s\S]*?<\/nav>/)[0];
  for (const m of html.replace(locs, "").match(/href="tel:[^"]+"/g)) assert.equal(m, `href="tel:${PHONE_NV_TEL}"`);
  assert.equal(/<!-- OWNER-APPROVAL: Nevada contractor license number to display --><footer/.test(html), !NV_LIVE);
  assert.match(html, /<a class="mloc-row" href="\/las-vegas" data-loc="NV" aria-current="true">/, "compact menu: Nevada current");
  assert.match(locs, /<a class="floc-name" href="\/las-vegas" data-loc="NV" aria-current="true">Las Vegas Valley<\/a>/, "footer Locations column");
  const body = stripComments(html.slice(html.indexOf("<body")));
  if (!NV_LIVE) assert.doesNotMatch(body, NO_CLAIMS);
  assert.ok(!body.includes("/savings-estimate") && !body.includes("/aeroseal-duct-sealing-dallas") && !body.includes("/home-efficiency-score"));
  assert.match(body, /Marquee case study, McKinney, Texas:/);
  assert.ok(!/our own (mckinney )?home|our own house|our own ducts|we had our own/i.test(body), "no 'our own home' wording");
  assert.match(body, /roughly \$860 a year/, "same case study results as Texas (owner's decision)");
  assert.match(body, /Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley\./);
  assert.ok(!/140\s*°F|140°/.test(body), "no 140°F");
  assert.match(body, /In many Las Vegas Valley homes the ducts run through a vented attic, one of the hottest places in the house on a summer afternoon\./);
  assert.match(body, /Hot rooms, AC running all afternoon, desert dust, or told you need a new unit\? You have three options\./);
  assert.match(body, /Upstairs too hot by 4 p\.m\.\? AC running nonstop through an NV Energy summer\? Leaky attic ducts are a common cause, and we measure yours before and after sealing\./);
  assert.match(body, /It isn&#x27;t a filter\./);
  assert.match(body, /New to the Las Vegas Valley, same setup as Texas: same price, Aeroseal-certified technicians from our partner Aeroseal dealer, and the same before-and-after test and written report\. All the work happens inside your ducts, so nothing on the outside of your home changes\./);
  // Trust strip under the hero (owner wording, Dec 2026).
  assert.match(body, /Written before\/after report.*Sealed from the inside.*10-year Aeroseal limited seal warranty.*We never sell HVAC equipment/s);
  // McKinney proof once: the hero only points to #results; the heading uses 74.5%.
  assert.match(body, /Marquee case study: <span[^>]*>74\.5% less duct leakage, measured\.<\/span>/);
  assert.match(body, /Case study home in McKinney, Texas, sealed Oct 31, 2025\. The homeowner is EG Comfort&#x27;s owner\./);
  assert.ok(!/(^|[^.\d])75% less/.test(body), "74.5% everywhere, never 75%");
  const hero = body.slice(body.indexOf('<section id="hero"'), body.indexOf('<section class="eg-strip"'));
  assert.ok(!hero.includes("296"), "hero doesn't repeat the full proof card");
  assert.match(hero, /href="#results"/);
  assert.equal((body.match(/See the full results →/g) || []).length, 1, "one link to the full case study, same as Texas");
  if (PHONE_NV_TEL === PHONE_TEL) assert.equal((body.match(/Texas office line; it also answers Las Vegas calls\. A local 702 number is coming\./g) || []).length, 3, "hero, Prefer to talk and footer");
  assert.ok(!body.includes("/hvac-partners"), "no HVAC Partners on /las-vegas");
  // The ZIP inputs point at their (empty until needed) live regions.
  assert.match(body, /id="eg-q-zip"[^>]*aria-describedby="eg-q-zipnote"/);
  assert.match(body, /<div id="eg-q-zipnote" role="status" aria-live="polite"[^>]*><\/div>/);
  assert.match(body, /aria-describedby="eg-f-zipnote"[^>]*id="eg-f-zip"|id="eg-f-zip"[^>]*aria-describedby="eg-f-zipnote"/);
  for (const q of FAQ_NV_HOME) assert.ok(body.includes(q.replace(/'/g, "&#x27;").replace(/\$/g, "$")), q);
  assert.match(body, /href="\/las-vegas\/faq"[^>]*>All questions →/);
  // The homepage keeps its Texas business JSON-LD.
  const home = read(`${root}dist/index.html`);
  assert.ok(ldBlocks(home).some(o => o["@id"] === "https://egcomfort.com/#business" && o.address.addressRegion === "TX"));
  assert.ok(!home.includes("las-vegas#business"));
});
