// Sales model shared by every screen: price, duct-loss estimate, photo review
// and the own-home case study. Keep it in step with the website:
//   price     -> website/src/lib/leadForm.js  (PRICE_FIRST / PRICE_EXTRA)
//   estimate  -> website/src/lib/quiz.js      (estimateLoss)
//   case study-> website/src/EGComfortWebsite.jsx (HOME_GAS / HOME_ELEC)
// salesModel.test.js fails if the prices, estimate limits or case-study data drift.

// ---- Price ----
export const PRICE_FIRST = 3000;
export const PRICE_EXTRA = 400;
export const SYSTEM_CHOICES = [1, 2, 3, 4, 5]; // 5 means "5 or more"

export function sealingPrice(systems) {
  const n = Math.max(1, parseInt(systems, 10) || 1);
  return PRICE_FIRST + PRICE_EXTRA * (n - 1);
}

export function systemsLabel(systems) {
  const n = Math.max(1, parseInt(systems, 10) || 1);
  return (n >= 5 ? n + "+" : n) + " system" + (n > 1 ? "s" : "");
}

// "$3,400", or "$4,600+" for 5 or more systems (final price set on the call).
export function sealingPriceLabel(systems) {
  return "$" + sealingPrice(systems).toLocaleString("en-US") + (parseInt(systems, 10) >= 5 ? "+" : "");
}

// ---- Photo review (done with the homeowner's photos before or on the 15-minute call) ----
export const PHOTOS = [
  { id: "indoorUnit",   label: "Indoor AC unit" },
  { id: "returnGrille", label: "Return grille where the filter goes" },
  { id: "outdoorLabel", label: "Label on the outdoor unit (size and age)" },
  { id: "atticDucts",   label: "Wide shot of the attic ducts, only if safely reachable" },
];

export const PHOTO_OUTCOMES = [
  { id: "ready",    label: "Ready to seal",        note: "Nothing in the photos changes the price." },
  { id: "cleaning", label: "Cleaning first",       note: "Quote the cleaning separately, before any work." },
  { id: "repair",   label: "Duct repair first",    note: "Aeroseal can't reconnect a duct. A licensed HVAC contractor (theirs, or one we refer) repairs it before sealing." },
];

// ---- Rough duct-loss estimate ----
export const HVAC_SHARE = 0.5; // share of the bills assumed to be heating and cooling
export const MAX_BAND = 0.2;   // ENERGY STAR: "as much as 20%". Never go above this.

export function lossBand(score) {
  return score >= 85 ? [0.03, 0.05]
    : score >= 70 ? [0.05, 0.10]
    : score >= 50 ? [0.10, 0.15]
    : [0.15, MAX_BAND];
}

// $10 steps under $100, $50 steps above; the high end never rounds past the cap.
const step = (v) => (v < 100 ? 10 : 50);
const roundMoney = (v) => Math.round(v / step(v)) * step(v);
const floorMoney = (v) => Math.floor(v / step(v)) * step(v);

// Uses entered bills only. Returns null when no bill has been entered.
export function estimateLoss(electricBill, gasBill, score) {
  const monthly = (parseFloat(electricBill) || 0) + (parseFloat(gasBill) || 0);
  if (!(monthly > 0)) return null;
  const hvacAnnual = monthly * 12 * HVAC_SHARE;
  const cap = hvacAnnual * MAX_BAND;
  const [lo, hi] = lossBand(score);
  let high = roundMoney(hvacAnnual * hi);
  if (high > cap) high = floorMoney(cap);
  const low = Math.min(floorMoney(hvacAnnual * lo), high);
  return { low, high, hvacAnnual: Math.round(hvacAnnual) };
}

// ---- Our own home (sealed October 31, 2025) ----
// Leakage: Aeroseal certified leakage reports. Bills: observed, not weather-adjusted.
// Gas: 12 billing months before vs after. Electricity: Jan-Nov 2025 vs Jan-Nov 2026.
export const CASE_STUDY = {
  leakBefore: 296,
  leakAfter: 75,
  leakPct: "74.6%",
  gas:  [["Nov",213,182],["Dec",347,372],["Jan",538,431],["Feb",462,269],["Mar",226,181],["Apr",170,167],["May",111,128],["Jun",35,81],["Jul",40,65],["Aug",31,51],["Sep",85,70],["Oct",99,51]],
  elec: [["Jan",1697,1531],["Feb",2565,1630],["Mar",1982,1057],["Apr",1816,1572],["May",1917,1460],["Jun",2247,2254],["Jul",2261,3154],["Aug",3046,3424],["Sep",3931,3852],["Oct",2737,2833],["Nov",1784,1433]],
  note: "This is EG Comfort's own home, sealed October 31, 2025. One home. The leakage drop is measured. The bills are observed household results with several causes (weather, utility rates, how the house was used, and the sealing) and are not weather-adjusted; winter 2026 was milder than 2025. October 2026 was a short 17-day bill, so the 10% compares gas per day. The home heats with gas, so we don't credit the electricity change to sealing. Your results will differ; we don't promise a savings amount.",
};
