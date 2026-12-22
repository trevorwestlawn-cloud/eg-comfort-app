// The visit: one plain object holding everything learned in the home, plus the
// rules that turn it into a plan. No React here, so visit.test.js can run it.
import { PRICE_FIRST, PRICE_EXTRA, sealingPrice, systemsLabel, estimateLoss } from "./salesModel";
import { calculateEfficiencyScore } from "./score";

export const SCORE_KEYS = ["comfort", "airflow", "bills", "runtime", "dust"];

export function newVisit() {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    role: null, // "setter" | "closer"
    step: 0,
    advisor: "",
    customerFirstName: "", customerLastName: "", customerEmail: "", customerPhone: "",
    address: "", city: "", state: "TX", zip: "", crmContactId: null, crmName: "",
    crmIds: {},          // records this visit made in the CRM, so a second save updates them
    webLead: "",         // what they told us on the website form
   
    squareFeet: "", yearBuilt: "", systemCount: null, exactSystems: "",
    electricBill: "", gasBill: "",
    answers: {},
    rooms: "", howLong: "", tried: "", goal: "", everyoneHere: null,
    findings: {}, photos: [], checked: {},
    cleaning: { on: null, price: "" }, insulation: { on: null, price: "" }, finalPrice: "",
    payment: null, // "full" | "monthly"
    concerns: {},
    outcome: null, // "sold" | "followup" | "notfit"
    agreementSigned: false, cancelNotice: false,
    sealDate: "", sealDateLater: false, followUpAt: "", followUpReason: "",
    priceToday: false,   // someone's missing, but they asked to see the price today
    wantsAnyway: false,  // we said sealing may not be needed and they still want it
    handedOff: "",       // sendKey() when the setter passed the visit to the advisor
    setBy: "",
    sending: null,       // null | "busy" | "unsure" (no answer, may have gone through)
    sent: null,          // { key, photos, problems, url }
  };
}

// ---------------------------------------------------------------------------
// Discovery questions
// ---------------------------------------------------------------------------
export const QUESTIONS = [
  { key: "comfort", ask: "Are there rooms that are never comfortable?", options: [["fine", "No, all good"], ["some", "One or two"], ["major", "Several"]] },
  { key: "airflow", ask: "How is the air coming out of the vents?", options: [["fine", "Strong everywhere"], ["weak", "Weak in some rooms"], ["veryWeak", "Very weak"]] },
  { key: "bills", ask: "How do your energy bills feel?", options: [["normal", "About right"], ["slightly", "A bit high"], ["much", "Much too high"]] },
  { key: "runtime", ask: "How often does the system run?", options: [["normal", "Normal"], ["long", "Long stretches"], ["neverOff", "Almost never stops"]] },
  { key: "dust", ask: "How quickly does dust come back?", options: [["none", "Not a problem"], ["some", "Within a week"], ["severe", "Within a day or two"]] },
  { key: "hvacAge", ask: "How old is the HVAC equipment?", options: [["under5", "Under 5 years"], ["5to10", "5 to 10"], ["10plus", "Over 10"], ["unsure", "Not sure"]] },
  { key: "sealedBefore", ask: "Have the ducts ever been sealed?", options: [["no", "No"], ["yes", "Yes"], ["unsure", "Not sure"]] },
];

export const HOW_LONG = ["Since we moved in", "A few years", "Just this season"];
export const GOALS = ["Comfortable rooms", "Lower bills", "Less dust", "Avoid replacing the system too soon"];

