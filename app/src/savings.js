// Yearly savings range for duct sealing, from bill numbers + duct condition.
// Plain JS with no React imports so tests/savings.test.mjs can run it in node.
//
// Method, per fuel:
//   1. Heating/cooling use per year. With 10+ months of history: each month
//      minus the home's own baseload (its lowest three months), or for electric
//      heat a fit against heating and cooling degree days, since those homes
//      have no idle month. With fewer:
//      scale the in-season months by DFW degree days. With no in-season month:
//      a wide per-sq-ft range.
//   2. Priced at the bill's own per-unit rate, without fixed charges, because
//      fixed charges don't shrink when the ducts are sealed.
//   3. Times a savings band set by duct condition. No band exceeds 20%, the
//      ceiling the website already uses (ENERGY STAR's "as much as 20%").
//
// SOURCES. Figures were taken from search extracts of these documents, not the
// full PDFs. Check them against the originals before quoting them to anyone.
//   Degree days: NWS Fort Worth 1991-2020 normals, base 65F.
//   Bands: measured sealing-only studies. FSEC-CR-397-91 (Florida, 46 homes):
//     17% less AC use, with 8 homes under 5%. ORNL/CON-480 (80 homes): 5% less
//     heating, about 9% with ducts clearly outside conditioned space. Raleigh
//     Housing Authority: 14-16% heating and cooling. The low ends sit under the
//     study averages on purpose, because some sealed homes saved very little
//     and a photo shows a leak, not how much air it loses. All band edges are
//     our judgment within those results.
//   Rates and baseload: 2026 Atmos/CoServ/Oncor rates and EIA RECS 2020 Texas.

export const MAX_BAND = 0.2;

// Fraction of heating/cooling energy saved by sealing alone.
export const BANDS = {
  tight:   { label: "Already sealed, or ducts inside the living space", cooling: [0, 0.05],    heating: [0, 0.05] },
  typical: { label: "Typical attic ducts",                              cooling: [0.04, 0.16], heating: [0.03, 0.14] },
  leaky:   { label: "Visible leaks in attic ducts",                     cooling: [0.08, 0.2],  heating: [0.07, 0.18] },
  unknown: { label: "Can't tell yet",                                   cooling: [0.02, 0.16], heating: [0.02, 0.14] },
};

const HDD = [582, 413, 246, 82, 10, 0, 0, 0, 3, 69, 285, 528];
const CDD = [2, 8, 35, 102, 290, 506, 642, 643, 410, 154, 27, 4];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const sum = (a) => a.reduce((x, y) => x + y, 0);

// Degree days needed in a billing period before it says anything about a season.
const MIN_PERIOD_DD = 240;

const DEFAULTS = {
  electric: { rate: [0.11, 0.16], plausible: [0.07, 0.3], fixed: 15 },
  gas:      { rate: [1.45, 2.2],  plausible: [0.8, 4],    fixed: 28 },
};

// Yearly use per sq ft when no bill covers the season. Deliberately wide.
const PER_SQFT = {
  cooling:      [1.2, 2.7],   // kWh
  heatElectric: [0.7, 4.0],   // kWh; heat pump to electric strips
  heatGas:      [0.12, 0.45], // CCF
};

// ---- small helpers -------------------------------------------------------

export function toBaseUnit(value, unit) {
  if (unit === "MCF") return value * 10;
  if (unit === "therms") return value / 1.036;
  return value; // kWh, CCF
}

// A bill labeled "July" usually covers mid-June to mid-July.
const billMonthDD = (table, m) => (table[m] + table[(m + 11) % 12]) / 2;

function periodDD(table, periodEnd, days) {
  const end = new Date(periodEnd + "T00:00:00Z");
  let total = 0;
  for (let i = 0; i < days; i++) {
    const m = new Date(end.getTime() - i * 86400000).getUTCMonth();
    total += table[m] / DAYS[m];
  }
  return total;
}

// Latest reading for each calendar month (0-11), as { use, end, days }.
function monthsOf(service) {
  const months = {};
  (service.history || []).slice().sort((a, b) => (a.month < b.month ? -1 : 1)).forEach((h) => {
    if (Number.isFinite(h.usage)) months[Number(h.month.slice(5)) - 1] = { use: toBaseUnit(h.usage, service.unit) };
  });
  if (service.periodEnd && Number.isFinite(service.usage)) {
    const days = service.periodDays || 30;
    months[Number(service.periodEnd.slice(5, 7)) - 1] = {
      use: (toBaseUnit(service.usage, service.unit) * 30.4) / days, end: service.periodEnd, days,
    };
  }
  return months;
}

const lowestAverage = (values, n) => sum(values.slice().sort((a, b) => a - b).slice(0, n)) / n;

