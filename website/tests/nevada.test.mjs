// Run: npm test. The Nevada (Las Vegas Valley) section: market helpers, the
// separate Nevada phone number and set-phone --nv, the static Nevada pages
// (public/las-vegas/) and the prerendered /las-vegas page (dist checks need
// `npm run build` first and are skipped when dist/ is missing).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zipMarket, zipNote, MARKETS } from "../src/lib/market.js";
import { FAQS_NV, FAQ_NV_HOME, WARRANTY_ANSWER } from "../src/lib/faqNv.js";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "../src/lib/business.js";
import { formats, currentDigits, siteFiles, nvFiles, segments, applyPhone } from "../scripts/set-phone.mjs";
import { PAGES } from "../src/lib/pages.js";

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

test("ZIP market: 889–891 is Nevada, Texas ranges are Texas", () => {
  for (const z of ["89101", "89052", "88901", "89149-1234", " 89002 "]) assert.equal(zipMarket(z), "NV", z);
  for (const z of ["75070", "75001", "79999", "88510"]) assert.equal(zipMarket(z), "TX", z);
  for (const z of ["10001", "90210", "89201", "88801"]) assert.equal(zipMarket(z), "other", z);
  for (const z of ["", "8910", "abcde", null]) assert.equal(zipMarket(z), "", String(z));
});

test("ZIP note: gentle, only for the other market, never on partial input", () => {
  assert.equal(zipNote("NV", "89101"), null);
  assert.equal(zipNote("NV", "891"), null);
  assert.deepEqual(zipNote("NV", "75070"), { text: "That ZIP looks outside the Las Vegas Valley. Texas homes: see ", linkText: "egcomfort.com", href: "/" });
  assert.equal(zipNote("NV", "10001").href, "/");
  assert.equal(zipNote("TX", "75070"), null);
  assert.equal(zipNote("TX", "10001"), null, "Texas pages only point Nevada ZIPs elsewhere");
  assert.deepEqual(zipNote("TX", "89052"), { text: "That ZIP looks like Nevada. Nevada homes: see ", linkText: "egcomfort.com/las-vegas", href: "/las-vegas" });
  assert.equal(zipNote(undefined, "89052").href, "/las-vegas", "default market is Texas");
});

test("Nevada phone: its own setting in business.js, used by the Nevada market", () => {
  assert.equal(formats(currentDigits("NV")).display, PHONE_NV_DISPLAY);
  assert.equal(formats(currentDigits("NV")).tel, PHONE_NV_TEL);
  assert.equal(MARKETS.NV.phoneDisplay, PHONE_NV_DISPLAY);
  assert.equal(MARKETS.TX.phoneDisplay, PHONE_DISPLAY);
  assert.match(read(`${root}src/lib/business.js`), /PLACEHOLDER: equal to the Texas number until the owner buys/);
});

test("every phone on the Nevada pages and in llms.txt's Nevada section is the Nevada number", () => {
  const nv = currentDigits("NV");
  const tx = currentDigits("TX");
  assert.deepEqual(nvFiles().sort(), NV_STATIC.slice().sort());
  for (const file of nvFiles()) {
    const found = read(file).match(phoneLike) || [];
    assert.ok(found.length > 0, `${file}: has a phone number`);
    for (const m of found) assert.equal(digits(m), nv, `${file}: ${m}`);
  }
  const parts = segments(read(`${root}public/llms.txt`), "llms.txt");
  assert.deepEqual(parts.map(p => p.market), ["TX", "NV"], "llms.txt: one Nevada section, at the end");
  for (const p of parts) for (const m of p.text.match(phoneLike) || []) assert.equal(digits(m), p.market === "NV" ? nv : tx, m);
  assert.ok(!siteFiles().some(f => f.includes("/las-vegas/")), "Texas files never include the Nevada folder");
});

