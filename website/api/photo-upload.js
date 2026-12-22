// POST /api/photo-upload
//
// Vercel Blob client-upload route. The browser's upload() (from
// '@vercel/blob/client') asks this route for a short-lived client token for
// one file, then sends the file straight to Vercel Blob, so photos never pass
// through this function and its body-size limit doesn't apply.
//
// The browser sends the photo token from /api/lead as `clientPayload`. A file
// is only allowed when that token is genuine and unexpired and the pathname is
// leads/{ref}/{kind}-{n}.{ext} for the token's ref.
//
// Environment: BLOB_READ_WRITE_TOKEN (set by the Vercel Blob integration);
// PHOTO_TOKEN_SECRET optional (see api/_photoToken.js).
//
// Logs contain the ref only: no names, ZIPs, URLs or tokens.

import { handleUpload } from "@vercel/blob/client";
import { verifyPhotoToken } from "./_photoToken.js";
import { isAllowedPathname, ALLOWED_TYPES, MAX_BYTES } from "../src/lib/photos.js";

export class UploadRejected extends Error {}

// The onBeforeGenerateToken rules, testable without Vercel Blob.
export function photoUploadOptions(pathname, clientPayload, env = process.env, nowMs = Date.now()) {
  const p = verifyPhotoToken(clientPayload, env, nowMs);
  if (!p) throw new UploadRejected("invalid or expired photo token");
  if (!isAllowedPathname(pathname, p.ref)) throw new UploadRejected("pathname not allowed");
  return {
    allowedContentTypes: ALLOWED_TYPES,
    maximumSizeInBytes: MAX_BYTES,
    addRandomSuffix: true,
    // Upload tokens never outlive the photo token (and last at most 1 hour).
    validUntil: Math.min(p.exp * 1000, nowMs + 60 * 60 * 1000),
    tokenPayload: JSON.stringify({ ref: p.ref }),
  };
}

export async function handlePhotoUpload(body, request, env = process.env) {
  if (!body || typeof body !== "object" || typeof body.type !== "string") {
    return { status: 400, json: { ok: false, error: "invalid" } };
  }
  try {
    const json = await handleUpload({
      body,
      request,
      token: env.BLOB_READ_WRITE_TOKEN || undefined,
      onBeforeGenerateToken: async (pathname, clientPayload) => photoUploadOptions(pathname, clientPayload, env),
      onUploadCompleted: async ({ tokenPayload }) => {
        let ref = "unknown";
        try { ref = JSON.parse(tokenPayload || "{}").ref || ref; } catch { /* ignore */ }
        console.log(`photo-upload: stored file for ref=${ref}`);
      },
    });
    return { status: 200, json };
  } catch (e) {
    if (e instanceof UploadRejected) {
      console.warn(`photo-upload: rejected (${e.message})`);
      return { status: 403, json: { ok: false, error: "forbidden" } };
    }
    console.error(`photo-upload: failed (${String(e && e.message).slice(0, 120)})`);
    return { status: 500, json: { ok: false, error: "unavailable" } };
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
  const { status, json } = await handlePhotoUpload(body, req, process.env);
  return res.status(status).json(json);
}
