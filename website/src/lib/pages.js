// The React-rendered pages: the homepage, the Home Efficiency Score page and
// the Las Vegas (Nevada) landing page.
// src/main.jsx picks the page by path; scripts/prerender.mjs writes one HTML
// file per page and uses pageHead() to swap the homepage <head> tags.
// Plain JS (no React) so tests can run it under node.

import { PHONE_NV_TEL } from "./business.js";
import { NV_LIVE, LOCATIONS } from "./market.js";

export const SITE = "https://egcomfort.com";
export const ROBOTS_NOINDEX = '<meta name="robots" content="noindex,nofollow" />';

// Las Vegas Valley places for the Nevada structured data. Las Vegas,
// Henderson, North Las Vegas and Boulder City are cities; Summerlin is a
// planned community and Spring Valley, Enterprise and Paradise are
// unincorporated towns, so those are schema.org Places.
export const NV_CITIES = LOCATIONS.NV.cities;
export const NV_PLACES = ["Summerlin", "Spring Valley", "Enterprise", "Paradise"];
export const nvAreaServed = () => [
  ...NV_CITIES.map((c) => ({ "@type": NV_PLACES.includes(c) ? "Place" : "City", name: `${c}, NV` })),
  { "@type": "Place", name: "Las Vegas Valley, Nevada" },
];
export const telSchema = (tel) => tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1-$1-$2-$3");

// Nevada business, separate from the Texas #business on the homepage (its
// parent). No street address is published for Nevada: state and country only.
export function nvBusinessJson() {
  return {
    "@context": "https://schema.org",
    "@type": "HomeAndConstructionBusiness",
    "@id": `${SITE}/las-vegas#business`,
    name: "Energy Guys Comfort, LLC",
    alternateName: ["EG Comfort", "Energy Guys Comfort"],
    description: "Aeroseal duct sealing for homes across the Las Vegas Valley, managed start to finish by EG Comfort and performed by Aeroseal-certified technicians. Duct leakage measured before and after, with a written report.",
    url: `${SITE}/las-vegas`,
    telephone: telSchema(PHONE_NV_TEL),
    email: "admin@egcomfort.com",
    logo: `${SITE}/logo.png`,
    image: `${SITE}/og-image.png`,
    address: { "@type": "PostalAddress", addressRegion: "NV", addressCountry: "US" },
    parentOrganization: { "@id": `${SITE}/#business` },
    areaServed: nvAreaServed(),
    knowsAbout: ["Aeroseal duct sealing", "Duct leakage testing", "Home energy efficiency"],
    makesOffer: {
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: "Aeroseal duct sealing", serviceType: "Duct sealing" },
      price: "3250",
      priceCurrency: "USD",
      description: "Price for the first AC system; each additional system in the same home is $500.",
    },
  };
}

export const PAGES = {
  home: { path: "/", file: "index.html" },
  score: {
    path: "/home-efficiency-score",
    file: "home-efficiency-score.html",
    title: "Home Efficiency Score: 8 Quick Questions | EG Comfort",
    description: "Answer 8 quick questions about your home and bills for a Home Efficiency Score across five areas and what to check first. No email needed.",
    crumb: "Home Efficiency Score",
  },
  lv: {
    path: "/las-vegas",
    file: "las-vegas.html",
    market: "NV",
    title: "Aeroseal Duct Sealing in the Las Vegas Valley | EG Comfort",
    description: "Aeroseal duct sealing across the Las Vegas Valley: $3,250 for your first AC system, $500 each additional. Duct leakage measured before and after.",
    crumb: "Las Vegas Valley",
    // Replaces the homepage's Texas business JSON-LD.
    business: nvBusinessJson,
  },
};

// "/home-efficiency-score", "/home-efficiency-score/" or ".html" -> "score";
// "/las-vegas" (same variants) -> "lv"; else "home".
export function pageForPath(pathname) {
  const p = String(pathname || "/").replace(/\.html$/, "").replace(/\/+$/, "");
  if (p === PAGES.score.path) return "score";
  if (p === PAGES.lv.path) return "lv";
  return "home";
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function breadcrumbJson(page) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: page.crumb, item: SITE + page.path },
    ],
  });
}

// Rewrites the homepage <head> (index.html) for another page: title, meta
// description, canonical, og/twitter title, description and URL, and adds a
// BreadcrumbList. A page with `business` also swaps the homepage's business
// JSON-LD for its own. A Nevada page gets noindex,nofollow until NV_LIVE
// (src/lib/market.js). Throws if a tag it expects is missing, so a changed
// index.html fails the build instead of shipping the homepage's tags.
export function pageHead(html, key, live = NV_LIVE) {
  const page = PAGES[key];
  if (!page || key === "home") return html;
  const url = SITE + page.path;
  const swaps = [
    [/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`],
    [/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(page.description)}" />`],
    [/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`],
    [/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(page.title)}" />`],
    [/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(page.description)}" />`],
    [/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`],
    [/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(page.title)}" />`],
  ];
  if (page.business) {
    const ld = JSON.stringify(page.business(), null, 2).replace(/</g, "\\u003c").replace(/\n/g, "\n      ");
    swaps.push([/<script type="application\/ld\+json">[\s\S]*?"@id": "https:\/\/egcomfort\.com\/#business"[\s\S]*?<\/script>/, `<script type="application/ld+json">\n      ${ld}\n    </script>`]);
  }
  let out = html;
  for (const [re, rep] of swaps) {
    if (!re.test(out)) throw new Error(`pageHead: ${re} not found`);
    out = out.replace(re, () => rep);
  }
  if (page.market === "NV" && !live) {
    out = out.replace(/(<meta name="viewport"[^>]*>)/, `$1\n    ${ROBOTS_NOINDEX}`);
    if (!out.includes(ROBOTS_NOINDEX)) throw new Error("pageHead: viewport meta not found");
  }
  return out.replace("</head>", `  <script type="application/ld+json">${breadcrumbJson(page)}</script>\n  </head>`);
}

// /hvac-partners (public/hvac-partners.html, copied by Vite as-is): its form
// falls back to Formspree when /api/lead fails, reading the endpoint from
// data-fallback="" on the form. scripts/prerender.mjs writes the build's
// VITE_FORMSPREE_ENDPOINT (the homeowner form's fallback) into the built copy.
// Anything but an https URL leaves it empty (no fallback: call/email message).
export function partnerFallback(html, endpoint) {
  const marker = 'data-fallback=""';
  if (!html.includes(marker)) throw new Error("partnerFallback: data-fallback marker not found");
  if (!/^https:\/\/[^\s"<>]+$/.test(endpoint || "")) return html;
  return html.replace(marker, () => `data-fallback="${endpoint.replace(/&/g, "&amp;")}"`);
}