test("set-phone --nv changes only the Nevada number; the Texas run leaves Nevada alone", () => {
  const same = formats("4698636262");
  const nvNew = formats("7025550123");
  const txNew = formats("2145550123");
  const biz = read(`${root}src/lib/business.js`);
  const bizNv = applyPhone(biz, `${root}src/lib/business.js`, "NV", same, nvNew);
  assert.match(bizNv, /PHONE_NV_DISPLAY = "\(702\) 555-0123"/);
  assert.match(bizNv, /PHONE_NV_TEL = "\+17025550123"/);
  assert.match(bizNv, /PHONE_DISPLAY = "\(469\) 863-6262"/);
  assert.match(bizNv, /PHONE_TEL = "\+14698636262"/);
  assert.equal(currentDigits("NV", bizNv), "7025550123");
  assert.equal(currentDigits("TX", bizNv), "4698636262");
  const bizTx = applyPhone(biz, `${root}src/lib/business.js`, "TX", same, txNew);
  assert.equal(currentDigits("TX", bizTx), "2145550123");
  assert.equal(currentDigits("NV", bizTx), "4698636262");

  const llms = read(`${root}public/llms.txt`);
  const llmsNv = applyPhone(llms, `${root}public/llms.txt`, "NV", same, nvNew);
  const [txPart, nvPart] = segments(llmsNv, "llms.txt");
  assert.ok(nvPart.text.includes("(702) 555-0123") && !nvPart.text.includes("863-6262"));
  assert.ok(txPart.text.includes("(469) 863-6262") && !txPart.text.includes("555-0123"));
  const llmsTx = applyPhone(llms, `${root}public/llms.txt`, "TX", same, txNew);
  assert.ok(segments(llmsTx, "llms.txt")[1].text.includes("(469) 863-6262"), "Texas run leaves the Nevada section");

  const faq = read(NV_STATIC[1]);
  const faqNv = applyPhone(faq, NV_STATIC[1], "NV", same, nvNew);
  assert.ok(faqNv.includes('href="tel:+17025550123"') && faqNv.includes("(702) 555-0123") && !faqNv.includes("863-6262"));
  assert.equal(applyPhone(faq, NV_STATIC[1], "TX", same, txNew), faq, "Texas run never touches Nevada pages");
  const txPricing = read(`${root}public/pricing.html`);
  assert.equal(applyPhone(txPricing, `${root}public/pricing.html`, "NV", same, nvNew), txPricing, "Nevada run never touches Texas pages");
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
  assert.equal(FAQS_NV.find(f => f.id === "warranty").a, WARRANTY_ANSWER);
  // Warranty wording is the site's standard wording, word for word.
  assert.ok(read(`${root}public/faq.html`).includes(WARRANTY_ANSWER));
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
    // Nevada header: no HVAC Partners, Nevada links, Nevada price link, market switch with Nevada current.
    const head = html.match(/<header>[\s\S]*?<\/header>/)[0];
    const main = head.match(/<nav class="snav" aria-label="Main">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...main.matchAll(/href="([^"]+)"/g)].map(m => m[1]), ["/las-vegas#how", "/results", "/las-vegas/pricing", "/las-vegas/faq"]);
    assert.ok(!head.includes("/hvac-partners") && !head.includes('href="/#price"'));
    assert.match(head, /<nav class="mkt" aria-label="Market"><span><a href="\/">Texas<\/a><\/span><span><span class="mkt-sep" aria-hidden="true">\|<\/span><a href="\/las-vegas" aria-current="true">Nevada<\/a><\/span><\/nav>/);
    const foot = html.match(/<footer>[\s\S]*?<\/footer>/)[0];
    assert.match(foot, /<!-- OWNER-APPROVAL: Nevada contractor license number to display -->/);
    assert.match(foot, /Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley\./);
    assert.match(foot, /href="\/hvac-partners"/, "HVAC Partners stays in the footer");
    // Shared-page rules for Nevada.
    const body = stripComments(html);
    assert.doesNotMatch(body, NO_CLAIMS, `${name}: no license/insurance claims`);
    assert.ok(!body.includes("/savings-estimate"), `${name}: no North Texas savings estimate link`);
    assert.ok(!body.includes("/aeroseal-duct-sealing-dallas"), `${name}: no Texas-titled page link`);
    assert.ok(!/Stonebridge|\$580|less gas/.test(body), `${name}: no McKinney bill result or testimonial`);
    for (const m of body.matchAll(/href="(\/[^"#?]*)[^"]*"/g)) {
      const p = m[1];
      if (p.startsWith("/las-vegas") || ["/", "/results", "/hvac-partners", "/privacy", "/terms", "/page.css", "/site.js", "/favicon.svg", "/logo-192.webp"].includes(p)) continue;
      assert.fail(`${name}: unexpected link ${p}`);
    }
  }
  // Price table rows go to the Nevada form, prefilled.
  const pricing = read(NV_STATIC[0]);
  for (const n of [1, 2, 3, 4, 5]) assert.ok(pricing.includes(`href="/las-vegas?systems=${n}#cta"`), `systems=${n}`);
});

