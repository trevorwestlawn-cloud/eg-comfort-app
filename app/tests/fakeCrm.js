// A small in-memory GoHighLevel that enforces the documented request rules, so
// tests can run the real api/ functions without a network or a real account.
function fakeCrm() {
  const db = { contacts: [], notes: [], cards: [], tasks: [], appointments: [], estimates: [], emails: [], files: 0, calls: [] };
  const state = { db, fail: {}, pipelines: [{ id: "pipe1", name: "Aeroseal Jobs", stages: ["New lead", "Photos received", "Call booked", "Sold", "Scheduled", "Sealed", "Report sent", "Lost"].map((name, i) => ({ id: "stage" + i, name })) }], calendars: [{ id: "cal01", name: "Home visits" }], users: [{ id: "user1", name: "Lee Advisor", firstName: "Lee" }] };
  let n = 0;
  const id = (p) => p + String(++n).padStart(5, "0");
  const need = (o, keys) => { const m = keys.filter((k) => o[k] === undefined || o[k] === null || o[k] === ""); if (m.length) throw { status: 422, message: m.map((k) => k + " is required") }; };
  function route(method, path, q, b) {
    const key = method + " " + path;
    let m;
    if (key === "GET /contacts/search/duplicate") return { contact: db.contacts.find((c) => (q.number && c.phone === q.number) || (q.email && c.email === q.email)) || null };
    if (key === "POST /contacts/search") { need(b, ["locationId", "pageLimit"]); const t = String(b.query || "").toLowerCase(); return { contacts: db.contacts.filter((c) => [c.firstName + " " + c.lastName, c.phone, c.email, c.address1].join("|").toLowerCase().includes(t)) }; }
    if (key === "POST /contacts/upsert") { need(b, ["locationId"]); if (b.tags) throw { status: 400, message: "test: upsert must not send tags" }; const c = Object.assign({ id: id("contact"), tags: [] }, b); db.contacts.push(c); return { new: true, contact: c }; }
    if ((m = /^\/contacts\/(\w+)(\/.*)?$/.exec(path))) {
      const c = db.contacts.find((x) => x.id === m[1]);
      if (!c) throw { status: 400, message: "Contact not found" };
      const sub = m[2] || "";
      if (method === "GET" && !sub) return { contact: c };
      if (method === "PUT" && !sub) { if (b.phone && db.contacts.some((x) => x !== c && x.phone === b.phone)) throw { status: 400, message: "duplicate" }; Object.assign(c, b); return { contact: c }; }
      if (method === "GET" && sub === "/notes") return { notes: db.notes.filter((x) => x.contactId === c.id) };
      if (method === "POST" && sub === "/tags") { c.tags = Array.from(new Set(c.tags.concat(b.tags))); return { tags: c.tags }; }
      if (method === "DELETE" && sub === "/tags") { c.tags = c.tags.filter((t) => !b.tags.includes(t)); return { tags: c.tags }; }
      if (method === "POST" && sub === "/tasks") { need(b, ["title", "dueDate", "completed"]); const t = Object.assign({ id: id("task") }, b); db.tasks.push(t); return { task: t }; }
      if (method === "PUT" && (m = /^\/tasks\/(\w+)/.exec(sub))) { Object.assign(db.tasks.find((t) => t.id === m[1]), b); return {}; }
    }
    if (key === "POST /notes") { need(q, ["locationId"]); need(b, ["body", "relations"]); if (b.body.length > 65000) throw { status: 422 }; const note = { id: id("note"), contactId: b.relations.find((r) => r.objectKey === "contact").recordId, title: b.title, body: b.body.replace(/&/g, "&amp;").replace(/\n/g, "<br>"), dateAdded: new Date(Date.now() + n).toISOString() }; db.notes.push(note); return { note }; }
    if (key === "GET /opportunities/pipelines") return { pipelines: state.pipelines };
    if (key === "GET /opportunities/search") { need(q, ["locationId"]); return { opportunities: db.cards.filter((o) => o.contactId === q.contactId && o.pipelineId === q.pipelineId) }; }
    if (key === "POST /opportunities/") { need(b, ["pipelineId", "locationId", "name", "status", "contactId"]); if (db.cards.some((o) => o.contactId === b.contactId)) throw { status: 400, message: "OPPORTUNITY_NO_DUPLICATE" }; const o = Object.assign({ id: id("card") }, b); db.cards.push(o); return { opportunity: o }; }
    if ((m = /^\/opportunities\/(\w+)$/.exec(path)) && method === "PUT") { const o = db.cards.find((x) => x.id === m[1]); Object.assign(o, b); return { opportunity: o }; }
    if (key === "GET /users/") return { users: state.users };
    if (key === "GET /calendars/") return { calendars: state.calendars };
    if (key === "GET /calendars/events") { need(q, ["locationId", "calendarId", "startTime", "endTime"]); return { events: db.appointments.filter((a) => new Date(a.startTime) >= Number(q.startTime) && new Date(a.startTime) <= Number(q.endTime)) }; }
    if (key === "POST /calendars/events/appointments") { need(b, ["calendarId", "locationId", "contactId", "startTime"]); const a = Object.assign({ id: id("appt") }, b); db.appointments.push(a); return a; }
    if ((m = /^\/calendars\/events\/appointments\/(\w+)$/.exec(path)) && method === "PUT") return Object.assign(db.appointments.find((x) => x.id === m[1]), b);
    if (path.startsWith("/invoices/estimate")) {
      need(b, ["altId", "altType", "name", "businessDetails", "currency", "items", "discount", "contactDetails", "frequencySettings"]); need(b.contactDetails, ["id", "name", "phoneNo", "email"]); b.items.forEach((i) => need(i, ["name", "currency", "amount", "qty"]));
      const total = b.items.reduce((s, i) => s + i.amount * i.qty, 0), old = db.estimates.find((x) => path.endsWith(x._id));
      const e = Object.assign(old || { _id: id("est") }, b, { total: state.oddTotal || total }); if (!old) db.estimates.push(e); return e;
    }
    if (key === "POST /medias/upload-file") { db.files++; return { fileId: "f" + db.files, url: "https://files.example.test/" + db.files + ".jpg" }; }
    if (key === "POST /conversations/messages") { need(b, ["type", "contactId", "subject", "html"]); db.emails.push(b); return { messageId: "m1" }; }
    throw { status: 404, message: "test: unknown " + key };
  }
  state.fetch = async (url, opts) => {
    const u = new URL(url), method = opts.method || "GET", form = opts.body instanceof FormData;
    if (opts.headers.Authorization !== "Bearer test-token" || opts.headers.Version !== "v3") return new Response("{}", { status: 401 });
    db.calls.push(method + " " + u.pathname);
    const query = Object.fromEntries(u.searchParams);
    const broken = Object.keys(state.fail).find((k) => (method + " " + u.pathname).startsWith(k));
    if (broken) { if (state.fail[broken] === "timeout") throw new DOMException("t", "TimeoutError"); return new Response('{"message":"no"}', { status: state.fail[broken] }); }
    try { return new Response(JSON.stringify(route(method, u.pathname, query, form ? opts.body : opts.body ? JSON.parse(opts.body) : {})), { status: 200 }); } catch (e) { if (!e.status) throw e; return new Response(JSON.stringify({ message: e.message }), { status: e.status }); }
  };
  return state;
}
module.exports = { fakeCrm };