// ---------------------------------------------------------------------------
// Home walk: where to go, what to look for, what to say, what to photograph
// `effect` drives the plan: leak | dust | repair | insulation
// ---------------------------------------------------------------------------
export const STATIONS = [
  {
    id: "rooms", title: "Problem rooms", photo: "The vent in the room that bothers them most",
    why: "Start where they feel it. Ask them to show you the room.",
    say: "Show me the room that bothers you most. When is it at its worst?",
    look: "Feel the airflow at the vent and compare it with a comfortable room. Look for dust lines on the ceiling around the vent.",
    findings: [
      { id: "weakVent", label: "Weak airflow at the vent", effect: "note", means: "Less air is reaching this room than others. Leaks in the ducts are one common reason; duct size and layout are others." },
      { id: "dustLines", label: "Dust streaks around the vent", effect: "note", means: "Dust can collect here from room air or from a gap around the vent box. It doesn't prove the ducts leak." },
    ],
  },
  {
    id: "returnGrille", title: "Return and filter", photo: "The return grille where the filter goes",
    why: "The return is the easiest place for the family to see dust for themselves.",
    say: "This is where your system breathes in. Let's look at the filter together.",
    look: "Open the grille. Check the filter and the inside of the return box for dust and open gaps.",
    findings: [
      { id: "dirtyFilter", label: "Filter is loaded with dust", effect: "note", means: "A clogged filter restricts airflow by itself. Replace it now, whatever else you decide." },
      { id: "returnGaps", label: "Open gaps in the return box", effect: "leak", means: "Gaps here can pull dusty air from inside the wall or attic into the system." },
      { id: "dustyDucts", label: "Heavy dust inside the duct", effect: "dust", means: "The ducts may need cleaning before they are sealed." },
    ],
  },
  {
    id: "indoorUnit", title: "Indoor unit", photo: "The indoor AC unit and the ducts joined to it",
    why: "The air pressure is highest next to the unit, so leaks here matter most.",
    say: "This is where all the air you pay for starts its trip to your rooms.",
    look: "With the system running, look and feel around the joints where the ducts meet the unit. Don't open the equipment.",
    findings: [
      { id: "unitGaps", label: "Air escaping where ducts meet the unit", effect: "leak", means: "Air you paid to heat or cool is escaping before it starts its trip. Gaps in the unit's own cabinet or filter slot are not sealed by Aeroseal." },
      { id: "oldTape", label: "Old tape or sealant coming loose", effect: "leak", means: "Earlier sealing at these joints is wearing out." },
    ],
  },
  {
    id: "outdoorLabel", title: "Outdoor units", photo: "The label on each outdoor unit",
    why: "Count the units. The count sets the price.",
    say: "I'm counting your systems, because that's all the price depends on.",
    look: "Photograph each label. It shows the size and age. Confirm the number of systems below.",
    systems: true,
    findings: [],
  },
  {
    id: "atticDucts", title: "Attic ducts", photo: "A wide shot of the attic ducts",
    why: "Most ducts here run through the attic. Bring the photos down so the family can see.",
    say: "I'll take a look up there and bring you back pictures, so you see exactly what I see.",
    look: "Only go up if there is safe access, light and a walkway. Never send the homeowner up. If it isn't safe, skip it and say so.",
    skippable: true,
    findings: [
      { id: "crushed", label: "Crushed or badly kinked duct", effect: "repair", means: "Sealing can't fix a crushed duct. It needs a repair first." },
      { id: "disconnected", label: "Disconnected duct", effect: "repair", means: "Air is going into the attic instead of a room. It has to be reconnected before sealing." },
      { id: "atticGaps", label: "Visible gaps or loose joints", effect: "leak", means: "Air leaks out here on its way to your rooms. Aeroseal seals gaps up to about 5/8 inch." },
      { id: "thinInsulation", label: "Thin or patchy attic insulation", effect: "insulation", means: "Topping up insulation can help, after the ducts are sealed." },
    ],
  },
];

const FINDINGS = STATIONS.flatMap((s) => s.findings.map((f) => ({ ...f, station: s.id, stationTitle: s.title })));

export const foundIn = (visit) => FINDINGS.filter((f) => visit.findings[f.id]);
const has = (visit, effect) => foundIn(visit).some((f) => f.effect === effect);
export const stationDone = (visit, id) => Boolean(visit.checked[id]);

// ---------------------------------------------------------------------------
// What the family told us, in their terms
// ---------------------------------------------------------------------------
export function whatWeHeard(visit) {
  const a = visit.answers, out = [];
  const where = visit.rooms.trim();
  if (a.comfort === "some" || a.comfort === "major") out.push("Rooms that don't stay comfortable" + (where ? ": " + where : ""));
  if (a.airflow === "weak" || a.airflow === "veryWeak") out.push("Weak air from the vents");
  if (a.bills === "slightly" || a.bills === "much") out.push("Energy bills higher than you'd like");
  if (a.runtime === "long" || a.runtime === "neverOff") out.push("A system that runs a lot");
  if (a.dust === "some" || a.dust === "severe") out.push("Dust that keeps coming back");
  return out;
}

export function homeScore(visit) {
  const answered = SCORE_KEYS.filter((k) => visit.answers[k]).length;
  if (answered < 4) return null;
  // sealedBefore replaces the old "upgrades" question in the score engine
  const upgrades = visit.answers.sealedBefore === "no" ? "none" : visit.answers.sealedBefore === "yes" ? "recent" : "";
  return calculateEfficiencyScore({ ...visit.answers, upgrades, yearBuilt: visit.yearBuilt });
}