// Fits use = base + a*CDD + b*HDD (least squares, no negative slopes).
// points: [{ use, cdd, hdd }]. Returns { a, b } per degree day.
function fitDegreeDays(points) {
  const slope1 = (k) => {
    const mx = sum(points.map((p) => p[k])) / points.length, my = sum(points.map((p) => p.use)) / points.length;
    const v = sum(points.map((p) => (p[k] - mx) ** 2));
    return v ? Math.max(0, sum(points.map((p) => (p[k] - mx) * (p.use - my))) / v) : 0;
  };
  const mean = (k) => sum(points.map((p) => p[k])) / points.length;
  const [mc, mh, mu] = [mean("cdd"), mean("hdd"), mean("use")];
  const s = (f) => sum(points.map(f));
  const cc = s((p) => (p.cdd - mc) ** 2), hh = s((p) => (p.hdd - mh) ** 2), ch = s((p) => (p.cdd - mc) * (p.hdd - mh));
  const cu = s((p) => (p.cdd - mc) * (p.use - mu)), hu = s((p) => (p.hdd - mh) * (p.use - mu));
  const det = cc * hh - ch * ch;
  const a = (cu * hh - hu * ch) / det, b = (hu * cc - cu * ch) / det;
  if (!(a >= 0)) return { a: 0, b: slope1("hdd") };
  if (!(b >= 0)) return { a: slope1("cdd"), b: 0 };
  return { a, b };
}

// ---- step 1: yearly heating or cooling use --------------------------------

// Returns { range: [low, high], method } in kWh or CCF, or null.
function seasonalUse({ service, table, sqft, perSqft, baseGuess, pool, coolsToo, electricHeat }) {
  const months = service ? monthsOf(service) : {};
  let keys = Object.keys(months).map(Number);
  if (coolsToo && keys.length >= 4) {
    // Near-zero electric months mean an empty house, not a low baseload.
    const sorted = keys.map((m) => months[m].use).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    keys = keys.filter((m) => months[m].use >= median * 0.25);
  }
  const annualDD = sum(table);
  const inSeason = keys.filter((m) => {
    const dd = months[m].end ? (periodDD(table, months[m].end, months[m].days) * 30.4) / months[m].days : billMonthDD(table, m);
    months[m].dd = dd;
    return dd >= MIN_PERIOD_DD;
  });

  if (electricHeat && keys.length >= 10 && inSeason.length >= 2) {
    const dd = (t, m) => (months[m].end ? (periodDD(t, months[m].end, months[m].days) * 30.4) / months[m].days : billMonthDD(t, m));
    const fit = fitDegreeDays(keys.map((m) => ({ use: months[m].use, cdd: dd(CDD, m), hdd: dd(HDD, m) })));
    const use = table === CDD ? fit.a * annualDD : fit.b * annualDD;
    return { range: [use * (pool ? 0.65 : 0.8), use * 1.15], method: "history" };
  }

  if (keys.length >= 10 && inSeason.length >= 2) {
    const base = lowestAverage(keys.map((m) => months[m].use), 3);
    const season = keys.filter((m) => months[m].dd >= 25);
    const covered = sum(season.map((m) => months[m].dd)) / annualDD;
    const use = sum(season.map((m) => Math.max(0, months[m].use - base))) / Math.min(1, covered);
    // Low side: other seasonal loads hide in the peak (pool pump, colder winter
    // water). High side: even the lowest months include some heating/cooling.
    return { range: [use * (pool ? 0.65 : 0.85), use * 1.1], method: "history" };
  }

  if (inSeason.length) {
    const dd = sum(inSeason.map((m) => months[m].dd));
    const use = sum(inSeason.map((m) => months[m].use));
    const n = inSeason.length;
    // Real off-season months beat a guess at baseload.
    const quiet = keys.filter((m) => billMonthDD(HDD, m) < 90 && (!coolsToo || billMonthDD(CDD, m) < 110)).map((m) => months[m].use);
    const guess = quiet.length ? [Math.min(...quiet) * 0.9, Math.min(...quiet) * 1.15] : baseGuess;
    const scaled = (base) => (Math.max(0, use - n * base) * annualDD) / dd;
    return { range: [scaled(guess[1]) * (pool ? 0.75 : 0.9), scaled(guess[0]) * 1.1], method: "scaled" };
  }

  if (sqft) return { range: [sqft * perSqft[0], sqft * perSqft[1]], method: "size" };
  return null;
}

// ---- step 2: price per unit -----------------------------------------------

