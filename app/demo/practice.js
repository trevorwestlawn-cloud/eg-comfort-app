// Practice version only. Stands in for the server and the CRM, inside this page.
// Nothing leaves the device: saved practice visits sit in this browser until "Start over".
{
  const KEY = "eg-practice-1";
  const el = (id) => document.getElementById(id);

  // ---- What's been practiced on this device ----
  let state = { people: {}, visits: {}, booked: {}, records: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.records) state = s; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  try { localStorage.setItem("eg-user", "Practice"); } catch {}

  // ---- Drawn stand-ins for a setter's photos ----
  const line = (d, color, w, more = "") => '<path d="' + d + '" stroke="' + color + '" stroke-width="' + w + '" fill="none" ' + more + "/>";
  const duct = (d) => line(d, "#b9bfc4", 52) + line(d, "#8d959b", 52, 'stroke-dasharray="5 16"');
  const attic = '<path d="M0 0h400L200 70z" fill="#8a6a45"/><path d="M0 230q100-30 200 0t200 0v40H0z" fill="#e7b9b4"/>';
  const ART = {
    vent: ["Bedroom vent", '<rect x="90" y="60" width="220" height="150" rx="6" fill="#fff" stroke="#999" stroke-width="4"/>' + [80, 100, 120, 140, 160, 180].map((y) => line("M108 " + y + "h184", "#777", 8)).join("")],
    filter: ["Return filter", '<rect x="80" y="40" width="240" height="190" fill="#8f8674" stroke="#fff" stroke-width="10"/>' + [0, 1, 2, 3, 4, 5, 6].map((i) => line("M" + (100 + i * 32) + " 50v170", "#6f6756", 7)).join("")],
    unit: ["Gap at the indoor unit", '<rect x="130" y="110" width="140" height="150" fill="#9aa3a8" stroke="#59636a" stroke-width="4"/><rect x="145" y="30" width="110" height="80" fill="#c3c9cc" stroke="#59636a" stroke-width="4"/>' + line("M132 110l40 6 30-9 68 5", "#222", 7) + line("M150 170h100M150 190h100M150 210h100", "#59636a", 5)],
    labels: ["Outdoor units", [40, 215].map((x) => '<rect x="' + x + '" y="80" width="145" height="150" rx="6" fill="#b9bfb6" stroke="#59636a" stroke-width="4"/>' + line("M" + (x + 15) + " 105h115M" + (x + 15) + " 125h115M" + (x + 15) + " 145h115", "#7d867c", 6) + '<rect x="' + (x + 40) + '" y="165" width="65" height="42" fill="#fff"/>').join("")],
    atticGaps: ["Loose joint in the attic", attic + duct("M-10 190C60 120 110 130 175 160") + duct("M200 172C270 190 330 150 410 120") + line("M186 140l6 50", "#222", 10)],
    disconnected: ["Disconnected duct", attic + duct("M-10 170C50 110 90 110 140 135") + duct("M260 200C310 190 350 150 410 120") + '<ellipse cx="143" cy="137" rx="13" ry="27" fill="#222"/>'],
    insulation: ["Thin attic insulation", '<path d="M0 0h400L200 70z" fill="#8a6a45"/><rect y="200" width="400" height="70" fill="#b98b5a"/>' + line("M0 205h110M170 205h60M300 205h100", "#e7b9b4", 16) + duct("M-10 150C90 90 210 170 410 110")],
  };
  const picture = (name) => "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 400 300"><rect width="400" height="300" fill="#d9d2c5"/>' + ART[name][1] + '<rect y="262" width="400" height="38" fill="#1c2b22"/><text x="16" y="287" font-family="sans-serif" font-size="18" fill="#fff">Practice: ' + ART[name][0] + "</text></svg>");
  const toJpeg = (src, edge) => new Promise((ok, no) => {
    const img = new Image();
    img.onerror = no;
    img.onload = () => {
      const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      ok(c);
    };
    img.src = src;
  });

  // ---- The pretend CRM ----
  const person = (f) => state.people[f.id] || { contactId: f.id, firstName: f.first, lastName: f.last, phone: f.phone ? "+1469555" + f.phone : "", email: f.first.toLowerCase() + "@example.com", address: f.street || "", city: "McKinney", state: "TX", zip: f.zip };
  const seeds = DEMO_FAMILIES.filter((f) => !f.notInCrm);
  const people = () => [...seeds.map(person), ...Object.values(state.people).filter((p) => !seeds.some((f) => f.id === p.contactId))];
  const seed = (id) => seeds.find((f) => f.id === id);
  const visitFor = (id) => {
    const f = seed(id);
    if (state.visits[id]) return state.visits[id];
    if (!f || !f.visit) return null;
    return { role: "setter", advisor: "the practice setter", checked: { rooms: "done", returnGrille: "done", indoorUnit: "done", outdoorLabel: "done", atticDucts: "done" }, ...f.visit, photos: f.photos.map(([station, art]) => ({ station, url: picture(art) })) };
  };
  const DAYS_OFF = ["12/25", "1/1"]; // and Sundays
  const dayAt = (n, hour) => { const d = new Date(); for (let i = 0; i < n;) { d.setDate(d.getDate() + 1); if (d.getDay() && !DAYS_OFF.includes(d.getMonth() + 1 + "/" + d.getDate())) i++; } d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  const bookings = () => {
    const row = (p, startTime) => ({ contactId: p.contactId, title: "Home energy visit: " + [p.firstName, p.lastName].filter(Boolean).join(" "), address: [p.address, p.city].filter(Boolean).join(", "), startTime });
    const mine = Object.keys(state.booked);
    return [...seeds.filter((f) => f.day && !mine.includes(f.id)).map((f) => row(person(f), dayAt(f.day, f.hour))),
      ...mine.map((id) => row(people().find((p) => p.contactId === id), state.booked[id]))]
      .filter((v) => new Date(v.startTime) > Date.now() - 432e5).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  };
  const RESULT = {
    booked: ["Visit booked", "Advisor visit booked", "advisor-visit-booked"], sold: ["Sold, marked won", "Task to book the technicians", "visit-sold"],
    followup: ["Follow-up", "Follow-up task", "visit-follow-up"], notfit: ["Lost", "None", "visit-not-fit"],
  };
  const digits = (s) => String(s || "").replace(/\D/g, "").slice(-10);
  const no = (error, status = 400, more = {}) => ({ status, data: { error, ...more } });

  async function answer(path, method, body) {
    if (path === "/api/session") return method === "DELETE" ? no("The practice version stays signed in.") : { data: { name: "Practice" } };
    if (path === "/api/visits") return { data: { visits: bookings() } };
    if (path === "/api/crm-check") return { data: { checks: ["Contacts", "Pipeline", "Visit calendar", "Your CRM user"].map((label) => ({ label, ok: true, detail: "practice only, not a real check" })) } };
    if (path === "/api/summary") return { data: { ok: true } };
    if (path === "/api/photo") {
      const src = URL.createObjectURL(body);
      try { return { data: { url: (await toJpeg(src, 640)).toDataURL("image/jpeg", 0.6) } }; } finally { URL.revokeObjectURL(src); }
    }
    if (path === "/api/find" && body.contactId) {
      const p = people().find((x) => x.contactId === body.contactId), f = seed(body.contactId);
      return p ? { data: { family: p, lead: (f && f.lead) || null, visit: visitFor(p.contactId) } } : no("Not found.", 404);
    }
    if (path === "/api/find") {
      const q = body.query.trim().toLowerCase(), d = digits(q);
      return { data: { families: people().filter((p) => [p.firstName, p.lastName, p.email, p.address].join(" ").toLowerCase().includes(q) || (d.length > 2 && digits(p.phone).includes(d))) } };
    }
    if (path === "/api/visit") {
      const c = body.customer, twin = people().find((p) => p.contactId !== body.contactId && ((digits(c.phone) && digits(p.phone) === digits(c.phone)) || (c.email && p.email.toLowerCase() === c.email.toLowerCase())));
      if (twin) {
        const name = [twin.firstName, twin.lastName].join(" ").trim();
        if (body.contactId || twin.lastName.toLowerCase() !== c.lastName.trim().toLowerCase()) return no("That phone or email belongs to " + name + ". Use this family's own details.", 409);
      }
      const id = body.contactId || (twin ? twin.contactId : "p-" + Date.now().toString(36));
      state.people[id] = { contactId: id, ...c };
      state.visits[id] = body.appData;
      if (body.outcome === "booked") state.booked[id] = body.at;
      state.records[id] = { outcome: body.outcome, at: body.at, sealDay: body.sealDay, notes: body.notes, items: body.lineItems, estimate: body.makeEstimate, photos: body.photos.length };
      keep();
      return { data: { contactId: id, ids: {}, problems: [], noteSaved: true, contactUrl: "#practice-" + id } };
    }
    return no("Not in the practice version.", 404);
  }
  window.fetch = async (url, o = {}) => {
    if (/^data:/.test(url)) { const c = await toJpeg(url, 1600); return new Response(await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))); }
    const body = o.body instanceof Blob ? o.body : o.body ? JSON.parse(o.body) : {};
    await new Promise((r) => setTimeout(r, 250));
    const { status = 200, data } = await answer(String(url).split("?")[0], o.method || "GET", body);
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };

  // ---- Things this viewer handles differently ----
  window.confirm = () => true; // pop-up questions are blocked here; the real app asks
  try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); } catch {}
  const blobs = new Map(), makeUrl = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = (b) => { const u = makeUrl(b); if (b instanceof File) blobs.set(u, b); return u; };
  const claudeUse = window.claude && window.claude.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
  let line1 = Promise.resolve();
  HTMLAnchorElement.prototype.click = function () {
    const file = this.download && blobs.get(this.href), name = this.download;
    if (!file) return click.call(this);
    line1 = line1.then(async () => {
      const d = await claudeUse;
      if (d) await d.save({ filename: name, data: file });
      else say("Saving files isn't available in this view. It works in the real app.");
    }).catch(() => say("That file wasn't saved."));
  };
  let hush;
  function say(text) { const t = el("p-say"); t.textContent = text; t.hidden = false; clearTimeout(hush); hush = setTimeout(() => { t.hidden = true; }, 6000); }

  // ---- "Open the contact": what the CRM would now hold ----
  const add = (parent, tag, text, cls) => { const x = document.createElement(tag); if (text != null) x.textContent = text; if (cls) x.className = cls; parent.appendChild(x); return x; };
  const usd = (n) => "$" + Number(n).toLocaleString("en-US");
  const time = (iso) => new Date(iso).toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" });
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="#practice-"]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute("href").split("#practice-")[1], r = state.records[id], p = people().find((x) => x.contactId === id);
    if (!r || !p) return;
    const box = el("p-record-body"), [stage, next, tag] = RESULT[r.outcome];
    box.textContent = "";
    add(box, "h2", [p.firstName, p.lastName].filter(Boolean).join(" "));
    add(box, "p", "This is what the CRM would hold after your save.");
    const dl = add(box, "dl"), row = (k, v) => { add(dl, "dt", k); add(dl, "dd", v); };
    row("Pipeline", stage);
    row("Next step", next + (["booked", "followup"].includes(r.outcome) && r.at ? ": " + time(r.at) : ""));
    row("Tags", "home-visit, " + tag);
    if (r.estimate) row("Draft estimate", usd(r.items.reduce((s, i) => s + i.unitPrice * i.qty, 0)) + ": " + r.items.map((i) => i.label + (i.qty > 1 ? " x" + i.qty : "")).join("; "));
    row("Photos", String(r.photos));
    add(box, "h3", "Visit note");
    add(box, "pre", r.notes);
    el("p-record").showModal();
  }, true);

  // ---- Practice guide ----
  const DONE = { booked: "Advisor booked", sold: "Sold", followup: "Follow-up booked", notfit: "Not a fit" };
  function fillGuide() {
    const typed = Object.keys(state.records).find((id) => !seed(id)); // the family you type in yourself
    for (const role of ["setter", "advisor"]) {
      const box = el("p-" + role);
      box.textContent = "";
      for (const f of DEMO_FAMILIES.filter((x) => x.role === role)) {
        const r = state.records[f.notInCrm ? typed : f.id], d = add(box, "details"), s = add(d, "summary");
        add(s, "b", f.first + " " + f.last);
        add(s, "span", f.card.practice);
        if (r) add(s, "em", "✓ " + DONE[r.outcome]);
        const part = (k, v) => { const p = add(d, "p"); add(p, "b", k + " "); p.append(v); };
        part("Homeowner says:", f.card.says.map((x) => "“" + x + "”").join(" "));
        if (f.card.walk) part("On the walk you find:", f.card.walk);
        part("A good finish:", f.card.finish);
      }
    }
    el("p-count").textContent = DEMO_FAMILIES.filter((f) => state.records[f.notInCrm ? typed : f.id]).length + " of " + DEMO_FAMILIES.length + " practiced on this device";
  }
  document.addEventListener("DOMContentLoaded", () => {
    el("p-open").onclick = () => { fillGuide(); el("p-reset-sure").hidden = true; el("p-guide").showModal(); el("p-guide").scrollTop = 0; };
    document.querySelectorAll("dialog").forEach((d) => { d.querySelector(".p-close").onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; });
    el("p-reset").onclick = () => { el("p-reset-sure").hidden = false; };
    el("p-reset-yes").onclick = () => {
      try { Object.keys(localStorage).filter((k) => k.startsWith("eg-")).forEach((k) => localStorage.removeItem(k)); } catch {}
      const again = () => location.reload();
      try { const q = indexedDB.deleteDatabase("eg-visit"); q.onsuccess = q.onerror = q.onblocked = again; } catch { again(); }
    };
  });
}
