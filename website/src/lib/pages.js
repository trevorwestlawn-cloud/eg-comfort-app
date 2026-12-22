// The React-rendered pages: the homepage, the Home Efficiency Score page and
// the Las Vegas (Nevada) landing page.
// src/main.jsx picks the page by path; scripts/prerender.mjs writes one HTML
// file per page and uses pageHead() to swap the homepage <head> tags.
// Plain JS (no React) so tests can run it under node.

import { PHONE_NV_TEL } from "./business.js";

export const SITE = "https://egcomfort.com";

// Las Vegas Valley cities for the Nevada structured data (no street address:
// none is published for Nevada).
export const NV_CITIES = ["Las Vegas", "Henderson", "North Las Vegas", "Summerlin", "Spring Valley", "Enterprise", "Paradise", "Boulder City"];
const telSchema = (tel) => tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1-$1-$2-$3");

// Nevada business, separate from the Texas #business on the homepage.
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
    areaServed: [...NV_CITIES.map((c) => ({ "@type": "City", name: `${c}, NV` })), { "@type": "Place", name: "Las Vegas Valley, Nevada" }],
    knowsAbout: ["Aeroseal duct sealing", "Duct leakage testing", "Home energy efficiency"],
    makesOffer: {
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: "Aeroseal duct sealing", serviceType: "Duct sealing" },
      price: "3000",
      priceCurrency: "USD",
      description: "Price for the first AC system; each additional system in the same home is $400.",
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
    description: "Aeroseal duct sealing across the Las Vegas Valley: $3,000 for your first AC system, $400 each additional. Duct leakage measured before and after.",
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
// JSON-LD for its own. Throws if a tag it expects is missing, so a changed
// index.html fails the build instead of shipping the homepage's tags.
export function pageHead(html, key) {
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
  return out.replace("</head>", `  <script type="application/ld+json">${breadcrumbJson(page)}</script>\n  </head>`);
}
