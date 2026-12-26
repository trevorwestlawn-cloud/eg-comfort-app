// Generates the static parts of the site that depend on the market settings:
//   - the shared header, compact menu and footer of every static page
//     (public/*.html, savings-estimate.html, public/las-vegas/*.html)
//   - the two /results charts (public/results.html)
//   - the Nevada pages themselves: public/las-vegas/pricing.html and faq.html
//     (FAQ text from src/lib/faqNv.js)
//   - /locations (public/locations.html), in full, and the location selector's
//     styles in public/page.css (from src/lib/locationSelect.js)
//   - the Nevada parts of public/sitemap.xml (and /locations) and public/llms.txt, and the
//     "In the Las Vegas Valley?" bar on /results
// Everything Nevada follows the launch gate NV_LIVE (src/lib/market.js); links,
// phones and service areas come from src/lib/market.js and business.js, so the
// static pages and the React pages can't drift apart.
//
//   npm run pages            rewrite the files
//   npm run pages -- --check exit 1 if any file is out of date (npm test
//                            runs the same check)
//
// Idempotent: running it twice changes nothing. Edit page bodies (outside
// <header>…</header> and <footer>…</footer>) by hand as before, except the
// Nevada pages, which are generated here in full.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PHONE_DISPLAY, PHONE_TEL, PHONE_NV_DISPLAY, PHONE_NV_TEL, nvLicenseLine } from "../src/lib/business.js";
import { NV_LIVE, MARKETS, MARKET_KEYS, LOCATIONS, ALL_LOCATIONS, LOCATIONS_URL, LOCATION_STORAGE_KEY, LEGAL, ALL_AREAS_LABEL, NOT_SURE_NV, SAME_PRICE_LINE, footerMarkets, priceUrl, showMarketLinks, nvPhoneNote, zipMarket, zipTxServed, zipLocation } from "../src/lib/market.js";
import { LOCATION_CSS, CHROME_CSS, PIN_PATH, PIN_DOT, CARET_PATH } from "../src/lib/locationSelect.js";
import { FAQS_NV } from "../src/lib/faqNv.js";
import { SITE, ROBOTS_NOINDEX, nvAreaServed, telSchema } from "../src/lib/pages.js";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const EMAIL = "admin@egcomfort.com";

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = s => esc(s).replace(/"/g, "&quot;");

// Settings every function below takes; tests pass their own (e.g. live: true).
export const defaults = () => ({
  live: NV_LIVE,
  licenseLine: nvLicenseLine(),
  phones: { TX: { display: PHONE_DISPLAY, tel: PHONE_TEL }, NV: { display: PHONE_NV_DISPLAY, tel: PHONE_NV_TEL } },
});
const nvNote = o => nvPhoneNote(o.phones.NV.tel, o.phones.TX.tel);

// Static pages, path relative to website/, with their URL (aria-current) and market.
export const TX_PAGES = {
  "public/aeroseal-duct-sealing-dallas.html": "/aeroseal-duct-sealing-dallas",
  "public/duct-leakage-testing-dallas.html": "/duct-leakage-testing-dallas",
  "public/hvac-partners.html": "/hvac-partners",
  "public/privacy.html": "/privacy",
  "public/terms.html": "/terms",
  "public/404.html": null,
  "public/results.html": "/results",
  "public/pricing.html": "/pricing",
  "public/faq.html": "/faq",
  "savings-estimate.html": "/savings-estimate",
};
export const NV_PAGES = { "public/las-vegas/pricing.html": "/las-vegas/pricing", "public/las-vegas/faq.html": "/las-vegas/faq" };
export const NV_URLS = ["/las-vegas", "/las-vegas/pricing", "/las-vegas/faq"];
// /locations: built always, gated like the Nevada pages (noindex, unlinked
// from Texas pages and out of sitemap.xml until NV_LIVE). Its chrome is the
// Texas one with no location current ("ALL").
export const LOC_PAGE = "public/locations.html";
// Pages both markets share. Their HTML is Texas; site.js swaps the header and
// sticky-bar phone and the "Get your price" links to Las Vegas when the
// visitor's saved location (localStorage egc_market) is NV. Marked
// <header data-shared data-nv-tel=… data-nv-phone=… data-tx-phone=…>.
export const SHARED_PAGES = ["public/results.html", "public/privacy.html", "public/terms.html", "public/hvac-partners.html", "public/404.html", LOC_PAGE];
const SITEMAP_GATED = [...NV_URLS, LOCATIONS_URL];

const link = (href, label, cur, indent) => `${indent}<a href="${href}"${href === cur ? ' aria-current="page"' : ""}>${esc(label)}</a>`;

// Location selector. Without JS the button is a plain link to /locations;
// site.js turns it into a menu button (Esc closes, focus returns, arrow keys
// move through the items). mk: "TX", "NV" or "ALL" (/locations).
const pinSvg = (cls, size) => `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PIN_PATH}"/><circle cx="${PIN_DOT.cx}" cy="${PIN_DOT.cy}" r="${PIN_DOT.r}"/></svg>`;
const caretSvg = `<svg class="loc-caret" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${CARET_PATH}"/></svg>`;

export function locationSelect(mk) {
  const cur = mk === "ALL" ? ALL_LOCATIONS : LOCATIONS[mk];
  const items = MARKET_KEYS.map(k => {
    const L = LOCATIONS[k];
    return `          <a role="menuitemradio" aria-checked="${k === mk}" href="${L.home}" data-loc="${k}" tabindex="-1"><span class="loc-ck" aria-hidden="true"></span><span>${esc(L.name)}<small>${esc(L.region)}</small></span></a>`;
  }).join("\n");
  const all = mk === "ALL" ? ' aria-current="page"' : "";
  return `<div class="loc">
        <a class="loc-btn" id="loc-btn" href="${LOCATIONS_URL}" role="button" aria-haspopup="menu" aria-expanded="false" aria-controls="loc-menu">${pinSvg("loc-pin", 16)}${mk === "ALL" ? "" : '<span class="sr-only">Location: </span>'}<span class="loc-name">${esc(cur.name)}</span><span class="loc-short">${esc(cur.short)}</span>${caretSvg}</a>
        <div class="loc-menu" id="loc-menu" role="menu" aria-labelledby="loc-btn" hidden>
${items}
          <div class="loc-sep" role="separator"></div>
          <a class="loc-all" role="menuitem" href="${LOCATIONS_URL}" tabindex="-1"${all}><span class="loc-ck" aria-hidden="true"></span><span>All locations</span></a>
        </div>
      </div>`;
}

// "Location" group at the top of the compact menu: both locations as big rows.
export function mobileLocations(mk) {
  const rows = MARKET_KEYS.map(k => {
    const L = LOCATIONS[k];
    const on = k === mk;
    return `            <a class="mloc-row" href="${L.home}" data-loc="${k}"${on ? ' aria-current="true"' : ""}>${pinSvg("loc-pin", 20)}<span>${esc(L.name)}<small>${esc(L.regionShort)}</small></span>${on ? '<span class="mloc-cur" aria-hidden="true">✓</span>' : ""}</a>`;
  }).join("\n");
  return `<div class="mloc" role="group" aria-labelledby="mloc-h">
            <p class="mloc-h" id="mloc-h">Location</p>
${rows}
          </div>`;
}

// Pages without a market of their own (/locations) use the Texas chrome.
const chromeOf = mk => (mk === "NV" ? "NV" : "TX");

export function header(cur, mk, o = defaults(), shared = false) {
  const M = MARKETS[chromeOf(mk)];
  const { tel, display } = o.phones[chromeOf(mk)];
  const links = showMarketLinks(mk, o.live);
  const main = M.nav.map(([l, h]) => link(h, l, cur, "      ")).join("\n");
  // Compact menu: Get your price, locations, the four main links, "Not sure
  // yet?" tools, For HVAC contractors, Call, Email (src/lib/market.js).
  const menu = [
    ...M.nav.map(([l, h]) => link(h, l, cur, "          ")),
    ...(M.tools.length ? ['          <p class="mnav-h">Not sure yet?</p>', ...M.tools.map(([l, h]) => link(h, l, cur, "          "))] : []),
    ...(M.partners ? [link(M.partners[1], M.partners[0], cur, "          ")] : []),
  ].join("\n");
  const sharedAttrs = shared ? ` data-shared data-nv-tel="${o.phones.NV.tel}" data-nv-phone="${o.phones.NV.display}" data-tx-phone="${o.phones.TX.display}"` : "";
  return `<header${sharedAttrs}>
  <div class="wrap">
    <a class="brand" href="${M.home}" aria-label="${mk === "NV" ? "EG Comfort Las Vegas home" : "EG Comfort home"}"><img src="/logo-192.webp" width="48" height="48" alt="" /><span>EG Comfort<small>Energy Guys</small></span></a>
    <nav class="snav" aria-label="Main">
${main}
    </nav>
    <div class="row">
${links ? `      ${locationSelect(mk)}\n` : ""}      <a class="btn btn-g hide-sm" href="tel:${tel}" style="padding:9px 16px;font-size:14px">${display}</a>
      <a class="btn btn-p hide-xs" href="${M.priceHref}" style="padding:9px 16px;font-size:14px">Get your price</a>
      <details class="mnav">
        <summary aria-label="Menu"><svg class="mnav-o" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><svg class="mnav-x" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 18 18 6M6 6l12 12"/></svg></summary>
        <nav class="mnav-panel" aria-label="Menu">
          <a class="btn btn-p" href="${M.priceHref}">Get your price</a>
${links ? `          ${mobileLocations(mk)}\n` : ""}${menu}
          <a href="tel:${tel}">Call ${display}</a>
          <a href="mailto:${EMAIL}">Email ${EMAIL}</a>
        </nav>
      </details>
    </div>
  </div>
</header>`;
}

// Footer "Locations" column: each market with its phone and cities, the
// page's own first, then "All service areas →" (only once Nevada is live).
export function footerLocations(mk, o = defaults()) {
  const keys = footerMarkets(mk, o.live);
  const rows = keys.map(k => {
    const L = LOCATIONS[k];
    const { tel, display } = o.phones[k];
    return `        <div class="floc"><a class="floc-name" href="${L.home}" data-loc="${k}"${k === mk ? ' aria-current="true"' : ""}>${esc(L.name)}</a><a class="floc-tel" href="tel:${tel}">${display}</a><p class="floc-cities">${L.cities.map(esc).join(" · ")}</p></div>`;
  });
  const all = keys.length > 1 ? `\n        <a href="${LOCATIONS_URL}"${mk === "ALL" ? ' aria-current="page"' : ""}>${esc(ALL_AREAS_LABEL)}</a>` : "";
  return `      <nav class="fcol fcol-locs" aria-labelledby="fcol-locs-h">
        <p class="fcol-h" id="fcol-locs-h">Locations</p>
${rows.join("\n")}${all}
      </nav>`;
}

const fcol = (id, title, body) => `      <nav class="fcol" aria-labelledby="fcol-${id}-h">
        <p class="fcol-h" id="fcol-${id}-h">${esc(title)}</p>
${body}
      </nav>`;

export function footer(cur, mk, o = defaults()) {
  const M = MARKETS[chromeOf(mk)];
  const { tel, display } = o.phones[chromeOf(mk)];
  const nv = mk === "NV";
  const area = mk === "ALL" ? `Serving ${LOCATIONS.TX.name} (${LOCATIONS.TX.region}) and the ${LOCATIONS.NV.name}, Nevada.` : M.area;
  const note = nv && !o.live ? "\n  <!-- OWNER-APPROVAL: Nevada contractor license number to display -->" : "";
  const phoneNote = nv && nvNote(o) ? `\n      <p class="pnote">${esc(nvNote(o))}</p>` : "";
  const license = nv && o.live && o.licenseLine ? `\n      <p class="license">${esc(o.licenseLine)}</p>` : "";
  const links = list => list.map(([l, h]) => link(h, l, cur, "        ")).join("\n");
  const notSure = M.tools.length ? links(M.tools) : `        <p class="fcol-txt">${esc(NOT_SURE_NV)}</p>\n        <a href="tel:${tel}">Call ${display}</a>`;
  const company = [...(M.partners ? [M.partners] : []), [EMAIL, `mailto:${EMAIL}`], ...LEGAL];
  return `<footer>${note}
  <div class="wrap">
    <div class="fcols">
${fcol("seal", "Duct sealing", links(M.sealing))}
${footerLocations(mk, o)}
${fcol("sure", "Not sure yet?", notSure)}
${fcol("co", "Company", links(company))}
    </div>
    <div class="fbase">
      <p>${esc(area)}</p>${phoneNote}${license}
      <p>© <span id="yr">2026</span> Energy Guys Comfort, LLC · <a href="/">egcomfort.com</a><br />
      Aeroseal® is a registered trademark of Aeroseal, LLC. EG Comfort is an independent company.</p>
    </div>
  </div>
</footer>`;
}

// ── /results charts (the McKinney case-study home's bills) ──
const GAS = [["Nov", 213, 182], ["Dec", 347, 372], ["Jan", 538, 431], ["Feb", 462, 269], ["Mar", 226, 181], ["Apr", 170, 167], ["May", 111, 128], ["Jun", 35, 81], ["Jul", 40, 65], ["Aug", 31, 51], ["Sep", 85, 70], ["Oct", 99, 51]];
const ELEC = [["Jan", 1697, 1531], ["Feb", 2565, 1630], ["Mar", 1982, 1057], ["Apr", 1816, 1572], ["May", 1917, 1460], ["Jun", 2247, 2254], ["Jul", 2261, 3154], ["Aug", 3046, 3424], ["Sep", 3931, 3852], ["Oct", 2737, 2833], ["Nov", 1784, 1433]];
const num = n => n.toLocaleString("en-US");
const r1 = x => Math.round(x * 10) / 10;
const fl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x)); // float as Python prints it (the charts were first made in Python)

