// GET: who is signed in. POST { code }: sign in. DELETE: sign out.
const { AppError, endpoint, signIn, makeCookie, clearCookie } = require("./_lib/auth");

module.exports = endpoint(["GET", "POST", "DELETE"], async ({ req, res, person, body, env }) => {
  if (req.method === "DELETE") { res.setHeader("Set-Cookie", clearCookie); return {}; }
  if (req.method === "GET") {
    if (!person) throw new AppError(401, "Please sign in.");
    return { name: person.name };
  }
  const found = signIn(typeof body.code === "string" ? body.code.trim() : "", env);
  if (!found) {
    await new Promise((r) => setTimeout(r, 800)); // slows down guessing
    throw new AppError(401, "That access code isn't right.");
  }
  res.setHeader("Set-Cookie", makeCookie(found));
  return { name: found.name };
}, true);
