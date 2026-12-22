// POST: saves a home visit to the CRM.
//
//   1. contact      updated, or created if the phone and email are new
//   2. tags         home-visit + one outcome tag (these start CRM workflows)
//   3. pipeline     the family's card: stage, value, owner. Never moved back.
//   4. next step    advisor visit -> calendar; anything else -> task
//   5. estimate     a DRAFT. Nothing is sent to the family.
//   6. notes        the visit, photo links and a copy the app can reopen
//
// Only step 1 can fail the whole save. Other failures come back in `problems`,
// and `ids` lets a second save update records instead of duplicating them.
const { AppError, endpoint } = require("./_lib/auth");
const { crm, CrmError, explain, must, findPipeline, findCalendar, isId, phoneNumber } = require("./_lib/ghl");
const { TITLE, writeAppData } = require("./_lib/appData");

const OUTCOME_TAGS = { booked: "advisor-visit-booked", sold: "visit-sold", followup: "visit-follow-up", notfit: "visit-not-fit" };
// First stage name that exists in the pipeline wins.
const STAGES = {
  booked: ["Visit booked", "Call booked"],
  followup: ["Follow-up", "Visit booked", "Call booked"],
  sold: ["Sold"],
  notfit: ["Lost"],
};
const str = (x, max) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const lower = (x) => String(x || "").trim().toLowerCase();
const isTime = (x) => typeof x === "string" && !isNaN(new Date(x));

function parse(b) {
  const cu = b.customer || {};
  const v = {
    contactId: isId(b.contactId) ? b.contactId : null,
    outcome: OUTCOME_TAGS[b.outcome] ? b.outcome : null,
    customer: {
      firstName: str(cu.firstName, 80), lastName: str(cu.lastName, 80), email: str(cu.email, 200).toLowerCase(), phone: phoneNumber(cu.phone),
      address1: str(cu.address, 200), city: str(cu.city, 80), state: str(cu.state, 30), postalCode: str(cu.zip, 10),
    },
    notes: str(b.notes, 20000),
    items: (Array.isArray(b.lineItems) ? b.lineItems : []).slice(0, 10).map((i) => ({ name: str(i.label, 200), description: str(i.note, 500), amount: Number(i.unitPrice), qty: Number(i.qty) || 1 })),
    photos: (Array.isArray(b.photos) ? b.photos : []).slice(0, 60).filter((p) => p && /^https:\/\/\S+$/.test(p.url)).map((p) => ({ title: str(p.title, 80), url: p.url })),
    at: isTime(b.at) ? new Date(b.at).toISOString() : null,
    sealDay: str(b.sealDay, 80), repair: b.repair === true,
    makeEstimate: b.makeEstimate === true, skipNote: b.skipNote === true,
    appData: b.appData && typeof b.appData === "object" ? b.appData : null,
    ids: {},
  };
  ["opportunityId", "appointmentId", "taskId", "estimateId"].forEach((k) => { if (b.ids && isId(b.ids[k])) v.ids[k] = b.ids[k]; });
  if (!v.outcome) throw new AppError(400, "Choose how the visit ended first.");
  if (!v.customer.firstName && !v.customer.lastName) throw new AppError(400, "Get the customer's name.");
  if (str(cu.phone, 40) && !v.customer.phone) throw new AppError(400, "The phone number needs 10 digits.");
  if (!v.contactId && !v.customer.phone && !v.customer.email) throw new AppError(400, "Get a phone number or email.");
  if (v.items.some((i) => !i.name || !(i.amount > 0) || i.amount > 25000)) throw new AppError(400, "Check the prices in the plan.");
  return v;
}

async function saveContact(c, v) {
  const known = Object.fromEntries(Object.entries(v.customer).filter(([, x]) => x)); // never blank out what the CRM has
  let id = v.contactId;
  if (!id) {
    const lookups = [known.phone && { number: known.phone }, known.email && { email: known.email }].filter(Boolean);
    const found = (await Promise.all(lookups.map((q) => must(c.get("/contacts/search/duplicate", Object.assign({ locationId: c.loc }, q)), "contacts.readonly"))))
      .map((r) => r.contact).filter((x) => x && x.id);
    const other = found.find((x) => x.lastName && lower(x.lastName) !== lower(known.lastName));
    if (other) {
      const name = [other.firstName, other.lastName].filter(Boolean).join(" ");
      throw new AppError(409, "The CRM already has this phone or email under " + name + ".", { match: { contactId: other.id, name } });
    }
    if (found.length) id = found[0].id;
  }
  if (id) {
    try { await c.call("PUT", "/contacts/" + id, known); } catch (e) {
      if (e instanceof CrmError && (e.status === 400 || e.status === 422)) throw new AppError(409, "The CRM didn't accept these contact details. Another contact may already have this phone or email.");
      await must(Promise.reject(e), "contacts.write");
    }
    return id;
  }
  // No tags here: tags sent with an upsert replace the ones already there.
  const r = await must(c.call("POST", "/contacts/upsert", Object.assign({ locationId: c.loc, source: "Home visit" }, known)), "contacts.write");
  if (!r.contact || !r.contact.id) throw new AppError(502, "The CRM didn't confirm the contact.", { unsure: true });
  return r.contact.id;
}