function chart(key, title, unit, rows, before, after, summary) {
  const mx = Math.max(...rows.map(r => Math.max(r[1], r[2])));
  const W = 120 * rows.length, H = 340;
  const tb = rows.reduce((s, r) => s + r[1], 0), ta = rows.reduce((s, r) => s + r[2], 0);
  const s = summary(tb, ta);
  const bars = rows.map(([m, b, a], i) => {
    const x = i * 120, hb = r1(b / mx * H), ha = r1(a / mx * H);
    const pc = Math.round((1 - a / b) * 100);
    const ch = pc === 0 ? "about the same" : pc > 0 ? `${pc}% less` : `${-pc}% more`;
    return `<g><title>${m}: ${num(b)} → ${num(a)} ${unit} (${ch})</title>`
      + `<rect x="${x + 12}" y="${fl(H - hb)}" width="46" height="${fl(hb)}" fill="#64748b" />`
      + `<rect x="${x + 62}" y="${fl(H - ha)}" width="46" height="${fl(ha)}" fill="#84cc16" /></g>`;
  }).join("");
  const months = rows.map(([m]) => `<span>${m[0]}<span class="mrest">${m.slice(1)}</span></span>`).join("");
  const trs = rows.map(([m, b, a]) => `<tr><th scope="row">${m}</th><td>${num(b)}</td><td>${num(a)}</td></tr>`).join("\n");
  return `<figure class="bchart" id="chart-${key}">
            <figcaption><span class="bchart-t">${title}</span><span class="legend"><span><i style="background:#64748b"></i>${before}</span><span><i style="background:#84cc16"></i>${after}</span></span></figcaption>
            <p class="bchart-s">${s}</p>
            <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${title}: ${s}">${bars}</svg>
            <div class="months" aria-hidden="true">${months}</div>
            <details class="nums"><summary>See the numbers</summary>
              <table class="rtable"><caption>${title}, ${unit}</caption>
                <thead><tr><th scope="col">Month</th><th scope="col">${before}</th><th scope="col">${after}</th></tr></thead>
                <tbody>
${trs}
<tr class="total"><th scope="row">Total</th><td>${num(tb)}</td><td>${num(ta)}</td></tr>
                </tbody>
              </table>
            </details>
          </figure>`;
}
const CHARTS = {
  gas: () => chart("gas", "Gas, every billing month (observed)", "CCF", GAS, "Year before sealing", "Year after sealing",
    (b, a) => `${num(b)} → ${num(a)} CCF over 12 billing months (the last one was short): about 10% less per day.`),
  elec: () => chart("elec", "Electricity, Jan–Nov (observed)", "kWh", ELEC, "2025 (before)", "2026 (after)",
    (b, a) => `${num(b)} → ${num(a)} kWh: ${num(b - a)} kWh less (about 7%, ≈$280 at the home's rate), mostly in winter and spring.`),
};