export function lossEstimate(visit) {
  const score = homeScore(visit);
  return score == null ? null : estimateLoss(visit.electricBill, visit.gasBill, score);
}

// ---------------------------------------------------------------------------
// The plan. fit: "strong" | "possible" | "weak" | "unknown"
// ---------------------------------------------------------------------------
export function buildPlan(visit) {
  const heard = whatWeHeard(visit).length;
  const leaks = foundIn(visit).filter((f) => f.effect === "leak").length;
  const repair = has(visit, "repair");
  const known = homeScore(visit) != null || foundIn(visit).length > 0;
  let fit = !known ? "unknown"
    : leaks >= 1 && heard >= 2 ? "strong"
    : leaks >= 1 || heard >= 2 ? "possible"
    : "weak";
  // Real damage always deserves a next step, even with no complaints.
  if (repair && fit === "weak") fit = "possible";
  if (visit.answers.sealedBefore === "yes" && fit === "strong") fit = "possible";

  const suggestCleaning = has(visit, "dust");
  const suggestInsulation = has(visit, "insulation");
  const cleaning = visit.cleaning.on == null ? suggestCleaning : visit.cleaning.on;
  const insulation = visit.insulation.on == null ? suggestInsulation : visit.insulation.on;

  const steps = [];
  if (repair) steps.push({ id: "repair", title: "Repair the damaged duct", detail: "Done by a licensed HVAC contractor: yours, or one we refer. Quoted by them. Sealing waits until this is finished." });
  if (cleaning) steps.push({ id: "cleaning", title: "Clean the ducts", detail: "Before sealing, so the system starts fresh.", price: money(visit.cleaning.price) });
  steps.push({ id: "sealing", title: "Aeroseal® duct sealing", detail: "Aeroseal-certified technicians test, seal from the inside and re-test. You get a written before/after report.", price: sealingTotal(visit) });
  if (insulation) steps.push({ id: "insulation", title: "Top up attic insulation", detail: "After the ducts are sealed.", price: money(visit.insulation.price) });

  return { fit, repair, cleaning, insulation, suggestCleaning, suggestInsulation, steps };
}

// 5 or more: list price for the exact count, unless a higher price was confirmed.
export const MAX_PRICE = 25000;
const money = (x) => Math.round(parseFloat(x) || 0);
const exactCount = (visit) => (visit.systemCount >= 5 ? parseInt(visit.exactSystems, 10) || 0 : visit.systemCount || 0);
export function sealingTotal(visit) {
  const n = exactCount(visit);
  return n ? money(visit.finalPrice && visit.systemCount >= 5 ? visit.finalPrice : sealingPrice(n)) : 0;
}
export function systemsText(visit) {
  const n = exactCount(visit);
  return n ? n + " system" + (n > 1 ? "s" : "") : visit.systemCount ? systemsLabel(visit.systemCount) : "";
}

export function planTotal(visit) {
  return buildPlan(visit).steps.reduce((sum, s) => sum + (s.price || 0), 0);
}

// Things that must be settled before a price can be agreed.
export function priceGaps(visit) {
  const plan = buildPlan(visit), gaps = [];
  if (!visit.systemCount) gaps.push("Confirm how many AC systems the home has");
  else if (visit.systemCount >= 5 && !(exactCount(visit) >= 5 && exactCount(visit) <= 20)) gaps.push("Enter the exact number of systems (5 to 20)");
  else if (sealingTotal(visit) < sealingPrice(exactCount(visit)) || sealingTotal(visit) > MAX_PRICE) gaps.push("Check the sealing price: it should be at least " + usd(sealingPrice(exactCount(visit))));
  if (plan.cleaning && !(money(visit.cleaning.price) > 0 && money(visit.cleaning.price) <= MAX_PRICE)) gaps.push("Enter the duct cleaning quote, or take cleaning out");
  if (plan.insulation && !(money(visit.insulation.price) > 0 && money(visit.insulation.price) <= MAX_PRICE)) gaps.push("Enter the insulation quote, or take insulation out");
  return gaps;
}

