// Run: npm test. The Nevada launch gate, NV_LIVE in src/lib/market.js.
// While false: the Nevada pages build but are noindex,nofollow and nothing
// Texas links to them (headers, menus, footers, ZIP note, sitemap.xml,
// llms.txt). Once true: the links appear and every Nevada footer carries the
// Nevada license line, so the license constants in business.js must be set.
// The last test copies the site to a temporary folder, switches NV_LIVE on
// there and runs the real build (about a second); the repo is not touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, cpSync, symlinkSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NV_LIVE } from "../src/lib/market.js";
import { NV_LICENSE, NV_LICENSE_CLASS, NV_LICENSE_LIMIT, nvLicenseLine } from "../src/lib/business.js";
import { generate, defaults, stale, root, TX_PAGES, NV_PAGES, NV_URLS } from "../scripts/static-pages.mjs";

const read = f => readFileSync(join(root, f), "utf8");
const NOINDEX = '<meta name="robots" content="noindex,nofollow" />';
const LICENSE = { license: "0099999", cls: "Test classification", limit: "$1" };
const LICENSE_LINE = "Energy Guys Comfort, LLC · Nevada State Contractors Board License #0099999, Test classification, monetary limit $1";
const bodyOf = html => html.slice(html.indexOf("<body"));

test("static pages, sitemap.xml and llms.txt match scripts/static-pages.mjs (run npm run pages)", () => {
  assert.deepEqual(stale(), []);
});

test("license: the footer line needs all three constants; NV_LIVE needs them set", () => {
  assert.equal(nvLicenseLine(LICENSE), LICENSE_LINE);
  for (const k of Object.keys(LICENSE)) assert.equal(nvLicenseLine({ ...LICENSE, [k]: "" }), "", `missing ${k}`);
  if (NV_LIVE) {
    assert.ok(NV_LICENSE && NV_LICENSE_CLASS && NV_LICENSE_LIMIT, "NV_LIVE is true: set NV_LICENSE, NV_LICENSE_CLASS and NV_LICENSE_LIMIT in src/lib/business.js");
    for (const f of Object.keys(NV_PAGES)) assert.ok(read(f).includes(nvLicenseLine().replace(/&/g, "&amp;")), `${f}: license line`);
  }
});

// Every Texas-facing file the gate covers, as served.
const texasFiles = () => Object.keys(TX_PAGES).map(f => [f, read(f)]);

