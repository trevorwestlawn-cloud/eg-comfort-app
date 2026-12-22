// POST /api/lead
//
// Receives the egcomfort.com lead form and hands the lead to GoHighLevel
// (GHL). GHL workflows then notify the team and follow up with the lead by
// SMS/email. See docs/ghl-inbound-lead-system-plan.md.
//
// Flow for each real submission:
//   1. POST /contacts/upsert           create/update contact (NO tags: upsert
//                                       tags would replace the contact's tags)
//   2. POST /contacts/{id}/tags        merge-add website-lead (+ consent tags,
//                                       + market-tx or market-nv)
//   3. POST /contacts/{id}/workflow/{GHL_NOTIFY_WORKFLOW_ID}
//                                       team alert on EVERY submission
//   4. POST /notes?locationId=…        form details + consent record
//   5. Email copy via Formspree        always while LEAD_EMAIL_COPY=always
//                                       (default), otherwise only when any
//                                       GHL step fails
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   GHL_TOKEN                Sub-account Private Integration Token. Scopes:
//                            contacts.write, notes.write. Mark as Sensitive.
//   GHL_LOCATION_ID          Sub-account (location) id.
//   GHL_NOTIFY_WORKFLOW_ID   Workflow id of "Website Lead – Team Alert".
//   GHL_API_VERSION          Optional, default "2021-07-28".
//   LEAD_EMAIL_COPY          "always" (default) or "fallback".
//   FORMSPREE_ENDPOINT       Formspree endpoint (VITE_FORMSPREE_ENDPOINT is
//                            also accepted).
//
//   PHOTO_TOKEN_SECRET       Optional key for the signed photo-upload token
//                            (falls back to BLOB_READ_WRITE_TOKEN). With
//                            neither, no token is returned and the success
//                            screen offers only the "Email my photos" link.
//
// The token is never logged or returned. Logs contain outcomes + GHL
// contact id only.

import { signPhotoToken } from "./_photoToken.js";
import { zipMarket } from "../src/lib/market.js";

const GHL_BASE = "https://services.leadconnectorhq.com";
const DEFAULT_VERSION = "2021-07-28";
const TIMEOUT_MS = 6000;
const MIN_FILL_MS = 2500; // humans don't complete the form faster than this

export const LEAD_TAG = "website-lead";
// HVAC contractors from /hvac-partners get their own tag so they never enter
// the homeowner follow-up workflow (which triggers on website-lead).
export const PARTNER_TAG = "hvac-partner-lead";
export const SMS_SERVICE_TAG = "sms-consent-service";
export const SMS_MARKETING_TAG = "sms-consent-marketing";
// Which market the lead came from: the Nevada pages (/las-vegas) send
// market "NV"; everything else (and older clients that send none) is "TX".
// Never rejected for it: an unknown market is treated as Texas and noted, and
// a Texas lead with a Nevada ZIP (889–891) is accepted, noted and tagged
// market-check so someone looks before it's routed.
export const MARKETS = { TX: "Texas", NV: "Nevada" };
export const MARKET_TAGS = { TX: "market-tx", NV: "market-nv" };
export const MARKET_CHECK_TAG = "market-check";

// Keep in sync with the checkbox labels in LeadForm (EGComfortWebsite.jsx).
// Bump CONSENT_VERSION whenever the wording changes.
export const CONSENT_VERSION = "2026-12-22b";
export const SMS_SERVICE_TEXT =
  "I agree to receive text messages from EG Comfort (Energy Guys Comfort, LLC) at the phone number provided about my request, including my price, photo requests, scheduling, appointment reminders, and service updates. Messages may be sent using automated technology, including an AI assistant. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase.";
export const SMS_MARKETING_TEXT =
  "I agree to receive marketing text messages from EG Comfort (Energy Guys Comfort, LLC) about special offers, discounts, and seasonal promotions at the phone number provided. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase.";

