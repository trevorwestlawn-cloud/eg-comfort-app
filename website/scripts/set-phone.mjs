// Change the business phone number everywhere on the site in one step.
//   node scripts/set-phone.mjs "(214) 555-0123"
// Updates src/lib/business.js (homepage) and every static page, index.html
// and llms.txt in all three formats the site uses:
//   (469) 863-6262   469-863-6262   +14698636262
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const businessPath = join(root, "src/lib/business.js");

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
export function currentDigits() {
  const m = readFileSync(businessPath, "utf8").match(/PHONE_TEL = "\+1(\d{10})"/);
  if (!m) throw new Error("PHONE_TEL not found in src/lib/business.js");
  return m[1];
}
export function siteFiles() {
  const pub = join(root, "public");
  return [
    join(root, "index.html"),
    join(root, "savings-estimate.html"),
    ...readdirSync(pub).filter(f => /\.(html|txt|xml)$/.test(f)).map(f => join(pub, f)),
  ];
}

function main() {
  if (!process.argv[2]) { console.error('Usage: node scripts/set-phone.mjs "(214) 555-0123"'); process.exit(1); }
  const from = formats(currentDigits());
  const to = formats(digitsOf(process.argv[2]));
  let changed = 0;
  for (const file of [businessPath, ...siteFiles()]) {
    const before = readFileSync(file, "utf8");
    let after = before;
    for (const k of ["display", "dashed", "tel"]) after = after.split(from[k]).join(to[k]);
    if (after !== before) { writeFileSync(file, after); changed++; console.log("updated", file.slice(root.length + 1)); }
  }
  console.log(`${changed} files now use ${to.display}. Run npm test, then commit.`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