export function lineItems(visit) {
  const plan = buildPlan(visit), items = [];
  plan.steps.forEach((s) => {
    if (s.id === "sealing") {
      const n = exactCount(visit);
      if (sealingTotal(visit) !== sealingPrice(n)) {
        items.push({ label: "Aeroseal Duct Sealing (" + n + " systems)", unitPrice: sealingTotal(visit), qty: 1, note: "Before/after testing and written report included." });
      } else {
        items.push({ label: "Aeroseal Duct Sealing: first system", unitPrice: PRICE_FIRST, qty: 1, note: "Before/after testing and written report included." });
        if (n > 1) items.push({ label: "Aeroseal Duct Sealing: additional system", unitPrice: PRICE_EXTRA, qty: n - 1, note: "Same home." });
      }
    }
    if (s.id === "cleaning") items.push({ label: "Duct Cleaning", unitPrice: s.price, qty: 1, note: "Before sealing." });
    if (s.id === "insulation") items.push({ label: "Attic Insulation Upgrade", unitPrice: s.price, qty: 1, note: "After sealing." });
  });
  return items;
}

// ---------------------------------------------------------------------------
// What gets sent. The advisor quotes extras, so a setter sends sealing only.
// ---------------------------------------------------------------------------
const OFF = { on: false, price: "" };
export const forSending = (visit) => (visit.role === "setter" ? { ...visit, cleaning: OFF, insulation: OFF } : visit);
// Changes when anything that was agreed or sent changes.
export const termsKey = (visit) => JSON.stringify(lineItems(visit));
export const sendKey = (visit) => termsKey(forSending(visit)) + visitNotes(forSending(visit));

// Applies a change. Signed paperwork only covers the price it was signed for.
export function applyPatch(visit, patch) {
  const next = { ...visit, ...(typeof patch === "function" ? patch(visit) : patch) };
  if ((visit.agreementSigned || visit.cancelNotice) && termsKey(visit) !== termsKey(next)) return { ...next, agreementSigned: false, cancelNotice: false };
  return next;
}

export const isPast = (value) => Boolean(value) && new Date(value) < new Date();

// ---------------------------------------------------------------------------
// Steps and coaching. todo() lists what is still missing on each step.
// ---------------------------------------------------------------------------
const ALL_STEPS = {
  home: {
    label: "The home",
    todo: (v) => [
      !v.customerFirstName.trim() && !v.customerLastName.trim() && "Get the customer's name",
      !v.address.trim() && "Enter the address",
      !v.customerPhone.trim() && "Get the best phone number",
    ],
    coach: { goal: "Settle in, set the agenda and get permission to look around.", say: "Thanks for having me. I'll ask a few questions, walk the house with you and take some photos. Then I'll show you what I found and give you a price. If it isn't right for your home, I'll tell you.", ask: "Is everyone who'd be part of this decision here today?" },
  },
  discover: {
    label: "Listen",
    todo: (v) => [
      ...QUESTIONS.filter((q) => SCORE_KEYS.includes(q.key) && !v.answers[q.key]).map((q) => "Ask: " + q.ask),
      !v.goal && "Find out what matters most to them",
      v.everyoneHere == null && "Check that every decision-maker is here",
    ],
    coach: { goal: "Let them talk. Listen for what matters most to them.", say: "Tell me what it's like living here in the middle of August, and again in January.", ask: "If we could fix just one thing about how this house feels, what would it be?" },
  },
  walk: {
    label: "Look",
    todo: (v) => STATIONS.filter((s) => !stationDone(v, s.id)).map((s) => "Check: " + s.title),
    coach: { goal: "Walk it together. Photograph what you see, not what you expect to see.", say: "Come with me. I want you to see what I see.", ask: "Has anyone ever shown you this part of your system?" },
  },
  findings: {
    label: "What we found",
    todo: (v) => [!v.systemCount && "Confirm how many AC systems the home has"],
    coach: { goal: "Give their words back to them, then show their own photos. Then stop talking.", say: "Here's what you told me, and here's what we saw together.", ask: "Did I get that right? Which of these bothers you most?" },
  },
  how: {
    label: "How it works",
    todo: () => [],
    coach: { goal: "Two minutes, not twenty. Connect it to their problem room.", say: "Technicians seal the leaks from the inside, then test again so you can see what changed.", ask: "Does that make sense for what we saw today?" },
  },
  proof: {
    label: "Our own home",
    todo: () => [],
    coach: { goal: "Lead with the measured leakage. Say it's our own home, and don't promise savings.", say: "We sealed our own home before we offered this to anyone: 75% less duct leakage, measured.", ask: "Would you want to see that same report for your ducts?" },
  },
  solution: {
    label: "Your plan",
    todo: (v) => [...(buildPlan(v).fit === "unknown" ? ["Finish the questions and the walk first"] : []), ...priceGaps(v)],
    coach: { goal: "Say the price once, plainly, then wait for them to speak.", say: "This is everything it takes, in order. That's the price, and it's the price you pay.", ask: "How does that look to you?" },
  },
  decide: {
    label: "Decide",
    todo: (v) => [
      !v.outcome && "Ask for the decision",
      v.outcome === "sold" && !v.payment && "Choose how they want to pay",
      v.outcome === "sold" && !v.sealDate && !v.sealDateLater && !buildPlan(v).repair && "Pick a sealing date, or mark it to be confirmed",
      v.outcome === "sold" && !v.agreementSigned && "Get the written agreement signed",
      v.outcome === "sold" && !v.cancelNotice && "Give and explain the cancellation notice",
      v.outcome === "followup" && isPast(v.followUpAt) && "Pick a follow-up time in the future",
      v.outcome === "followup" && !v.followUpAt && "Set a day and time for the next conversation",
    ],
    coach: { goal: "Ask, then be quiet. If it's a no for now, leave with a day and time.", say: "You told me what matters most. Sealing addresses the duct leaks, and the before and after tests show what changed. I can't promise it fixes every room.", ask: "Shall we get your sealing day on the calendar?" },
  },
  handoff: {
    label: "Book the advisor",
    todo: (v) => v.outcome === "notfit" ? [] : [
      !v.followUpAt && "Book the advisor's visit",
      isPast(v.followUpAt) && "Pick a visit time in the future",
      v.everyoneHere === false && !v.followUpReason.trim() && "Note who else needs to be there",
    ],
    coach: { goal: "Your win is a booked time with everyone there. Don't try to close.", say: "I'll pass your photos and what you told me to our home energy advisor, so you won't have to start over.", ask: "When are you all home together this week?" },
  },
};