function unitRate(service, fuel, flags) {
  const d = DEFAULTS[fuel];
  const fallback = (why) => ({ range: d.rate, fromBill: false, why });
  if (!service || !(service.usage > 0) || !(service.currentCharges > 0)) return fallback("missing");
  if (fuel === "electric" && (flags.includes("bill_credit_or_tiered_plan") || flags.includes("free_usage_periods"))) return fallback("plan");
  const use = toBaseUnit(service.usage, service.unit);
  const known = service.fixedCharges != null;
  const rate = (service.currentCharges - (known ? service.fixedCharges : d.fixed)) / use;
  if (!(rate >= d.plausible[0] && rate <= d.plausible[1])) return fallback("implausible");
  // A guessed fixed charge matters most when little was used.
  const slack = Math.max(rate * 0.07, 10 / use);
  if (!known && slack > rate * 0.25) return fallback("missing");
  return { range: known ? [rate, rate] : [rate - slack, rate + slack], fromBill: true };
}

// ---- step 3: savings --------------------------------------------------------

// Multiplies ranges without stacking every worst case on every other one:
// independent uncertainties combine as the root of the summed squares.
function combine(ranges) {
  const mids = ranges.map(([a, b]) => (a + b) / 2);
  const mid = mids.reduce((x, y) => x * y, 1);
  if (!(mid > 0)) return [0, 0];
  const spread = Math.min(1, Math.sqrt(sum(ranges.map(([a, b], i) => ((b - a) / 2 / mids[i]) ** 2))));
  return [mid * (1 - spread), mid * (1 + spread)];
}

// Same steps as the website quiz: $10 under $100, $50 above.
const step = (v) => (v < 100 ? 10 : 50);
const floorMoney = (v) => Math.floor(v / step(v)) * step(v);
const roundMoney = (v) => Math.round(v / step(v)) * step(v);

const SHAKY = ["hard_to_read", "estimated_reading", "pages_missing"];

// home: { heating: "gas" | "electric" | "other", sqft, pool }
// electric / gas: one service from /api/read-bill (or typed in), or null
export function estimateSavings({ home, electric, gas, flags = [], condition = "unknown" }) {
  const band = BANDS[condition] || BANDS.unknown;
  const sqft = home.sqft > 0 ? home.sqft : null;
  const notes = [];
  const missing = [];
  const parts = [];
  const solar = flags.includes("solar_or_buyback");
  const waterHeat = home.heating === "electric" ? 220 : 0;
  const electricBase = sqft
    ? [sqft * 0.22 + waterHeat, sqft * 0.48 + waterHeat]
    : [500 + waterHeat, 1100 + waterHeat];

  const add = (key, label, service, fuel, table, perSqft, baseGuess, pool, pct) => {
    const use = seasonalUse({ service, table, sqft, perSqft, baseGuess, pool, coolsToo: fuel === "electric", electricHeat: fuel === "electric" && home.heating === "electric" });
    if (!use) { missing.push(key); return; }
    const rate = unitRate(service, fuel, flags);
    const cost = combine([use.range, rate.range]);
    parts.push({ key, label, fuel, method: use.method, use: use.range, rate: rate.range, rateFromBill: rate.fromBill, rateWhy: rate.why, cost, savings: combine([use.range, rate.range, pct]), cap: cost[1] * MAX_BAND });
  };

  if (solar) {
    missing.push("solar");
  } else if (electric) {
    add("cooling", "Cooling", electric, "electric", CDD, PER_SQFT.cooling, electricBase, home.pool, band.cooling);
    if (home.heating === "electric") add("heating", "Heating", electric, "electric", HDD, PER_SQFT.heatElectric, electricBase, false, band.heating);
  } else {
    missing.push("electric_bill");
  }
  if (home.heating === "gas") {
    if (gas) add("heating", "Heating", gas, "gas", HDD, PER_SQFT.heatGas, [10, 25], false, band.heating);
    else missing.push("gas_bill");
  }

  // What would make the range better, most useful first.
  const cooling = parts.find((p) => p.key === "cooling");
  const heating = parts.find((p) => p.key === "heating");
  const undated = [electric, gas].some((b) => b && b.usage > 0 && !b.periodEnd);
  const approximate = flags.some((f) => SHAKY.includes(f)) || [electric, gas].some((b) => b && b.historySource === "read_from_chart");
  if (undated) notes.push("A bill has no end date, so its usage isn't counted yet. Add the last day of the billing period.");
  if (solar) notes.push("The home has solar, so the electric bill doesn't show what the AC really uses. Electric savings are left out; work them out by hand.");
  if (missing.includes("electric_bill")) notes.push("No electric bill yet, so cooling savings are left out.");
  if (missing.includes("gas_bill")) notes.push("No gas bill yet, so heating savings are left out.");
  if (missing.includes("cooling") || (cooling && cooling.method === "size")) notes.push("The electric bill has no summer month on it. Ask for a June-September bill, or a 12-month usage history from the customer's online account.");
  if (missing.includes("heating") || (heating && heating.method === "size")) notes.push("There's no winter month to size heating. Ask for a December-February bill or a 12-month usage history.");
  if ((missing.includes("cooling") || missing.includes("heating")) && !sqft) notes.push("Adding the home's square footage allows a rough estimate in the meantime.");
  if (parts.some((p) => p.method === "scaled")) notes.push("Part of this is scaled up from a few months using normal DFW weather. Twelve months of usage would narrow it.");
  if (parts.some((p) => p.rateWhy === "plan")) notes.push("This electric plan has credits, tiers or free periods, so a typical DFW rate was used. On a bill-credit plan, using less can lose the credit.");
  if (parts.some((p) => p.rateWhy === "missing" || p.rateWhy === "implausible")) notes.push("A usable price per unit wasn't on the bill, so a typical DFW rate was used. Check the charges you entered.");
  if (home.heating === "other") notes.push("Heating fuel isn't gas or electric, so heating savings are left out.");
  if (condition === "unknown") notes.push("Duct condition isn't confirmed. Clear attic photos of the ducts and plenum would narrow the range.");
  if (home.pool) notes.push("The pool pump also runs more in summer, so the low end is reduced. A gas pool heater can make gas heating look bigger than it is.");

  if (!parts.length) return { ok: false, parts, missing, notes };

  const cap = sum(parts.map((p) => p.cap));
  const rawLow = sum(parts.map((p) => p.savings[0]));
  const rawHigh = Math.min(cap, sum(parts.map((p) => p.savings[1])));
  let high = roundMoney(rawHigh);
  if (high > cap) high = floorMoney(cap);
  const low = Math.min(floorMoney(rawLow), high);

  const complete = !missing.length;
  const confidence = !complete || parts.some((p) => p.method === "size") ? "low"
    : parts.every((p) => p.method === "history" && p.rateFromBill) && condition !== "unknown" && !approximate ? "good"
    : "medium";
  const creditPlan = parts.some((p) => p.rateWhy === "plan");
  return { ok: true, creditPlan, low, high, complete, confidence, condition, parts, missing, notes };
}

