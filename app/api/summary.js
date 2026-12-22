// POST { contactId, text }: emails the family their visit summary from the CRM,
// so it shows in the contact's conversation and replies land in the CRM inbox.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, must, isId } = require("./_lib/ghl");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

module.exports = endpoint(["POST"], async ({ body, env }) => {
  const c = crm(env), text = typeof body.text === "string" ? body.text.trim().slice(0, 10000) : "";
  if (!isId(body.contactId) || !text) throw new AppError(400, "Save the visit to the CRM first.");
  await must(c.call("POST", "/conversations/messages", {
    type: "Email", contactId: body.contactId, subject: "Your EG Comfort home visit",
    status: "pending",
    html: "<p>" + esc(text).replace(/\n\n+/g, "</p><p>").replace(/\n/g, "<br>") + "</p>",
  }), "conversations/message.write");
  return {};
});