const ISSUE_LABELS = {
  hotCold: "Hot and cold rooms",
  oneRoom: "One room is too hot or too cold",
  highBills: "High energy bills",
  dust: "Excessive dust",
  runtime: "System runs constantly",
  notSure: "Not sure yet",
  hvacPartner: "HVAC partner inquiry",
};

// Aeroseal pricing (keep in sync with PRICE_FIRST / PRICE_EXTRA in
// EGComfortWebsite.jsx): first AC system, plus each additional system.
export const PRICE_FIRST = 3250;
export const PRICE_EXTRA = 500;
const AC_SYSTEM_CHOICES = ["1", "2", "3", "4", "5+"];

// Quoted sealing price for the form's AC-system answer, e.g. "2" -> "$3,750",
// "5+" -> "$5,250+". Empty when not given.
export function quotedPrice(acSystems) {
  if (!AC_SYSTEM_CHOICES.includes(acSystems)) return "";
  const n = acSystems === "5+" ? 5 : Number(acSystems);
  const total = PRICE_FIRST + PRICE_EXTRA * (n - 1);
  return "$" + total.toLocaleString("en-US") + (acSystems === "5+" ? "+" : "");
}

// What the lead email and CRM note record as the price shown: the quoted
// price, except 5+ systems, which are quoted on the call ("Quoted (from $5,250)").
export function priceShown(acSystems) {
  const p = quotedPrice(acSystems);
  return acSystems === "5+" ? `Quoted (from ${p.replace(/\+$/, "")})` : p;
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}

export function parseLead(body) {
  const b = body && typeof body === "object" ? body : {};
  const lead = {
    name: str(b.name, 100),
    phone: normalizePhone(b.phone),
    email: str(b.email, 200).toLowerCase(),
    zip: str(b.zip, 10),
    acSystems: AC_SYSTEM_CHOICES.includes(b.acSystems) ? b.acSystems : "",
    issue: ISSUE_LABELS[b.issue] || "",
    message: str(b.message, 2000),
    smsService: b.smsService === true,
    smsMarketing: b.smsMarketing === true,
    honeypot: str(b.eg_hp, 200),
    fillMs: Number.isFinite(b.fillMs) ? b.fillMs : null,
    pageUrl: str(b.pageUrl, 300),
    referrer: str(b.referrer, 300),
    market: b.market === undefined || b.market === null || b.market === "" ? "TX" : (typeof b.market === "string" ? b.market.trim().toUpperCase() : ""),
    marketNotes: [],
    marketCheck: false,
  };
  const errors = [];
  if (!MARKETS[lead.market]) {
    lead.marketNotes.push(`Market value ${JSON.stringify(String(b.market).slice(0, 20))} not recognized; treated as Texas`);
    lead.market = "TX";
  }
  if (lead.market === "TX" && zipMarket(lead.zip) === "NV") {
    lead.marketNotes.push("ZIP looks like Nevada");
    lead.marketCheck = true;
  }
  if (!lead.name) errors.push("name");
  if (!lead.phone) errors.push("phone");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) errors.push("email");
  if (lead.zip && !/^\d{5}(-\d{4})?$/.test(lead.zip)) errors.push("zip");
  return { lead, errors };
}

export function spamReason(lead) {
  if (lead.honeypot) return "hidden field filled";
  if (lead.fillMs !== null && lead.fillMs < MIN_FILL_MS) return `submitted ${lead.fillMs}ms after load`;
  return null;
}