export const FLOWS = {
  setter: ["home", "discover", "walk", "findings", "handoff"],
  closer: ["home", "discover", "walk", "findings", "how", "proof", "solution", "decide"],
};

export const stepInfo = (id) => ALL_STEPS[id];
export const todoFor = (visit, id) => ALL_STEPS[id].todo(visit).filter(Boolean);

// ---------------------------------------------------------------------------
// Concerns: straight answers the advisor can use. Nothing here may promise a
// savings amount, invent a deadline, or answer what the owner hasn't settled.
// ---------------------------------------------------------------------------
export const CONCERNS = [
  { id: "think", title: "We need to think about it", listen: "Usually one question is still open. Find it.", say: "That's fair. What's the part you'd want to think through: the price, whether it'll work, or the timing?", next: "Answer that one thing. If they still want time, book the follow-up before you leave." },
  { id: "spouse", title: "I need to talk to my partner", listen: "Respect it. Don't push someone to decide alone.", say: "Of course. It's their home too. Could we find a time when you're both here, so they can see the photos and ask me directly?", next: "Set the day and time, and send them the summary today." },
  { id: "price", title: "It costs too much", listen: "Too much compared with what? Ask.", say: "I understand. Is it more than you expected, or more than you want to spend right now? The price covers the test before, the sealing, the test after and the written report.", next: "If it's cash flow, note the interest in monthly payments. Don't discount on the spot." },
  { id: "savings", title: "Will it pay for itself?", listen: "They want to know what they'll get for the money.", say: "I won't promise you a savings amount, because weather, rates and how you live all change your bill. What I can promise is a leakage test before and after, in writing.", next: "Bring it back to comfort and what they said they wanted fixed." },
  { id: "works", title: "How do I know it works?", listen: "This is a request for proof.", say: "You don't have to take my word for it. It's measured before and after, and you keep the report. Here's the one from our own home.", next: "Open 'Our own home' and show the leakage result." },
  { id: "newunit", title: "Don't we just need a new AC?", listen: "Somebody may have told them that.", say: "Maybe one day. We don't sell AC units, so I won't be quoting you one. A new unit still sends its air through the same ducts.", next: "If the equipment has a fault, tell them to call their HVAC company." },
  { id: "bids", title: "We want other quotes", listen: "Reasonable. Help them compare properly.", say: "Good idea. Ask each one whether they measure leakage before and after, and whether you get it in writing.", next: "Leave the summary and book a follow-up after the other visits." },
  { id: "safe", title: "Is the sealant safe?", listen: "Often about children, pets or allergies.", say: "It's water-based, and Aeroseal describes it as non-toxic and low-VOC. There can be a mild smell for a few hours. If anyone has sensitivities, let's talk to the technicians before we book.", next: "Record any sensitivities in the notes." },
];

