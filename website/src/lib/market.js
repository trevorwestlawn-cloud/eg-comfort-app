// The two markets the site serves: Texas (McKinney & North DFW, the homepage
// and most pages) and Nevada (Las Vegas Valley: /las-vegas, /las-vegas/pricing,
// /las-vegas/faq). Navigation, phone, service area and the ZIP check differ;
// price, process and warranty are the same. Plain JS so tests can run it.
// The static pages in public/ carry the same links (generated header/footer);
// keep both in step (scripts/static-pages.mjs reads this file; npm test fails
// when public/ is out of date: run `npm run pages`).
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "./business.js";

// LAUNCH GATE for Nevada. The one switch for the whole site (React pages and,
// through scripts/static-pages.mjs, the static pages, sitemap.xml and llms.txt).
// false: /las-vegas, /las-vegas/pricing and /las-vegas/faq still build and
//   render (previews, owner review) but carry noindex,nofollow, and nothing
//   Texas links to them: no Texas | Nevada switch or Nevada footer link on
//   Texas pages, not in sitemap.xml or llms.txt, and the Texas ZIP note doesn't
//   point to /las-vegas.
// true: all of that is switched on, plus the Nevada license line in every
//   Nevada footer (NV_LICENSE* in business.js must be filled in first; tests
//   fail otherwise). Steps and the pre-launch checklist: website/README.md.
export const NV_LIVE = false;

export const MARKET_KEYS = ["TX", "NV"];

const TX_FOOTER_PAGES = [["Aeroseal Duct Sealing", "/aeroseal-duct-sealing-dallas"], ["Duct Leakage Testing", "/duct-leakage-testing-dallas"], ["Results", "/results"], ["Pricing", "/pricing"], ["FAQ", "/faq"], ["Home Efficiency Score", "/home-efficiency-score"], ["Savings Estimate", "/savings-estimate"], ["HVAC Partners", "/hvac-partners"], ["Privacy", "/privacy"], ["Terms", "/terms"]];

export const MARKETS = {
  TX: {
    key: "TX",
    name: "Texas",
    home: "/",
    priceHref: "/#price",
    phoneDisplay: PHONE_DISPLAY,
    phoneTel: PHONE_TEL,
    nav: [["Aeroseal", "/aeroseal-duct-sealing-dallas"], ["Results", "/results"], ["Pricing", "/pricing"], ["FAQ", "/faq"], ["HVAC Partners", "/hvac-partners"]],
    menu: [["Aeroseal", "/aeroseal-duct-sealing-dallas"], ["Duct Leakage Testing", "/duct-leakage-testing-dallas"], ["Results", "/results"], ["Pricing", "/pricing"], ["FAQ", "/faq"], ["Home Efficiency Score", "/home-efficiency-score"], ["Savings Estimate", "/savings-estimate"], ["HVAC Partners", "/hvac-partners"]],
    footer: TX_FOOTER_PAGES,
    area: "Serving McKinney & North Dallas–Fort Worth: McKinney, Frisco, Allen, Plano, Prosper, Celina, Fairview, Lucas and nearby North DFW cities.",
  },
  NV: {
    key: "NV",
    name: "Nevada",
    home: "/las-vegas",
    priceHref: "/las-vegas#price",
    phoneDisplay: PHONE_NV_DISPLAY,
    phoneTel: PHONE_NV_TEL,
    // The Aeroseal page is Texas-titled, so "How it works" points at the
    // Nevada page's own section. No HVAC Partners in the Nevada header.
    // Results goes to the Nevada page's own proof section (#results), which
    // links on to the full /results report.
    nav: [["How it works", "/las-vegas#how"], ["Results", "/las-vegas#results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"]],
    menu: [["How it works", "/las-vegas#how"], ["Results", "/las-vegas#results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"]],
    footer: [["Las Vegas Valley", "/las-vegas"], ["How it works", "/las-vegas#how"], ["Results", "/las-vegas#results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"], ["Privacy", "/privacy"], ["Terms", "/terms"]],
    area: "Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley.",
  },
};

// The "Texas | Nevada" switch in the header and the market links in the
// footer. Shown on Nevada pages always (so the owner can get back to Texas
// while previewing) and on Texas pages only once Nevada is live.
export const MARKET_SWITCH = [["Texas", "/", "TX"], ["Nevada", "/las-vegas", "NV"]];
export const FOOTER_MARKETS = [["Texas: McKinney & North DFW →", "/", "TX"], ["Nevada: Las Vegas Valley →", "/las-vegas", "NV"]];

export const marketOf = (m) => (m === "NV" ? "NV" : "TX");
export const showMarketLinks = (pageMarket, live = NV_LIVE) => live || marketOf(pageMarket) === "NV";

// Shown under the Nevada call buttons and in the Nevada footer while the
// Nevada number is still the Texas placeholder; "" once they differ.
export const nvPhoneNote = (nvTel = PHONE_NV_TEL, txTel = PHONE_TEL) =>
  nvTel === txTel ? "Texas office line; it also answers Las Vegas calls. A local 702 number is coming." : "";

// Which market a ZIP belongs to: "NV" for Las Vegas Valley ZIPs (889xx–891xx),
// "TX" for Texas ZIPs (750xx–799xx, 885xx), "other" for any other 5-digit ZIP,
// "" until 5 digits are typed.
export function zipMarket(zip) {
  const m = /^\s*(\d{5})(-\d{4})?\s*$/.exec(String(zip || ""));
  if (!m) return "";
  const p = Number(m[1].slice(0, 3));
  if (p >= 889 && p <= 891) return "NV";
  if ((p >= 750 && p <= 799) || p === 885) return "TX";
  return "other";
}

// Gentle, non-blocking note under a ZIP field when the ZIP looks like it
// belongs elsewhere. Returns null when there is nothing to say.
// { text, linkText?, href? }: the page renders text, then the link if any.
// Texas pages only point Nevada ZIPs to /las-vegas once Nevada is live.
export function zipNote(pageMarket, zip, live = NV_LIVE) {
  const z = zipMarket(zip);
  if (!z) return null;
  if (marketOf(pageMarket) === "NV") {
    if (z === "NV") return null;
    if (z === "TX") return { text: "That ZIP looks outside the Las Vegas Valley. Texas homes: see ", linkText: "egcomfort.com", href: "/" };
    return { text: "We currently serve the Las Vegas Valley and North Texas." };
  }
  if (z !== "NV") return null;
  return live
    ? { text: "That ZIP looks like Nevada. Nevada homes: see ", linkText: "egcomfort.com/las-vegas", href: "/las-vegas" }
    : { text: "That ZIP looks outside our North Texas service area." };
}

// Text of a zipNote() result, for screen-reader announcements and tests.
export const zipNoteText = (n) => (n ? n.text + (n.linkText ? `${n.linkText}.` : "") : "");
