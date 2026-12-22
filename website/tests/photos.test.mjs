// Run: npm test   (no network: fetch is mocked, Vercel Blob is never called)
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { signPhotoToken, verifyPhotoToken, newRef, TOKEN_TTL_S } from "../api/_photoToken.js";
import { photoUploadOptions, handlePhotoUpload } from "../api/photo-upload.js";
import { handlePhotos, photosSubject, PHOTOS_TAG } from "../api/photos.js";
import { handleLead } from "../api/lead.js";
import {
  PHOTO_KINDS, REQUESTED_KINDS, MAX_PHOTOS, ALLOWED_TYPES, MAX_BYTES, decodeTokenPayload, tokenUsable,
  photoPathname, isAllowedPathname, isAllowedPhotoUrl, validatePhotoList, systemsNote, storeIdFromBlobToken,
  scaledSize, photoLines,
} from "../src/lib/photos.js";
import { PHOTO_LIST, photoMailto } from "../src/lib/leadForm.js";

const SECRET_ENV = { PHOTO_TOKEN_SECRET: "test-photo-secret" };
const FS = "https://formspree.io/f/abc";
const REF = "abc123xyz0";
const HOST = "https://store1.public.blob.vercel-storage.com";
const url = (name, ref = REF, host = HOST) => `${host}/leads/${ref}/${name}`;
const tok = (over = {}, env = SECRET_ENV, now = Date.now()) =>
  signPhotoToken({ ref: REF, cid: "c1", fn: "Jane", zip: "75070", sys: "2", ...over }, env, now);

let calls, responder, realFetch;
beforeEach(() => {
  calls = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (u, opts) => {
    const call = { url: String(u), opts, body: opts && opts.body ? JSON.parse(opts.body) : null };
    calls.push(call);
    const { status = 200, json = {} } = (responder && responder(call)) || {};
    return new Response(JSON.stringify(json), { status });
  };
  responder = (c) => (c.url.endsWith("/contacts/upsert") ? { json: { new: true, contact: { id: "c1" } } } : { json: {} });
});
afterEach(() => { globalThis.fetch = realFetch; });

// ── token ────────────────────────────────────────────────────────────────────
test("token: sign/verify round trip; payload has no email or phone", () => {
  const t = tok();
  const p = verifyPhotoToken(t, SECRET_ENV);
  assert.equal(p.ref, REF);
  assert.equal(p.cid, "c1");
  assert.equal(p.fn, "Jane");
  assert.equal(p.zip, "75070");
  assert.equal(p.sys, "2");
  assert.equal(p.mkt, "TX", "market defaults to Texas");
  assert.deepEqual(Object.keys(p).sort(), ["cid", "exp", "fn", "mkt", "ref", "sys", "zip"]);
  assert.ok(Math.abs(p.exp - (Math.floor(Date.now() / 1000) + TOKEN_TTL_S)) <= 2);
  // The browser can read the payload (not secret) but not forge it.
  assert.deepEqual(decodeTokenPayload(t), p);
  assert.ok(tokenUsable(t));
});

test("token: tampered payload or signature, wrong secret, garbage are rejected", () => {
  const t = tok();
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ ...decodeTokenPayload(t), ref: "zzzzzzzzzz" })).toString("base64url");
  assert.equal(verifyPhotoToken(`${forged}.${sig}`, SECRET_ENV), null);
  const flipped = sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A");
  assert.equal(verifyPhotoToken(`${body}.${flipped}`, SECRET_ENV), null);
  assert.equal(verifyPhotoToken(t, { PHOTO_TOKEN_SECRET: "other" }), null);
  for (const g of [undefined, null, "", "abc", "a.b.c", `${body}.`, 42]) assert.equal(verifyPhotoToken(g, SECRET_ENV), null);
  assert.equal(decodeTokenPayload("not.a-token"), null);
});

test("token: expires after 72 hours", () => {
  const now = Date.now();
  const t = tok({}, SECRET_ENV, now);
  assert.ok(verifyPhotoToken(t, SECRET_ENV, now + (TOKEN_TTL_S - 60) * 1000));
  assert.equal(verifyPhotoToken(t, SECRET_ENV, now + (TOKEN_TTL_S + 1) * 1000), null);
  assert.equal(tokenUsable(t, now + (TOKEN_TTL_S + 1) * 1000), false);
});

