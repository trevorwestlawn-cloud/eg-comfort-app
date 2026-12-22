// The React-rendered pages: the homepage and the Home Efficiency Score page.
// src/main.jsx picks the page by path; scripts/prerender.mjs writes one HTML
// file per page and uses pageHead() to swap the homepage <head> tags.
// Plain JS (no React) so tests can run it under node.

export const SITE = "https://egcomfort.com";

export const PAGES = {
  home: { path: "/", file: "index.html" },
  score: {
    path: "/home-efficiency-score",
    file: "home-efficiency-score.html",
    title: "Home Efficiency Score: 8 questions, about 1 minute | EG Comfort",
    description: "Answer 8 quick questions about your home and bills to get a Home Efficiency Score across five areas, plus a rough estimate of what leaky ducts could cost you. No email needed to see your score.",
    crumb: "Home Efficiency Score",
  },
};

// "/home-efficiency-score", "/home-efficiency-score/" or ".html" -> "score"; else "home".
export function pageForPath(pathname) {
  const p = String(pathname || "/").replace(/\.html$/, "").replace(/\/+$/, "");
  return p === PAGES.score.path ? "score" : "home";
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
// BreadcrumbList. Throws if a tag it expects is missing, so a changed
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
  let out = html;
  for (const [re, rep] of swaps) {
    if (!re.test(out)) throw new Error(`pageHead: ${re} not found`);
    out = out.replace(re, rep);
  }
  return out.replace("</head>", `  <script type="application/ld+json">${breadcrumbJson(page)}</script>\n  </head>`);
}
