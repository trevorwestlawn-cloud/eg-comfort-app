// Photo upload: the checklist text and the pure rules shared by the success
// screen (EGComfortWebsite.jsx), api/photo-upload.js and api/photos.js.
// Plain JS with no React or Node-only imports so it runs in the browser, in
// Vercel functions and under node:test (tests/photos.test.mjs).

// The 4 photos we ask for, plus an optional extra. `name` is the short name
// used everywhere the photos are listed (homepage, FAQ, service pages,
// llms.txt, the mailto and the team email). Keep those in step with this list.
export const PHOTO_KINDS = [
  {
    kind: "indoor",
    name: "Indoor unit (furnace or air handler)",
    how: "Step back so the whole unit and the ducts connected to the top or sides are in the shot. It's usually in the attic, a closet or the garage.",
  },
  {
    kind: "filter",
    name: "Return grille where the filter goes",
    how: "The large vent where you change the filter. Open the cover if it's easy.",
  },
  {
    kind: "outdoor",
    name: "Outdoor unit label",
    how: "The metal sticker on the side of the outdoor AC unit, close enough that we can read the model and serial numbers.",
  },
  {
    kind: "attic",
    name: "Attic ducts (only if you can safely reach them)",
    how: "From the attic opening, one wide shot showing the ducts. Don't walk across the attic.",
  },
  {
    kind: "other",
    name: "Anything else (optional)",
    how: "A problem room's vent, damaged duct, or anything you want us to see.",
    optional: true,
  },
];
export const PHOTO_KIND_KEYS = PHOTO_KINDS.map((k) => k.kind);
export const REQUESTED_KINDS = PHOTO_KINDS.filter((k) => !k.optional);
export const kindName = (kind) => (PHOTO_KINDS.find((k) => k.kind === kind) || {}).name || "Photo";

export const MAX_PHOTOS = 12;
export const MAX_BYTES = 15 * 1024 * 1024;
export const MAX_EDGE = 2000;
export const JPEG_QUALITY = 0.82;
export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const EXT_FOR_TYPE = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
export const extForType = (type) => EXT_FOR_TYPE[String(type || "").toLowerCase()] || null;

export const REF_RE = /^[a-z0-9]{10}$/;
// leads/{ref}/{kind}-{1..12}.{ext}: exactly one segment after the ref.
const PATH_RE = /^leads\/([a-z0-9]{10})\/(indoor|filter|outdoor|attic|other)-([1-9]|1[0-2])\.(jpg|png|webp|heic|heif)$/;

export function photoPathname(ref, kind, n, ext = "jpg") {
  return `leads/${ref}/${kind}-${n}.${ext}`;
}

// True when `pathname` is one the client may upload for this ref.
export function isAllowedPathname(pathname, ref) {
  if (typeof pathname !== "string" || !REF_RE.test(String(ref))) return false;
  const m = PATH_RE.exec(pathname);
  return Boolean(m && m[1] === ref);
}

// "2" -> 2, "5+" -> 5, anything else -> 0.
export function systemsFromToken(sys) {
  const s = String(sys || "");
  if (s === "5+") return 5;
  return /^[1-4]$/.test(s) ? Number(s) : 0;
}

export function systemsNote(sys) {
  const n = systemsFromToken(sys);
  if (n < 2) return "";
  const count = String(sys) === "5+" ? "5 or more" : String(n);
  return `You have ${count} systems: add photos of the indoor unit and outdoor label for each one.`;
}

function base64UrlToString(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// Reads the (not secret) payload half of a photo token. Does NOT check the
// signature: only the server can, in api/_photoToken.js. null when malformed.
export function decodeTokenPayload(token) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || token.split(".").length !== 2) return null;
  try {
    const p = JSON.parse(base64UrlToString(body));
    if (!p || typeof p !== "object" || !REF_RE.test(String(p.ref)) || !Number.isFinite(p.exp)) return null;
    return p;
  } catch {
    return null;
  }
}

// Usable on the client: decodable and not expired (exp is in seconds).
export function tokenUsable(token, nowMs = Date.now()) {
  const p = decodeTokenPayload(token);
  return Boolean(p && p.exp * 1000 > nowMs);
}

// Blob store id from a BLOB_READ_WRITE_TOKEN (vercel_blob_rw_<storeId>_<secret>).
export function storeIdFromBlobToken(token) {
  const parts = String(token || "").split("_");
  return parts.length >= 5 && parts[0] === "vercel" && parts[2] === "rw" ? parts[3].toLowerCase() : "";
}

// A URL Vercel Blob returned for this ref: https, a public Blob host (the
// exact store when storeId is known), path /leads/{ref}/{one file}.
export function isAllowedPhotoUrl(url, ref, storeId = "") {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return false;
  const host = u.hostname.toLowerCase();
  if (!/^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/.test(host)) return false;
  if (storeId && host !== `${storeId}.public.blob.vercel-storage.com`) return false;
  if (!REF_RE.test(String(ref))) return false;
  const prefix = `/leads/${ref}/`;
  if (!u.pathname.startsWith(prefix)) return false;
  const rest = u.pathname.slice(prefix.length);
  // One file name, no further segments, no dot-segments or encoded slashes.
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(rest) && !rest.includes("..");
}

// Checks the photo list posted to /api/photos.
// Returns { ok: true, photos: [{kind, url}] } or { ok: false, error }.
export function validatePhotoList(photos, ref, storeId = "") {
  if (!Array.isArray(photos) || photos.length === 0) return { ok: false, error: "no_photos" };
  if (photos.length > MAX_PHOTOS) return { ok: false, error: "too_many" };
  const out = [];
  const seen = new Set();
  for (const p of photos) {
    if (!p || typeof p !== "object") return { ok: false, error: "bad_photo" };
    if (!PHOTO_KIND_KEYS.includes(p.kind)) return { ok: false, error: "bad_kind" };
    if (typeof p.url !== "string" || p.url.length > 500 || !isAllowedPhotoUrl(p.url, ref, storeId)) return { ok: false, error: "bad_url" };
    if (seen.has(p.url)) continue;
    seen.add(p.url);
    out.push({ kind: p.kind, url: p.url });
  }
  return { ok: true, photos: out };
}

// "Indoor unit (furnace or air handler) 1: https://..." lines, in checklist order.
export function photoLines(photos) {
  const lines = [];
  for (const k of PHOTO_KINDS) {
    const mine = photos.filter((p) => p.kind === k.kind);
    mine.forEach((p, i) => lines.push(`${k.name}${mine.length > 1 ? ` ${i + 1}` : ""}: ${p.url}`));
  }
  return lines;
}

// Fit (w, h) inside MAX_EDGE on the longest side, keeping the aspect ratio.
export function scaledSize(w, h, maxEdge = MAX_EDGE) {
  const long = Math.max(w, h);
  if (!(long > maxEdge)) return { width: w, height: h };
  const f = maxEdge / long;
  return { width: Math.max(1, Math.round(w * f)), height: Math.max(1, Math.round(h * f)) };
}
