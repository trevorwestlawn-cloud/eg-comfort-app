// The two markets the site serves: Texas (McKinney & North DFW, the homepage
// and most pages) and Nevada (Las Vegas Valley: /las-vegas, /las-vegas/pricing,
// /las-vegas/faq). Navigation, phone, service area and the ZIP check differ;
// price, process and warranty are the same. Plain JS so tests can run it.
// The static pages in public/ carry the same links (generated header/footer);
// keep both in step.
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL } from "./business.js";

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
    nav: [["How it works", "/las-vegas#how"], ["Results", "/results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"]],
    menu: [["How it works", "/las-vegas#how"], ["Results", "/results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"]],
    footer: [["Las Vegas Valley", "/las-vegas"], ["How it works", "/las-vegas#how"], ["Results", "/results"], ["Pricing", "/las-vegas/pricing"], ["FAQ", "/las-vegas/faq"], ["HVAC Partners", "/hvac-partners"], ["Privacy", "/privacy"], ["Terms", "/terms"]],
    area: "Serving Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley.",
  },
};

// The "Texas | Nevada" switch in every header and the market links in every footer.
export const MARKET_SWITCH = [["Texas", "/", "TX"], ["Nevada", "/las-vegas", "NV"]];
export const FOOTER_MARKETS = [["Texas: McKinney & North DFW →", "/", "TX"], ["Nevada: Las Vegas Valley →", "/las-vegas", "NV"]];

export const marketOf = (m) => (m === "NV" ? "NV" : "TX");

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
// belongs to the other market. Returns null when there is nothing to say.
// { text, linkText, href }: the page renders text then a link.
export function zipNote(pageMarket, zip) {
  const z = zipMarket(zip);
  if (!z) return null;
  if (marketOf(pageMarket) === "NV") {
    return z === "NV" ? null : { text: "That ZIP looks outside the Las Vegas Valley. Texas homes: see ", linkText: "egcomfort.com", href: "/" };
  }
  return z === "NV" ? { text: "That ZIP looks like Nevada. Nevada homes: see ", linkText: "egcomfort.com/las-vegas", href: "/las-vegas" } : null;
}
