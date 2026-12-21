// POST /api/lead
//
// Receives the egcomfort.com lead form and hands the lead to GoHighLevel
// (GHL). GHL workflows then notify the team and follow up with the lead
// by SMS/email. See docs/ghl-inbound-lead-system-plan.md.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   GHL_TOKEN          Private Integration Token (scopes: contacts.write,
//                      contacts.readonly). Mark as Sensitive.
//   GHL_LOCATION_ID    Sub-account (location) id.
//   GHL_API_VERSION    Optional. Value of the required `Version` header.
//   VITE_FORMSPREE_ENDPOINT
//                      Existing Formspree endpoint, used as a fallback so a
//                      lead is still emailed if GHL is unset or failing.
//
// The token is never logged or returned. Logs contain outcome + GHL
// contact id only.

const GHL_BASE = "https://services.leadconnectorhq.com";
const DEFAULT_VERSION = "2021-07-28";
const TIMEOUT_MS = 8000;

export const LEAD_TAG = "website-lead";
export const SMS_CONSENT_TAG = "sms-consent";

// Keep in sync with the checkbox label in LeadForm (EGComfortWebsite.jsx).
export const SMS_CONSENT_TEXT =
  "I agree to receive text messages from Energy Guys Comfort about my inquiry and appointment scheduling at the number provided. Consent is not a condition of purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.";

const ISSUE_LABELS = {
  hotCold: "Hot and cold rooms",
  highBills: "High energy bills",
  dust: "Excessive dust",
  runtime: "System runs constantly",
  notSure: "Not sure yet",
};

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
    issue: ISSUE_LABELS[b.issue] || "",
    message: str(b.message, 2000),
    smsConsent: b.smsConsent === true,
    honeypot: str(b.company, 200),
  };
  const errors = [];
  if (!lead.name) errors.push("name");
  if (!lead.phone) errors.push("phone");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) errors.push("email");
  if (lead.zip && !/^\d{5}(-\d{4})?$/.test(lead.zip)) errors.push("zip");
  return { lead, errors };
}

function splitName(full) {
  const parts = full.split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

function noteBody(lead, submittedAt) {
  return [
    "Website lead (egcomfort.com form)",
    `Submitted: ${submittedAt}`,
    `Main issue: ${lead.issue || "(not given)"}`,
    `ZIP: ${lead.zip || "(not given)"}`,
    `Message: ${lead.message || "(none)"}`,
    "",
    lead.smsConsent
      ? `SMS consent: YES, checkbox checked at ${submittedAt}. Text shown: "${SMS_CONSENT_TEXT}"`
      : "SMS consent: NO (do not text this lead from automations)",
  ].join("\n");
}

async function ghl(path, body, env) {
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
    throw new Error(`GHL ${path} ${res.status}: ${Array.isArray(msg) ? msg.join("; ") : msg}`);
  }
  return json || {};
}

export async function sendToGhl(lead, env, submittedAt) {
  const { firstName, lastName } = splitName(lead.name);
  const tags = [LEAD_TAG];
  if (lead.smsConsent) tags.push(SMS_CONSENT_TAG);

  const upsert = await ghl("/contacts/upsert", {
    locationId: env.GHL_LOCATION_ID,
    firstName,
    lastName,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    postalCode: lead.zip || undefined,
    source: "Website form",
    tags,
  }, env);

  const contactId = upsert.contact && upsert.contact.id;
  if (!contactId) throw new Error("GHL upsert returned no contact id");

  // Best-effort: the contact (and the workflow trigger) matter more than the note.
  try {
    await ghl(`/contacts/${contactId}/notes`, { body: noteBody(lead, submittedAt) }, env);
  } catch (e) {
    console.warn(`lead: note failed for contact ${contactId}: ${e.message}`);
  }
  return { contactId, isNew: upsert.new === true };
}

export async function sendToFormspree(lead, env, submittedAt) {
  const endpoint = env.VITE_FORMSPREE_ENDPOINT;
  if (!endpoint || endpoint.includes("YOUR_FORM_ID")) throw new Error("Formspree not configured");
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      name: lead.name, phone: lead.phone, email: lead.email, zip: lead.zip,
      issue: lead.issue, message: lead.message,
      smsConsent: lead.smsConsent ? "yes" : "no",
      _subject: "New website lead (GHL fallback)",
      submittedAt,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Formspree ${res.status}`);
}

export async function handleLead(body, env = process.env) {
  const { lead, errors } = parseLead(body);
  if (lead.honeypot) return { status: 200, json: { ok: true } }; // bot: pretend success
  if (errors.length) return { status: 400, json: { ok: false, error: "invalid", fields: errors } };

  const submittedAt = new Date().toISOString();
  const ghlConfigured = Boolean(env.GHL_TOKEN && env.GHL_LOCATION_ID);

  if (ghlConfigured) {
    try {
      const { contactId, isNew } = await sendToGhl(lead, env, submittedAt);
      console.log(`lead: ghl ok contact=${contactId} new=${isNew}`);
      return { status: 200, json: { ok: true } };
    } catch (e) {
      console.error(`lead: ghl failed, falling back: ${e.message}`);
    }
  }

  try {
    await sendToFormspree(lead, env, submittedAt);
    console.log(`lead: formspree ok (ghl ${ghlConfigured ? "failed" : "not configured"})`);
    return { status: 200, json: { ok: true } };
  } catch (e) {
    console.error(`lead: all destinations failed: ${e.message}`);
    return { status: 502, json: { ok: false, error: "unavailable" } };
  }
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
  const { status, json } = await handleLead(body);
  return res.status(status).json(json);
}