test("token: no secret -> no token and nothing verifies; BLOB_READ_WRITE_TOKEN works as the key", () => {
  assert.equal(signPhotoToken({ ref: REF }, {}), null);
  assert.equal(verifyPhotoToken(tok(), {}), null);
  const blobEnv = { BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_store1_secretpart" };
  assert.ok(verifyPhotoToken(tok({}, blobEnv), blobEnv));
  assert.match(newRef(), /^[a-z0-9]{10}$/);
  assert.notEqual(newRef(), newRef());
});

// ── pathnames and URLs ──────────────────────────────────────────────────────
test("pathname builder and validation", () => {
  assert.equal(photoPathname(REF, "indoor", 1), `leads/${REF}/indoor-1.jpg`);
  for (const k of PHOTO_KINDS) assert.ok(isAllowedPathname(photoPathname(REF, k.kind, 3), REF), k.kind);
  assert.ok(isAllowedPathname(`leads/${REF}/outdoor-12.heic`, REF));
  const bad = [
    `leads/zzzzzzzzzz/indoor-1.jpg`,        // wrong ref
    `leads/${REF}/../other/indoor-1.jpg`,   // traversal
    `leads/${REF}/x/indoor-1.jpg`,          // extra segment
    `leads/${REF}/indoor-1.jpg/x`,
    `leads/${REF}/garage-1.jpg`,            // unknown kind
    `leads/${REF}/indoor-13.jpg`,           // n out of range
    `leads/${REF}/indoor-0.jpg`,
    `leads/${REF}/indoor-1.exe`,
    `/leads/${REF}/indoor-1.jpg`,
    `uploads/${REF}/indoor-1.jpg`,
    "", null,
  ];
  for (const p of bad) assert.equal(isAllowedPathname(p, REF), false, String(p));
  assert.equal(isAllowedPathname(`leads/${REF}/indoor-1.jpg`, "short"), false);
});

test("photo URL validation: host, scheme, ref, segments", () => {
  assert.ok(isAllowedPhotoUrl(url("indoor-1-Ab12Cd34.jpg"), REF));
  assert.ok(isAllowedPhotoUrl(url("indoor-1-Ab12Cd34.jpg"), REF, "store1"));
  const bad = [
    url("indoor-1.jpg", "zzzzzzzzzz"),                                  // wrong ref
    url("indoor-1.jpg").replace("https:", "http:"),                     // http
    url("indoor-1.jpg", REF, "https://evil.example.com"),               // wrong host
    url("indoor-1.jpg", REF, "https://store1.public.blob.vercel-storage.com.evil.com"),
    url("indoor-1.jpg", REF, "https://store1.private.blob.vercel-storage.com"),
    url("x/indoor-1.jpg"),                                              // extra segment
    url("..%2Findoor-1.jpg"),                                           // encoded slash
    url("indoor-1.jpg") + "?x=1",
    url("indoor-1.jpg") + "#x",
    `https://user:pw@store1.public.blob.vercel-storage.com/leads/${REF}/indoor-1.jpg`,
    `${HOST}/leads/${REF}/`,
    "not a url",
  ];
  for (const u of bad) assert.equal(isAllowedPhotoUrl(u, REF), false, u);
  // "/../" is resolved by URL parsing before the check, so it can't escape the ref.
  assert.equal(isAllowedPhotoUrl(`${HOST}/leads/${REF}/../zzzzzzzzzz/indoor-1.jpg`, REF), false);
  assert.equal(isAllowedPhotoUrl(url("indoor-1.jpg", REF, "https://other.public.blob.vercel-storage.com"), REF, "store1"), false);
  assert.equal(storeIdFromBlobToken("vercel_blob_rw_StoRe1_secret"), "store1");
  assert.equal(storeIdFromBlobToken(""), "");
});

test("photo list validation: kinds, count, dedupe", () => {
  const ok = validatePhotoList([{ kind: "indoor", url: url("indoor-1-a.jpg") }, { kind: "indoor", url: url("indoor-1-a.jpg") }], REF);
  assert.deepEqual(ok, { ok: true, photos: [{ kind: "indoor", url: url("indoor-1-a.jpg") }] });
  assert.equal(validatePhotoList([], REF).error, "no_photos");
  assert.equal(validatePhotoList("x", REF).error, "no_photos");
  assert.equal(validatePhotoList([{ kind: "garage", url: url("a.jpg") }], REF).error, "bad_kind");
  assert.equal(validatePhotoList([{ kind: "indoor", url: "https://evil.example.com/a.jpg" }], REF).error, "bad_url");
  assert.equal(validatePhotoList([null], REF).error, "bad_photo");
  const many = Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => ({ kind: "other", url: url(`other-${i}.jpg`) }));
  assert.equal(validatePhotoList(many, REF).error, "too_many");
  assert.equal(validatePhotoList(many.slice(0, MAX_PHOTOS), REF).ok, true);
});

