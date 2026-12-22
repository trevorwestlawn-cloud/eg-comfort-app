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
