// GET: home visits booked on the CRM calendar, from today for two weeks.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, must, findCalendar, isId } = require("./_lib/ghl");

module.exports = endpoint(["GET"], async ({ env }) => {
  const c = crm(env), day = 24 * 3600 * 1000, from = Date.now() - day / 2;
  let cal;
  try { cal = await must(findCalendar(c, env), "calendars.readonly"); } catch (e) { throw e instanceof AppError ? new AppError(502, "Booked visits can't be shown: " + e.message) : e; }
  const r = await must(c.get("/calendars/events", { locationId: c.loc, calendarId: cal.id, startTime: String(from), endTime: String(from + 14 * day) }), "calendars/events.readonly");
  return {
    visits: (r.events || []).filter((x) => isId(x.contactId) && !["cancelled", "noshow", "invalid"].includes(x.appointmentStatus))
      .map((x) => ({ contactId: x.contactId, title: x.title || "Home visit", address: x.address || "", startTime: x.startTime }))
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime)),
  };
});