test("checklist text: 4 requested photos + optional extra, shared with the mailto", () => {
  assert.deepEqual(REQUESTED_KINDS.map((k) => k.name), [
    "Indoor unit (furnace or air handler)",
    "Return grille where the filter goes",
    "Outdoor unit label",
    "Attic ducts (only if you can safely reach them)",
  ]);
  assert.equal(PHOTO_KINDS.at(-1).name, "Anything else (optional)");
  assert.deepEqual(PHOTO_LIST, REQUESTED_KINDS.map((k) => k.name));
  const body = new URL(photoMailto({ name: "Al", zip: "75070", acSystems: "1" })).searchParams.get("body");
  for (const k of REQUESTED_KINDS) assert.ok(body.includes(k.name), k.name);
  assert.equal(systemsNote("1"), "");
  assert.equal(systemsNote(""), "");
  assert.equal(systemsNote("2"), "You have 2 systems: add photos of the indoor unit and outdoor label for each one.");
  assert.match(systemsNote("5+"), /^You have 5 or more systems/);
  assert.deepEqual(scaledSize(4000, 3000), { width: 2000, height: 1500 });
  assert.deepEqual(scaledSize(1500, 4500), { width: 667, height: 2000 });
  assert.deepEqual(scaledSize(800, 600), { width: 800, height: 600 });
});

