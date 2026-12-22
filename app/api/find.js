// POST { query }: families in the CRM matching a name, phone, email or address.
// POST { contactId }: that family's details, plus the last visit saved for them.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, must, isId, phoneNumber } = require("./_lib/ghl");
const { readAppData } = require("./_lib/appData");

const text = (html) => String(html || "").replace(/<(br|\/p|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const newest = (a, b) => new Date(b.dateAdded || 0) - new Date(a.dateAdded || 0);

// The website form's note, written by website/api/lead.js.
function fromWebsite(notes) {
  const n = notes.find((x) => /^\s*Website lead/.test(x.text));
  if (!n) return null;
  const line = (label) => { const m = new RegExp("^" + label + ": (.+)$", "m").exec(n.text); return m && !m[1].startsWith("(") ? m[1].trim() : ""; };
  return { systems: parseInt(line("AC systems"), 10) || null, issue: line("Main issue"), message: line("Message"), priceShown: line("Price shown") };
}

const toFamily = (x) => ({
  contactId: x.id, firstName: x.firstName || "", lastName: x.lastName || "", phone: x.phone || "", email: x.email || "",
  address: x.address1 || x.address || "", city: x.city || "", state: x.state || "", zip: x.postalCode || "",
});

module.exports = endpoint(["POST"], async ({ body, env }) => {
  const c = crm(env);
  if (body.contactId) {
    if (!isId(body.contactId)) throw new AppError(400, "That contact couldn't be opened.");
    const [one, list] = await Promise.all([
      must(c.get("/contacts/" + body.contactId), "contacts.readonly"),
      must(c.get("/contacts/" + body.contactId + "/notes"), "contacts.readonly"),
    ]);
    const notes = (list.notes || []).slice().sort(newest).map((n) => ({ text: text(n.body) }));
    return { family: toFamily(one.contact || {}), lead: fromWebsite(notes), visit: notes.reduce((v, n) => v || readAppData(n.text), null) };
  }
  const query = String(body.query || "").trim().slice(0, 75);
  if (query.length < 3) throw new AppError(400, "Type at least 3 characters.");
  const r = await must(c.call("POST", "/contacts/search", { locationId: c.loc, page: 1, pageLimit: 8, query: phoneNumber(query) || query }), "contacts.readonly");
  return { families: (r.contacts || []).map(toFamily) };
});
