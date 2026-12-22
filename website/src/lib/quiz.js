// Home Efficiency Score: questions, scoring and the rough duct-loss estimate.
// Plain JS with no React imports so tests/quiz.test.mjs can run it under node.
//
// Scoring: every option scores 0–100 on one or more dimensions, where 100 is
// the best possible answer. A dimension's score is the average of the answers
// that touch it, so the best answer to every question scores 100 and the worst
// scores near the floor. (The old version started each dimension at 70 and took
// the minimum, so the best answers could never score above 70.)
//
// Estimate: entered monthly bills × 12 × HVAC_SHARE × a band picked by the
// overall score. The top of the highest band is ENERGY STAR's "as much as 20%"
// for sealing and insulating ducts, so the estimate can never exceed
// 20% × 50% of the bills the visitor entered. No bill entered → no estimate.

export const QUIZ = [
  {
    q: "What's the approximate size of your home?",
    opts: [
      { label: "Under 1,500 sq ft",   scores: {}, home: { sqft: 1200 } },
      { label: "1,500 – 2,500 sq ft", scores: {}, home: { sqft: 2000 } },
      { label: "2,500 – 4,000 sq ft", scores: {}, home: { sqft: 3200 } },
      { label: "Over 4,000 sq ft",    scores: {}, home: { sqft: 4500 } },
    ],
  },
  {
    q: "What's your average monthly electric bill?",
    opts: [
      { label: "Under $100",  scores: {}, home: { elecBill: 75 } },
      { label: "$100 – $200", scores: {}, home: { elecBill: 150 } },
      { label: "$200 – $350", scores: {}, home: { elecBill: 275 } },
      { label: "Over $350",   scores: {}, home: { elecBill: 425 } },
      { label: "Not sure",    scores: {}, home: { elecBill: null } },
    ],
  },
  {
    q: "What's your average monthly gas bill?",
    opts: [
      { label: "All-electric home", scores: {}, home: { gasBill: 0 } },
      { label: "Under $40",         scores: {}, home: { gasBill: 25 } },
      { label: "$40 – $100",        scores: {}, home: { gasBill: 70 } },
      { label: "$100 – $200",       scores: {}, home: { gasBill: 150 } },
      { label: "Over $200",         scores: {}, home: { gasBill: 250 } },
      { label: "Not sure",          scores: {}, home: { gasBill: null } },
    ],
  },
  {
    q: "How would you describe your home's comfort?",
    opts: [
      { label: "Comfortable throughout",       scores: { comfort: 100, airflow: 100 } },
      { label: "One or two rooms are off",     scores: { comfort: 65,  airflow: 60 } },
      { label: "Multiple rooms are a problem", scores: { comfort: 35,  airflow: 35 } },
      { label: "It never feels right",         scores: { comfort: 15,  airflow: 20 } },
    ],
  },
  {
    q: "How are your energy bills?",
    opts: [
      { label: "Normal for my area", scores: { savings: 100, hvac: 100 } },
      { label: "A bit high",         scores: { savings: 60,  hvac: 65 } },
      { label: "High and climbing",  scores: { savings: 35,  hvac: 40 } },
      { label: "Seriously high",     scores: { savings: 15,  hvac: 25 } },
    ],
  },
  {
    q: "Do you notice dust or air quality issues?",
    opts: [
      { label: "No issues",         scores: { air: 100 } },
      { label: "Some dust buildup", scores: { air: 65 } },
      { label: "Noticeable dust",   scores: { air: 40 }, dusty: true },
      { label: "Significant issue", scores: { air: 15 }, dusty: true },
    ],
  },
  {
    q: "How old is your duct system?",
    opts: [
      { label: "Under 10 years", scores: { airflow: 100, hvac: 100 } },
      { label: "10–20 years",    scores: { airflow: 65,  hvac: 65 } },
      { label: "Over 20 years",  scores: { airflow: 35,  hvac: 35 } },
      { label: "Not sure",       scores: { airflow: 50,  hvac: 55 } },
    ],
  },
  {
    q: "Has your duct system ever been sealed or cleaned?",
    opts: [
      { label: "Yes, in the last few years", scores: { airflow: 100, air: 100 } },
      { label: "Once, long ago",             scores: { airflow: 60,  air: 60 } },
      { label: "Never",                      scores: { airflow: 30,  air: 35 } },
      { label: "Not sure",                   scores: { airflow: 45,  air: 50 } },
    ],
  },
];

export const QUIZ_LENGTH_COPY = `${QUIZ.length} questions, about 1 minute`;

export const DIMENSIONS = ["comfort", "airflow", "air", "savings", "hvac"];
export const DIM_LABELS = { comfort: "Comfort", airflow: "Airflow", air: "Air Quality", savings: "Energy Savings", hvac: "Duct System Health" };

// Share of the utility bill assumed to go to heating and cooling.
export const HVAC_SHARE = 0.5;
// ENERGY STAR: sealing and insulating ducts can improve heating and cooling
// efficiency by as much as 20%. The estimate never goes above this.
export const MAX_BAND = 0.2;
export const ENERGY_STAR_WORDING = "sealing and insulating ducts can improve heating and cooling efficiency by as much as 20%";

// Answers are option objects (or null for unanswered), one per question.
export const answersFromIndexes = indexes => indexes.map((i, q) => (i == null ? null : QUIZ[q].opts[i]));