// ── /api/photo-upload ────────────────────────────────────────────────────────
test("photo-upload: token + pathname rules for the client upload token", () => {
  const now = Date.now();
  const o = photoUploadOptions(`leads/${REF}/indoor-1.jpg`, tok({}, SECRET_ENV, now), SECRET_ENV, now);
  assert.deepEqual(o.allowedContentTypes, ALLOWED_TYPES);
  assert.deepEqual(ALLOWED_TYPES, ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
  assert.equal(o.maximumSizeInBytes, 15 * 1024 * 1024);
  assert.equal(o.maximumSizeInBytes, MAX_BYTES);
  assert.equal(o.addRandomSuffix, true);
  assert.equal(JSON.parse(o.tokenPayload).ref, REF);
  assert.ok(o.validUntil <= now + 3600 * 1000 && o.validUntil > now);
  assert.throws(() => photoUploadOptions(`leads/${REF}/indoor-1.jpg`, "bad.token", SECRET_ENV), /invalid or expired/);
  assert.throws(() => photoUploadOptions(`leads/${REF}/indoor-1.jpg`, null, SECRET_ENV), /invalid or expired/);
  assert.throws(() => photoUploadOptions("leads/zzzzzzzzzz/indoor-1.jpg", tok(), SECRET_ENV), /pathname/);
  assert.throws(() => photoUploadOptions(`leads/${REF}/a/indoor-1.jpg`, tok(), SECRET_ENV), /pathname/);
  const old = tok({}, SECRET_ENV, now - (TOKEN_TTL_S + 5) * 1000);
  assert.throws(() => photoUploadOptions(`leads/${REF}/indoor-1.jpg`, old, SECRET_ENV, now), /invalid or expired/);
});

test("photo-upload handler: issues a client token locally, 403 on a bad token, 400 on junk", async () => {
  const env = { ...SECRET_ENV, BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_store1_secretsecretsecret" };
  const req = { url: "/api/photo-upload", headers: {} };
  const ev = (pathname, clientPayload) => ({ type: "blob.generate-client-token", payload: { pathname, clientPayload, multipart: false } });
  const good = await handlePhotoUpload(ev(`leads/${REF}/filter-1.jpg`, tok({}, env)), req, env);
  assert.equal(good.status, 200);
  assert.equal(good.json.type, "blob.generate-client-token");
  assert.match(good.json.clientToken, /^vercel_blob_client_store1_/);
  const bad = await handlePhotoUpload(ev(`leads/${REF}/filter-1.jpg`, "nope"), req, env);
  assert.equal(bad.status, 403);
  const wrongRef = await handlePhotoUpload(ev("leads/zzzzzzzzzz/filter-1.jpg", tok({}, env)), req, env);
  assert.equal(wrongRef.status, 403);
  assert.equal((await handlePhotoUpload(null, req, env)).status, 400);
  assert.equal(calls.length, 0, "no network calls");
});

// ── /api/photos ──────────────────────────────────────────────────────────────
const GHL_ENV = { ...SECRET_ENV, GHL_TOKEN: "t", GHL_LOCATION_ID: "loc1", GHL_NOTIFY_WORKFLOW_ID: "wf1", FORMSPREE_ENDPOINT: FS };
const PHOTOS = [
  { kind: "outdoor", url: url("outdoor-1-x1.jpg") },
  { kind: "indoor", url: url("indoor-1-x2.jpg") },
  { kind: "indoor", url: url("indoor-2-x3.jpg") },
];

test("photos: GHL configured -> note with labeled links, photos-received tag, workflow, plus email", async () => {
  const r = await handlePhotos({ photoToken: tok({}, GHL_ENV), photos: PHOTOS }, GHL_ENV);
  assert.deepEqual(r, { status: 200, json: { ok: true } });
  const note = calls.find((c) => c.url.includes("/notes?locationId=loc1"));
  assert.deepEqual(note.body.relations, [{ objectKey: "contact", recordId: "c1" }]);
  assert.match(note.body.body, /Indoor unit \(furnace or air handler\) 1: https:\/\/store1\.public\.blob\.vercel-storage\.com\/leads\/abc123xyz0\/indoor-1-x2\.jpg/);
  assert.match(note.body.body, /Outdoor unit label: https:/);
  // Checklist order: indoor before outdoor.
  assert.ok(note.body.body.indexOf("Indoor unit") < note.body.body.indexOf("Outdoor unit label"));
  const tags = calls.find((c) => c.url.endsWith("/contacts/c1/tags"));
  assert.deepEqual(tags.body.tags, [PHOTOS_TAG]);
  assert.ok(calls.find((c) => c.url.endsWith("/contacts/c1/workflow/wf1")));
  const email = calls.find((c) => c.url === FS);
  assert.equal(email.body._subject, "Photos received – Jane – 75070 – 2 systems (3 photos)");
  assert.match(email.body.photos, /Outdoor unit label: https:/);
  assert.equal(email.body.ghlStatus, "ok");
  for (const v of Object.values(email.body)) assert.ok(!/@|\+1\d{10}/.test(v), "no email/phone in the email copy");
  // GHL requests carry the Version header.
  assert.equal(note.opts.headers.Version, "2021-07-28");
});

test("photos: GHL not configured -> email only, still ok", async () => {
  const env = { ...SECRET_ENV, FORMSPREE_ENDPOINT: FS };
  const r = await handlePhotos({ photoToken: tok({ cid: null }, env), photos: PHOTOS.slice(0, 1) }, env);
  assert.equal(r.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FS);
  assert.equal(calls[0].body.ghlStatus, "not connected (email only)");
  assert.equal(calls[0].body._subject, "Photos received – Jane – 75070 – 2 systems (1 photo)");
});

test("photos: a Nevada lead's photo email is marked [NV] and says Nevada", async () => {
  const env = { ...SECRET_ENV, FORMSPREE_ENDPOINT: FS };
  const r = await handlePhotos({ photoToken: tok({ cid: null, zip: "89052", mkt: "NV" }, env), photos: PHOTOS.slice(0, 1) }, env);
  assert.equal(r.status, 200);
  assert.equal(calls[0].body._subject, "[NV] Photos received – Jane – 89052 – 2 systems (1 photo)");
  assert.equal(calls[0].body.market, "Nevada");
});

test("photos: GHL configured but no contact id -> email only", async () => {
  const r = await handlePhotos({ photoToken: tok({ cid: null }, GHL_ENV), photos: PHOTOS }, GHL_ENV);
  assert.equal(r.status, 200);
  assert.deepEqual(calls.map((c) => c.url), [FS]);
});

test("photos: email down -> 502 without GHL, 200 when the GHL note landed", async () => {
  responder = (c) => (c.url === FS ? { status: 500 } : { json: {} });
  const env = { ...SECRET_ENV, FORMSPREE_ENDPOINT: FS };
  assert.equal((await handlePhotos({ photoToken: tok({}, env), photos: PHOTOS }, env)).status, 502);
  assert.equal((await handlePhotos({ photoToken: tok({}, GHL_ENV), photos: PHOTOS }, GHL_ENV)).status, 200);
});

test("photos: bad token 403, bad list 400, nothing sent", async () => {
  assert.equal((await handlePhotos({ photoToken: "x.y", photos: PHOTOS }, GHL_ENV)).status, 403);
  assert.equal((await handlePhotos({ photos: PHOTOS }, GHL_ENV)).status, 403);
  const other = tok({ ref: "zzzzzzzzzz" }, GHL_ENV);
  const r = await handlePhotos({ photoToken: other, photos: PHOTOS }, GHL_ENV);
  assert.deepEqual(r, { status: 400, json: { ok: false, error: "bad_url" } });
  assert.equal((await handlePhotos({ photoToken: tok({}, GHL_ENV), photos: [] }, GHL_ENV)).status, 400);
  assert.equal((await handlePhotos(null, GHL_ENV)).status, 403);
  // With the Blob token set, only that store's host is accepted.
  const env = { ...GHL_ENV, BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_otherstore_secret" };
  assert.equal((await handlePhotos({ photoToken: tok({}, env), photos: PHOTOS }, env)).status, 400);
  assert.equal(calls.length, 0);
});

test("photosSubject and photoLines formatting", () => {
  assert.equal(photosSubject({ fn: "", zip: "", sys: "5+" }, 1), "Photos received – (no name) – (no ZIP) – 5+ systems (1 photo)");
  assert.equal(photosSubject({ fn: "Al", zip: "75070", sys: "1" }, 4), "Photos received – Al – 75070 – 1 system (4 photos)");
  assert.equal(photosSubject({ fn: "Al", zip: "75070", sys: "1", mkt: "TX" }, 4), "Photos received – Al – 75070 – 1 system (4 photos)");
  assert.equal(photosSubject({ fn: "Al", zip: "89052", sys: "1", mkt: "NV" }, 4), "[NV] Photos received – Al – 89052 – 1 system (4 photos)");
  assert.deepEqual(photoLines([{ kind: "other", url: "u1" }]), ["Anything else (optional): u1"]);
});

// ── /api/lead returns the token ──────────────────────────────────────────────
const LEAD = { name: "Jane Q Homeowner", phone: "(469) 555-0100", email: "jane@example.com", zip: "75070-1234", acSystems: "2", issue: "highBills", fillMs: 30000 };

test("lead: photoToken returned only when a secret exists, with GHL contact id when available", async () => {
  const noSecret = await handleLead(LEAD, { FORMSPREE_ENDPOINT: FS });
  assert.deepEqual(noSecret.json, { ok: true });

  const emailOnly = await handleLead(LEAD, { FORMSPREE_ENDPOINT: FS, ...SECRET_ENV });
  const p1 = verifyPhotoToken(emailOnly.json.photoToken, SECRET_ENV);
  assert.deepEqual({ cid: p1.cid, fn: p1.fn, zip: p1.zip, sys: p1.sys }, { cid: null, fn: "Jane", zip: "75070", sys: "2" });
  assert.ok(!emailOnly.json.photoToken.includes("jane@"), "no email in token");
  assert.ok(!Buffer.from(emailOnly.json.photoToken.split(".")[0], "base64url").toString().match(/555|example\.com|Homeowner/), "no phone/email/last name");

  const withGhl = await handleLead(LEAD, { ...GHL_ENV, LEAD_EMAIL_COPY: "fallback" });
  assert.equal(verifyPhotoToken(withGhl.json.photoToken, GHL_ENV).cid, "c1");

  // The token carries the lead's market; unknown values can't sneak in.
  const nv = await handleLead({ ...LEAD, zip: "89052", market: "NV" }, { FORMSPREE_ENDPOINT: FS, ...SECRET_ENV });
  assert.equal(verifyPhotoToken(nv.json.photoToken, SECRET_ENV).mkt, "NV");
  assert.equal(p1.mkt, "TX");
  assert.equal(verifyPhotoToken(signPhotoToken({ mkt: "XX" }, SECRET_ENV), SECRET_ENV).mkt, "TX");

  const blobKey = await handleLead(LEAD, { FORMSPREE_ENDPOINT: FS, BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_store1_s" });
  assert.ok(blobKey.json.photoToken);
});

test("lead: no photoToken for partners, spam, or failures", async () => {
  const env = { FORMSPREE_ENDPOINT: FS, ...SECRET_ENV };
  assert.deepEqual((await handleLead({ ...LEAD, issue: "hvacPartner" }, env)).json, { ok: true });
  assert.deepEqual((await handleLead({ ...LEAD, fillMs: 100 }, env)).json, { ok: true });
  responder = () => ({ status: 500 });
  assert.equal((await handleLead(LEAD, env)).status, 502);
  assert.equal((await handleLead(LEAD, env)).json.photoToken, undefined);
});
