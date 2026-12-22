// GET: is the CRM set up the way this app needs? Reads only; changes nothing.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, explain, findPipeline, findCalendar, byName } = require("./_lib/ghl");

module.exports = endpoint(["GET"], async ({ person, env }) => {
  const c = crm(env);
  const check = (label, scope, work) => work().then((d) => ({ label, ok: true, detail: d || "" }), (e) => ({ label, ok: false, detail: e instanceof AppError ? e.message : explain(e, scope) }));
  return {
    checks: await Promise.all([
      check("Contacts", "contacts.readonly", async () => { await c.call("POST", "/contacts/search", { locationId: c.loc, page: 1, pageLimit: 1 }); }),
      check("Pipeline", "opportunities.readonly", async () => {
        const p = await findPipeline(c, env), missing = ["Sold", "Lost"].filter((n) => !byName(p.stages, n));
        if (!byName(p.stages, "Visit booked") && !byName(p.stages, "Call booked")) missing.push("Visit booked");
        if (missing.length) throw new AppError(502, "missing stages: " + missing.join(", "));
        return p.name;
      }),
      check("Visit calendar", "calendars.readonly", async () => (await findCalendar(c, env)).name),
      check("Your CRM user", "users.readonly", async () => {
        const users = (await c.get("/users/", { locationId: c.loc })).users || [], me = person.name.toLowerCase();
        if (!users.some((u) => [u.name, u.firstName].some((n) => String(n || "").trim().toLowerCase() === me))) throw new AppError(502, 'no CRM user is called "' + person.name + '", so work won\'t be assigned to you');
      }),
    ]),
  };
});