async function saveTags(c, id, v) {
  const mine = OUTCOME_TAGS[v.outcome];
  await c.call("DELETE", "/contacts/" + id + "/tags", { tags: Object.values(OUTCOME_TAGS).filter((t) => t !== mine) }).catch((e) => { if (e.status === 401 || e.status === 403) throw e; });
  await c.call("POST", "/contacts/" + id + "/tags", { tags: ["home-visit", mine] });
}

async function saveCard(c, id, v, env, userId) {
  const pipeline = await findPipeline(c, env), stages = pipeline.stages || [];
  const at = (stageId) => stages.findIndex((s) => s.id === stageId);
  const target = STAGES[v.outcome].map((n) => stages.find((s) => lower(s.name) === lower(n))).find(Boolean);
  if (!target && v.outcome !== "notfit") throw new AppError(502, 'the pipeline has no "' + STAGES[v.outcome].join('" or "') + '" stage');
  const list = (await c.get("/opportunities/search", { locationId: c.loc, pipelineId: pipeline.id, contactId: id, status: "all" })).opportunities || [];
  const card = list.find((o) => o.id === v.ids.opportunityId) || list[0];
  if (card && card.status === "won" && v.outcome !== "sold") return card.id; // a sold job stays sold
  const total = v.items.reduce((s, i) => s + i.amount * i.qty, 0);
  const ahead = card && card.status !== "lost" && v.outcome !== "notfit" && target && at(card.pipelineStageId) > at(target.id);
  const body = Object.assign(
    { status: v.outcome === "sold" ? "won" : v.outcome === "notfit" ? "lost" : "open" },
    target && !ahead ? { pipelineStageId: target.id } : {},
    total ? { monetaryValue: total } : {},
    userId && v.outcome !== "booked" ? { assignedTo: userId } : {},
  );
  if (card) { await c.call("PUT", "/opportunities/" + card.id, body); return card.id; }
  const name = [v.customer.firstName, v.customer.lastName].filter(Boolean).join(" ") + " – Aeroseal";
  const r = await c.call("POST", "/opportunities/", Object.assign({ pipelineId: pipeline.id, locationId: c.loc, contactId: id, name }, body));
  return r.opportunity && r.opportunity.id;
}

async function saveTask(c, id, v, userId, title, due) {
  const path = "/contacts/" + id + "/tasks", body = Object.assign({ title, dueDate: due, completed: false }, userId ? { assignedTo: userId } : {});
  if (v.ids.taskId) { await c.call("PUT", path + "/" + v.ids.taskId, body); return v.ids.taskId; }
  const r = await c.call("POST", path, body);
  return r.task && r.task.id;
}

async function saveNextStep(c, id, v, env, userId, out) {
  const name = [v.customer.firstName, v.customer.lastName].filter(Boolean).join(" ");
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  if (v.outcome === "notfit") {
    if (v.ids.taskId) await c.call("PUT", "/contacts/" + id + "/tasks/" + v.ids.taskId + "/completed", { completed: true });
    if (v.ids.appointmentId) await c.call("PUT", "/calendars/events/appointments/" + v.ids.appointmentId, { appointmentStatus: "cancelled" });
    return;
  }
  if (v.outcome === "sold") {
    out.taskId = await saveTask(c, id, v, userId, v.repair ? "Get the duct repair booked, then set the sealing day: " + name : "Book the sealing technicians: " + name + (v.sealDay ? " (wants " + v.sealDay + ")" : " (date to be confirmed)"), tomorrow);
    return;
  }
  if (!v.at) throw new AppError(502, "no day and time was set");
  if (v.outcome === "followup") { out.taskId = await saveTask(c, id, v, userId, "Follow up after home visit: " + name, v.at); return; }
  try {
    const visit = { title: "Home energy visit: " + name, startTime: v.at, address: [v.customer.address1, v.customer.city, v.customer.state, v.customer.postalCode].filter(Boolean).join(", "), appointmentStatus: "confirmed", ignoreFreeSlotValidation: true, toNotify: true };
    const cal = await findCalendar(c, env);
    if (v.ids.appointmentId) { await c.call("PUT", "/calendars/events/appointments/" + v.ids.appointmentId, Object.assign({ calendarId: cal.id }, visit)); return; }
    out.appointmentId = (await c.call("POST", "/calendars/events/appointments", Object.assign({ calendarId: cal.id, locationId: c.loc, contactId: id }, visit))).id;
    // An earlier try may have left an "add to calendar" task. It's done now.
    if (v.ids.taskId) await c.call("PUT", "/contacts/" + id + "/tasks/" + v.ids.taskId + "/completed", { completed: true });
  } catch (e) {
    // Don't lose the booking: leave a task the team will see. After no answer, the
    // appointment may exist, so say so instead of booking it twice.
    if (e.status !== 504) out.taskId = await saveTask(c, id, v, null, "Home energy visit (add to calendar): " + name, v.at);
    throw e;
  }
}

