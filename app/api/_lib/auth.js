// Staff sign-in. Each person has their own access code, so one person can be
// removed without changing everyone else's.
//
//   APP_LOGINS   "Sam:their-long-code,Lee:another-long-code"
//                Codes need 12+ characters. Mark as Sensitive in Vercel.
//
// A signed cookie remembers the sign-in for 30 days. It is signed with that
// person's own code, so changing or removing the code signs them out.
const crypto = require("crypto");

const COOKIE = "eg_session";
const MAX_AGE = 30 * 24 * 3600;
const MIN_CODE = 12;

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const sign = (payload, code) => crypto.createHmac("sha256", "eg-session:" + code).update(payload).digest("base64url");

function logins(env) {
  const list = [];
  String(env.APP_LOGINS || "").split(/[,\n]/).forEach((entry) => {
    const i = entry.indexOf(":"), name = entry.slice(0, i).trim(), code = entry.slice(i + 1).trim();
    if (i > 0 && name && code.length >= MIN_CODE && !list.some((x) => x.name === name)) list.push({ name, code });
  });
  return list;
}

function signIn(code, env) {
  let found = null;
  logins(env).forEach((x) => { if (same(x.code, code || "")) found = x; });
  return found;
}

function makeCookie(person, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ n: person.name, e: now + MAX_AGE * 1000 })).toString("base64url");
  return COOKIE + "=" + payload + "." + sign(payload, person.code) + "; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=" + MAX_AGE;
}
const clearCookie = COOKIE + "=; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=0";

function whoIs(req, env, now = Date.now()) {
  const m = new RegExp("(?:^|;\\s*)" + COOKIE + "=([\\w-]+)\\.([\\w-]+)").exec((req.headers && req.headers.cookie) || "");
  if (!m) return null;
  try {
    const { n, e } = JSON.parse(Buffer.from(m[1], "base64url").toString());
    const person = logins(env).find((x) => x.name === n);
    return person && e > now && same(m[2], sign(m[1], person.code)) ? person : null;
  } catch (err) { return null; }
}

// An error whose message is safe and useful to show the person using the app.
class AppError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || {}; }
}

// Wraps an endpoint: right method, signed in, no caching, tidy errors.
// `open` skips the sign-in check, for the sign-in endpoint itself.
function endpoint(methods, run, open) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const fail = (status, error, extra) => res.status(status).json(Object.assign({}, extra, { error }));
    if (!methods.includes(req.method)) { res.setHeader("Allow", methods.join(", ")); return fail(405, "Method not allowed"); }
    // Another website can't add this header, so it can't act for a signed-in person.
    if (req.method !== "GET" && !(req.headers && req.headers["x-eg-app"])) return fail(403, "Forbidden");
    if (!logins(process.env).length) return fail(503, "Sign-in isn't set up yet. Add APP_LOGINS in Vercel, then redeploy.");
    const person = whoIs(req, process.env);
    if (!person && !open) return fail(401, "Please sign in again.");
    try {
      return res.status(200).json(await run({ req, res, person, body: req.body || {}, env: process.env }));
    } catch (e) {
      if (e instanceof AppError) return fail(e.status, e.message, e.extra);
      console.error("api: unexpected " + (e && e.name));
      return fail(500, "Something went wrong. Try again.");
    }
  };
}

module.exports = { AppError, endpoint, logins, signIn, makeCookie, clearCookie, whoIs };
