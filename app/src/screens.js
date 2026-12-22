import { useCallback, useEffect, useRef, useState } from "react";
import { SecTitle, fmt } from "./ui";
import { PRICE_FIRST, PRICE_EXTRA, SYSTEM_CHOICES, sealingPrice, systemsLabel } from "./salesModel";
import { savePhoto, loadPhoto, deletePhoto, photoToText, photoFromText, photoBlob } from "./photoStore";
import { bookedVisits, checkCrm, findFamilies, openFamily, uploadPhoto, saveVisit, emailSummary } from "./api";
import {
  QUESTIONS, HOW_LONG, GOALS, STATIONS, foundIn, stationDone, whatWeHeard, lossEstimate,
  buildPlan, planTotal, priceGaps, visitNotes, familySummary, earliestSealDate, todoFor, visitFromFile, when, forSending, sendKey, systemsText,
  contactGaps, crmPayload, uploaded, isSaved, withFamily, visitFromCrm,
} from "./visit";

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------
const Chip = ({ on, onClick, children }) => (
  <button type="button" className={"chip" + (on ? " on" : "")} aria-pressed={Boolean(on)} onClick={onClick}>{children}</button>
);

function Field({ label, value, onChange, type = "text", hint, ...rest }) {
  const id = "f-" + label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value == null ? "" : value} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <div className="muted" style={{ marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

const Check = ({ on, onChange, children }) => (
  <label className="check"><input type="checkbox" checked={Boolean(on)} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
);

function Photo({ photo, alt }) {
  const [url, setUrl] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true, made;
    const other = () => { if (!live) return; if (photo.url) setUrl(photo.url); else setMissing(true); };
    loadPhoto(photo.id).then((blob) => {
      if (!live) return;
      if (!blob) { other(); return; }
      made = URL.createObjectURL(blob); setUrl(made);
    }).catch(other);
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [photo.id, photo.url]);
  if (missing) return <div className="muted" style={{ padding: 10 }}>This photo can't be shown</div>;
  return url ? <img src={url} alt={alt} onError={() => setMissing(true)} /> : null;
}

function PhotoStrip({ visit, update, station, isCurrent, state, setState }) {
  const mine = visit.photos.filter((p) => p.station === station.id);
  async function add(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const problems = [];
    let saved = 0;
    for (const [i, file] of files.entries()) {
      if (!isCurrent(visit.id)) return;
      setState({ busy: "Saving " + (i + 1) + " of " + files.length + "…", error: "" });
      try {
        const id = await savePhoto(file);
        if (!isCurrent(visit.id)) { deletePhoto(id).catch(() => {}); return; }
        update((v) => ({ photos: [...v.photos, { id, station: station.id }] }));
        saved++;
      } catch (err) { problems.push(file.name + ": " + ((err && err.message) || "could not be saved")); }
    }
    setState({ busy: false, error: problems.length ? station.title + ": saved " + saved + " of " + files.length + ". " + problems.join(" ") : "" });
  }
  function remove(id) {
    if (!window.confirm("Delete this photo?")) return;
    update((v) => ({ photos: v.photos.filter((p) => p.id !== id) }));
    deletePhoto(id).catch(() => {});
  }
  return (
    <>
      <div className="photos">
        {mine.map((p, i) => (
          <div className="photo" key={p.id}>
            <Photo photo={p} alt={station.title + " photo " + (i + 1)} />
            <button type="button" aria-label={"Delete " + station.title + " photo " + (i + 1)} onClick={() => remove(p.id)}>×</button>
          </div>
        ))}
        <label className="photo-add">
          {state.busy ? state.busy : mine.length ? "Take another" : "Take photo"}
          <input type="file" accept="image/*" capture="environment" disabled={Boolean(state.busy)} aria-label={"Take photo: " + station.photo} onChange={add} />
        </label>
        <label className="photo-add" style={{ background: "#fff", borderColor: "#CFCBC4", color: "#4A4A4A" }}>
          From library
          <input type="file" accept="image/*" multiple disabled={Boolean(state.busy)} aria-label={"Choose from library: " + station.photo} onChange={add} />
        </label>
      </div>
      {state.error && <div className="alert" role="alert">{state.error}</div>}
    </>
  );
}

function SystemCount({ visit, update }) {
  return (
    <>
      <div className="chips">
        {SYSTEM_CHOICES.map((n) => <Chip key={n} on={visit.systemCount === n} onClick={() => update({ systemCount: n, exactSystems: "", finalPrice: "" })}>{systemsLabel(n)}</Chip>)}
      </div>
      {visit.systemCount >= 5 && <div style={{ marginTop: 14 }}><Field label="Exactly how many?" type="number" min="5" max="20" inputMode="numeric" value={visit.exactSystems} onChange={(exactSystems) => update({ exactSystems, finalPrice: "" })} /></div>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
function BookedVisits({ onPick, busy }) {
  const [state, setState] = useState({ loading: true, visits: [], error: "" });
  const load = useCallback(() => {
    setState({ loading: true, visits: [], error: "" });
    bookedVisits().then((r) => setState({ loading: false, visits: r.visits, error: "" }), (e) => setState({ loading: false, visits: [], error: e.message }));
  }, []);
  useEffect(load, [load]);
  return (
    <div className="panel">
      <p className="q">Booked visits</p>
      {state.loading && <p className="muted">Checking the calendar…</p>}
      {state.error && <p className="muted">{state.error}</p>}
      {!state.loading && !state.error && !state.visits.length && <p className="muted">Nothing booked in the next two weeks.</p>}
      <div style={{ display: "grid", gap: 8 }}>
        {state.visits.map((x) => (
          <button key={x.contactId + x.startTime} className="row-btn" disabled={busy} onClick={() => onPick(x.contactId)}>
            <b>{x.title.replace(/^Home energy visit: /, "")}</b><span>{when(x.startTime)}{x.address ? ". " + x.address : ""}</span>
          </button>
        ))}
      </div>
      {!state.loading && <button className="btn small" style={{ marginTop: 12 }} onClick={load}>Refresh</button>}
    </div>
  );
}

function FindFamily({ onPick, busy }) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState({ busy: false, families: null, error: "" });
  async function find(e) {
    e.preventDefault();
    setState({ busy: true, families: null, error: "" });
    try { setState({ busy: false, families: (await findFamilies(query)).families, error: "" }); } catch (err) { setState({ busy: false, families: null, error: err.message }); }
  }
  return (
    <>
      <form onSubmit={find} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 240px" }}><Field label="Find them in the CRM" value={query} onChange={setQuery} placeholder="Name, phone, email or address" autoComplete="off" /></div>
        <button className="btn" disabled={query.trim().length < 3 || state.busy || busy}>{state.busy ? "Looking…" : "Find"}</button>
      </form>
      {state.error && <div className="alert" role="alert" style={{ marginTop: 12 }}>{state.error}</div>}
      {state.families && !state.families.length && <p className="muted" role="status" style={{ marginTop: 12 }}>No match. Fill in the details and they'll be added when you save.</p>}
      {state.families && state.families.length > 0 && (
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {state.families.map((f) => (
            <button key={f.contactId} className="row-btn" disabled={busy} onClick={() => { onPick(f.contactId); setState({ busy: false, families: null, error: "" }); setQuery(""); }}>
              <b>{[f.firstName, f.lastName].filter(Boolean).join(" ") || "No name"}</b><span>{[f.phone, f.email, [f.address, f.city, f.zip].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function CrmCheck() {
  const [state, setState] = useState(null);
  async function run() {
    setState({ busy: true });
    try { setState({ checks: (await checkCrm()).checks }); } catch (e) { setState({ error: e.message }); }
  }
  return (
    <div style={{ marginTop: 8 }}>
      <button className="btn small" disabled={Boolean(state && state.busy)} onClick={run}>{state && state.busy ? "Checking…" : "Check the CRM connection"}</button>
      {state && state.error && <div className="alert" role="alert" style={{ marginTop: 10 }}>{state.error}</div>}
      {state && state.checks && <ul role="status" style={{ listStyle: "none", padding: 0, marginTop: 10, fontSize: 15, lineHeight: 1.8 }}>{state.checks.map((c) => <li key={c.label}>{c.ok ? "✓ " : "✗ "}<b>{c.label}</b>{c.detail ? ": " + c.detail : ""}</li>)}</ul>}
    </div>
  );
}

export function StartScreen({ advisor, onStart, onOpen, onSignOut }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function openFromCrm(contactId) {
    setBusy(true); setError("");
    try { onOpen(visitFromCrm(await openFamily(contactId), advisor)); } catch (e) { setBusy(false); setError(e.message); }
  }
  async function open(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true); setError("");
    try {
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error("This isn't an EG Comfort visit file."); }
      const visit = visitFromFile(data, advisor);
      for (const p of Array.isArray(data.photos) ? data.photos : []) {
        if (STATIONS.some((s) => s.id === p.station)) visit.photos.push({ id: await photoFromText(p.data), station: p.station });
      }
      onOpen(visit);
    } catch (err) { setBusy(false); setError(err.message || "This file could not be opened."); }
  }
  return (
    <div>
      <img src={process.env.PUBLIC_URL + "/logo.webp"} alt="EG Comfort" width="96" height="96" style={{ display: "block", marginBottom: 20 }} />
      <SecTitle sub="Listen, look, show them what you found, and agree on a plan.">Start a home visit</SecTitle>
      {error && <div className="alert" role="alert">{error}</div>}
      <BookedVisits onPick={openFromCrm} busy={busy} />
      <div className="grid2">
        <div className="panel">
          <p className="q">I'm setting the appointment</p>
          <p className="muted" style={{ marginBottom: 16 }}>Learn what's wrong, take the photos and book the home energy advisor.</p>
          <button className="btn dark" onClick={() => onStart("setter")}>Start as setter</button>
        </div>
        <div className="panel">
          <p className="q">I'm the home energy advisor</p>
          <p className="muted" style={{ marginBottom: 16 }}>Walk the home, build the plan with the family and agree on next steps.</p>
          <button className="btn primary" onClick={() => onStart("closer")}>Start as advisor</button>
          <label className="btn" style={{ position: "relative", display: "inline-flex", alignItems: "center", marginTop: 10 }}>
            {busy ? "Opening, keep this page open…" : "Open a setter's file"}
            <input type="file" accept=".txt,text/plain,application/json" disabled={busy} onChange={open} style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", cursor: "pointer" }} />
          </label>
        </div>
      </div>
      <p className="muted" style={{ marginTop: 16 }}>Signed in{advisor ? " as " + advisor : ""}. <button className="btn small" onClick={onSignOut}>Sign out</button></p>
      <CrmCheck />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. The home
// ---------------------------------------------------------------------------
export function HomeScreen({ visit, update }) {
  const [pick, setPick] = useState({ busy: false, error: "", saved: null });
  const set = (key) => (val) => update({ [key]: val });
  async function choose(contactId) {
    setPick({ busy: true, error: "", saved: null });
    try {
      const found = await openFamily(contactId);
      update((v) => withFamily(v, found));
      setPick({ busy: false, error: "", saved: visit.role === "closer" && found.visit ? found : null });
    } catch (e) { setPick({ busy: false, error: e.message, saved: null }); }
  }
  const openSaved = () => { const { id, ...rest } = visitFromCrm(pick.saved, visit.advisor); update(rest); setPick({ busy: false, error: "", saved: null }); };
  return (
    <div>
      <SecTitle sub="Confirm these with the family before you walk the home.">Let's start with your home</SecTitle>
      {visit.setBy && <div className="ok">Opened from {visit.setBy}'s visit, with {visit.photos.length} photo{visit.photos.length === 1 ? "" : "s"}. Check with the family that it's still right: {whatWeHeard(visit).join("; ").toLowerCase() || "no problems noted"}.</div>}
      <div className="panel">
        {visit.crmContactId
          ? <div className="ok">Linked to {visit.crmName} in the CRM. Changes you make here update their record when you save. <button className="btn small" onClick={() => update({ crmContactId: null, crmName: "", crmIds: {}, webLead: "" })}>Not them? Unlink</button></div>
          : <FindFamily onPick={choose} busy={pick.busy} />}
        {pick.error && <div className="alert" role="alert">{pick.error}</div>}
        {pick.saved && <div className="ok">There's a saved visit for this family, with photos and answers. <button className="btn small" onClick={openSaved}>Open it</button></div>}
        {visit.webLead && <p style={{ fontSize: 16, lineHeight: 1.5, margin: "4px 0 14px" }}><b>From the website:</b> {visit.webLead}</p>}
      </div>
      <div className="panel">
        <div style={{ marginBottom: 14 }}><Field label="Street address" value={visit.address} onChange={set("address")} /></div>
        <div className="grid2">
          <Field label="City" value={visit.city} onChange={set("city")} />
          <Field label="ZIP" value={visit.zip} onChange={set("zip")} inputMode="numeric" />
          <Field label="First name" value={visit.customerFirstName} onChange={set("customerFirstName")} />
          <Field label="Last name" value={visit.customerLastName} onChange={set("customerLastName")} />
          <Field label="Phone" type="tel" value={visit.customerPhone} onChange={set("customerPhone")} />
          <Field label="Email" type="email" value={visit.customerEmail} onChange={set("customerEmail")} />
        </div>
      </div>
      <div className="panel">
        <p className="q">About the home</p>
        <div className="grid2">
          <Field label="Square feet" inputMode="numeric" value={visit.squareFeet} onChange={set("squareFeet")} />
          <Field label="Year built" inputMode="numeric" value={visit.yearBuilt} onChange={set("yearBuilt")} />
          <Field label="Average electric bill, per month" type="number" min="0" inputMode="decimal" value={visit.electricBill} onChange={set("electricBill")} hint="Optional. Ask to see a bill." />
          <Field label="Average gas bill, per month" type="number" min="0" inputMode="decimal" value={visit.gasBill} onChange={set("gasBill")} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Listen
// ---------------------------------------------------------------------------
export function DiscoverScreen({ visit, update }) {
  const answer = (key, val) => update((v) => ({ answers: { ...v.answers, [key]: v.answers[key] === val ? undefined : val } }));
  return (
    <div>
      <SecTitle sub="Tell us what it's like to live here.">What's bothering you about your home?</SecTitle>
      {QUESTIONS.map((q) => (
        <div className="panel" key={q.key}>
          <p className="q">{q.ask}</p>
          <div className="chips">{q.options.map(([v, l]) => <Chip key={v} on={visit.answers[q.key] === v} onClick={() => answer(q.key, v)}>{l}</Chip>)}</div>
          {q.key === "comfort" && (visit.answers.comfort === "some" || visit.answers.comfort === "major") && (
            <div className="grid2" style={{ marginTop: 14 }}>
              <Field label="Which rooms, and when?" value={visit.rooms} onChange={(rooms) => update({ rooms })} placeholder="Upstairs bedroom, summer afternoons" />
              <Field label="What have you already tried?" value={visit.tried} onChange={(tried) => update({ tried })} />
            </div>
          )}
        </div>
      ))}
      <div className="panel">
        <p className="q">How long has it been like this?</p>
        <div className="chips">{HOW_LONG.map((h) => <Chip key={h} on={visit.howLong === h} onClick={() => update({ howLong: h })}>{h}</Chip>)}</div>
      </div>
      <div className="panel">
        <p className="q">If we could fix one thing, what matters most?</p>
        <div className="chips">{GOALS.map((g) => <Chip key={g} on={visit.goal === g} onClick={() => update({ goal: g })}>{g}</Chip>)}</div>
      </div>
      <div className="panel">
        <p className="q">Is everyone who'd be part of this decision here?</p>
        <div className="chips">
          <Chip on={visit.everyoneHere === true} onClick={() => update({ everyoneHere: true })}>Yes, we're all here</Chip>
          <Chip on={visit.everyoneHere === false} onClick={() => update({ everyoneHere: false })}>Someone's missing</Chip>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Look: guided home walk with photos
// ---------------------------------------------------------------------------
export function WalkScreen({ visit, update, isCurrent }) {
  const [photoState, setPhotoState] = useState({ busy: false, error: "" });
  const firstOpen = STATIONS.find((s) => !stationDone(visit, s.id));
  const [open, setOpen] = useState((firstOpen || STATIONS[0]).id);
  const index = STATIONS.findIndex((s) => s.id === open);
  const st = STATIONS[index];
  const toggle = (id) => update((v) => ({ findings: { ...v.findings, [id]: !v.findings[id] } }));
  function finish(how) {
    update((v) => ({ checked: { ...v.checked, [st.id]: how } }));
    const next = STATIONS.slice(index + 1).concat(STATIONS.slice(0, index)).find((s) => !stationDone(visit, s.id));
    if (next) { setOpen(next.id); window.scrollTo(0, 0); }
  }
  const photos = visit.photos.filter((p) => p.station === st.id).length;
  const status = visit.checked[st.id];
  return (
    <div>
      <SecTitle sub="Five stops. Take a photo at each one and mark only what you can see.">Let's walk through your home</SecTitle>
      <div className="chips" style={{ marginBottom: 16 }}>
        {STATIONS.map((s, i) => (
          <Chip key={s.id} on={s.id === open} onClick={() => setOpen(s.id)}>
            {visit.checked[s.id] === "skipped" ? "– " : stationDone(visit, s.id) ? "✓ " : (i + 1) + ". "}{s.title}
          </Chip>
        ))}
      </div>
      <div className="panel" key={st.id}>
        <p className="q" style={{ fontSize: 20 }}>{st.title}</p>
        <p style={{ fontSize: 18, lineHeight: 1.5, marginBottom: 10 }}>"{st.say}"</p>
        <p style={{ fontSize: 16, lineHeight: 1.55, marginBottom: 6 }}>{st.look}</p>
        <p className="muted">Photo: {st.photo}</p>
        <PhotoStrip visit={visit} update={update} station={st} isCurrent={isCurrent} state={photoState} setState={setPhotoState} />
        {st.systems && (<div style={{ marginBottom: 16 }}><p className="q">How many AC systems does the home have?</p><SystemCount visit={visit} update={update} /></div>)}
        {st.findings.length > 0 && (
          <>
            <p className="q">What do you see?</p>
            <div className="chips">{st.findings.map((f) => <Chip key={f.id} on={visit.findings[f.id]} onClick={() => toggle(f.id)}>{visit.findings[f.id] ? "✓ " : ""}{f.label}</Chip>)}</div>
          </>
        )}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
          <button className="btn primary" disabled={st.systems && (!visit.systemCount || (visit.systemCount >= 5 && !(parseInt(visit.exactSystems, 10) >= 5)))} onClick={() => finish("done")}>
            {status === "done" ? "Checked" : photos ? "Done, next stop" : "Done without a photo"}
          </button>
          {st.skippable && <button className="btn" onClick={() => finish("skipped")}>{status === "skipped" ? "Skipped: not safe to enter" : "Skip: not safe to enter"}</button>}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. What we found
// ---------------------------------------------------------------------------
export function FindingsScreen({ visit, update }) {
  const heard = whatWeHeard(visit), found = foundIn(visit), loss = lossEstimate(visit), plan = buildPlan(visit);
  const stations = STATIONS.filter((s) => found.some((f) => f.station === s.id) || visit.photos.some((p) => p.station === s.id));
  return (
    <div>
      <SecTitle sub="What you told us, next to what we saw in your home today.">{visit.customerLastName ? "The " + visit.customerLastName + " home" : "Your home"}</SecTitle>
      <div className="panel">
        <p className="q">What you told us</p>
        {heard.length ? <ul style={{ paddingLeft: 20, fontSize: 16, lineHeight: 1.8 }}>{heard.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="muted">No problems noted yet.</p>}
        {(visit.goal || visit.howLong) && <p style={{ marginTop: 10, fontSize: 16 }}>{visit.goal && <>Matters most: <b>{visit.goal.toLowerCase()}</b>. </>}{visit.howLong && <>Going on: {visit.howLong.toLowerCase()}.</>}</p>}
      </div>
      {stations.map((s) => {
        const photos = visit.photos.filter((p) => p.station === s.id), mine = found.filter((f) => f.station === s.id);
        return (
          <div className="panel" key={s.id}>
            <p className="q">{s.title}</p>
            <div className={"finding" + (photos.length ? " with-photo" : "")}>
              {photos.length > 0 && <div style={{ display: "grid", gap: 8 }}>{photos.map((p, i) => <div className="finding-photo" key={p.id}><Photo photo={p} alt={s.title + " photo " + (i + 1)} /></div>)}</div>}
              <div>
                {mine.map((f) => <div key={f.id} style={{ marginBottom: 14 }}><p style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{f.label}</p><p className="muted">{f.means}</p></div>)}
                {!mine.length && <p className="muted">Nothing of concern noted here.</p>}
              </div>
            </div>
          </div>
        );
      })}
      {loss && plan.fit !== "weak" && <div className="panel"><p className="q">What leaky ducts may cost you</p><p style={{ fontSize: 34, fontWeight: 800 }}>{fmt(loss.low)}–{fmt(loss.high)}<span style={{ fontSize: 16, fontWeight: 400 }}> a year</span></p><p className="muted">A rough estimate from your answers and bills, not a promise of savings. It assumes half your bills go to heating and cooling and never goes above ENERGY STAR's "as much as 20%" for sealing and insulating ducts.</p></div>}
      <div className="panel">
        <p className="q">What this means</p>
        <p style={{ fontSize: 16, lineHeight: 1.6 }}>{plan.repair ? "A damaged duct needs repair first. Then we can see whether sealing is still worth doing." : FIT_COPY[plan.fit]}</p>
      </div>
      {(!visit.systemCount || visit.systemCount >= 5) && <div className="panel"><p className="q">How many AC systems does the home have?</p><SystemCount visit={visit} update={update} /></div>}
    </div>
  );
}

const FIT_COPY = {
  strong: "What you feel and what we saw point the same way: leaky ducts look like part of the problem. The test on sealing day measures exactly how much they leak.",
  possible: "There are signs that leaky ducts could be part of this. The test before sealing measures how much they leak.",
  weak: "We don't see much that points to your ducts. Sealing may not be what your home needs right now.",
  unknown: "Answer a few more questions and finish the walk to see what this means.",
};

// ---------------------------------------------------------------------------
// 7. Your plan and price
// ---------------------------------------------------------------------------
function Extra({ name, title, visit, update, suggested, on }) {
  const label = title + " quote ($)";
  return (
    <div style={{ borderTop: "1px solid #E2DFDA", paddingTop: 10, marginTop: 10 }}>
      <Check on={on} onChange={(v) => update((p) => ({ [name]: { ...p[name], on: v } }))}>{title}{suggested ? " (suggested by what you saw)" : ""}</Check>
      {on && <Field label={label} type="number" min="0" step="1" inputMode="numeric" value={visit[name].price} onChange={(price) => update((p) => ({ [name]: { ...p[name], price } }))} />}
    </div>
  );
}

export function SolutionScreen({ visit, update, goTo }) {
  const plan = buildPlan(visit), gaps = priceGaps(visit), heard = whatWeHeard(visit);
  const [edit, setEdit] = useState(false);
  if (plan.fit === "weak" && !visit.wantsAnyway) {
    return (
      <div>
        <SecTitle sub="Nothing we saw points clearly to your ducts.">We wouldn't recommend sealing today</SecTitle>
        <div className="panel">
          <p style={{ fontSize: 16, lineHeight: 1.6, marginBottom: 18 }}>Keep the photos. If rooms get uncomfortable or something changes, call us and we'll take another look.</p>
          <div className="chips">
            <button className="btn primary" onClick={() => { update({ outcome: "notfit" }); goTo("decide"); }}>Finish the visit</button>
            <button className="btn" onClick={() => update({ wantsAnyway: true })}>We'd still like a price</button>
          </div>
        </div>
      </div>
    );
  }
  if (visit.everyoneHere === false && !visit.priceToday) {
    return (
      <div>
        <SecTitle sub="You mentioned someone who isn't here today.">Would you like to go through the plan together?</SecTitle>
        <div className="panel">
          <p style={{ fontSize: 16, lineHeight: 1.6, marginBottom: 18 }}>We can find a time when you're both here, or go through it now. It's up to you.</p>
          <div className="chips">
            <button className="btn primary" onClick={() => { update({ outcome: "followup" }); goTo("decide"); }}>Book a time together</button>
            <button className="btn" onClick={() => update({ priceToday: true })}>See the plan today</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div>
      <SecTitle sub={heard.length ? "Built around what you told us: " + heard.join("; ").toLowerCase() + "." : "Built from what we saw today."}>Your plan</SecTitle>
      {plan.fit === "weak" && <div className="alert">Nothing here points clearly to your ducts. We'd only seal if you still want it.</div>}
      <div className="panel">
        {plan.steps.map((s, i) => (
          <div className="plan-row" key={s.id}>
            <div className="plan-n">{i + 1}</div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{s.title}{s.id === "sealing" && visit.systemCount ? ", " + systemsText(visit) : ""}</p>
              <p className="muted">{s.detail}</p>
              {s.id === "sealing" && visit.systemCount > 1 && !visit.finalPrice && <p className="muted">{fmt(PRICE_FIRST)} for the first system, {fmt(PRICE_EXTRA)} for each additional.</p>}
            </div>
            <b style={{ fontSize: 18, whiteSpace: "nowrap" }}>{s.id === "repair" ? "By others" : s.price ? fmt(s.price) : "To quote"}</b>
          </div>
        ))}
        <div className="total">
          <span style={{ fontSize: 17 }}>{plan.repair ? "Total with EG Comfort, not including the repair" : "Total"}</span>
          <b>{gaps.length ? "Not final" : fmt(planTotal(visit))}</b>
        </div>
        {!gaps.length && <p className="muted" style={{ marginTop: 8 }}>The price we confirm with you today is the price you pay EG Comfort for this plan. Any extra work is quoted first.</p>}
      </div>
      {gaps.length > 0 && <div className="alert"><b>Before you give a price:</b><ul style={{ paddingLeft: 18 }}>{gaps.map((g) => <li key={g}>{g}</li>)}</ul></div>}
      <button className="btn small" aria-expanded={edit || gaps.length > 0} onClick={() => setEdit((e) => !e)}>{edit ? "Hide plan details" : "Change the plan"}</button>
      {(edit || gaps.length > 0) && (
        <div className="panel" style={{ marginTop: 14 }}>
          <p className="q">AC systems</p>
          <SystemCount visit={visit} update={update} />
          {parseInt(visit.exactSystems, 10) >= 5 && <div style={{ marginTop: 14 }}><Field label="Confirmed sealing price, if different ($)" type="number" min={sealingPrice(visit.exactSystems)} step="1" inputMode="numeric" value={visit.finalPrice} onChange={(finalPrice) => update({ finalPrice })} hint={"List price for " + visit.exactSystems + " systems is " + fmt(sealingPrice(visit.exactSystems)) + "."} /></div>}
          <div style={{ height: 14 }} />
          <Extra name="cleaning" title="Duct cleaning" visit={visit} update={update} suggested={plan.suggestCleaning} on={plan.cleaning} />
          <Extra name="insulation" title="Attic insulation" visit={visit} update={update} suggested={plan.suggestInsulation} on={plan.insulation} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sending and sharing (used by the setter hand-off and the decision)
// ---------------------------------------------------------------------------
function saveFiles(files) {
  // Browsers drop downloads that start all at once, so space them out.
  files.forEach((f, i) => setTimeout(() => { const a = document.createElement("a"), url = URL.createObjectURL(f); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); }, i * 400));
}

function SendAndShare({ visit: full, update, blockers, handoff }) {
  const visit = forSending(full);
  const [error, setError] = useState("");
  const busy = visit.sending === "busy", key = sendKey(full);
  const changed = visit.sent && visit.sent.key !== key;
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState("");
  const problems = (visit.sent && visit.sent.problems) || [], saved = isSaved(full);
  const missingPhotos = visit.photos.length - uploaded(visit);

  async function save(contactId) {
    if (busy) return;
    if (visit.sending === "unsure" && !window.confirm("The last try may have gone through. Check the CRM first, so nothing is added twice. Save again anyway?")) return;
    update({ sending: "busy" }); setError("");
    try {
      // Photos first. Each keeps its link, so another try only sends what's missing.
      const photos = visit.photos.map((p) => ({ ...p }));
      let failed = "";
      for (const [i, p] of photos.entries()) {
        if (p.url) continue;
        setProgress("Saving photo " + (i + 1) + " of " + photos.length + "…");
        try {
          const blob = await loadPhoto(p.id);
          if (!blob) throw new Error("A photo is no longer on this device.");
          p.url = (await uploadPhoto(blob, "visit-" + visit.id + "-" + (i + 1) + "-" + p.station)).url;
          update((v) => ({ photos: v.photos.map((x) => (x.id === p.id ? { ...x, url: p.url } : x)) }));
        } catch (e) {
          if (e.status === 401) throw e;
          failed = e.message;
          if (e.offline) break;
        }
      }
      setProgress("Saving the visit…");
      const count = photos.filter((p) => p.url).length;
      const linked = contactId ? { crmContactId: contactId, crmIds: {} } : {};
      const r = await saveVisit(crmPayload({ ...full, ...linked, photos }));
      update({
        sending: null, crmContactId: r.contactId, crmIds: r.ids, crmName: [visit.customerFirstName, visit.customerLastName].filter(Boolean).join(" "),
        sent: { key, photos: count, url: r.contactUrl, noteSaved: r.noteSaved, problems: [...(failed ? ["Photos: " + count + " of " + photos.length + " saved. " + failed] : []), ...r.problems] },
      });
      setProgress("");
    } catch (e) {
      setProgress("");
      update({ sending: e.unsure ? "unsure" : null });
      if (e.match && window.confirm("The CRM already has this phone or email under " + e.match.name + ". Is this the same household?\n\nOK saves the visit there and updates the name. Cancel lets you change the phone or email.")) { retry.current = e.match.contactId; setRetryNow((n) => n + 1); return; }
      setError(e.message);
    }
  }
  // Saving to a contact the person just confirmed waits until "busy" has cleared.
  const retry = useRef(null);
  const [retryNow, setRetryNow] = useState(0);
  useEffect(() => { if (retryNow && retry.current) { const id = retry.current; retry.current = null; save(id); } }, [retryNow]); // eslint-disable-line react-hooks/exhaustive-deps

  async function emailFamily() {
    if (!window.confirm("Email this summary to " + visit.customerEmail + " from the CRM?")) return;
    setNote("Sending…");
    try { await emailSummary(visit.crmContactId, familySummary(visit)); setNote("Summary emailed to the family."); } catch (e) { setNote(e.message + (e.unsure ? " Check the CRM before sending it again." : "")); }
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); setNote(done); } catch { window.prompt("Copy this text:", text); }
  }
  async function shareSummary() {
    const text = familySummary(visit);
    if (navigator.share) {
      try { await navigator.share({ title: "EG Comfort: your home visit", text }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    copy(text, "Summary copied. Paste it into a text or email to the family.");
  }
  async function sharePhotos() {
    const files = [];
    for (let i = 0; i < visit.photos.length; i++) {
      const p = visit.photos[i], blob = await photoBlob(p);
      if (blob) files.push(new File([blob], (i + 1) + "-" + p.station + ".jpg", { type: "image/jpeg" }));
    }
    if (!files.length) { setNote("No photos were found on this device."); return; }
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); setNote("Photos shared."); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    saveFiles(files);
    setNote("Downloading " + files.length + " of " + visit.photos.length + " photos. Check they all arrived before you end the visit.");
  }

  async function shareVisit() {
    setNote("Preparing the visit…");
    try {
      const photos = [];
      for (const p of visit.photos) { const data = await photoToText(p); if (data) photos.push({ station: p.station, data }); }
      const file = new File([JSON.stringify({ app: "eg-comfort-visit", visit: { ...full, photos: [] }, photos })], "eg-visit.txt", { type: "text/plain" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else saveFiles([file]);
      update({ handedOff: key });
      setNote("Visit file ready with " + photos.length + " of " + visit.photos.length + " photos. The advisor opens it with \"Open a setter's file\". It has the family's details, so send it only to them.");
    } catch (e) { setNote(e.name === "AbortError" ? "" : "The visit file could not be shared. Tap again, or share the photos instead."); }
  }

  return (
    <div className="panel">
      <p className="q">Finish the visit</p>
      {blockers.length > 0 && <div className="alert"><b>Before you save:</b><ul style={{ paddingLeft: 18 }}>{blockers.map((b) => <li key={b}>{b}</li>)}</ul></div>}
      {visit.sent && !problems.length && !changed && <div className="ok" role="status">Saved to the CRM. {handoff && visit.outcome !== "notfit" && "The advisor will see it under Booked visits. "}<a href={visit.sent.url} target="_blank" rel="noreferrer">Open the contact</a></div>}
      {problems.length > 0 && <div className="alert" role="alert"><b>The family is saved in the CRM, but this needs attention:</b><ul style={{ paddingLeft: 18 }}>{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
      {changed && <div className="alert" role="status">This visit changed after it was saved. The CRM still has the earlier version.</div>}
      {visit.sending === "unsure" && <div className="alert" role="alert">We didn't hear back, so the visit may have been saved. Check the CRM before trying again.</div>}
      {error && <div className="alert" role="alert">{error} You can still copy the visit notes below.</div>}
      <div className="chips">
        <button className={"btn" + (saved && !problems.length ? "" : " primary")} disabled={busy || blockers.length > 0} onClick={() => save()}>{busy ? progress || "Saving…" : visit.sent ? "Save again" : "Save to CRM"}</button>
        {saved && visit.customerEmail.trim() && <button className="btn" onClick={emailFamily}>Email summary to family</button>}
        <button className="btn" onClick={shareSummary}>Share summary with family</button>
        {visit.photos.length > 0 && <button className="btn" onClick={sharePhotos}>Share photos ({visit.photos.length})</button>}
        <button className="btn" onClick={() => copy(visitNotes(visit), "Visit notes copied.")}>Copy visit notes</button>
        {handoff && visit.outcome !== "notfit" && <button className="btn" onClick={shareVisit}>{visit.handedOff === key ? "Pass the file again" : "No signal? Pass as a file"}</button>}
      </div>
      {note && <p className="muted" role="status" style={{ marginTop: 10 }}>{note}</p>}
      <p className="muted" style={{ marginTop: 12 }}>{!visit.photos.length ? "" : missingPhotos ? missingPhotos + (missingPhotos === 1 ? " photo is" : " photos are") + " only on this device until you save. " : "All photos are in the CRM. "}{handoff ? "Saving a booking may send the family the CRM calendar's confirmation." : "Any estimate stays a draft until you send it from the CRM."}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Setter: book the advisor
// ---------------------------------------------------------------------------
export function HandoffScreen({ visit, update }) {
  const plan = buildPlan(visit), notFit = visit.outcome === "notfit";
  const blockers = [...contactGaps(visit), ...(notFit ? [] : priceGaps(forSending(visit))), ...todoFor(visit, "handoff")];
  return (
    <div>
      <SecTitle sub={notFit ? "" : "Your home energy advisor goes over your photos and what we found, and gives you a plan and a price."}>{notFit ? "Thanks for having us" : "Let's set your next visit"}</SecTitle>
      {plan.fit === "weak" && !notFit && <div className="alert">Nothing we saw points clearly to your ducts. We'd only book another visit if you still want one.</div>}
      <div className="chips" style={{ marginBottom: 14 }}>
        <Chip on={!notFit} onClick={() => update({ outcome: null })}>Book the advisor</Chip>
        <Chip on={notFit} onClick={() => update({ outcome: "notfit" })}>No visit needed</Chip>
      </div>
      {!notFit && <div className="panel">
        <Field label="Day and time" type="datetime-local" value={visit.followUpAt} onChange={(followUpAt) => update({ followUpAt })} />
        <div style={{ height: 14 }} />
        <p className="q">Will everyone who decides be there?</p>
        <div className="chips">
          <Chip on={visit.everyoneHere === true} onClick={() => update({ everyoneHere: true })}>Yes</Chip>
          <Chip on={visit.everyoneHere === false} onClick={() => update({ everyoneHere: false })}>Not yet</Chip>
        </div>
        <div style={{ height: 14 }} />
        <Field label={visit.everyoneHere === false ? "Who else needs to be there?" : "Notes for the advisor"} value={visit.followUpReason} onChange={(followUpReason) => update({ followUpReason })} />
        <p className="muted" style={{ marginTop: 12 }}>So there are no surprises: sealing is {fmt(PRICE_FIRST)} for the first AC system and {fmt(PRICE_EXTRA)} for each additional system in the same home.</p>
      </div>}
      {!notFit && (!visit.systemCount || visit.systemCount >= 5) && <div className="panel"><p className="q">How many AC systems does the home have?</p><SystemCount visit={visit} update={update} /></div>}
      <SendAndShare visit={visit} update={update} blockers={blockers} handoff />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Advisor: decide
// ---------------------------------------------------------------------------
export function DecideScreen({ visit, update, openCoach }) {
  const heard = whatWeHeard(visit), found = foundIn(visit);
  const key = found.find((f) => f.effect !== "note" && visit.photos.some((p) => p.station === f.station)) || found.find((f) => visit.photos.some((p) => p.station === f.station));
  const photo = key && visit.photos.find((p) => p.station === key.station);
  const plan = buildPlan(visit), gaps = priceGaps(visit), earliest = earliestSealDate();
  const declined = plan.fit === "weak" && !visit.wantsAnyway;
  const waiting = visit.everyoneHere === false && !visit.priceToday;
  const blockers = [...contactGaps(visit), ...(visit.outcome === "notfit" ? [] : gaps), ...todoFor(visit, "decide")];
  return (
    <div>
      <SecTitle sub={!declined && visit.goal ? "You said this matters most: " + visit.goal.toLowerCase() + "." : ""}>{declined ? "Thanks for having us" : waiting ? "Let's find a time together" : "Shall we go ahead?"}</SecTitle>
      {!declined && !waiting && (
        <div className="panel">
          <div className={"finding" + (photo ? " with-photo" : "")} style={{ marginBottom: 16 }}>
            {photo && <div className="finding-photo"><Photo photo={photo} alt={key.stationTitle} /></div>}
            <div style={{ fontSize: 16, lineHeight: 1.6 }}>
              {heard.length > 0 && <p><b>You told us:</b> {heard[0].charAt(0).toLowerCase() + heard[0].slice(1)}{visit.howLong ? ", " + visit.howLong.toLowerCase() : ""}.</p>}
              {found.length > 0 && <p style={{ marginTop: 8 }}><b>We saw:</b> {(key || found[0]).label.toLowerCase()}.</p>}
            </div>
          </div>
          <div className="total" style={{ paddingTop: 0 }}><span style={{ fontSize: 17 }}>{plan.steps.filter((s) => s.id !== "repair").map((s) => s.title).join(" + ")}{plan.repair ? ", not including the repair" : ""}</span><b>{gaps.length ? "Not final" : fmt(planTotal(visit))}</b></div>
        </div>
      )}
      <div className="chips" style={{ marginBottom: 14 }}>
        {!declined && !waiting && <button className={"btn" + (visit.outcome && visit.outcome !== "sold" ? "" : " primary")} aria-pressed={visit.outcome === "sold"} onClick={() => update({ outcome: "sold" })}>{visit.outcome === "sold" ? "✓ " : ""}Yes, let's do it</button>}
        <Chip on={visit.outcome === "followup"} onClick={() => update({ outcome: "followup" })}>{waiting ? "Book a time together" : "We need more time"}</Chip>
        <Chip on={visit.outcome === "notfit"} onClick={() => update({ outcome: "notfit" })}>{declined ? "Nothing for now" : "Not for us"}</Chip>
      </div>

      {visit.outcome === "sold" && (
        <>
          <div className="panel">
            <p className="q">How would you like to pay?</p>
            <div className="chips">
              <Chip on={visit.payment === "full"} onClick={() => update({ payment: "full" })}>Pay in full</Chip>
              <Chip on={visit.payment === "monthly"} onClick={() => update({ payment: "monthly" })}>Ask about monthly payments</Chip>
            </div>
            {visit.payment === "monthly" && <p className="muted" style={{ marginTop: 10 }}>We'll send you the lender's actual terms before you commit to financing. We can't quote a monthly payment today.</p>}
          </div>
          <div className="panel">
            <p className="q">Your sealing day</p>
            {plan.repair ? <p className="muted">We set the date once the duct repair is finished.</p>
              : <Field label="Preferred date" type="date" min={earliest} value={visit.sealDate} onChange={(sealDate) => update({ sealDate, sealDateLater: false })} hint={"From " + when(earliest) + ", after the three-business-day cancellation period. We confirm the date with the technicians."} />}
            {!plan.repair && <Check on={visit.sealDateLater} onChange={(sealDateLater) => update({ sealDateLater, sealDate: "" })}>Date to be confirmed later</Check>}
            {visit.sealDate && visit.sealDate < earliest && !plan.repair && <div className="alert" style={{ marginTop: 10 }}>That date falls inside the cancellation period. Pick a later one.</div>}
          </div>
          <div className="panel">
            <p className="q">Paperwork</p>
            <Check on={visit.agreementSigned} onChange={(agreementSigned) => update({ agreementSigned })}>The written agreement is signed and the family has a copy</Check>
            <Check on={visit.cancelNotice} onChange={(cancelNotice) => update({ cancelNotice })}>We told the family out loud that they can cancel, and gave them two completed copies of the cancellation notice with the deadline date</Check>
            <p className="muted">This app records that it was done. It is not the agreement.</p>
          </div>
        </>
      )}
      {visit.outcome === "followup" && (
        <div className="panel">
          {!waiting && <>
            <p className="q">What would you like to think through?</p>
            <div className="chips" style={{ marginBottom: 18 }}>
              {[["price", "The price"], ["works", "Whether it will work"], ["think", "The timing"], ["spouse", "Talking it over at home"], ["bids", "Other quotes"]].map(([cid, l]) => (
                <Chip key={cid} on={visit.concerns[cid]} onClick={() => { const on = !visit.concerns[cid]; update((v) => ({ concerns: { ...v.concerns, [cid]: on } })); if (on) openCoach(cid); }}>{l}</Chip>
              ))}
            </div>
          </>}
          <p className="q">When should we talk next?</p>
          <div className="grid2">
            <Field label="Day and time" type="datetime-local" value={visit.followUpAt} onChange={(followUpAt) => update({ followUpAt })} />
            <Field label="What's still open?" value={visit.followUpReason} onChange={(followUpReason) => update({ followUpReason })} />
          </div>
        </div>
      )}
      {visit.outcome === "notfit" && (
        <div className="panel"><p style={{ fontSize: 16, lineHeight: 1.6, marginBottom: 14 }}>That's completely fine. We'll send you the photos and what we found.</p><Field label="Reason (for our notes)" value={visit.followUpReason} onChange={(followUpReason) => update({ followUpReason })} /></div>
      )}
      {visit.outcome && <SendAndShare visit={visit} update={update} blockers={[...blockers, ...(visit.outcome === "sold" && visit.sealDate && visit.sealDate < earliest && !plan.repair ? ["Move the sealing date past the cancellation period"] : [])]} />}
    </div>
  );
}
