// POST /api/photos   { photoToken, photos: [{ kind, url }] }
//
// Called by the success screen after its photos are in Vercel Blob. Tells the
// team which photos arrived:
//   - GHL configured and the token carries a contact id: a note on the contact
//     listing each photo with its link, tag "photos-received", and the team
//     alert workflow (GHL_PHOTOS_WORKFLOW_ID, else GHL_NOTIFY_WORKFLOW_ID).
//   - Always: an email via Formspree with the same labeled links.
//
// Only URLs on a public Vercel Blob host under /leads/{ref}/ for the token's
// ref are accepted (the exact store when BLOB_READ_WRITE_TOKEN is set).
// Logs contain the ref and counts only: no names, ZIPs, URLs or tokens.

import { verifyPhotoToken } from "./_photoToken.js";
import { ghl, ghlConfigured, postFormspree } from "./lead.js";
import { validatePhotoList, photoLines, storeIdFromBlobToken, systemsFromToken } from "../src/lib/photos.js";

export const PHOTOS_TAG = "photos-received";

function systemsText(sys) {
  if (String(sys) === "5+") return "5+ systems";
  const n = systemsFromToken(sys);
  return n ? `${n} system${n > 1 ? "s" : ""}` : "systems not given";
}

// Nevada leads (token mkt "NV") get "[NV] " in front, like the lead email.
export function photosSubject(p, count) {
  const parts = ["Photos received", p.fn || "(no name)", p.zip || "(no ZIP)", systemsText(p.sys)];
  return `${p.mkt === "NV" ? "[NV] " : ""}${parts.join(" – ")} (${count} photo${count === 1 ? "" : "s"})`;
}

async function sendToGhl(p, photos, env) {
  const cid = p.cid;
  const workflow = env.GHL_PHOTOS_WORKFLOW_ID || env.GHL_NOTIFY_WORKFLOW_ID;
  const steps = {
    note: ghl(`/notes?locationId=${encodeURIComponent(env.GHL_LOCATION_ID)}`, {
      body: [`Photos received from the website (${photos.length})`, ...photoLines(photos)].join("\n"),
      relations: [{ objectKey: "contact", recordId: cid }],
    }, env),
    tags: ghl(`/contacts/${encodeURIComponent(cid)}/tags`, { tags: [PHOTOS_TAG] }, env),
    notify: workflow
      ? ghl(`/contacts/${encodeURIComponent(cid)}/workflow/${encodeURIComponent(workflow)}`, {}, env)
      : Promise.reject(new Error("no notify workflow set")),
  };
  const names = Object.keys(steps);
  const results = await Promise.allSettled(Object.values(steps));
  return results
    .map((r, i) => (r.status === "rejected" ? `${names[i]}: ${r.reason.message}` : null))
    .filter(Boolean);
}

export async function handlePhotos(body, env = process.env) {
  const b = body && typeof body === "object" ? body : {};
  const p = verifyPhotoToken(b.photoToken, env);
  if (!p) return { status: 403, json: { ok: false, error: "forbidden" } };
  const v = validatePhotoList(b.photos, p.ref, storeIdFromBlobToken(env.BLOB_READ_WRITE_TOKEN));
  if (!v.ok) {
    console.warn(`photos: ref=${p.ref} rejected (${v.error})`);
    return { status: 400, json: { ok: false, error: v.error } };
  }
  const photos = v.photos;

  let problems = [];
  let ghlOk = false;
  const crm = ghlConfigured(env);
  if (!crm) problems = [];
  else if (!p.cid) problems = ["no GHL contact id for this lead"];
  else {
    problems = await sendToGhl(p, photos, env);
    ghlOk = !problems.some((x) => x.startsWith("note:"));
  }
  console.log(`photos: ref=${p.ref} count=${photos.length} ghl=${ghlOk ? "ok" : "no"} problems=${problems.length}`);

  try {
    await postFormspree({
      _subject: photosSubject(p, photos.length),
      firstName: p.fn || "",
      zip: p.zip || "",
      acSystems: p.sys || "",
      market: p.mkt === "NV" ? "Nevada" : "Texas",
      photoCount: String(photos.length),
      photos: photoLines(photos).join("\n"),
      reference: p.ref,
      ghlStatus: !crm ? "not connected (email only)" : problems.length ? problems.join(" | ") : "ok",
    }, env);
  } catch (e) {
    console.error(`photos: ref=${p.ref} email failed: ${e.message}`);
    // The photos are stored either way; only fail when nobody was told.
    if (!ghlOk) return { status: 502, json: { ok: false, error: "unavailable" } };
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
  const { status, json } = await handlePhotos(body, process.env);
  return res.status(status).json(json);
}
