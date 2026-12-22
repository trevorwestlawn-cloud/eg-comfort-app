// Business contact details used by the React pages. Static pages in public/ carry
// the same values; change all of them at once with:
//   node scripts/set-phone.mjs "(469) 863-6262"          Texas number
//   node scripts/set-phone.mjs --nv "(702) 555-0123"     Nevada number only
export const PHONE_DISPLAY = "(469) 863-6262";
export const PHONE_TEL = "+14698636262";

// Nevada (Las Vegas Valley) number, used only on the Nevada pages (/las-vegas,
// public/las-vegas/*.html and the Nevada section of llms.txt).
// PLACEHOLDER: equal to the Texas number until the owner buys the Nevada
// number. Then run: node scripts/set-phone.mjs --nv "(702) xxx-xxxx"
export const PHONE_NV_DISPLAY = "(469) 863-6262";
export const PHONE_NV_TEL = "+14698636262";

// Nevada contractor license, shown in the footer of every Nevada page once
// NV_LIVE (src/lib/market.js) is true. Empty until the owner has a Nevada State
// Contractors Board license; tests fail if NV_LIVE is true while any is empty.
// Fill in exactly as printed on the license: the number, the classification
// (one the Board confirms covers duct sealing) and the monetary limit.
export const NV_LICENSE = "";
export const NV_LICENSE_CLASS = "";
export const NV_LICENSE_LIMIT = "";

// The footer line for the Nevada pages, or "" while any part is missing.
export function nvLicenseLine({ license = NV_LICENSE, cls = NV_LICENSE_CLASS, limit = NV_LICENSE_LIMIT } = {}) {
  if (!license || !cls || !limit) return "";
  return `Energy Guys Comfort, LLC · Nevada State Contractors Board License #${license}, ${cls}, monetary limit ${limit}`;
}