// "In the Las Vegas Valley?" bar at the top of /results, only once Nevada is live.
const NV_BAR_RE = /<!--NV:bar-->[\s\S]*?<!--\/NV:bar-->\n/;
const NV_BAR = '<!--NV:bar--><div class="nvbar"><div class="wrap"><a href="/las-vegas#price">In the Las Vegas Valley? Get your price →</a></div></div><!--/NV:bar-->\n';
function resultsBar(t, o) {
  t = t.replace(NV_BAR_RE, "");
  if (!o.live) return t;
  if (!t.includes('<main id="main">\n')) throw new Error("results.html: <main id=\"main\"> not found");
  return t.replace('<main id="main">\n', `<main id="main">\n${NV_BAR}`);
}

// Header, footer and charts of one static page.
export function applyChrome(t, file, o = defaults()) {
  const nv = file in NV_PAGES;
  const cur = file === LOC_PAGE ? LOCATIONS_URL : nv ? NV_PAGES[file] : TX_PAGES[file];
  const mk = file === LOC_PAGE ? "ALL" : nv ? "NV" : "TX";
  let n1 = 0, n2 = 0;
  t = t.replace(/^<header( data-shared[^>]*)?>\n[\s\S]*?^<\/header>/m, () => { n1++; return header(cur, mk, o, SHARED_PAGES.includes(file)); });
  t = t.replace(/^<footer>\n[\s\S]*?^<\/footer>/m, () => { n2++; return footer(cur, mk, o); });
  if (n1 !== 1 || n2 !== 1) throw new Error(`${file}: header ${n1}, footer ${n2}`);
  for (const [k, make] of Object.entries(CHARTS)) {
    t = t.replace(new RegExp(`<!--CHART:${k}-->[\\s\\S]*?<!--/CHART-->`), () => `<!--CHART:${k}-->${make()}<!--/CHART-->`);
  }
  if (file === "public/results.html") t = resultsBar(t, o);
  // "Get your price" goes to the quick price check (/#price), never the form (#cta).
  return t.replace(/<a class="btn btn-p" href="\/#cta">Get your price<\/a>/g, '<a class="btn btn-p" href="/#price">Get your price</a>')
    .replace(/href="\/\?systems=(\d)#cta"/g, (m, n) => `href="${priceUrl("TX", { systems: n })}"`);
}

