// Run: npm test. The homepage (/) and /las-vegas layout and copy rules from
// the V2 redesign, checked on the prerendered pages (needs `npm run build`
// first; skipped when dist/ is missing).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAGES } from "../src/lib/pages.js";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const built = existsSync(`${dist}${PAGES.home.file}`) && existsSync(`${dist}${PAGES.lv.file}`);
const skip = built ? false : "run npm run build first";
const page = key => readFileSync(`${dist}${PAGES[key].file}`, "utf8");
const mainOf = html => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const section = (html, id) => (html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`)) || [""])[0];
const text = html => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const OLD_EYEBROWS = ["See it done", "Quick price check", "The Real Problem", "Compare Your Options", "How It Works", "Our own McKinney home", "Our own home in McKinney, Texas", "Why EG Comfort", "Not sure yet?", "Get Started", "FAQ"];

for (const key of ["home", "lv"]) {
  test(`${PAGES[key].path}: no eyebrow labels above section headings`, { skip }, () => {
    const main = mainOf(page(key));
    // No small uppercase line sitting right above an H2.
    assert.doesNotMatch(main, /<(div|p|span)[^>]*text-transform:uppercase[^>]*>[^<]*<\/\1>\s*<h2/, "uppercase label before an H2");
    // The old Label component's signature style is gone from the page.
    assert.ok(!main.includes("letter-spacing:0.16em"), "Label style");
    for (const label of OLD_EYEBROWS) assert.ok(!new RegExp(`<div[^>]*>${label.replace("?", "\\?")}</div>`).test(main), label);
    // Every section still has a heading of its own.
    for (const m of main.matchAll(/<section id="([^"]+)"[\s\S]*?<\/section>/g)) {
      if (m[1] === "hero") continue;
      assert.match(m[0], /<h2[\s>]/, `#${m[1]} has an H2`);
    }
  });

  test(`${PAGES[key].path}: first-step section with three options`, { skip }, () => {
    const s = section(page(key), "first-step");
    assert.ok(s, "#first-step");
    assert.match(text(s), /For many homes, Aeroseal is the best first step to total home comfort\./);
    assert.match(text(s), /An efficient system starts with sealed ducts\./);
    const cards = [...s.matchAll(/<article class="([^"]+)">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 3);
    assert.deepEqual(cards.map(c => text(c[2].match(/<h3[^>]*>([\s\S]*?)<\/h3>/)[1])), ["Do nothing.", "Do something: seal first.", "Do everything."]);
    assert.deepEqual(cards.map(c => c[1].includes("eg-path-pick")), [false, true, false], "the middle option is the pick");
    assert.match(cards[1][2], /<a href="[^"]*#price"[^>]*>Get your price<\/a>/);
    assert.deepEqual(cards.map(c => text(c[2].match(/<div class="eg-path-tag">([\s\S]*?)<\/div>/)[1])), ["Costs nothing today", "From $3,250 · The best first step", "Costs tens of thousands"]);
    assert.match(text(cards[1][2]), /If leaky ducts are the cause, fix the root of the problem/);
    // The key selling point is in the lead, not small print under the cards.
    assert.match(text(s), /Sealing fixes the root of the problem first, and it doesn't rule anything out: if you want a new furnace, AC or windows later, sealed ducts help them deliver the air you pay for\./);
    assert.ok(!/Sealing doesn't rule out anything else\./.test(text(s)), "old small-print line removed");
  });
}

// Dec 2026 reorganization: same order on / and /las-vegas.
const ORDER = ["hero", "price", "first-step", "results", "how", "trust", "faq", "cta"];
const PRIMARY = /<a [^>]*style="[^"]*box-shadow:0 4px 24px rgba\(56,189,248,0.25\)[^"]*"[^>]*>Get your price<\/a>/g;

for (const key of ["home", "lv"]) {
  const nv = key === "lv";
  test(`${PAGES[key].path}: sections in the reorganized order, trust strip under the hero`, { skip }, () => {
    const html = page(key);
    assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]), ORDER);
    const main = mainOf(html);
    const afterHero = main.slice(main.indexOf("</section>") + 10).trimStart();
    assert.match(afterHero, /^<section class="eg-strip" aria-label="What you get"/);
    const strip = afterHero.match(/<section class="eg-strip"[\s\S]*?<\/section>/)[0];
    assert.deepEqual([...strip.matchAll(/<li>[\s\S]*?<\/span>([^<]+)<\/li>/g)].map(m => m[1]), ["Written before/after report", "Sealed from the inside", "10-year Aeroseal limited seal warranty", "We never sell HVAC equipment"]);
    for (const gone of ["watch", "problem", "compare", "score"]) assert.ok(!html.includes(`id="${gone}"`), `#${gone} is off the homepage`);
  });

  test(`${PAGES[key].path}: hero puts the price above the buttons; the long paragraph is gone`, { skip }, () => {
    const hero = section(page(key), "hero");
    const price = hero.indexOf('<p class="eg-hero-price">$3,250 for the first AC system · $500 each additional</p>');
    assert.ok(price > 0, "price line");
    assert.ok(price < hero.indexOf('class="eg-hero-ctas"'), "price before the buttons");
    assert.match(hero, new RegExp(`<a href="${nv ? "/las-vegas" : "/"}#price"[^>]*>Get your price</a>`));
    assert.ok(!/aerosolized sealant/.test(text(hero)), "long technical paragraph removed");
    assert.match(text(hero), /Aeroseal seals your ducts from the inside, even leaks behind walls and ceilings\./);
    assert.match(hero, /<p class="eg-mq-h" id="eg-mq-h">Marquee case study<\/p>/);
    assert.match(text(hero.match(/<a class="eg-hero-proof"[\s\S]*?<\/a>/)[0]), nv ? /^Marquee case study, McKinney, Texas: 74\.5% less duct leakage, measured\./ : /^Marquee case study: 74.5% less duct leakage\. See the results →$/);
  });

  test(`${PAGES[key].path}: no section has more than one main button`, { skip }, () => {
    const html = page(key);
    for (const id of ORDER) assert.ok((section(html, id).match(PRIMARY) || []).length <= 1, `#${id}`);
    assert.equal((section(html, "first-step").match(PRIMARY) || []).length, 1, "the Seal first card has the section's button");
  });

  test(`${PAGES[key].path}: the three options carry the rooms / bills / dust check and a cost line`, { skip }, () => {
    const s = section(page(key), "first-step");
    const cards = [...s.matchAll(/<article class="([^"]+)">([\s\S]*?)<\/article>/g)];
    for (const [, , body] of cards) {
      assert.deepEqual([...body.matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1]), ["Hot or cold rooms", "High bills", "Dust"]);
      assert.match(body, /<div class="eg-path-cost">/);
    }
    assert.deepEqual([...cards[1][2].matchAll(/<li class="eg-(yes|part|no)">/g)].map(m => m[1]), ["yes", "part", "yes"], "seal first");
    assert.deepEqual([...cards[0][2].matchAll(/<li class="eg-(yes|part|no)">/g)].map(m => m[1]), ["no", "no", "no"], "do nothing");
    assert.ok(!cards[0][2].includes("Get your price") && !cards[2][2].includes("Get your price"));
    if (nv) {
      assert.ok(!/\$4,000|\$16,000|\$20,000|\/pricing#compare/.test(s), "no Texas-sourced cost ranges on Nevada");
      assert.match(text(cards[1][2]), /From \$3,250/);
      assert.match(text(s), /Not sure yet\? Call \(702\) 659-2941 and we'll tell you if photos make sense\./);
    } else {
      assert.match(text(cards[1][2]), /\$3,250–\$4,250 1–3 systems, tests and report included/);
      assert.match(text(cards[2][2]), /\$4,000–\$16,000/);
      assert.match(s, /<a href="\/pricing#compare"[^>]*>Compare with a new AC, solar or windows, with sources →<\/a>/);
    }
  });

  test(`${PAGES[key].path}: how it works has one sealing video and the guarantee box word for word`, { skip }, () => {
    const s = section(page(key), "how");
    assert.match(text(s), /You know the price before anyone visits\./);
    assert.match(text(s), /Our guarantee: you'll see the results for yourself\. ?We measure leakage before and after, and you get the numbers in writing\./);
    assert.equal((s.match(/aria-label="Play video: /g) || []).length, 1);
    assert.match(s, /Play video: Aeroseal duct sealing process/);
    assert.ok(!page(key).includes("u_duaY-CP28") && !page(key).includes("ipo.lbl.gov"), "animation video and LBNL source moved off the homepage");
  });

  test(`${PAGES[key].path}: Why EG Comfort has four cards including the warranty`, { skip }, () => {
    const s = section(page(key), "trust");
    const titles = [...s.matchAll(/<article class="eg-icon-card"><span class="eg-icon">[\s\S]*?<\/span><h3>([^<]+)<\/h3>/g)].map(m => m[1]);
    assert.equal(titles.length, 4);
    assert.ok(titles.includes("10-year seal warranty"), titles.join());
  });
}

test("/: the animation video lives on /aeroseal-duct-sealing-dallas", () => {
  const html = readFileSync(fileURLToPath(new URL("../public/aeroseal-duct-sealing-dallas.html", import.meta.url)), "utf8");
  assert.match(html, /data-yt="u_duaY-CP28"/);
});

test("/: quiz teaser is a text link under the FAQ (Texas only)", { skip }, () => {
  assert.match(section(page("home"), "faq"), /<a href="\/home-efficiency-score" class="eg-more">Not sure yet\? Take the home efficiency quiz →<\/a>/);
  assert.ok(!section(page("lv"), "faq").includes("/home-efficiency-score"));
});

test("/: marquee case study keeps the testimonial and its disclosure", { skip }, () => {
  const s = section(page("home"), "results");
  assert.match(text(s), /Marquee case study: 74.5% less duct leakage, measured\./);
  assert.ok(s.includes("— Stonebridge Ranch homeowner, McKinney"), "attribution word for word");
  assert.match(text(s), /Case study home in McKinney, Texas, sealed Oct 31, 2025\. The homeowner is EG Comfort's owner\./);
  assert.match(text(s), /Leakage is measured; bills are observed and have several causes\. Your results will vary; we don't promise a savings amount\./);
  assert.match(s, /href="\/results"[^>]*>See the full results →/);
});

test("/las-vegas: same marquee case study, labelled as the McKinney, Texas case study", { skip }, () => {
  const html = page("lv");
  const hero = section(html, "hero");
  const card = hero.match(/<aside class="eg-marquee"[\s\S]*?<\/aside>/)[0];
  assert.match(card, /Marquee case study/);
  assert.match(text(card), /McKinney, Texas/);
  assert.ok(!/our own/i.test(text(card)));
  assert.deepEqual([...card.matchAll(/<li><strong>([^<]+)<\/strong><\/li>/g)].map(m => m[1]), ["74.5% less duct leakage", "More comfortable home", "Even heating", "Less dust"]);
  const res = section(html, "results");
  assert.match(text(res), /roughly \$860 a year at today's rates/);
  assert.match(text(res), /— Stonebridge Ranch homeowner, McKinney/);
  assert.match(text(res), /Case study home in McKinney, Texas, sealed Oct 31, 2025\. The homeowner is EG Comfort's owner\./);
  assert.match(text(res), /Las Vegas homes use more cooling and less heating than this one/);
  assert.ok(!html.includes('id="compare"') && !html.includes('id="score"'), "Texas-sourced compare and quiz stay off Nevada");
});
