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
// true: all of that is switched on (plus a license line in Nevada footers if
//   NV_LICENSE* in business.js are filled in). Live since Dec 22, 2026.
export const NV_LIVE = true;

export const MARKET_KEYS = ["TX", "NV"];

// Navigation (Dec 2026 site reorganization). Both markets use the same four
// header labels, in the same order: How it works · Pricing · Results · FAQ.
// The compact menu, in order: Get your price, the location group, these four,
// "Not sure yet?" (tools), "For HVAC contractors", then Call and Email.
// The footer has four columns: Duct sealing, Locations (both markets, with
// their phones and cities), Not sure yet?, Company.
// The two tools (Home Efficiency Score, Savings Estimate) use North Texas
// rates and the partner program is for DFW contractors, so they're Texas only.
export const NAV_LABELS = ["How it works", "Pricing", "Results", "FAQ"];
const TX_NAV = [["How it works", "/aeroseal-duct-sealing-dallas"], ["Pricing", "/pricing"], ["Results", "/results"], ["FAQ", "/faq"]];
const NV_NAV = [["How it works", "/las-vegas#how"], ["Pricing", "/las-vegas/pricing"], ["Results", "/las-vegas#results"], ["FAQ", "/las-vegas/faq"]];
export const TOOLS = [["Home Efficiency Score", "/home-efficiency-score"], ["Savings Estimate", "/savings-estimate"]];
export const PARTNERS = ["For HVAC contractors", "/hvac-partners"];
export const LEGAL = [["Privacy", "/privacy"], ["Terms", "/terms"]];

export const MARKETS = {
  TX: {
    key: "TX",
    name: "Texas",
    home: "/",
    priceHref: "/#price",
    phoneDisplay: PHONE_DISPLAY,
    phoneTel: PHONE_TEL,
    // Example number in the lead form's phone field (local area code).
    phonePlaceholder: "(469) 555-0100",
    nav: TX_NAV,
    // Footer "Duct sealing" column.
    sealing: [["How it works", "/aeroseal-duct-sealing-dallas"], ["Duct leakage testing & report", "/duct-leakage-testing-dallas"], ["Pricing", "/pricing"], ["Results", "/results"], ["FAQ", "/faq"]],
    tools: TOOLS,
    partners: PARTNERS,
    area: "Serving McKinney & North Dallas–Fort Worth: McKinney, Frisco, Allen, Plano, Prosper, Celina, Fairview, Lucas and nearby North DFW cities.",
  },
  NV: {
    key: "NV",
    name: "Nevada",
    home: "/las-vegas",
    priceHref: "/las-vegas#price",
    phoneDisplay: PHONE_NV_DISPLAY,
    phoneTel: PHONE_NV_TEL,
    phonePlaceholder: "(702) 555-0100",
    // The Aeroseal page is Texas-titled, so "How it works" points at the
    // Nevada page's own section. Results goes to the Nevada page's own proof
    // section (#results), which links on to the full /results report.
    nav: NV_NAV,
    sealing: NV_NAV,
    // No Texas-rate tools and no DFW partner program on Nevada pages: the
    // footer's "Not sure yet?" column carries NOT_SURE_NV instead.
    tools: [],
    partners: null,
    area: "Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley.",
  },
};

// Locations: the header location selector (pin + current location, a small
// menu with both locations and "All locations"), the "Location" group at the
// top of the compact menu, the footer "Locations:" line and the /locations
// page (scripts/static-pages.mjs). Shown on Nevada pages and /locations always
// (so the owner can get back to Texas while previewing) and on Texas pages
// only once Nevada is live. Same markup on the React and static pages.
export const LOCATIONS_URL = "/locations";
// localStorage key: the location a visitor last picked ("TX" or "NV"). Only
// used to highlight it on /locations; nobody is ever redirected by it.
export const LOCATION_STORAGE_KEY = "egc_market";
export const LOCATIONS = {
  TX: { key: "TX", name: "North Texas", short: "Texas", title: "North Texas", region: "McKinney & North Dallas–Fort Worth", regionShort: "McKinney & North DFW", homeLabel: "Texas home page", home: "/", priceHref: "/#price", phone: PHONE_DISPLAY, cities: ["McKinney", "Frisco", "Allen", "Plano", "Prosper", "Celina", "Fairview", "Lucas"] },
  NV: { key: "NV", name: "Las Vegas Valley", short: "Las Vegas", title: "Las Vegas Valley, Nevada", region: "Las Vegas, Henderson & nearby", regionShort: "Las Vegas, Henderson & nearby", homeLabel: "Las Vegas home page", home: "/las-vegas", priceHref: "/las-vegas#price", phone: PHONE_NV_DISPLAY, cities: ["Las Vegas", "Henderson", "North Las Vegas", "Summerlin", "Spring Valley", "Enterprise", "Paradise", "Boulder City"] },
};
// Footer "Locations" column: each market (its own first) with its phone and
// cities, then "All service areas →" (/locations). Without NV_LIVE, Texas
// pages list Texas only and don't link /locations.
export const footerMarkets = (pageMarket, live = NV_LIVE) => {
  const own = pageMarket === "NV" ? "NV" : "TX";
  if (!showMarketLinks(pageMarket, live)) return [own];
  return own === "NV" ? ["NV", "TX"] : ["TX", "NV"];
};
export const ALL_AREAS_LABEL = "All service areas →";
// Nevada footer "Not sure yet?" column (no Texas-rate tools there).
export const NOT_SURE_NV = "Call and we'll tell you if photos make sense.";
// "Get your price" for a market, carrying ?systems= and ?zip= when given:
// priceUrl("TX", { systems: 2 }) -> "/?systems=2#price".
export function priceUrl(mk, { systems, zip } = {}) {
  const q = new URLSearchParams();
  if (systems) q.set("systems", String(systems));
  if (zip) q.set("zip", String(zip));
  const qs = q.toString();
  return `${marketOf(mk) === "NV" ? "/las-vegas" : "/"}${qs ? `?${qs}` : ""}#price`;
}
// The selector's button on /locations itself, where no one location is current.
export const ALL_LOCATIONS = { key: "ALL", name: "All locations", short: "Locations" };
export const SAME_PRICE_LINE = "Same price in both: $3,250 for the first AC system, $500 for each additional.";