// ---------------------------------------------------------------------------
// Dates and the written record
// ---------------------------------------------------------------------------
// In-home sales usually carry a three-business-day right to cancel. Sundays and
// federal holidays don't count. Both the holiday and its observed weekday are
// skipped, so the date can only be later than needed, never earlier.
function isFederalHoliday(d) {
  const m = d.getMonth() + 1, day = d.getDate(), w = d.getDay(), nth = Math.ceil(day / 7);
  const fixedOn = (x) => ["1/1", "6/19", "7/4", "11/11", "12/25"].includes(x.getMonth() + 1 + "/" + x.getDate());
  const shift = (n) => new Date(d.getFullYear(), d.getMonth(), day + n);
  if (fixedOn(d) || (w === 5 && fixedOn(shift(1))) || (w === 1 && fixedOn(shift(-1)))) return true;
  if (w === 1) return ["1/3", "2/3", "9/1", "10/2"].includes(m + "/" + nth) || (m === 5 && day > 24);
  return w === 4 && m === 11 && nth === 4;
}

export function earliestSealDate(from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let n = 0; n < 3;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && !isFederalHoliday(d)) n++; }
  d.setDate(d.getDate() + 1);
  const p = (x) => String(x).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

export const when = (value) => {
  const d = new Date(value.length === 10 ? value + "T12:00" : value);
  return isNaN(d) ? value : d.toLocaleString("en-US", value.length === 10 ? { dateStyle: "full" } : { dateStyle: "full", timeStyle: "short" });
};

const usd = (n) => "$" + Number(n).toLocaleString("en-US");
const OUTCOMES = { sold: "Going ahead", followup: "Follow-up booked", notfit: "Not a fit" };

// Internal notes for the CRM.
export function visitNotes(visit) {
  const plan = buildPlan(visit), loss = lossEstimate(visit), found = foundIn(visit);
  const concerns = CONCERNS.filter((c) => visit.concerns[c.id]).map((c) => c.title);
  return [
    (visit.role === "setter" ? "Setter visit" : "Home energy advisor visit") + (visit.advisor ? " by " + visit.advisor : ""),
    visit.setBy && "Set by " + visit.setBy,
    visit.outcome === "notfit" ? "Outcome: Not a fit" : visit.role === "setter" ? "Advisor visit: " + (visit.followUpAt ? when(visit.followUpAt) : "NOT BOOKED") : "Outcome: " + (OUTCOMES[visit.outcome] || "undecided"),
    "Systems: " + (systemsText(visit) || "not confirmed"),
    (visit.squareFeet || visit.yearBuilt) && "Home: " + [visit.squareFeet && visit.squareFeet + " sq ft", visit.yearBuilt && "built " + visit.yearBuilt].filter(Boolean).join(", "),
    (visit.electricBill || visit.gasBill) && "Average monthly bills: " + [visit.electricBill && "electric $" + visit.electricBill, visit.gasBill && "gas $" + visit.gasBill].filter(Boolean).join(", "),
    visit.role === "closer" && ["sold", "followup"].includes(visit.outcome) && !priceGaps(visit).length && "Plan total: " + usd(planTotal(visit)) + " (" + lineItems(visit).map((i) => i.label + (i.qty > 1 ? " x" + i.qty : "") + " " + usd(i.unitPrice * i.qty)).join("; ") + ")",
    "What they want most: " + (visit.goal || "not asked"),
    "Told us: " + (whatWeHeard(visit).join("; ") || "nothing noted") + (visit.howLong ? " (" + visit.howLong.toLowerCase() + ")" : ""),
    visit.tried.trim() && "Already tried: " + visit.tried.trim(),
    "Saw: " + (found.map((f) => f.label + " [" + f.stationTitle + "]").join("; ") || "nothing noted"),
    "Photos taken: " + visit.photos.length,
    loss && "Rough duct-loss estimate: " + usd(loss.low) + " - " + usd(loss.high) + "/yr (not a savings promise)",
    plan.repair && "BLOCKED: duct repair by a licensed HVAC contractor needed before sealing",
    visit.everyoneHere === false && "Not every decision-maker was present",
    plan.fit === "weak" && "We told the family sealing may not be needed" + (visit.wantsAnyway ? "; they still want it" : ""),
    visit.outcome === "sold" && visit.payment && "Payment: " + (visit.payment === "monthly" ? "wants monthly payment options; send lender terms" : "pay in full"),
    concerns.length > 0 && "Concerns raised: " + concerns.join("; "),
    visit.outcome === "sold" && "Written agreement signed: " + (visit.agreementSigned ? "yes" : "NO") + ". Cancellation notice given: " + (visit.cancelNotice ? "yes" : "NO"),
    visit.outcome === "sold" && "Preferred sealing date: " + (plan.repair ? "after the duct repair" : visit.sealDate ? when(visit.sealDate) : "to be confirmed"),
    visit.role !== "setter" && visit.outcome === "followup" && "Follow-up: " + (visit.followUpAt ? when(visit.followUpAt) : "NOT BOOKED"),
    visit.outcome !== "sold" && visit.followUpReason.trim() && "Note: " + visit.followUpReason.trim(),
  ].filter(Boolean).join("\n");
}

