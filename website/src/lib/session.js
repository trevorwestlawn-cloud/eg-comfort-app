// Keeps the photo step alive across a reload: after a lead succeeds we save the
// photo token and a short summary in sessionStorage (this tab only), and the
// homepage restores the photo-upload screen from it. Cleared once photos are
// sent, or when the token has expired. Pure functions so tests can run them.
//
// Stored: first name, AC systems, price, ZIP, market (TX/NV), reference and
// the photo token. Never the phone number, email address or full name. A lead
// from one market's page is only restored on that market's page.

import { tokenUsable, decodeTokenPayload } from "./photos.js";
import { AC_SYSTEM_CHOICES, quotedPrice } from "./leadForm.js";

export const LEAD_SESSION_KEY = "eg_lead_v1";

const ZIP5 = /^\d{5}$/;

// Summary to save after a successful lead, or null when there is nothing
// worth restoring (no usable photo token).
export function leadSession({ token, name, acSystems, zip, market } = {}, nowMs = Date.now()) {
  if (!tokenUsable(token, nowMs)) return null;
  const p = decodeTokenPayload(token);
  const firstName = String(name || "").trim().split(/\s+/)[0].slice(0, 40);
  const zip5 = String(zip || "").trim().slice(0, 5);
  return {
    token,
    firstName,
    acSystems: AC_SYSTEM_CHOICES.includes(acSystems) ? acSystems : "",
    price: quotedPrice(acSystems),
    zip: ZIP5.test(zip5) ? zip5 : "",
    market: market === "NV" ? "NV" : "TX",
    ref: p.ref,
  };
}

export const serializeLeadSession = (s) => (s ? JSON.stringify(s) : "");

// Parses what was saved; null if missing, malformed, tampered or expired.
// Saved before markets existed (no market): Texas.
export function restoreLeadSession(raw, nowMs = Date.now()) {
  if (typeof raw !== "string" || !raw) return null;
  let s;
  try { s = JSON.parse(raw); } catch { return null; }
  if (!s || typeof s !== "object" || typeof s.token !== "string") return null;
  const again = leadSession({ token: s.token, name: s.firstName, acSystems: s.acSystems, zip: s.zip, market: s.market }, nowMs);
  if (!again || again.ref !== s.ref) return null;
  return again;
}

// Browser wrappers. sessionStorage can throw (private mode, disabled storage);
// losing the restore is fine, breaking the page is not.
function store() {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
}
export function saveLeadSession(summary) {
  const s = store();
  try { if (s && summary) s.setItem(LEAD_SESSION_KEY, serializeLeadSession(summary)); } catch { /* ignore */ }
}
// The saved lead for this page's market (null for the other market's, which
// stays saved for its own page).
export function loadLeadSession(market = "TX", nowMs = Date.now()) {
  const s = store();
  let raw = null;
  try { raw = s ? s.getItem(LEAD_SESSION_KEY) : null; } catch { return null; }
  const out = restoreLeadSession(raw, nowMs);
  if (raw && !out) clearLeadSession();
  return sessionForMarket(out, market);
}
export const sessionForMarket = (s, market = "TX") => (s && s.market === (market === "NV" ? "NV" : "TX") ? s : null);
export function clearLeadSession() {
  const s = store();
  try { if (s) s.removeItem(LEAD_SESSION_KEY); } catch { /* ignore */ }
}

// AbortSignal that fires after ms, for browsers without AbortSignal.timeout.
export function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  if (typeof AbortController === "undefined") return undefined;
  const c = new AbortController();
  setTimeout(() => c.abort(new Error("timeout")), ms);
  return c.signal;
}
