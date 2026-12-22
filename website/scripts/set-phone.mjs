// Change a business phone number everywhere on the site in one step.
//   node scripts/set-phone.mjs "(214) 555-0123"         Texas number
//   node scripts/set-phone.mjs --nv "(702) 555-0123"    Nevada number only
// Texas: src/lib/business.js (PHONE_DISPLAY / PHONE_TEL), every static page,
// index.html, savings-estimate.html and llms.txt, except the Nevada parts.
// Nevada: src/lib/business.js (PHONE_NV_DISPLAY / PHONE_NV_TEL), the Nevada
// pages (public/las-vegas/*.html) and the "## Nevada" section of llms.txt
// (present only while NV_LIVE; its source, scripts/llms-nevada.txt, reads the
// number from business.js). The React pages read business.js, so /las-vegas
// follows PHONE_NV_*. Afterwards run `npm run pages`: it regenerates the
// static pages from business.js and drops the "Texas office line" note once
// the Nevada number differs from the Texas one.
// All three formats the site uses are replaced:
//   (469) 863-6262   469-863-6262   +14698636262
// While the Nevada number is a placeholder equal to the Texas one, the two
// scopes still never touch each other's files or lines.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, basename } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const businessPath = join(root, "src/lib/business.js");
const nvDir = join(root, "public/las-vegas");

export function digitsOf(input) {
  let d = String(input).replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) throw new Error(`Not a valid 10-digit US number: ${input}`);
  return d;
}
export const formats = d => ({
  display: `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`,
  dashed: `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`,
  tel: `+1${d}`,
});

const TEL_CONST = { TX: "PHONE_TEL", NV: "PHONE_NV_TEL" };
const DISPLAY_CONST = { TX: "PHONE_DISPLAY", NV: "PHONE_NV_DISPLAY" };

export function currentDigits(market = "TX", source = readFileSync(businessPath, "utf8")) {
  const m = source.match(new RegExp(`\\b${TEL_CONST[market]} = "\\+1(\\d{10})"`));
  if (!m) throw new Error(`${TEL_CONST[market]} not found in src/lib/business.js`);
  return m[1];
}

// Texas files: everything the site serves outside public/las-vegas/.
export function siteFiles() {
  const pub = join(root, "public");
  return [
    join(root, "index.html"),
    join(root, "savings-estimate.html"),
    // locations.html carries both numbers and is generated in full from
    // business.js by `npm run pages`, so it is left to that step.
    ...readdirSync(pub).filter(f => /\.(html|txt|xml)$/.test(f) && f !== "locations.html").map(f => join(pub, f)),
  ];
}
// Nevada-only files.
export function nvFiles() {
  return existsSync(nvDir) ? readdirSync(nvDir).filter(f => /\.html$/.test(f)).map(f => join(nvDir, f)) : [];
}

const swap = (text, from, to) => ["display", "dashed", "tel"].reduce((t, k) => t.split(from[k]).join(to[k]), text);

// Splits a text file into Texas and Nevada parts: in .txt files a line starting
// "## Nevada" opens a Nevada section, the next "## " heading closes it.
export function segments(text, file = "") {
  if (!/\.txt$/.test(file)) return [{ market: "TX", text }];
  const out = [];
  let market = "TX";
  for (const line of text.split(/(?<=\n)/)) {
    if (line.startsWith("## ")) market = /^## Nevada\b/.test(line) ? "NV" : "TX";
    const last = out[out.length - 1];
    if (last && last.market === market) last.text += line; else out.push({ market, text: line });
  }
  return out;
}

// The text of `file` with `market`'s number changed from `from` to `to`
// (formats() objects). Leaves the other market's lines and files alone.
export function applyPhone(text, file, market, from, to) {
  if (file === businessPath || basename(file) === "business.js") {
    return text.replace(new RegExp(`(\\b(?:${DISPLAY_CONST[market]}|${TEL_CONST[market]}) = ")([^"]*)(")`, "g"),
      (_, a, v, b) => a + swap(v, from, to) + b);
  }
  const nvOnly = file.startsWith(nvDir + "/") || file.includes("/public/las-vegas/");
  if (nvOnly) return market === "NV" ? swap(text, from, to) : text;
  return segments(text, file).map(s => (s.market === market ? swap(s.text, from, to) : s.text)).join("");
}

function main() {
  const args = process.argv.slice(2);
  const market = args[0] === "--nv" ? "NV" : "TX";
  const number = market === "NV" ? args[1] : args[0];
  if (!number) { console.error('Usage: node scripts/set-phone.mjs [--nv] "(214) 555-0123"'); process.exit(1); }
  const from = formats(currentDigits(market));
  const to = formats(digitsOf(number));
  const files = [businessPath, ...siteFiles(), ...nvFiles()];
  let changed = 0;
  for (const file of files) {
    const before = readFileSync(file, "utf8");
    const after = applyPhone(before, file, market, from, to);
    if (after !== before) { writeFileSync(file, after); changed++; console.log("updated", file.slice(root.length + 1)); }
  }
  console.log(`${changed} files now use ${to.display} for ${market === "NV" ? "Nevada" : "Texas"}. Run npm run pages, then npm test, then commit.`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
