// Lead form: validation, price line, API error mapping and the photo mailto.
// Plain JS with no React imports so tests/leadForm.test.mjs can run it under node.
//
// The rules mirror parseLead() in website/api/lead.js so the browser never
// rejects a lead the API would accept. The form is stricter in two places on
// purpose: it requires the AC-system answer and the ZIP (the API treats both as
// optional because the partner form posts without them). tests/leadForm.test.mjs
// checks the two stay in step.

import { REQUESTED_KINDS } from "./photos.js";

// Keep in sync with PRICE_FIRST / PRICE_EXTRA in website/api/lead.js.
export const PRICE_FIRST = 3000;
export const PRICE_EXTRA = 400;
export const AC_SYSTEM_CHOICES = ["1", "2", "3", "4", "5+"];
export const PHOTO_EMAIL = "admin@egcomfort.com";

// The 4 requested photos, by their short names (see src/lib/photos.js).
export const PHOTO_LIST = REQUESTED_KINDS.map((k) => k.name);

// Order the form shows its fields in; the first invalid one gets focus.
export const FIELD_ORDER = ["acSystems", "zip", "name", "phone", "email"];

// HTML pattern attributes (browsers compile them with the `v` flag and anchor
// them). Phone: 10 digits in the usual US layouts, optional leading 1 / +1.
export const PHONE_PATTERN = "\\+?1?[ .\\-]?\\(?\\d{3}\\)?[ .\\-]?\\d{3}[ .\\-]?\\d{4}";
// ZIP: 5 digits, or ZIP+4 (the API accepts both).
export const ZIP_PATTERN = "\\d{5}(-\\d{4})?";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZIP_RE = /^\d{5}(-\d{4})?$/;

export const MESSAGES = {
  acSystems: "Please choose how many AC systems you have.",
  zip: "Please enter a 5-digit ZIP code.",
  name: "Please enter your name.",
  phone: "Please enter a 10-digit phone number.",
  email: "Please enter a valid email address, like name@example.com.",
};

const usd = (n) => "$" + n.toLocaleString("en-US");

// Same rule as normalizePhone() in api/lead.js: 10 digits, or 11 starting with 1.
export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}

export function systemsCount(acSystems) {
  if (!AC_SYSTEM_CHOICES.includes(acSystems)) return 0;
  return acSystems === "5+" ? 5 : Number(acSystems);
}

export function priceFor(n) {
  return PRICE_FIRST + PRICE_EXTRA * (Math.max(1, n) - 1);
}

// Same output as quotedPrice() in api/lead.js: "2" -> "$3,400", "5+" -> "$4,600+".
export function quotedPrice(acSystems) {
  const n = systemsCount(acSystems);
  if (!n) return "";
  return usd(priceFor(n)) + (acSystems === "5+" ? "+" : "");
}

// Live price line under the AC-systems field. Empty until a choice is made.
export function priceLine(acSystems) {
  const price = quotedPrice(acSystems);
  if (!price) return "";
  const what = acSystems === "5+" ? "5 or more systems" : acSystems === "1" ? "1 system" : `${acSystems} systems`;
  return `${price} for ${what}. Includes before/after leakage tests and a written report. ` +
    "Changes only if your photos show a repair or cleaning is needed first, quoted before any work.";
}

// ?systems=1..5 from a query string -> the form's value ("5" means "5+").
// Anything else (0, 6, abc, 2.5, missing) is ignored.
export function systemsFromSearch(search) {
  let v;
  try { v = new URLSearchParams(search || "").get("systems"); } catch { return ""; }
  if (v === null) return "";
  v = v.trim();
  if (!/^[1-5]$/.test(v)) return "";
  return v === "5" ? "5+" : v;
}

// Returns { field: message } for every problem; {} when the lead is valid.
export function validateLead(fields) {
  const f = fields || {};
  const s = (v) => (typeof v === "string" ? v.trim() : "");
  const errors = {};
  if (!AC_SYSTEM_CHOICES.includes(f.acSystems)) errors.acSystems = MESSAGES.acSystems;
  if (!ZIP_RE.test(s(f.zip))) errors.zip = MESSAGES.zip;
  if (!s(f.name)) errors.name = MESSAGES.name;
  if (!normalizePhone(f.phone)) errors.phone = MESSAGES.phone;
  if (!EMAIL_RE.test(s(f.email).slice(0, 200).toLowerCase())) errors.email = MESSAGES.email;
  return errors;
}

export function firstInvalid(errors) {
  return FIELD_ORDER.find((k) => errors && errors[k]) || null;
}

// api/lead.js answers 400 with { fields: ["name", "phone", "email", "zip"] }.
// Unknown names are dropped; a non-array gives {}.
export function mapApiErrors(fields) {
  if (!Array.isArray(fields)) return {};
  const out = {};
  for (const k of fields) if (Object.prototype.hasOwnProperty.call(MESSAGES, k)) out[k] = MESSAGES[k];
  return out;
}

// "Email my photos" link. The subject carries only the first name and ZIP
// (never the phone number or email address).
export function photoMailto({ name, zip, acSystems } = {}) {
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  const zip5 = ZIP_RE.test(String(zip || "").trim()) ? String(zip).trim().slice(0, 5) : "";
  const subject = ["Photos", first, zip5].filter(Boolean).join(" – ");
  const price = quotedPrice(acSystems);
  const body = [
    "Hi EG Comfort,",
    "",
    "Here are my photos:",
    ...PHOTO_LIST.map((p, i) => `${i + 1}. ${p}`),
    "",
    ...(price ? [`AC systems: ${acSystems} (price shown: ${price})`] : []),
    "(Attach the photos to this email. Send what you have; we'll help with the rest on the call.)",
  ].join("\n");
  return `mailto:${PHOTO_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// ?zip=75070 (from the quick price check) -> "75070". Anything that isn't a
// 5-digit ZIP or ZIP+4 is ignored.
export function zipFromSearch(search) {
  let v;
  try { v = new URLSearchParams(search || "").get("zip"); } catch { return ""; }
  v = String(v || "").trim();
  return ZIP_RE.test(v) ? v : "";
}

// Both prefills the main form reads from the URL: ?systems=2&zip=75070.
export function prefillFromSearch(search) {
  return { acSystems: systemsFromSearch(search), zip: zipFromSearch(search) };
}

// The quick price check hands off to the main form with this URL, so a reload
// (or a shared link) keeps the answers. "5+" travels as 5.
export function prefillSearch({ acSystems, zip } = {}) {
  const p = new URLSearchParams();
  const n = systemsCount(acSystems);
  if (n) p.set("systems", String(n));
  const z = String(zip || "").trim();
  if (ZIP_RE.test(z)) p.set("zip", z);
  const s = p.toString();
  return s ? `?${s}` : "";
}