function splitName(full) {
  const parts = full.split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

export function consentRecord(lead, meta) {
  const lines = [
    `Consent record (form version ${CONSENT_VERSION}) at ${meta.submittedAt}`,
    `IP: ${meta.ip || "unknown"} | User agent: ${meta.userAgent || "unknown"}`,
    `Page: ${lead.pageUrl || "https://egcomfort.com/"}`,
    `Came from: ${lead.referrer || "(direct or unknown)"}`,
    `Service texts: ${lead.smsService ? "YES (box checked)" : "NO"}`,
    `Marketing texts: ${lead.smsMarketing ? "YES (box checked)" : "NO"}`,
  ];
  if (lead.smsService) lines.push(`Service text shown: "${SMS_SERVICE_TEXT}"`);
  if (lead.smsMarketing) lines.push(`Marketing text shown: "${SMS_MARKETING_TEXT}"`);
  return lines.join("\n");
}

function noteBody(lead, meta) {
  return [
    "Website lead (egcomfort.com form)",
    `Market: ${MARKETS[lead.market]}`,
    ...lead.marketNotes.map((n) => `Market check: ${n}`),
    `AC systems: ${lead.acSystems || "(not given)"}`,
    `Price shown: ${priceShown(lead.acSystems) || "(none)"}`,
    `Main issue: ${lead.issue || "(not given)"}`,
    `ZIP: ${lead.zip || "(not given)"}`,
    `Message: ${lead.message || "(none)"}`,
    "",
    consentRecord(lead, meta),
  ].join("\n");
}

export async function ghl(path, body, env) {
  const res = await fetch(GHL_BASE + path, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GHL_TOKEN}`,
      Version: env.GHL_API_VERSION || DEFAULT_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const msg = (json && (json.message || json.error)) || text.slice(0, 200);
    throw new Error(`GHL ${path.split("?")[0]} ${res.status}: ${Array.isArray(msg) ? msg.join("; ") : msg}`);
  }
  return json || {};
}

// Returns { contactId, problems[] }. Throws only if the contact itself could
// not be created/updated.
export async function sendToGhl(lead, env, meta) {
  const { firstName, lastName } = splitName(lead.name);
  const upsert = await ghl("/contacts/upsert", {
    locationId: env.GHL_LOCATION_ID,
    firstName,
    lastName,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    postalCode: lead.zip || undefined,
    source: "Website form",
  }, env);
  const contactId = upsert.contact && upsert.contact.id;
  if (!contactId) throw new Error("GHL upsert returned no contact id");

  const tags = [lead.issue === ISSUE_LABELS.hvacPartner ? PARTNER_TAG : LEAD_TAG];
  if (lead.smsService) tags.push(SMS_SERVICE_TAG);
  if (lead.smsMarketing) tags.push(SMS_MARKETING_TAG);
  tags.push(MARKET_TAGS[lead.market]);
  if (lead.marketCheck) tags.push(MARKET_CHECK_TAG);

  const steps = {
    tags: ghl(`/contacts/${contactId}/tags`, { tags }, env),
    note: ghl(`/notes?locationId=${encodeURIComponent(env.GHL_LOCATION_ID)}`, {
      body: noteBody(lead, meta),
      relations: [{ objectKey: "contact", recordId: contactId }],
    }, env),
    notify: env.GHL_NOTIFY_WORKFLOW_ID
      ? ghl(`/contacts/${contactId}/workflow/${encodeURIComponent(env.GHL_NOTIFY_WORKFLOW_ID)}`, {}, env)
      : Promise.reject(new Error("GHL_NOTIFY_WORKFLOW_ID not set")),
  };
  const names = Object.keys(steps);
  const results = await Promise.allSettled(Object.values(steps));
  const problems = results
    .map((r, i) => (r.status === "rejected" ? `${names[i]}: ${r.reason.message}` : null))
    .filter(Boolean);
  return { contactId, isNew: upsert.new === true, problems };
}

export const ghlConfigured = (env) => Boolean(env.GHL_TOKEN && env.GHL_LOCATION_ID);

// Posts one email to the team via Formspree. `fields` becomes the email body.
export async function postFormspree(fields, env) {
  const endpoint = env.FORMSPREE_ENDPOINT || env.VITE_FORMSPREE_ENDPOINT;
  if (!endpoint || endpoint.includes("YOUR_FORM_ID")) throw new Error("Formspree not configured");
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(fields),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Formspree ${res.status}`);
}

// Nevada leads get "[NV] " in front of every email subject.
export const subjectFor = (lead, subject) => (lead.market === "NV" ? `[NV] ${subject}` : subject);