// ── Nevada pages and /locations (head + body; header and footer come from applyChrome) ──
const provider = o => ({ "@id": `${SITE}/las-vegas#business`, "@type": "HomeAndConstructionBusiness", name: "Energy Guys Comfort, LLC", alternateName: "EG Comfort", url: `${SITE}/las-vegas`, telephone: telSchema(o.phones.NV.tel) });
const crumbs = (name, path) => ({ "@type": "BreadcrumbList", itemListElement: [
  { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
  { "@type": "ListItem", position: 2, name: "Las Vegas Valley", item: `${SITE}/las-vegas` },
  { "@type": "ListItem", position: 3, name, item: SITE + path },
] });

// Head of a gated page (noindex,nofollow until NV_LIVE): the Nevada pages and /locations.
function nvHead({ title, description, ogDescription, path, graph }, o) {
  if (title.length > 60) throw new Error(`title ${title.length}`);
  if (description.length > 155) throw new Error(`description ${description.length}`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${o.live ? "" : `${ROBOTS_NOINDEX}\n`}<title>${esc(title)}</title>
<meta name="description" content="${attr(description)}" />
<link rel="canonical" href="${SITE}${path}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="EG Comfort" />
<meta property="og:title" content="${attr(title)}" />
<meta property="og:description" content="${attr(ogDescription)}" />
<meta property="og:url" content="${SITE}${path}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/page.css" />
<script type="application/ld+json">
${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}
</script>
<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/site.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header>
</header>
`;
}
const nvTail = o => `
<nav class="mbar" aria-label="Call or book">
  <a class="btn btn-g" href="tel:${o.phones.NV.tel}">Call</a>
  <a class="btn btn-p" href="/las-vegas#price">Get your price</a>
</nav>

<footer>
</footer>

</body>
</html>
`;
const ctaBand = o => `  <section>
    <div class="wrap">
      <div class="cta-band">
        <h2>Get your price in seconds.</h2>
        <p class="muted" style="max-width:560px;margin:0 auto 24px">Tell us how many AC systems you have, send 4 photos, and we'll confirm your price on a quick call. Nobody comes to your home until you know the price. We reply within one business day.</p>
        <div class="row" style="justify-content:center">
          <a class="btn btn-p" href="/las-vegas#price">Get your price</a>
          <a class="btn btn-g" href="tel:${o.phones.NV.tel}">Call ${o.phones.NV.display}</a>
        </div>${nvNote(o) ? `\n        <p class="pnote" style="margin:14px auto 0">${esc(nvNote(o))}</p>` : ""}
      </div>
    </div>
  </section>`;

const ENERGY_STAR_URL = "https://www.energystar.gov/saveathome/heating-cooling/duct-sealing";

export function nvPricingPage(o = defaults()) {
  const areaServed = nvAreaServed();
  const offers = [1, 2, 3, 4].map(n => ({ "@type": "Offer", name: `${n} AC system${n > 1 ? "s" : ""}`, price: String(3250 + 500 * (n - 1)), priceCurrency: "USD", ...(n === 1 ? { description: "Price for the first AC system; each additional system in the same home is $500." } : {}) }));
  const rows = [1, 2, 3, 4].map(n => `              <tr><th scope="row">${n} system${n > 1 ? "s" : ""}</th><td>$${(3250 + 500 * (n - 1)).toLocaleString("en-US")}</td><td><a href="${priceUrl("NV", { systems: n })}" aria-label="Get your price for ${n} system${n > 1 ? "s" : ""}">Start →</a></td></tr>`).join("\n");
  return nvHead({
    title: "Aeroseal Duct Sealing Cost in Las Vegas | EG Comfort",
    description: "Aeroseal duct sealing cost in the Las Vegas Valley: $3,250 for the first AC system, $500 for each additional. Leakage tests and written report included.",
    ogDescription: "$3,250 for the first AC system, $500 for each additional. You know the price before anyone visits.",
    path: "/las-vegas/pricing",
    graph: [
      { "@type": "Service", name: "Aeroseal duct sealing", serviceType: "Duct sealing", url: `${SITE}/las-vegas/pricing`,
        description: "Aeroseal duct sealing from the inside by Aeroseal-certified technicians, measured before and after, with a written before/after leakage report. EG Comfort manages the project.",
        provider: provider(o), areaServed, offers },
      crumbs("Aeroseal duct sealing pricing, Las Vegas", "/las-vegas/pricing"),
    ],
  }, o) + `
<main id="main">
  <div class="hero">
    <div class="wrap">
      <div class="crumbs"><a href="/las-vegas">Las Vegas Valley</a> › Pricing</div>
      <div class="label">Aeroseal® duct sealing · Las Vegas Valley, Nevada</div>
      <h1>Aeroseal duct sealing in Las Vegas: <span class="grad">$3,250 for your first system.</span></h1>
      <p class="lead">$500 for each additional AC system in the same home. The before and after leakage tests and the written report are included, and you know your price before anyone visits.</p>
    </div>
  </div>

  <section id="price">
    <div class="wrap two">
      <div>
        <div class="label">Price</div>
        <h2>Your price by number of systems.</h2>
        <div class="card" style="overflow-x:auto">
          <table class="rtable">
            <caption>Aeroseal duct sealing, whole home</caption>
            <thead><tr><th scope="col">AC systems</th><th scope="col">Price</th><th scope="col"><span class="sr-only">Start</span></th></tr></thead>
            <tbody>
${rows}
              <tr class="total"><th scope="row">5 or more</th><td>Quoted</td><td><a href="${priceUrl("NV", { systems: 5 })}" aria-label="Get a quote for 5 or more systems">Start →</a></td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="label">What's included</div>
        <h2>Every sealing job includes:</h2>
        <ul class="checks">
          <li>A measured leakage test before sealing starts, in CFM</li>
          <li>Vent covers and equipment protection</li>
          <li>Aeroseal sealing of the whole duct system from the inside, by Aeroseal-certified technicians</li>
          <li>A re-test, measured the same way</li>
          <li>A written before/after leakage report you keep</li>
          <li>A list of anything sealing can't fix, such as crushed or disconnected ducts</li>
          <li><a href="/las-vegas/faq#warranty">10-year Aeroseal limited seal warranty, passed on to you</a></li>
        </ul>
        <p class="muted" style="font-size:14px;margin-top:16px">Duct cleaning and attic insulation are quoted after we see your photos, only if your home needs them.</p>
      </div>
    </div>
  </section>

  <section>
    <div class="wrap two">
      <div>
        <div class="label">What can change the price</div>
        <h2>Only two things.</h2>
        <p class="muted">Your price is confirmed on a quick call after we see your photos. It only changes if your photos show your ducts need a repair or cleaning first (quoted separately, before any work), or your home has 5 or more systems. The price we confirm on the call is the price you pay.</p>
      </div>
      <div>
        <div class="label">How quoting works</div>
        <h2>You know the price before anyone visits.</h2>
        <div class="grid" style="grid-template-columns:1fr;gap:10px">
          <div class="card"><div class="num">01</div><h3>Get your price</h3><p>Tell us your ZIP and how many AC systems you have.</p></div>
          <div class="card"><div class="num">02</div><h3>Send 4 photos</h3><p>The indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label and the attic ducts (only if you can safely reach them).</p></div>
          <div class="card"><div class="num">03</div><h3>A quick 15-minute call</h3><p>We go over your photos, confirm your price and answer your questions. Nobody visits until you know the price.</p></div>
        </div>
      </div>
    </div>
  </section>

  <section>
    <div class="wrap">
      <div class="promise" style="padding:24px 26px">
        <h3 style="font-size:1.05rem">Planning a new AC anyway? Seal first.</h3>
        <p class="muted" style="margin:0 0 10px;font-size:15px">A new system on leaky ducts loses air the same way the old one did, and in a Las Vegas attic that air is lost to the hottest part of the house. Sealed ducts deliver more of the air your equipment makes. ENERGY STAR says sealing and insulating ducts can improve heating and cooling efficiency by as much as 20%; Aeroseal does the sealing part.</p>
        <p style="margin:0;font-size:15px">Most people come to us about a hot room, not the bill. Bill savings vary by home, so we measure your leakage instead of promising a number. Our proof so far is <a href="/results">the McKinney case study</a>: 74.5% less duct leakage, measured.</p>
      </div>
      <p class="note" style="margin-top:18px;max-width:900px;line-height:1.6">Efficiency figure: <a href="${ENERGY_STAR_URL}">ENERGY STAR, Duct Sealing</a>.</p>
    </div>
  </section>

${ctaBand(o)}
</main>
` + nvTail(o);
}

const answerHtml = f => {
  let a = esc(f.a);
  if (f.link) a = a.replace(esc(f.link[0]), `<a href="${f.link[1]}">${esc(f.link[0])}</a>`);
  return a;
};

export function nvFaqPage(o = defaults()) {
  return nvHead({
    title: "Aeroseal Duct Sealing FAQ: Las Vegas Valley | EG Comfort",
    description: "Aeroseal duct sealing questions from Las Vegas Valley homeowners: cost, the 10-year seal warranty, hot rooms, desert dust and the areas we serve.",
    ogDescription: "What it costs, who does the work, the warranty, dust, hot rooms and what sealing can and can't fix.",
    path: "/las-vegas/faq",
    graph: [
      { "@type": "FAQPage", mainEntity: FAQS_NV.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      crumbs("Aeroseal duct sealing FAQ, Las Vegas", "/las-vegas/faq"),
    ],
  }, o) + `
<main id="main">
  <div class="hero">
    <div class="wrap" style="max-width:820px">
      <div class="crumbs"><a href="/las-vegas">Las Vegas Valley</a> › FAQ</div>
      <div class="label">FAQ · Las Vegas Valley</div>
      <h1>Aeroseal duct sealing in Las Vegas: <span class="grad">common questions.</span></h1>
      <p class="lead">Straight answers about price, the process and what sealing can and can't fix in a Las Vegas Valley home. More on <a href="/las-vegas">Aeroseal in the Las Vegas Valley</a>, <a href="/las-vegas/pricing">pricing</a> and <a href="/results">the McKinney, Texas case study</a>.</p>
    </div>
  </div>

  <section style="padding-top:8px;border-top:0">
    <div class="wrap" style="max-width:820px">
${FAQS_NV.map(f => `      <details id="${f.id}"><summary>${esc(f.q)}</summary><p>${answerHtml(f)}</p></details>`).join("\n")}
    </div>
  </section>

${ctaBand(o)}
</main>
` + nvTail(o);
}

// ── /locations: both locations side by side, the same-price line and a ZIP helper ──
// The ZIP helper runs zipMarket(), zipTxServed() and zipLocation() from src/lib/market.js,
// inlined as-is (no network); site.js saves a picked location.
function locationCard(k, o) {
  const L = LOCATIONS[k];
  const M = MARKETS[k];
  const { tel, display } = o.phones[k];
  const more = k === "TX" ? "and nearby North DFW cities" : "and across the Las Vegas Valley";
  const note = k === "NV" && nvNote(o) ? `\n          <p class="pnote" style="margin:6px 0 0">${esc(nvNote(o))}</p>` : "";
  return `        <article class="card lcard" id="loc-${k}" data-loc-card="${k}" aria-labelledby="loc-${k}-h">
          <p class="lcard-saved" hidden>Your location</p>
          <div class="label">${k === "TX" ? "Texas" : "Nevada"}</div>
          <h2 id="loc-${k}-h">${esc(L.title)}</h2>
          <p class="lcard-sub">${esc(L.region)}</p>
          <ul class="lcard-cities" aria-label="Cities we serve">
${L.cities.map(c => `            <li>${esc(c)}</li>`).join("\n")}
          </ul>
          <p class="lcard-more">${more}</p>
          <p class="lcard-phone"><a href="tel:${tel}">Call ${display}</a></p>${note}
          <div class="row lcard-btns">
            <a class="btn btn-p" href="${M.priceHref}" data-loc="${k}">Get your price</a>
            <a class="btn btn-g" href="${L.home}" data-loc="${k}">${esc(L.homeLabel)}</a>
          </div>
        </article>`;
}

export function locationsPage(o = defaults()) {
  const pick = Object.fromEntries(MARKET_KEYS.map(k => [k, { name: LOCATIONS[k].name, home: LOCATIONS[k].home, phone: o.phones[k].display }]));
  return nvHead({
    title: "Where We Work: North Texas & Las Vegas Valley | EG Comfort",
    description: "EG Comfort does Aeroseal duct sealing in North Texas (McKinney & North DFW) and the Las Vegas Valley. Same price in both. Check your ZIP.",
    ogDescription: SAME_PRICE_LINE,
    path: LOCATIONS_URL,
    graph: [{ "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Locations", item: SITE + LOCATIONS_URL },
    ] }],
  }, o) + `
<main id="main">
  <div class="hero hero-loc">
    <div class="wrap">
      <div class="crumbs"><a href="/">Home</a> › Locations</div>
      <h1>Where we work</h1>
      <p class="lead">Aeroseal duct sealing in two places, at the same price. Pick yours, or check your ZIP below.</p>
    </div>
  </div>

  <section class="locs-s">
    <div class="wrap">
      <div class="locs">
${MARKET_KEYS.map(k => locationCard(k, o)).join("\n")}
      </div>
      <p class="same-price">${esc(SAME_PRICE_LINE)}</p>
      <div class="card zipbox">
        <form id="loc-zip-form" action="${LOCATIONS_URL}" method="get">
          <label for="loc-zip">Not sure? Enter your ZIP</label>
          <div class="ziprow">
            <input id="loc-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="10" placeholder="e.g. 75070" aria-describedby="loc-zip-out" />
            <button class="btn btn-p" type="submit">Check</button>
          </div>
          <p id="loc-zip-out" class="zipout" role="status" aria-live="polite"></p>
        </form>
      </div>
    </div>
  </section>
</main>
<script>
(function () {
  var LOCATIONS = ${JSON.stringify(pick)};
  ${zipMarket.toString().replace(/\n/g, "\n  ")}
  ${zipTxServed.toString().replace(/\n/g, "\n  ")}
  ${zipLocation.toString().replace(/\n/g, "\n  ")}
  var form = document.getElementById("loc-zip-form"), input = document.getElementById("loc-zip"), out = document.getElementById("loc-zip-out");
  var show = function (zip) {
    var r = zipLocation(zip);
    out.textContent = "";
    out.className = "zipout" + (r ? " zipout-" + r.key : "");
    if (!r) return;
    out.appendChild(document.createTextNode(r.text + " "));
    if (r.href) {
      var a = document.createElement("a");
      a.href = r.href; a.textContent = r.linkText; a.setAttribute("data-loc", r.key);
      out.appendChild(a);
    }
  };
  // Submit and ?zip= (the no-JS submit, or a link) give an answer or ask for
  // a 5-digit ZIP; typing only answers once the ZIP is complete.
  var check = function (zip) {
    show(zip);
    if (!zipLocation(zip)) out.textContent = "Enter a 5-digit ZIP code.";
  };
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    check(input.value);
  });
  input.addEventListener("input", function () { show(input.value); });
  var q = new URLSearchParams(location.search).get("zip");
  if (q !== null) { input.value = q.slice(0, 10); check(input.value); }
  // Highlight the location this visitor picked before (never redirects).
  var saved = null;
  try { saved = localStorage.getItem("${LOCATION_STORAGE_KEY}"); } catch (err) { saved = null; }
  var card = (saved === "TX" || saved === "NV") && document.querySelector('[data-loc-card="' + saved + '"]');
  if (card) { card.classList.add("is-saved"); card.querySelector(".lcard-saved").hidden = false; }
})();
</script>
` + `
<footer>
</footer>

</body>
</html>
`;
}

// public/page.css: the location selector block comes from src/lib/locationSelect.js.
const CSS_START = "/* LOCATION: generated from src/lib/locationSelect.js by npm run pages; edit it there */\n";
const CSS_END = "/* /LOCATION */\n";
export function pageCss(t) {
  const i = t.indexOf(CSS_START), j = t.indexOf(CSS_END);
  if (i < 0 || j < i) throw new Error("page.css: LOCATION markers not found");
  return t.slice(0, i + CSS_START.length) + LOCATION_CSS + "\n" + CHROME_CSS + "\n" + t.slice(j);
}

// ── sitemap.xml: the Nevada URLs only once Nevada is live ──
export function sitemap(t, o = defaults()) {
  const entry = u => `  <url>\n    <loc>${SITE}${u}</loc>\n    <lastmod>2026-12-22</lastmod>\n  </url>\n`;
  for (const u of SITEMAP_GATED) t = t.replace(entry(u), "");
  if (!o.live) return t;
  const anchor = `  <url>\n    <loc>${SITE}/privacy</loc>`;
  if (!t.includes(anchor)) throw new Error("sitemap.xml: /privacy entry not found");
  return t.replace(anchor, SITEMAP_GATED.map(entry).join("") + anchor);
}

// ── llms.txt: the Nevada section (scripts/llms-nevada.txt) only once live ──
export const LLMS_NV_INTRO = ", and, under a separate Nevada section below, the Las Vegas Valley";
const LLMS_TX_INTRO = "> Aeroseal duct sealing for homes in McKinney & North Dallas–Fort Worth, Texas";
export function llms(t, o = defaults()) {
  const i = t.indexOf("\n## Nevada");
  if (i >= 0) t = t.slice(0, i + 1);
  t = t.replace(LLMS_TX_INTRO + LLMS_NV_INTRO, LLMS_TX_INTRO).replace(/\n+$/, "\n");
  if (!t.includes(LLMS_TX_INTRO + ".")) throw new Error("llms.txt: intro line not found");
  if (!o.live) return t;
  const section = readFileSync(join(root, "scripts/llms-nevada.txt"), "utf8").replace(/\{PHONE_NV_DISPLAY\}/g, o.phones.NV.display);
  return t.replace(LLMS_TX_INTRO + ".", LLMS_TX_INTRO + LLMS_NV_INTRO + ".") + "\n" + section;
}

// ── 404: both phone numbers (from business.js), between the 404:phones markers ──
const PHONES_START = "<!--404:phones-->", PHONES_END = "<!--/404:phones-->";
export function notFoundPhones(t, o = defaults()) {
  const i = t.indexOf(PHONES_START), j = t.indexOf(PHONES_END);
  if (i < 0 || j < i) throw new Error("404.html: 404:phones markers not found");
  const { TX, NV } = o.phones;
  const line = `<p class="muted" style="margin-top:20px">Call us: ${esc(LOCATIONS.TX.name)} <a href="tel:${TX.tel}">${esc(TX.display)}</a> · ${esc(LOCATIONS.NV.name)} <a href="tel:${NV.tel}">${esc(NV.display)}</a></p>`;
  return t.slice(0, i + PHONES_START.length) + line + t.slice(j);
}

// Every generated file: { "public/…": content }.
export function generate(o = defaults(), read = f => readFileSync(join(root, f), "utf8")) {
  const out = {};
  for (const f of Object.keys(TX_PAGES)) out[f] = applyChrome(read(f), f, o);
  out["public/404.html"] = notFoundPhones(out["public/404.html"], o);
  out["public/las-vegas/pricing.html"] = applyChrome(nvPricingPage(o), "public/las-vegas/pricing.html", o);
  out["public/las-vegas/faq.html"] = applyChrome(nvFaqPage(o), "public/las-vegas/faq.html", o);
  out[LOC_PAGE] = applyChrome(locationsPage(o), LOC_PAGE, o);
  out["public/page.css"] = pageCss(read("public/page.css"));
  out["public/sitemap.xml"] = sitemap(read("public/sitemap.xml"), o);
  out["public/llms.txt"] = llms(read("public/llms.txt"), o);
  return out;
}

// Files whose content differs from what generate() makes.
export function stale(o = defaults()) {
  const cur = f => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  return Object.entries(generate(o)).filter(([f, t]) => cur(f) !== t).map(([f]) => f);
}

function main() {
  if (process.argv.includes("--check")) {
    const s = stale();
    if (s.length) { console.error(`Out of date (run npm run pages): ${s.join(", ")}`); process.exit(1); }
    console.log("static pages up to date");
    return;
  }
  for (const [f, t] of Object.entries(generate())) {
    if (!existsSync(join(root, f)) || readFileSync(join(root, f), "utf8") !== t) { writeFileSync(join(root, f), t); console.log("updated", f); }
  }
  console.log(`done (Nevada ${NV_LIVE ? "LIVE" : "not live: noindex, unlinked from Texas"})`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