// Summary the family can keep. No internal notes. It follows the outcome: no plan
// or price for a family that said no, or for a home that doesn't need us.
export function familySummary(visit) {
  const plan = buildPlan(visit), found = foundIn(visit), heard = whatWeHeard(visit);
  const sold = visit.outcome === "sold", setter = visit.role === "setter";
  const showPlan = !setter && (sold || (visit.outcome !== "notfit" && ["strong", "possible"].includes(plan.fit)));
  const lines = ["EG Comfort: your home visit", ""];
  if (heard.length) lines.push("What you told us:", ...heard.map((h) => "- " + h), "");
  if (visit.goal) lines.push("What matters most to you: " + visit.goal.toLowerCase(), "");
  if (found.length) lines.push("What we saw:", ...found.map((f) => "- " + f.label + ": " + f.means), "");
  if (plan.fit === "weak" && sold) lines.push("We told you duct sealing may not be what your home needs right now, and you chose to go ahead.", "");
  else if (plan.fit === "weak") lines.push("From what we saw, duct sealing may not be what your home needs right now.", "");
  if (showPlan) {
    lines.push("Your plan:", ...plan.steps.map((s, i) => (i + 1) + ". " + s.title + (s.price ? ": " + usd(s.price) : s.id === "repair" ? ": quoted by the contractor" : ": quote to follow")));
    if (!priceGaps(visit).length) lines.push("Total with EG Comfort" + (plan.repair ? ", not including the repair" : "") + ": " + usd(planTotal(visit)));
    lines.push("");
  } else if (plan.repair) {
    lines.push("A damaged duct should be repaired by a licensed HVAC contractor.", "");
  } else if (setter && visit.outcome !== "notfit" && plan.fit !== "weak") {
    lines.push("Aeroseal duct sealing is " + usd(PRICE_FIRST) + " for the first AC system and " + usd(PRICE_EXTRA) + " for each additional system in the same home.", "");
  }
  if (sold) {
    lines.push("Next: " + (plan.repair ? "the duct repair, then we set your sealing day." : visit.sealDate ? "your preferred sealing day is " + when(visit.sealDate) + ". We'll confirm it with the technicians." : "we'll call to confirm your sealing day."));
    lines.push("You can cancel until midnight of the third business day after signing. See your cancellation notice.", "");
  } else if (visit.followUpAt && (setter ? visit.outcome !== "notfit" : visit.outcome === "followup")) {
    lines.push((setter ? "Your home energy advisor visits: " : "We'll talk again: ") + when(visit.followUpAt), "");
  }
  lines.push("Leakage is measured before and after sealing, with a written report. Results vary from home to home; we don't promise a savings amount.", "", "Questions? (469) 863-6262, admin@egcomfort.com");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Saving to the CRM
// ---------------------------------------------------------------------------
// The CRM matches people by phone or email, so it needs one of them.
export const contactGaps = (v) => [
  !v.customerFirstName.trim() && !v.customerLastName.trim() && "Get the customer's name",
  !v.crmContactId && !v.customerPhone.trim() && !v.customerEmail.trim() && "Get a phone number or email",
  v.customerPhone.trim() && !/^1?\d{10}$/.test(v.customerPhone.replace(/\D/g, "")) && "Check the phone number: it needs 10 digits",
].filter(Boolean);

export const uploaded = (visit) => visit.photos.filter((p) => p.url).length;
export const isSaved = (visit) => Boolean(visit.sent) && visit.sent.key === sendKey(visit) && visit.sent.photos === visit.photos.length;

export function crmPayload(full) {
  const visit = forSending(full), setter = visit.role === "setter";
  const outcome = visit.outcome === "notfit" ? "notfit" : setter ? "booked" : visit.outcome;
  const priced = outcome !== "notfit" && !priceGaps(visit).length;
  const { step, sent, sending, handedOff, crmIds, photos, ...rest } = full;
  return {
    contactId: visit.crmContactId, outcome, ids: crmIds,
    customer: {
      firstName: visit.customerFirstName, lastName: visit.customerLastName, email: visit.customerEmail, phone: visit.customerPhone,
      address: visit.address, city: visit.city, state: visit.state, zip: visit.zip,
    },
    notes: (visit.webLead ? visitNotes(visit) + "\nFrom the website: " + visit.webLead : visitNotes(visit)),
    lineItems: priced ? lineItems(visit) : [],
    makeEstimate: priced && !setter, // the advisor quotes; a setter doesn't
    at: visit.followUpAt && !isNaN(new Date(visit.followUpAt)) ? new Date(visit.followUpAt).toISOString() : null,
    sealDay: visit.sealDate ? when(visit.sealDate) : "", repair: buildPlan(visit).repair,
    photos: photos.filter((p) => p.url).map((p) => ({ url: p.url, title: (STATIONS.find((s) => s.id === p.station) || {}).title || "Photo" })),
    skipNote: Boolean(sent) && sent.noteSaved && sent.key === sendKey(full) && sent.photos === uploaded(full),
    appData: { ...rest, photos: photos.filter((p) => p.url).map(({ station, url }) => ({ station, url })) },
  };
}

// Fills in a family picked from the CRM. What the CRM has wins; blanks keep what was typed.
export function withFamily(visit, { family, lead }) {
  const keep = (a, b) => a || b;
  return {
    crmContactId: family.contactId, crmName: [family.firstName, family.lastName].filter(Boolean).join(" ") || "this contact", crmIds: {},
    customerFirstName: keep(family.firstName, visit.customerFirstName), customerLastName: keep(family.lastName, visit.customerLastName),
    customerPhone: keep(family.phone, visit.customerPhone), customerEmail: keep(family.email, visit.customerEmail),
    address: keep(family.address, visit.address), city: keep(family.city, visit.city), state: keep(family.state, visit.state), zip: keep(family.zip, visit.zip),
    systemCount: visit.systemCount || (lead && lead.systems >= 1 && lead.systems <= 5 ? lead.systems : null),
    webLead: lead ? [lead.priceShown && "saw a price of " + lead.priceShown, lead.systems && lead.systems + " AC system" + (lead.systems > 1 ? "s" : ""), lead.issue && lead.issue.toLowerCase(), lead.message && "\"" + lead.message + "\""].filter(Boolean).join("; ") : "",
  };
}

// The visit an advisor starts from a family in the CRM, with what a setter saved, if anything.
export function visitFromCrm(found, advisor) {
  const base = found.visit ? visitFromFile({ app: "eg-comfort-visit", visit: found.visit }, advisor) : { ...newVisit(), role: "closer", advisor };
  const photos = (found.visit && Array.isArray(found.visit.photos) ? found.visit.photos : [])
    .filter((p) => p && /^https:\/\//.test(p.url) && STATIONS.some((s) => s.id === p.station))
    .map((p, i) => ({ id: base.id + "-" + i, station: p.station, url: p.url }));
  return { ...base, ...withFamily(base, found), webLead: withFamily(base, found).webLead || base.webLead, crmIds: base.crmIds, photos };
}

// ---------------------------------------------------------------------------
// Hand-off file, for when there's no signal: the setter passes the whole visit,
// photos included, to the advisor's device. Only known fields of the right type
// are read back.
// ---------------------------------------------------------------------------
export function visitFromFile(data, advisor) {
  if (!data || data.app !== "eg-comfort-visit" || !data.visit) throw new Error("This isn't an EG Comfort visit file.");
  const blank = newVisit(), out = { ...blank };
  Object.keys(blank).forEach((k) => {
    const x = data.visit[k];
    if (x === undefined || x === null) return;
    if (blank[k] === null || (typeof blank[k] === typeof x && Array.isArray(blank[k]) === Array.isArray(x))) out[k] = x;
  });
  if (!(out.systemCount >= 1 && out.systemCount <= 5)) out.systemCount = null;
  return {
    ...out, id: blank.id, role: "closer", step: 0, advisor, photos: [],
    setBy: out.advisor,
    crmIds: typeof out.crmIds.estimateId === "string" ? { estimateId: out.crmIds.estimateId } : {},
    outcome: null, payment: null, sent: null, sending: null, handedOff: "",
    agreementSigned: false, cancelNotice: false, sealDate: "", sealDateLater: false,
    priceToday: false, wantsAnyway: false, followUpAt: "", followUpReason: "",
  };
}
