// POST a JPEG (?name=visit-…): stores it in the CRM's media library, returns its link.
// The link can't be guessed, but anyone who has it can open the photo.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, must } = require("./_lib/ghl");

const MAX = 4 * 1024 * 1024;

module.exports = endpoint(["POST"], async ({ req, env }) => {
  const c = crm(env);
  const file = req.body;
  if (!Buffer.isBuffer(file) || file.length > MAX || file[0] !== 0xff || file[1] !== 0xd8) throw new AppError(400, "That photo couldn't be read.");
  const name = String((req.query && req.query.name) || "").replace(/[^\w-]/g, "").slice(0, 80) || "visit-photo";
  const form = new FormData();
  form.append("file", new Blob([file], { type: "image/jpeg" }), name + ".jpg");
  form.append("name", name + ".jpg");
  form.append("hosted", "false");
  const r = await must(c.call("POST", "/medias/upload-file", form), "medias.write");
  if (!/^https:\/\//.test(r.url || "")) throw new AppError(502, "The CRM didn't return a link for the photo.");
  return { url: r.url };
});