export function scoreDims(answers) {
  const sums = {}, counts = {};
  for (const opt of answers) {
    if (!opt) continue;
    for (const [k, v] of Object.entries(opt.scores)) {
      sums[k] = (sums[k] || 0) + v;
      counts[k] = (counts[k] || 0) + 1;
    }
  }
  const dims = {};
  for (const k of DIMENSIONS) dims[k] = counts[k] ? Math.round(sums[k] / counts[k]) : null;
  return dims;
}

export function overallScore(dims) {
  const vals = DIMENSIONS.map(k => dims[k]).filter(v => v != null);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

export function homeFromAnswers(answers) {
  const home = { sqft: null, elecBill: null, gasBill: null };
  for (const opt of answers) if (opt && opt.home) Object.assign(home, opt.home);
  return home;
}

export function wasteBand(overall) {
  return overall >= 85 ? [0.03, 0.05]
    : overall >= 70 ? [0.05, 0.10]
    : overall >= 50 ? [0.10, 0.15]
    : [0.08, MAX_BAND];
}

// $10 steps under $100, $50 steps above, so small all-electric bills don't round to $0.
// The low end rounds down and the high end to the nearest step, capped at 20%.
const step = v => (v < 100 ? 10 : 50);
const roundMoney = v => Math.round(v / step(v)) * step(v);
const floorMoney = v => Math.floor(v / step(v)) * step(v);
const capAt = (v, cap) => (v > cap ? floorMoney(cap) : v);

// One fuel's yearly heating/cooling cost -> [low, high], rounded, high capped at
// 20% of that fuel's own heating/cooling cost, and low never above high.
function fuelRange(yearly, [lo, hi]) {
  const high = capAt(roundMoney(yearly * hi), yearly * MAX_BAND);
  return [Math.min(floorMoney(yearly * lo), high), high];
}

// Returns null when the visitor entered no bill (both "Not sure", or no answers).
// With both bills, each fuel gets its own range and the total is their sum, so
// the parts always add up, neither end of either part is negative or reversed,
// and each part stays under its own 20% cap.
export function estimateLoss({ elecBill, gasBill }, overall) {
  const elec = elecBill || 0, gas = gasBill || 0;
  const monthly = elec + gas;
  if (!(monthly > 0)) return null;
  const hvacCost = monthly * 12 * HVAC_SHARE;
  const band = wasteBand(overall);
  const split = gas > 0 && elec > 0;
  const elecPart = split ? fuelRange(elec * 12 * HVAC_SHARE, band) : null;
  const gasPart = split ? fuelRange(gas * 12 * HVAC_SHARE, band) : null;
  const [annualLow, annualHigh] = split
    ? [elecPart[0] + gasPart[0], elecPart[1] + gasPart[1]]
    : fuelRange(hvacCost, band);
  return {
    annualLow,
    annualHigh,
    monthlyLow: Math.round(annualLow / 12),
    monthlyHigh: Math.round(annualHigh / 12),
    cap: hvacCost * MAX_BAND,
    band,
    elecBill: elecBill ?? null,
    gasBill: gasBill ?? null,
    elec: elecPart,
    gas: gasPart,
  };
}

// "$90–$150/yr", or "about $50/yr" when both ends round to the same amount.
export function rangeLabel([low, high], suffix = "/yr") {
  const usd = n => "$" + n.toLocaleString("en-US");
  return low === high ? `about ${usd(high)}${suffix}` : `${usd(low)}–${usd(high)}${suffix}`;
}

const RECS = {
  airflow: "Duct sealing (Aeroseal®): your answers fit a pattern we often see with leaky ducts. A few photos show whether sealing is a fit; leakage is measured before and after on sealing day.",
  comfort: "Get your price: tell us how many AC systems you have, send a few photos, and we'll confirm it on a quick call.",
  cleaning: "Duct cleaning, only if your photos show it's needed. Most homes just need sealing.",
  hvac: "Duct review: send a few photos and we'll tell you what your ducts need, with before/after numbers on sealing day.",
  none: "Your answers don't point to a big duct problem. If a room still bothers you, send a few photos and we'll tell you honestly.",
};

// answers: the option objects, so the cleaning line can follow the dust answer
// itself (only "Noticeable dust" or "Significant issue"), not the air score.
export function recommendations(dims, answers = []) {
  const recs = [];
  if (dims.airflow != null && dims.airflow < 60) recs.push(RECS.airflow);
  if (dims.comfort != null && dims.comfort < 60) recs.push(RECS.comfort);
  if (answers.some(o => o && o.dusty)) recs.push(RECS.cleaning);
  if (dims.hvac != null && dims.hvac < 50) recs.push(RECS.hvac);
  if (recs.length === 0) recs.push(RECS.none);
  return recs.slice(0, 3);
}

export function quizResult(answers) {
  const dims = scoreDims(answers);
  const overall = overallScore(dims);
  const home = homeFromAnswers(answers);
  return { dims, overall, home, estimate: estimateLoss(home, overall), recs: recommendations(dims, answers) };
}

// The intro card's sample (labelled "Sample only", no dollar figure) is a real
// run of the quiz, chosen so that the most common answers don't reproduce it:
// several rooms off, bills a bit high, no dust, ducts over 20 years old and
// sealed once long ago.
export const SAMPLE_ANSWER_INDEXES = [2, 2, 3, 2, 1, 0, 2, 1];
export const SAMPLE_RESULT = quizResult(answersFromIndexes(SAMPLE_ANSWER_INDEXES));