test("every page's header has the market switch and every footer the Nevada link", () => {
  const files = [...readdirSync(`${root}public`).filter(f => f.endsWith(".html") && !f.startsWith("google")).map(f => `${root}public/${f}`), `${root}savings-estimate.html`, ...NV_STATIC];
  for (const file of files) {
    const html = read(file);
    const nv = file.includes("/las-vegas/");
    assert.equal((html.match(/<nav class="mkt" aria-label="Market">/g) || []).length, 1, `${file}: header switch`);
    assert.equal((html.match(/<nav class="mkt mkt-menu" aria-label="Market">/g) || []).length, 1, `${file}: menu switch`);
    assert.match(html, new RegExp(`<a href="${nv ? "/las-vegas" : "/"}" aria-current="true">${nv ? "Nevada" : "Texas"}</a>`), file);
    assert.match(html, /<a href="\/las-vegas"[^>]*>Nevada: Las Vegas Valley →<\/a>/, `${file}: footer Nevada link`);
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
  for (const u of ["/las-vegas", "/las-vegas/pricing", "/las-vegas/faq"]) assert.ok(sitemap.includes(`<loc>https://egcomfort.com${u}</loc>`), u);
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
  assert.equal(biz.address, undefined, "no address for Nevada");
  assert.equal(biz.telephone, PHONE_NV_TEL.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1-$1-$2-$3"));
  assert.ok(biz.areaServed.some(a => a.name === "Henderson, NV"));
  assert.ok(!ld.some(o => o["@id"] === "https://egcomfort.com/#business"), "no Texas business on /las-vegas");
  assert.deepEqual(ld.find(o => o["@type"] === "BreadcrumbList").itemListElement.map(i => i.item), ["https://egcomfort.com/", "https://egcomfort.com/las-vegas"]);
  // Sections in the spec's order; the price check is #price.
  const ids = [...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ["hero", "watch", "price", "problem", "how", "results", "trust", "faq", "cta"]);
  // Nevada navigation, phone and price links.
  assert.match(html, /<nav aria-label="Main" class="eg-nav"><a href="\/las-vegas#how">How it works<\/a><a href="\/results">Results<\/a><a href="\/las-vegas\/pricing">Pricing<\/a><a href="\/las-vegas\/faq">FAQ<\/a><\/nav>/);
  assert.match(html, /<a href="\/">Texas<\/a><\/span><span><span aria-hidden="true" class="eg-mkt-sep">\|<\/span><a href="\/las-vegas" aria-current="true">Nevada<\/a>/);
  assert.ok(!html.includes('href="/#price"'), "every Get Your Price stays on /las-vegas");
  for (const m of html.match(/href="tel:[^"]+"/g)) assert.equal(m, `href="tel:${PHONE_NV_TEL}"`);
  assert.match(html, /<!-- OWNER-APPROVAL: Nevada contractor license number to display --><footer/);
  const body = stripComments(html.slice(html.indexOf("<body")));
  assert.doesNotMatch(body, NO_CLAIMS);
  assert.ok(!body.includes("/savings-estimate") && !body.includes("/aeroseal-duct-sealing-dallas") && !body.includes("/home-efficiency-score"));
  assert.ok(!/Stonebridge|\$580|less gas|furnace no longer/i.test(body), "no McKinney bill or furnace result");
  assert.match(body, /our own home in McKinney, Texas/i);
  assert.match(body, /Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley\./);
  assert.match(body, /attic temperatures in Las Vegas summers can top 140°F/);
  for (const q of FAQ_NV_HOME) assert.ok(body.includes(q.replace(/'/g, "&#x27;")), q);
  assert.match(body, /href="\/las-vegas\/faq"[^>]*>All questions →/);
  // The homepage keeps its Texas business JSON-LD.
  const home = read(`${root}dist/index.html`);
  assert.ok(ldBlocks(home).some(o => o["@id"] === "https://egcomfort.com/#business" && o.address.addressRegion === "TX"));
  assert.ok(!home.includes("las-vegas#business"));
});
