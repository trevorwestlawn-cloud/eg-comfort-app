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

test("/: sections in the V2 order", { skip }, () => {
  const ids = [...page("home").matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ["hero", "watch", "price", "problem", "first-step", "compare", "how", "results", "trust", "score", "faq", "cta"]);
});

test("/: hero copy, marquee case study card and mobile strip", { skip }, () => {
  const hero = section(page("home"), "hero");
  assert.match(text(hero), /Aeroseal pressurizes your closed duct system and injects an aerosolized sealant\./);
  assert.match(text(hero), /sealing holes up to about 5\/8 inch from the inside/);
  assert.match(text(hero), /carries the particles to the leaks, where they build up at the edges/);
  // Phones get the short paragraph (CSS picks one).
  assert.match(text(hero), /Aeroseal seals your ducts from the inside, even leaks behind walls and ceilings\. Leakage is measured live while it seals ?, so you see the leaks close\./);
  assert.match(text(hero), /\$3,250 for the first AC system · \$500 each additional/);
  assert.match(hero, /<a href="\/#price"[^>]*>Get your price<\/a>/);
  assert.ok(!/furnace no longer runs nonstop|our observation/i.test(text(hero)), "old proof line removed");
  const card = hero.match(/<aside class="eg-marquee"[\s\S]*?<\/aside>/)[0];
  assert.match(card, /<p class="eg-mq-h" id="eg-mq-h">Marquee case study<\/p>/);
  assert.ok(!/<h[1-6]/.test(card), "no heading before the first H2");
  assert.deepEqual([...card.matchAll(/<li><strong>([^<]+)<\/strong><\/li>/g)].map(m => m[1]), ["75% less duct leakage", "More comfortable home", "Even heating", "Less dust"]);
  assert.match(card, /<a class="eg-mq-see" href="\/results">See the results →<\/a>/);
  assert.match(text(card), /Leakage measured by Aeroseal's certified report; comfort results reported by the homeowner\./);
  assert.match(text(hero), /Marquee case study: 75% less duct leakage\. See the results →/);
});

test("/: video band headline and guarantee (measurement and report only)", { skip }, () => {
  const t = text(section(page("home"), "watch"));
  assert.match(t, /A cutting-edge fix for an age-old problem\./);
  assert.match(t, /Aeroseal technology, developed at Lawrence Berkeley National Laboratory, seals your ducts from the inside, so nothing gets torn out\./);
  assert.ok(!/patent/i.test(t), "no unverified patent claim");
  assert.match(section(page("home"), "watch"), /href="https:\/\/ipo\.lbl\.gov\//);
  assert.match(t, /Our guarantee: you'll see the results for yourself\. ?We measure leakage before and after, and you get the numbers in writing\./);
  assert.ok(!/guarantee[^.]*(sav|comfort|bill)/i.test(t), "the guarantee promises no result");
  assert.match(text(section(page("home"), "price")), /Get your price in seconds\./);
});

test("/: compare chart rows, columns and accessible labels", { skip }, () => {
  const s = section(page("home"), "compare");
  const cols = [...s.matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)].map(m => text(m[1].replace(/<small>[\s\S]*?<\/small>/, "")));
  assert.deepEqual(cols, ["Aeroseal duct sealing", "New AC system", "Solar panels"]);
  const rows = [...s.matchAll(/<th scope="row">([\s\S]*?)<\/th>/g)].map(m => text(m[1]));
  assert.deepEqual(rows, ["Uneven temperatures / hot & cold rooms", "High energy bills", "Dust & air quality", "No equipment replacement or construction", "Typical cost"]);
  // Every mark has a text label for screen readers; the symbols are hidden.
  const marks = [...s.matchAll(/<span class="eg-mark eg-(yes|part|no)" role="img" aria-label="([^"]+)">/g)];
  assert.equal(marks.length, 12, "4 rows × 3 options");
  for (const [, kind, label] of marks) assert.match(label, { yes: /^Yes: /, part: /^Partly: /, no: /^No: / }[kind], label);
  assert.deepEqual(marks.slice(0, 3).map(m => m[1]), ["yes", "part", "no"], "hot & cold rooms");
  assert.equal(marks[1][2].replace(/&#x27;/g, "'"), "Partly: can't fix duct leaks");
  assert.equal(marks[7][2].replace(/&#x27;/g, "'"), "Partly: better filtration, doesn't stop return leaks");
  assert.deepEqual(marks.slice(6, 9).map(m => m[1]), ["yes", "part", "no"], "dust");
  // Every cell names its column for the stacked phone layout.
  assert.equal((s.match(/data-col="Aeroseal duct sealing"/g) || []).length, 5);
  assert.match(text(s), /\$3,250–\$4,250 1–3 systems/);
  assert.match(text(s), /We guarantee your price before we ever visit\./);
  assert.match(s, />Get your price<\/a>/);
  assert.match(s, /<details class="eg-fine-sm"><summary>Sources and fine print<\/summary>/);
  assert.match(text(s), /Varies by home; we don't promise savings\./);
  assert.match(s, /href="\/pricing#compare"/);
});

test("/: marquee case study keeps the testimonial and its disclosure", { skip }, () => {
  const s = section(page("home"), "results");
  assert.match(text(s), /Marquee case study: 75% less duct leakage, measured\./);
  assert.ok(s.includes("— Stonebridge Ranch homeowner, McKinney"), "attribution word for word");
  assert.match(text(s), /Case study home: our own home in McKinney, Texas, sealed Oct 31, 2025\./);
  assert.match(text(s), /Leakage is measured; bills are observed and have several causes\. Your results will vary; we don't promise a savings amount\./);
  assert.match(s, /href="\/results"[^>]*>See the full results →/);
});

test("/: problem copy is location-neutral; Problem and Trust share one card design", { skip }, () => {
  const html = page("home");
  const problem = section(html, "problem");
  assert.ok(!/DFW|Dallas|McKinney|Texas/.test(text(problem)), "no location in the shared problem copy");
  assert.match(text(problem), /In many homes across America, the ducts run through the attic, and many of them leak\./);
  for (const id of ["problem", "trust"]) {
    const s = section(html, id);
    const cards = [...s.matchAll(/<article class="eg-icon-card"><span class="eg-icon">[\s\S]*?<\/span><h3>/g)];
    assert.equal(cards.length, 4, `#${id}: four icon cards`);
  }
});

test("/: Home Efficiency Score teaser is prominent", { skip }, () => {
  const s = section(page("home"), "score");
  assert.match(s, /class="eg-gauge"/);
  assert.match(text(s), /Not sure yet\? Get your Home Efficiency Score\./);
  assert.match(s, /<a href="\/home-efficiency-score"[^>]*>Take the quiz →<\/a>/);
});

test("/las-vegas: Nevada proof stays a labelled Texas home, measured only", { skip }, () => {
  const html = page("lv");
  const hero = section(html, "hero");
  const card = hero.match(/<aside class="eg-marquee"[\s\S]*?<\/aside>/)[0];
  assert.match(card, /Marquee case study/);
  assert.match(text(card), /Our own home in McKinney, Texas/);
  assert.deepEqual([...card.matchAll(/<li><strong>([^<]+)<\/strong><\/li>/g)].map(m => m[1]), ["74.6% less duct leakage"]);
  assert.ok(!/comfort results|Even heating|Less dust/.test(text(card)), "no homeowner-reported results on Nevada");
  assert.ok(!html.includes('id="compare"') && !html.includes('id="score"'), "Texas-sourced compare and quiz stay off Nevada");
});
