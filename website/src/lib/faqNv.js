// Nevada (Las Vegas Valley) FAQ. /las-vegas/faq (public/las-vegas/faq.html)
// shows every question, the /las-vegas page the FAQ_NV_HOME subset.
// tests/nevada.test.mjs checks every question and answer here appears word for
// word on the static page, and that no question repeats a Texas FAQPage
// question. Warranty wording is the site's standard wording (see FAQS in
// EGComfortWebsite.jsx). No license, insurance or bonding claims: not confirmed
// for Nevada.
import { PRICE_FIRST, PRICE_EXTRA } from "./leadForm.js";

const usd = (n) => "$" + n.toLocaleString("en-US");

export const WARRANTY_ANSWER = "Yes. Aeroseal's 10-year limited warranty on the seal in residential duct systems is passed on to you. It covers the seal itself. It doesn't cover later damage to the ducts or ductwork that's changed or replaced after sealing. Ask us for a copy of the warranty terms before you book; you also get them with your report.";

export const FAQS_NV = [
  { id: "first-step", q: "How do I get started in the Las Vegas Valley?", a: "Get your price: tell us your ZIP and how many AC systems you have. Then send 4 photos (the indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label and the attic ducts (only if you can safely reach them)) and we'll go over them on a quick 15-minute call. Nobody comes to your home until you know the price." },
  { id: "area", q: "Do you serve my area?", a: "We serve homes in Las Vegas, Henderson, North Las Vegas, Summerlin, Spring Valley, Enterprise, Paradise, Boulder City and across the Las Vegas Valley. Not sure about your street? Enter your ZIP when you get your price and we'll confirm it on the call. Homes only; we don't do commercial buildings." },
  { id: "cost", q: "How much does Aeroseal duct sealing cost in Las Vegas?", a: `${usd(PRICE_FIRST)} for the first AC system, ${usd(PRICE_EXTRA)} for each additional system in the same home. So 1 system is $3,000, 2 are $3,400 and 3 are $3,800, with the before and after leakage tests and the written report included. Your price is confirmed on a quick call after we see your photos. It only changes if your photos show your ducts need a repair or cleaning first (quoted separately, before any work), or your home has 5 or more systems. The price we confirm on the call is the price you pay.` },
  { id: "who", q: "Who does the sealing in Las Vegas homes?", a: "Aeroseal-certified technicians. EG Comfort manages your project from your first photo to your final report, and you work with us, and pay us, start to finish." },
  { id: "warranty", q: "Does the 10-year seal warranty apply in Nevada?", a: WARRANTY_ANSWER },
  { id: "hot-room", q: "Will sealing help a hot room in my Las Vegas home?", a: "Sometimes, and we'll tell you which before you pay anything. If that room's ducts leak or come apart in the attic, sealing gets more of the cooled air to the room, and the before and after test shows the change. If the cause is attic insulation, sun on west-facing windows or a duct too small for the room, sealing alone won't fix it, and we'll say so on the call. Tell us which room it is when you send your photos." },
  { id: "dust", q: "Does this help with dust?", a: "It can, but we don't promise it. Leaky return ducts can pull in air from the attic or wall cavities, and that air can carry dust into every room. Sealing those leaks means less of that air gets pulled in. Sealing doesn't filter the air or remove dust that's already in the house, and dust has other sources, like open doors and windows. Your photos and the leakage test show whether your ducts leak." },
  { id: "results", q: "Do you have results from Las Vegas homes yet?", a: "Not yet. Our proof is our own home in McKinney, Texas, where Aeroseal's certified report measured whole-home duct leakage falling from 296.2 to 75.4 CFM at 25 Pa (74.6% less). Every Las Vegas home gets the same before and after test and a written report, so you see your own number, not ours. The full report is on our results page.", link: ["results page", "/results"] },
  { id: "sales-pitch", q: "Are you going to try to sell me a new AC?", a: "No. We don't sell, install or service HVAC equipment, so we have no reason to push a new system. We focus on ducts: we get them sealed with Aeroseal, and we add cleaning or attic insulation only when your home needs it." },
  { id: "how", q: "How does the sealant find the leaks?", a: "Aeroseal-certified technicians cover your vents, protect the furnace, coil and blower, then pressurize the duct system and inject a sealant mist. It sticks only where air escapes, building up until the leaks close, including leaks no one can see or reach. They re-test, and you get a written before-and-after report." },
  { id: "safe", q: "How long does sealing take, and is the sealant safe?", a: "Most homes are done in one day. The sealant is water-based and cures in place inside the ducts." },
  { id: "crushed", q: "What if my attic ducts are crushed or disconnected?", a: "Aeroseal seals holes and gaps up to about 5/8 inch; it can't reconnect a duct. If your photos show damage, an HVAC contractor needs to repair it before sealing, and we'll tell you that on the call." },
  { id: "new-unit", q: "Should I replace my AC before sealing the ducts?", a: "Not necessarily, and either way it's not something we sell. A new unit still pushes air through the same ducts. Your photos, and the leakage test on sealing day, show whether yours leak." },
];

// The /las-vegas page's FAQ: 6 questions, then a link to /las-vegas/faq.
export const FAQ_NV_HOME = ["Do you serve my area?", "How much does Aeroseal duct sealing cost in Las Vegas?", "Will sealing help a hot room in my Las Vegas home?", "Does this help with dust?", "Who does the sealing in Las Vegas homes?", "Does the 10-year seal warranty apply in Nevada?"];