export const marketOf = (m) => (m === "NV" ? "NV" : "TX");
// Location selector and links: always on Nevada pages and /locations
// (pageMarket "ALL"), on Texas pages only once live.
export const showMarketLinks = (pageMarket, live = NV_LIVE) => live || pageMarket === "ALL" || marketOf(pageMarket) === "NV";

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

// Is a Texas ZIP inside our North Texas service area (McKinney & North DFW)?
// North DFW ZIP prefixes: 750 (McKinney, Frisco, Allen, Plano, Prosper,
// Celina, Fairview, Lucas, Little Elm), 751, 752 (Dallas), 754, 760, 761
// (Fort Worth), 762. Other Texas ZIPs (Houston, Austin, El Paso, ...) are
// outside it. A plain function declaration: /locations inlines it as-is.
export function zipTxServed(zip) {
  const m = /^\s*(\d{3})\d{2}(-\d{4})?\s*$/.exec(String(zip || ""));
  return Boolean(m) && ["750", "751", "752", "754", "760", "761", "762"].includes(m[1]);
}

// Shown for Texas ZIPs outside North DFW (form notes and /locations).
export const TX_OUTSIDE_TEXT = `That ZIP is outside our North Texas service area. Call ${PHONE_DISPLAY} to check.`;

const zip5 = (zip) => String(zip).trim().slice(0, 5);

// Gentle, non-blocking note under a ZIP field when the ZIP looks like it
// belongs elsewhere. Returns null when there is nothing to say.
// { text, linkText?, href? }: the page renders text, then the link if any.
// Texas pages only point Nevada ZIPs to /las-vegas once Nevada is live. The
// link goes to the other market's price check with the ZIP carried over.
export function zipNote(pageMarket, zip, live = NV_LIVE) {
  const z = zipMarket(zip);
  if (!z) return null;
  if (marketOf(pageMarket) === "NV") {
    if (z === "NV") return null;
    if (z === "TX") return { text: "That ZIP looks outside the Las Vegas Valley. Texas homes: see ", linkText: "egcomfort.com", href: priceUrl("TX", { zip: zip5(zip) }) };
    return { text: "We currently serve the Las Vegas Valley and North Texas." };
  }
  if (z === "TX") return zipTxServed(zip) ? null : { text: TX_OUTSIDE_TEXT };
  if (z === "other") return { text: live ? "We currently serve North Texas and the Las Vegas Valley." : "We currently serve North Texas." };
  return live
    ? { text: "That ZIP looks like Nevada. Nevada homes: see ", linkText: "egcomfort.com/las-vegas", href: priceUrl("NV", { zip: zip5(zip) }) }
    : { text: "That ZIP looks outside our North Texas service area." };
}

// Text of a zipNote() result, for screen-reader announcements and tests.
export const zipNoteText = (n) => (n ? n.text + (n.linkText ? `${n.linkText}.` : "") : "");

// "Not sure? Enter your ZIP" on /locations: which location serves a ZIP.
// null until 5 digits are typed; key "TX" or "NV" with the location's page,
// "TX-out" for Texas ZIPs outside North DFW, or "other". Plain function
// declarations with no imports beyond zipMarket, zipTxServed and LOCATIONS:
// scripts/static-pages.mjs inlines all three into /locations as-is.
export function zipLocation(zip) {
  const k = zipMarket(zip);
  if (!k) return null;
  if (k === "other") return { key: "other", text: "We don't serve that ZIP yet. We work in North Texas and the Las Vegas Valley." };
  if (k === "TX" && !zipTxServed(zip)) return { key: "TX-out", text: `That ZIP is outside our North Texas service area. Call ${LOCATIONS.TX.phone} to check.` };
  const L = LOCATIONS[k];
  return { key: k, name: L.name, text: `${L.name} serves that ZIP.`, linkText: `Go to ${L.name} →`, href: L.home };
}