test("gate off: no Texas page, sitemap or llms.txt links to Nevada; Nevada pages are noindex", { skip: NV_LIVE ? "NV_LIVE is on" : false }, () => {
  for (const [f, html] of texasFiles()) {
    assert.ok(!html.includes("/las-vegas"), `${f}: links to /las-vegas`);
    assert.ok(!/aria-label="Market/.test(html), `${f}: market switch`);
  }
  assert.ok(!read("public/sitemap.xml").includes("las-vegas"), "sitemap.xml");
  const llms = read("public/llms.txt");
  assert.ok(!llms.includes("las-vegas") && !llms.includes("Nevada") && !llms.includes("Las Vegas"), "llms.txt");
  for (const f of Object.keys(NV_PAGES)) {
    assert.equal(read(f).split(NOINDEX).length - 1, 1, `${f}: noindex once`);
    assert.ok(read(f).includes('<nav class="mkt" aria-label="Market">'), `${f}: still has the switch back to Texas`);
  }
  // The Nevada section is kept for launch.
  assert.match(read("scripts/llms-nevada.txt"), /^## Nevada: Las Vegas Valley/);
});

const dist = join(root, "dist");
test("gate off: built pages (dist) don't link Texas to Nevada; /las-vegas is noindex", { skip: NV_LIVE ? "NV_LIVE is on" : !existsSync(join(dist, "las-vegas.html")) ? "run npm run build first" : false }, () => {
  for (const f of readdirSync(dist).filter(f => /\.(html|xml|txt)$/.test(f) && f !== "las-vegas.html")) {
    const t = readFileSync(join(dist, f), "utf8");
    assert.ok(!(f.endsWith(".html") ? bodyOf(t) : t).includes("/las-vegas"), `dist/${f}: links to /las-vegas`);
    assert.ok(!t.includes(NOINDEX), `dist/${f}: Texas pages stay indexable`);
  }
  const lv = readFileSync(join(dist, "las-vegas.html"), "utf8");
  assert.equal(lv.split(NOINDEX).length - 1, 1, "/las-vegas noindex once");
  assert.ok(lv.indexOf(NOINDEX) < lv.indexOf("</head>"));
  assert.ok(!lv.includes("Contractors Board"), "no license line before launch");
});

test("gate on vs off, generated in memory: links, sitemap, llms.txt, noindex, license line, /results bar", () => {
  const on = generate({ ...defaults(), live: true, licenseLine: nvLicenseLine(LICENSE) });
  const off = generate({ ...defaults(), live: false, licenseLine: nvLicenseLine(LICENSE) });
  for (const f of Object.keys(TX_PAGES)) {
    assert.match(on[f], /<nav class="mkt" aria-label="Market"><span><a href="\/" aria-current="true">Texas<\/a><\/span><span><span class="mkt-sep" aria-hidden="true">\|<\/span><a href="\/las-vegas">Nevada<\/a><\/span><\/nav>/, `${f}: switch when live`);
    assert.match(on[f], /<nav class="mkt mkt-menu" aria-label="Market \(menu\)">/, `${f}: menu switch when live`);
    assert.match(on[f], /<a href="\/las-vegas">Nevada: Las Vegas Valley →<\/a>/, `${f}: footer link when live`);
    assert.ok(!off[f].includes("/las-vegas"), `${f}: nothing when off`);
  }
  for (const u of NV_URLS) {
    assert.ok(on["public/sitemap.xml"].includes(`<loc>https://egcomfort.com${u}</loc>`), u);
    assert.ok(!off["public/sitemap.xml"].includes(`<loc>https://egcomfort.com${u}</loc>`), u);
  }
  assert.match(on["public/llms.txt"], /\n## Nevada: Las Vegas Valley\n/);
  assert.match(on["public/llms.txt"], /Texas, and, under a separate Nevada section below, the Las Vegas Valley\./);
  assert.ok(!on["public/llms.txt"].includes("{PHONE_NV_DISPLAY}"));
  assert.ok(!off["public/llms.txt"].includes("Nevada"));
  for (const f of Object.keys(NV_PAGES)) {
    assert.ok(!on[f].includes(NOINDEX) && off[f].includes(NOINDEX), `${f}: noindex only when off`);
    assert.ok(on[f].includes(`<p class="license">${LICENSE_LINE.replace(/&/g, "&amp;")}</p>`), `${f}: license line when live`);
    assert.ok(!off[f].includes("Contractors Board"), `${f}: no license line when off`);
    assert.ok(!on[f].includes("OWNER-APPROVAL: Nevada contractor license") && off[f].includes("OWNER-APPROVAL: Nevada contractor license"), f);
  }
  const bar = '<a href="/las-vegas#price">In the Las Vegas Valley? Get your price →</a>';
  assert.ok(on["public/results.html"].includes(bar) && !off["public/results.html"].includes(bar));
  // Idempotent both ways.
  assert.deepEqual(generate({ ...defaults(), live: true, licenseLine: nvLicenseLine(LICENSE) }, f => on[f] ?? read(f)), on);
  assert.deepEqual(generate({ ...defaults(), live: false }, f => on[f] ?? read(f)), generate({ ...defaults(), live: false }));
});

// Full build with NV_LIVE switched on, in a throwaway copy of the site.
test("gate on: a real build with NV_LIVE = true links Nevada, drops noindex and shows the license line", { skip: process.env.NV_GATE_CHILD ? "inside the gate build" : false, timeout: 120000 }, () => {
  const tmp = mkdtempSync(join(tmpdir(), "eg-nv-live-"));
  try {
    cpSync(root, tmp, { recursive: true, filter: src => !/[/\\](node_modules|dist|dist-ssr|\.vercel)$/.test(src) });
    symlinkSync(join(root, "node_modules"), join(tmp, "node_modules"), "dir");
    const flip = (f, from, to) => {
      const t = readFileSync(join(tmp, f), "utf8");
      assert.ok(t.includes(from), `${f}: ${from}`);
      writeFileSync(join(tmp, f), t.replace(from, to));
    };
    flip("src/lib/market.js", "export const NV_LIVE = false;", "export const NV_LIVE = true;");
    // NODE_TEST_CONTEXT would make the child report to this runner instead of exiting non-zero.
    const { NODE_TEST_CONTEXT: _ctx, ...parentEnv } = process.env;
    const env = { ...parentEnv, NV_GATE_CHILD: "1" };
    const node = process.execPath;

    // Live without the license constants: the license test must fail.
    const noLicense = spawnSync(node, ["--test", "--test-name-pattern=^license", "tests/nevada-gate.test.mjs"], { cwd: tmp, env, encoding: "utf8" });
    assert.notEqual(noLicense.status, 0, "NV_LIVE with empty license constants must fail the tests");
    assert.match(noLicense.stdout, /set NV_LICENSE, NV_LICENSE_CLASS and NV_LICENSE_LIMIT/);

    flip("src/lib/business.js", 'export const NV_LICENSE = "";', `export const NV_LICENSE = "${LICENSE.license}";`);
    flip("src/lib/business.js", 'export const NV_LICENSE_CLASS = "";', `export const NV_LICENSE_CLASS = "${LICENSE.cls}";`);
    flip("src/lib/business.js", 'export const NV_LICENSE_LIMIT = "";', `export const NV_LICENSE_LIMIT = "${LICENSE.limit}";`);
    execFileSync(node, ["scripts/static-pages.mjs"], { cwd: tmp, env, stdio: "pipe" });
    execFileSync(node, [join(root, "node_modules/vite/bin/vite.js"), "build"], { cwd: tmp, env, stdio: "pipe" });
    execFileSync(node, [join(root, "node_modules/vite/bin/vite.js"), "build", "--ssr", "src/entry-server.jsx", "--outDir", "dist-ssr"], { cwd: tmp, env, stdio: "pipe" });
    execFileSync(node, ["scripts/prerender.mjs"], { cwd: tmp, env, stdio: "pipe" });

    const d = f => readFileSync(join(tmp, "dist", f), "utf8");
    const home = d("index.html");
    assert.match(home, /<nav aria-label="Market" class="eg-mkt"><span><a href="\/" aria-current="true">Texas<\/a><\/span><span><span aria-hidden="true" class="eg-mkt-sep">\|<\/span><a href="\/las-vegas">Nevada<\/a><\/span><\/nav>/, "homepage switch");
    assert.match(home, /<nav aria-label="Market \(menu\)" class="eg-mkt eg-mkt-menu">/, "homepage menu switch");
    assert.match(home, /<a href="\/las-vegas"[^>]*>Nevada: Las Vegas Valley →<\/a>/, "homepage footer link");
    for (const f of ["pricing.html", "faq.html", "results.html", "aeroseal-duct-sealing-dallas.html"]) assert.ok(d(f).includes('<a href="/las-vegas">Nevada: Las Vegas Valley →</a>'), f);
    assert.ok(d("results.html").includes("In the Las Vegas Valley? Get your price →"));
    assert.ok(d("sitemap.xml").includes("<loc>https://egcomfort.com/las-vegas</loc>"));
    assert.match(d("llms.txt"), /## Nevada: Las Vegas Valley/);
    const lv = d("las-vegas.html");
    assert.ok(!lv.includes(NOINDEX), "/las-vegas indexable");
    assert.ok(lv.includes(LICENSE_LINE.replace("&", "&amp;")) || lv.includes(LICENSE_LINE), "/las-vegas license line");
    assert.ok(!lv.includes("OWNER-APPROVAL: Nevada contractor license"));
    for (const f of ["las-vegas/pricing.html", "las-vegas/faq.html"]) {
      assert.ok(!d(f).includes(NOINDEX), `${f}: indexable`);
      assert.ok(d(f).includes(LICENSE_LINE), `${f}: license line`);
    }
    // The gate's own tests pass in the live copy.
    const live = spawnSync(node, ["--test", "tests/nevada-gate.test.mjs", "tests/nevada.test.mjs", "tests/pages.test.mjs"], { cwd: tmp, env, encoding: "utf8" });
    assert.equal(live.status, 0, live.stdout.split("\n").filter(l => /^not ok|error:/.test(l.trim())).join("\n"));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
