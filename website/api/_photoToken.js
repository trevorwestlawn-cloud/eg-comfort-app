// Signed photo token (not a route: Vercel skips files in api/ whose names
// start with an underscore).
//
// /api/lead returns one after a homeowner lead is accepted. The success
// screen sends it with every photo upload (/api/photo-upload) and with the
// final photo list (/api/photos), so only someone who just submitted the form
// can upload, and only into leads/{ref}/.
//
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
// Payload: { ref, cid, fn, zip, sys, mkt, exp } - no email or phone. mkt is
// the lead's market ("TX" or "NV"), so the photo email can be marked [NV]. The payload is
// readable by the browser (it shows the ref); only the signature is secret.
//
// Key: PHOTO_TOKEN_SECRET, else BLOB_READ_WRITE_TOKEN. Neither set -> no token,
// and the success screen falls back to the "Email my photos" link.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TOKEN_TTL_S = 72 * 60 * 60;
const DOMAIN = "eg-photo-token.v1.";
const REF_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function photoTokenSecret(env = process.env) {
  return env.PHOTO_TOKEN_SECRET || env.BLOB_READ_WRITE_TOKEN || "";
}

export function newRef() {
  const bytes = randomBytes(10);
  let s = "";
  for (const b of bytes) s += REF_ALPHABET[b % REF_ALPHABET.length];
  return s;
}

const sign = (body, secret) => createHmac("sha256", secret).update(DOMAIN + body).digest("base64url");

// Returns the token, or null when no secret is configured.
export function signPhotoToken({ ref = newRef(), cid = null, fn = "", zip = "", sys = "", mkt = "TX" } = {}, env = process.env, nowMs = Date.now()) {
  const secret = photoTokenSecret(env);
  if (!secret) return null;
  const payload = {
    ref,
    cid: cid || null,
    fn: String(fn || "").slice(0, 40),
    zip: String(zip || "").slice(0, 5),
    sys: String(sys || ""),
    mkt: mkt === "NV" ? "NV" : "TX",
    exp: Math.floor(nowMs / 1000) + TOKEN_TTL_S,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

// Returns the payload when the token is genuine and unexpired, else null.
export function verifyPhotoToken(token, env = process.env, nowMs = Date.now()) {
  const secret = photoTokenSecret(env);
  if (!secret || typeof token !== "string" || token.length > 1000) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, sig] = parts;
  const want = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || typeof p !== "object" || !/^[a-z0-9]{10}$/.test(String(p.ref))) return null;
  if (!Number.isFinite(p.exp) || p.exp * 1000 <= nowMs) return null;
  return p;
}
