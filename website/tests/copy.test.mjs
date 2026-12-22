// Run: npm test. Copy and label rules from the Dec 2026 live-site review:
// one CTA label ("Get your price"), the Aeroseal video caption, the HVAC
// partners step, 5+ systems pricing, market-driven phone placeholder, the 404
// numbers, the Nevada "Not sure yet?" call line, mobile menu and focus ring
// styles, and vercel.json's trailing-slash rule. dist checks need
// `npm run build` first and are skipped when dist/ is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MARKETS } from "../src/lib/market.js";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "../src/lib/business.js";
import { PAGES } from "../src/lib/pages.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
const html = dir => readdirSync(root + dir).filter(f => f.endsWith(".html")).map(f => `${dir}/${f}`);
const SOURCES = ["src/EGComfortWebsite.jsx", "scripts/static-pages.mjs", "index.html", "savings-estimate.html", ...html("public"), ...html("public/las-vegas")];
const dist = `${root}dist/`;
const built = existsSync(`${dist}${PAGES.home.file}`) && existsSync(`${dist}${PAGES.lv.file}`);
const skip = built ? false : "run npm run build first";
const text = h => h.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("one CTA label: no 'See your price' anywhere", () => {
  for (const f of SOURCES) assert.ok(!read(f).includes("See your price"), f); // the label; "you see your price" in prose is fine
});

test("video caption: 'not one of our jobs or a customer's home'", () => {
  for (const f of SOURCES) assert.ok(!read(f).includes("not our crew"), f);
  for (const f of ["src/EGComfortWebsite.jsx", "public/aeroseal-duct-sealing-dallas.html", "public/duct-leakage-testing-dallas.html"]) {
    assert.ok(read(f).includes("Video: Aeroseal, LLC, not one of our jobs or a customer's home."), f);
  }
});

test("/hvac-partners: certified technicians seal and re-test", () => {
  const h = read("public/hvac-partners.html");
  assert.ok(h.includes("<h3>Aeroseal-certified technicians seal and re-test</h3>"));
  assert.ok(!h.includes("Aeroseal seals and re-tests"));
});

test("lead form phone placeholder follows the market", () => {
  assert.equal(MARKETS.TX.phonePlaceholder, "(469) 555-0100");
  assert.equal(MARKETS.NV.phonePlaceholder, "(702) 555-0100");
  const src = read("src/EGComfortWebsite.jsx");
  assert.ok(src.includes("placeholder={M.phonePlaceholder}") && !src.includes('placeholder="(469) 555-0100"'));
});

test("5+ systems: quoted on the call, no '$5,250+' price on screen", () => {
  const src = read("src/EGComfortWebsite.jsx");
  assert.ok(src.includes("`quoted on your call (from ${usd(priceFor(5))})`"), "calculator");
  assert.ok(src.includes('"Next step: send 4 photos so we can confirm your price."'), "success heading");
  assert.ok(src.includes('"Aeroseal duct sealing for 5 or more AC systems"'), "success subline");
  assert.ok(!src.includes('" or more"'), "old 'for 5 AC systems or more'");
});

test("404: both numbers, from business.js", () => {
  const h = read("public/404.html");
  assert.ok(h.includes(`North Texas <a href="tel:${PHONE_TEL}">${PHONE_DISPLAY}</a> · Las Vegas Valley <a href="tel:${PHONE_NV_TEL}">${PHONE_NV_DISPLAY}</a>`));
});

test("vercel.json: no trailing slashes, clean URLs", () => {
  const v = JSON.parse(read("vercel.json"));
  assert.equal(v.trailingSlash, false);
  assert.equal(v.cleanUrls, true);
});

test("mobile menu fits short screens with a solid background; focus ring on links and buttons", () => {
  const css = read("public/page.css"), src = read("src/EGComfortWebsite.jsx");
  for (const [name, rule] of [["page.css", css.match(/\.mnav-panel\{[^}]*\}/)[0]], ["React", src.match(/\.eg-mpanel\{[^}]*\}/)[0]]]) {
    assert.ok(rule.includes("background:#0d1117"), name);
    assert.ok(rule.includes("max-height:calc(100dvh - 80px)"), name);
    assert.ok(rule.includes("overflow-y:auto") && rule.includes("overscroll-behavior:contain"), name);
  }
  assert.ok(css.includes('a:focus-visible,button:focus-visible,summary:focus-visible,[role="button"]:focus-visible{outline:2px solid #38bdf8;outline-offset:3px;'));
  assert.ok(src.includes('a:focus-visible, button:focus-visible, summary:focus-visible, [role="button"]:focus-visible { outline: 2px solid #38bdf8; outline-offset: 3px;'));
});

test("/las-vegas: 'Not sure yet?' call line under the three options (Nevada only)", { skip }, () => {
  const lv = readFileSync(`${dist}${PAGES.lv.file}`, "utf8");
  const first = lv.match(/<section id="first-step"[\s\S]*?<\/section>/)[0];
  assert.match(text(first), new RegExp(`Not sure yet\\? Call ${PHONE_NV_DISPLAY.replace(/[()]/g, "\\$&")} and we'll tell you if photos make sense\\.`));
  assert.ok(first.includes(`href="tel:${PHONE_NV_TEL}"`));
  assert.ok(lv.includes('placeholder="(702) 555-0100"'), "Nevada phone placeholder");
  const home = readFileSync(`${dist}${PAGES.home.file}`, "utf8");
  assert.ok(!home.includes("Not sure yet? Call"), "Texas homepage unchanged");
  assert.ok(home.includes('placeholder="(469) 555-0100"'));
});