// ---- duct condition from the photo review ----------------------------------

const BREACHES = ["disconnected_duct", "open_gap_or_hole", "torn_inner_liner", "failed_tape_at_joint", "open_plenum_seam"];

// Suggests a condition for staff to confirm. Clean-looking ducts are never
// called tight: in field studies some of the leakiest systems looked fine.
export function conditionFromPhotos(review) {
  if (!review) return "unknown";
  const has = (sign, certainty) => review.signs.some((s) => s.sign === sign && (!certainty || s.certainty === certainty));
  if (review.ductLocation === "conditioned_space") return "tight";
  if (BREACHES.some((b) => has(b, "clear"))) return "leaky";
  if (has("mastic_or_sealant_present", "clear")) return "unknown";
  if (review.ductLocation === "vented_attic") return "typical";
  return "unknown";
}

// ---- wording the customer sees ----------------------------------------------

const usd = (n) => "$" + n.toLocaleString("en-US");

export function customerMessage(result, { firstName = "", sentPhotos = true } = {}) {
  if (!result || !result.ok || !(result.high > 0)) return "";
  const hi = firstName ? `Hi ${firstName}, thanks` : "Thanks";
  const covers = result.parts.map((p) => p.label.toLowerCase()).sort().join(" and ");
  const range = result.low > 0
    ? `a likely range is about ${usd(result.low)} to ${usd(result.high)} a year in lower ${covers} costs`
    : `we'd expect up to about ${usd(result.high)} a year in lower ${covers} costs, and possibly very little`;
  const ownRates = result.parts.every((p) => p.rateFromBill);
  const basis = result.confidence === "low"
    ? "This is a rough first look, because we don't have enough of the year's usage yet. More months of bills would tighten it."
    : `We worked from the usage on your own bills, ${ownRates ? "the rates you pay" : "typical local rates"}${result.condition === "unknown" ? ". We haven't confirmed the condition of your ducts yet, so the range is wide." : " and what we know about your ducts so far."}`;
  return [
    `${hi} for sending your ${sentPhotos ? "photos and bills" : "bills"}. If your ducts were sealed, ${range}.`,
    basis,
    "This is an estimate, not a promise. Weather, rates and how you use your home all change the bill. We measure your duct leakage before and after sealing, so you see what changed.",
    result.creditPlan ? "One thing to check: your electric plan seems to have usage-based credits or free hours. Using less can change those credits, so look at your plan's terms." : "",
  ].filter(Boolean).join("\n\n");
}