export async function sendEmail(lead, env, meta, { subject, problems = [], crm = true }) {
  return postFormspree({
    _subject: subjectFor(lead, subject),
    market: MARKETS[lead.market],
    ...(lead.marketNotes.length ? { marketCheck: lead.marketNotes.join("; ") } : {}),
    name: lead.name, phone: lead.phone, email: lead.email, zip: lead.zip,
    acSystems: lead.acSystems, priceShown: priceShown(lead.acSystems),
    issue: lead.issue, message: lead.message, cameFrom: lead.referrer,
    smsServiceConsent: lead.smsService ? "yes" : "no",
    smsMarketingConsent: lead.smsMarketing ? "yes" : "no",
    consentRecord: consentRecord(lead, meta),
    ghlStatus: !crm ? "not connected (email only)" : problems.length ? problems.join(" | ") : "ok",
  }, env);
}

export async function handleLead(body, env = process.env, reqMeta = {}) {
  const { lead, errors } = parseLead(body);
  if (errors.length && !lead.honeypot) {
    return { status: 400, json: { ok: false, error: "invalid", fields: errors } };
  }
  const meta = { submittedAt: new Date().toISOString(), ip: reqMeta.ip, userAgent: reqMeta.userAgent };

  // Suspected bots: never enter GHL (no texts/emails to whoever they typed),
  // but email a flagged copy so a real person tripping a check isn't lost.
  const spam = spamReason(lead);
  if (spam) {
    console.warn(`lead: suspected spam (${spam})`);
    if (!errors.length) {
      await sendEmail(lead, env, meta, { subject: `[Suspected spam: ${spam}] Website lead` })
        .catch((e) => console.error(`lead: spam copy failed: ${e.message}`));
    }
    return { status: 200, json: { ok: true } };
  }

  const useGhl = ghlConfigured(env);
  // No CRM connected: email is the delivery, not a fallback, so no "needs attention".
  let problems = [];
  let contactCreated = false;
  let contactId = null;

  if (useGhl) {
    try {
      const r = await sendToGhl(lead, env, meta);
      contactCreated = true;
      contactId = r.contactId;
      problems = r.problems;
      console.log(`lead: ghl contact=${r.contactId} new=${r.isNew} problems=${problems.length}`);
      problems.forEach((p) => console.error(`lead: ghl step failed: ${p}`));
    } catch (e) {
      problems = [`contact: ${e.message}`];
      console.error(`lead: ghl failed: ${e.message}`);
    }
  }

  const alwaysEmail = (env.LEAD_EMAIL_COPY || "always") !== "fallback";
  if (alwaysEmail || problems.length || !useGhl) {
    const kind = lead.issue === ISSUE_LABELS.hvacPartner ? "New HVAC partner inquiry" : "New website lead";
    const subject = problems.length ? `${kind} (GHL needs attention)` : kind;
    try {
      await sendEmail(lead, env, meta, { subject, problems, crm: useGhl });
    } catch (e) {
      console.error(`lead: email copy failed: ${e.message}`);
      if (!contactCreated) return { status: 502, json: { ok: false, error: "unavailable" } };
    }
  }
  // Homeowners get a signed token for on-site photo upload (partners don't
  // send photos). No secret configured -> no token -> mailto fallback.
  if (lead.issue !== ISSUE_LABELS.hvacPartner) {
    const photoToken = signPhotoToken({
      cid: contactId,
      fn: splitName(lead.name).firstName,
      zip: lead.zip.slice(0, 5),
      sys: lead.acSystems,
      mkt: lead.market,
    }, env);
    if (photoToken) return { status: 200, json: { ok: true, photoToken } };
  }
  return { status: 200, json: { ok: true } };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const fwd = req.headers["x-forwarded-for"];
  const { status, json } = await handleLead(body, process.env, {
    ip: (Array.isArray(fwd) ? fwd[0] : fwd || "").split(",")[0].trim() || req.headers["x-real-ip"],
    userAgent: str(req.headers["user-agent"], 300),
  });
  return res.status(status).json(json);
}