async function saveEstimate(c, id, v, out) {
  const { email, phone } = v.customer, name = [v.customer.firstName, v.customer.lastName].filter(Boolean).join(" ");
  if (!email || !phone) throw new AppError(502, "it needs the family's email and phone");
  const body = {
    altId: c.loc, altType: "location", liveMode: true, name: "Aeroseal: " + name, title: "ESTIMATE", currency: "USD",
    businessDetails: { name: "EG Comfort", website: "https://egcomfort.com" },
    contactDetails: { id, name, phoneNo: phone, email },
    items: v.items.map((i) => Object.assign({ currency: "USD", type: "one_time" }, i)),
    discount: { type: "percentage", value: 0 },
    frequencySettings: { enabled: false, schedule: {} },
    issueDate: new Date().toISOString().slice(0, 10),
  };
  const r = v.ids.estimateId ? await c.call("PUT", "/invoices/estimate/" + v.ids.estimateId, body) : await c.call("POST", "/invoices/estimate", body);
  out.estimateId = r._id || v.ids.estimateId;
  const total = v.items.reduce((s, i) => s + i.amount * i.qty, 0);
  if (r.total != null && Number(r.total) !== total) throw new AppError(502, "its total doesn't match the plan, so check it before sending");
}

const addNote = (c, id, cardId, title, body) => c.call("POST", "/notes", {
  title, body, relations: [{ objectKey: "contact", recordId: id }].concat(cardId ? [{ objectKey: "opportunity", recordId: cardId }] : []),
}, { locationId: c.loc });

async function userFor(c, person) {
  const users = (await c.get("/users/", { locationId: c.loc })).users || [], me = lower(person.name);
  const full = users.filter((u) => lower(u.name || [u.firstName, u.lastName].join(" ")) === me);
  const first = users.filter((u) => lower(u.firstName) === me);
  const hit = full.length ? full : first;
  return hit.length === 1 ? hit[0].id : null; // two people with one first name: leave it unassigned
}

module.exports = endpoint(["POST"], async ({ person, body, env }) => {
  const v = parse(body), c = crm(env);
  const id = await saveContact(c, v);
  const ids = Object.assign({}, v.ids), problems = [];
  const step = (label, scope, work) => work().catch((e) => {
    if (!(e instanceof AppError) && !(e instanceof CrmError)) console.error("visit: " + label + " " + (e && e.name));
    problems.push(label + ": " + (e instanceof AppError ? e.message : explain(e, scope)) + ".");
  });
  const userId = await userFor(c, person).catch(() => null);

  await Promise.all([
    step("Tags", "contacts.write", () => saveTags(c, id, v)),
    step("Pipeline card", "opportunities.readonly and opportunities.write", async () => { ids.opportunityId = (await saveCard(c, id, v, env, userId)) || ids.opportunityId; }),
    step(v.outcome === "booked" ? "Calendar" : "Task", v.outcome === "booked" ? "calendars.readonly and calendars/events.write" : "contacts.write", () => saveNextStep(c, id, v, env, userId, ids)),
    v.makeEstimate && v.items.length ? step("Draft estimate", "invoices/estimate.write", () => saveEstimate(c, id, v, ids)) : null,
  ]);

  if (!v.skipNote) {
    const text = v.notes + "\n\nSaved by " + person.name + (v.photos.length ? "\n\nPhotos:\n" + v.photos.map((p) => p.title + ": " + p.url).join("\n") : "");
    // Only visits that will be picked up again need a copy for the app.
    const copy = v.appData && (v.outcome === "booked" || v.outcome === "followup")
      ? writeAppData(Object.assign({}, v.appData, { crmIds: ids.estimateId ? { estimateId: ids.estimateId } : {} })) : null;
    let wrote = 0;
    await step("Notes", "notes.write", () => addNote(c, id, ids.opportunityId, "Home visit", text).then(() => { wrote = 1; }));
    if (copy) await step("Copy for the advisor", "notes.write", () => addNote(c, id, null, TITLE, copy));
    return { contactId: id, ids, problems, noteSaved: wrote === 1, contactUrl: contactUrl(c, id) };
  }
  return { contactId: id, ids, problems, noteSaved: true, contactUrl: contactUrl(c, id) };
});
const contactUrl = (c, id) => "https://app.gohighlevel.com/v2/location/" + encodeURIComponent(c.loc) + "/contacts/detail/" + encodeURIComponent(id);
