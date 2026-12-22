import { useEffect, useState } from "react";
import "./SavingsEstimator.css";
import { BANDS, estimateSavings, conditionFromPhotos, customerMessage } from "./savings";
import { prepareFile, batches } from "./uploadFiles";

// Staff tool at #/savings. Upload -> check what was read -> range + message.
// Files and results live in this browser tab only; nothing is saved.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const UNITS = { electric: ["kWh"], gas: ["CCF", "MCF", "therms"] };
const CODE_KEY = "eg-estimator-code";
const NO_PLAN = { solar: false, credits: false };
const BILL_PAGES = 10;
const MAX_PHOTOS = 20;

const FLAG_TEXT = {
  budget_or_average_billing: "Budget or average billing: the amount due isn't what this month cost. Check the charges below.",
  past_due_included: "The bill includes a past-due balance. Make sure the charges below leave it out.",
  estimated_reading: "The meter reading was estimated, so this month's usage may be off.",
  solar_or_buyback: "The home has solar or buyback credits.",
  bill_credit_or_tiered_plan: "The electric plan has bill credits or tiers.",
  free_usage_periods: "The electric plan has free nights or weekends.",
  pages_missing: "Some pages of the bill are missing.",
  hard_to_read: "Parts of the bill were hard to read. Check every number.",
};
const SIGN_TEXT = {
  disconnected_duct: "Disconnected duct (reconnect by hand before sealing)",
  open_gap_or_hole: "Open gap or hole",
  torn_inner_liner: "Torn inner liner",
  failed_tape_at_joint: "Failed tape at a joint",
  open_plenum_seam: "Open plenum seam",
  dirt_streaks_at_joint: "Dirt streaks at a joint",
  crushed_or_kinked_duct: "Crushed or kinked duct (sealing won't fix this)",
  torn_outer_jacket: "Torn outer jacket (sealing won't fix this)",
  mastic_or_sealant_present: "Sealant already present",
};
const WHERE_TEXT = {
  supply_plenum: "supply plenum", return_plenum: "return plenum", air_handler: "at the air handler",
  trunk_or_junction_box: "trunk or junction box", branch_duct: "branch duct", register_boot: "at a vent boot",
};
const RETAKE_TEXT = {
  attic_ducts: "the ducts in the attic",
  plenum_and_air_handler: "the air handler and the large boxes attached to it",
  closer_or_brighter: "closer or brighter shots of the duct joints",
};
const METHOD_TEXT = { history: "12-month usage", scaled: "Scaled from a few months", size: "Home size only" };

const emptyService = (fuel) => ({ unit: UNITS[fuel][0], usage: "", periodEnd: "", periodDays: "", currentCharges: "", fixedCharges: "", months: {}, source: "none" });
const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
const text = (n) => (n == null ? "" : String(n));
// Accepts "2,100" and "$171.40". null when blank or not a number.
const num = (s) => { const t = String(s).replace(/[$,\s]/g, ""); return t === "" || !(Number(t) >= 0) ? null : Number(t); };
const isBad = (s) => String(s || "").trim() !== "" && num(s) == null;

// Form fields for one service <-> the shape savings.js and the API use.
function toForm(s) {
  const months = {};
  s.history.forEach((h) => { months[h.month] = String(h.usage); });
  return { unit: s.unit, usage: text(s.usage), periodEnd: s.periodEnd || "", periodDays: text(s.periodDays), currentCharges: text(s.currentCharges), fixedCharges: text(s.fixedCharges), months, source: s.historySource };
}
function toService(f) {
  const history = Object.keys(f.months).filter((m) => num(f.months[m]) != null).map((month) => ({ month, usage: num(f.months[month]) }));
  if (num(f.usage) == null && !history.length) return null;
  return { unit: f.unit, usage: num(f.usage), periodEnd: f.periodEnd || null, periodDays: num(f.periodDays) || null, currentCharges: num(f.currentCharges), fixedCharges: num(f.fixedCharges), history, historySource: f.source };
}

// The 12 months to show: ending with the bill's month, else the latest known.
function monthKeys(f) {
  const known = Object.keys(f.months).sort();
  const last = [f.periodEnd.slice(0, 7) || new Date().toISOString().slice(0, 7), known[known.length - 1] || ""].sort().pop();
  const end = Number(last.slice(0, 4)) * 12 + Number(last.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, i) => { const n = end - 11 + i; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; });
}

async function post(path, files, code) {
  let resp;
  try {
    resp = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "x-access-code": code }, body: JSON.stringify({ files }) });
  } catch (e) {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data) throw new Error((data && data.message) || "The file reader didn't answer. Try again.");
  return data;
}

async function readBillFiles(files, code) {
  const prepared = await Promise.all(files.map((f) => prepareFile(f, { maxEdge: 2400 })));
  const groups = batches(prepared, BILL_PAGES);
  if (groups.length > 1) throw new Error("That bill is too large to read at once. Upload just the pages with the charges and the usage chart.");
  return post("/api/read-bill", groups[0], code);
}

async function readPhotoFiles(files, code) {
  const prepared = await Promise.all(files.map((f) => prepareFile(f, { maxEdge: 1600 })));
  const groups = batches(prepared, 8);
  const results = await Promise.all(groups.map((g) => post("/api/review-photos", g, code)));
  const out = { photos: [], signs: [], ductLocation: "cannot_tell", retake: [] };
  let offset = 0;
  const places = [];
  results.forEach((r, i) => {
    const shift = offset;
    out.photos.push(...r.photos.map((p) => ({ ...p, photo: p.photo + shift })));
    out.signs.push(...r.signs.map((s) => ({ ...s, photo: s.photo + shift })));
    if (r.ductLocation !== "cannot_tell") places.push(r.ductLocation);
    offset += groups[i].length;
  });
  // Batches that disagree about where the ducts are leave it to staff.
  if (places.length && places.every((p) => p === places[0])) out.ductLocation = places[0];
  // Ask for a retake only when no batch had what it needed.
  out.retake = Object.keys(RETAKE_TEXT).filter((k) => results.every((r) => r.retake.includes(k)));
  return out;
}

function Drop({ title, hint, accept, files, onChange, max, disabled }) {
  const [over, setOver] = useState(false);
  const addFiles = (list) => onChange(files.concat(Array.from(list)).slice(0, max));
  return (
    <div>
      <label className={"est-drop" + (over ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) addFiles(e.dataTransfer.files); }}>
        <strong>{title}</strong><span>{hint}</span>
        <input type="file" multiple disabled={disabled} accept={accept} aria-label={title} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </label>
      {files.length > 0 && (
        <ul className="est-files">
          {files.map((f, i) => (
            <li key={i}><span>{i + 1}. {f.name}</span><button type="button" className="link" disabled={disabled} aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>Remove</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, hint, ...props }) {
  const bad = props.inputMode && isBad(props.value);
  return <label className="f">{label}<input {...props} aria-invalid={bad || undefined} />{bad ? <small className="bad">Enter a number</small> : hint && <small>{hint}</small>}</label>;
}

function BillForm({ fuel, form, setForm }) {
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const keys = monthKeys(form);
  const filled = keys.filter((k) => num(form.months[k] || "") != null).length;
  return (
    <div className="est-stack">
      <h3>{fuel === "electric" ? "Electric bill" : "Gas bill"}</h3>
      <div className="est-grid">
        <Field label={`Usage this bill (${form.unit})`} inputMode="decimal" value={form.usage} onChange={set("usage")} />
        {UNITS[fuel].length > 1 && (
          <label className="f">Unit<select value={form.unit} onChange={set("unit")}>{UNITS[fuel].map((u) => <option key={u}>{u}</option>)}</select></label>
        )}
        <Field label="Last day of billing period" type="date" value={form.periodEnd} onChange={set("periodEnd")} />
        <Field label="Days in period" inputMode="numeric" value={form.periodDays} onChange={set("periodDays")} />
        <Field label={`This month's ${fuel} charges ($)`} hint="Leave out past-due amounts" inputMode="decimal" value={form.currentCharges} onChange={set("currentCharges")} />
        <Field label="Fixed charges in that ($)" hint="Customer or base charge" inputMode="decimal" value={form.fixedCharges} onChange={set("fixedCharges")} />
      </div>
      <details open={filled > 0}>
        <summary>Usage by month ({filled} of 12 filled in)</summary>
        <div className="est-stack" style={{ marginTop: 12 }}>
          {form.source === "read_from_chart" && <p className="est-warn">These were read off the bill's bar chart, so they're approximate. Compare them with the chart.</p>}
          <div className="est-months">
            {keys.map((k) => (
              <Field key={k} label={`${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`} inputMode="decimal" value={form.months[k] || ""}
                onChange={(e) => setForm({ ...form, months: { ...form.months, [k]: e.target.value } })} />
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}

function Result({ result, sentPhotos }) {
  const [name, setName] = useState("");
  const [copied, setCopied] = useState("");
  const message = customerMessage(result, { firstName: name.trim(), sentPhotos });
  const [draft, setDraft] = useState({ from: "", text: "" });
  // Staff edits stick until the numbers or name change.
  const shown = draft.from === message ? draft.text : message;
  const copy = async () => {
    try { await navigator.clipboard.writeText(shown); setCopied("Copied"); }
    catch (e) { setCopied("Couldn't copy. Select the text and copy it."); }
    setTimeout(() => setCopied(""), 4000);
  };
  if (!result.ok) {
    return (
      <section className="est-sec est-stack" aria-live="polite">
        <h2>Not enough to estimate yet</h2>
        <ul className="est-list">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    );
  }
  const confidence = { good: "Good: a year of usage, the bill's own rates and a confirmed duct condition", medium: "Medium: some numbers are approximate or filled in with typical DFW figures", low: "Low: use this only as a rough first look" }[result.confidence];
  return (
    <>
      <section className="est-sec est-stack" aria-live="polite">
        <h2>Likely savings from sealing, per year</h2>
        <p className="est-range">{result.high === 0 ? "Little or none" : result.low > 0 ? `${usd(result.low)} – ${usd(result.high)}` : `Up to ${usd(result.high)}`}</p>
        <p><strong>Confidence.</strong> {confidence}.</p>
        <div className="est-tablewrap">
          <table>
            <thead><tr><th scope="col">Part</th><th scope="col">Costs now, per year</th><th scope="col">Likely savings</th><th scope="col">Based on</th></tr></thead>
            <tbody>
              {result.parts.map((p) => (
                <tr key={p.key}><td>{p.label} ({p.fuel})</td><td>{usd(p.cost[0])} – {usd(p.cost[1])}</td><td>{usd(p.savings[0])} – {usd(p.savings[1])}</td><td>{METHOD_TEXT[p.method]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.notes.length > 0 && <ul className="est-list">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      </section>
      {message && <section className="est-sec est-stack">
        <h2>Message for the customer</h2>
        <Field label="First name (optional)" value={name} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 280 }} />
        <textarea aria-label="Message for the customer" value={shown} onChange={(e) => setDraft({ from: message, text: e.target.value })} />
        <div className="est-row"><button type="button" className="primary" onClick={copy}>Copy message</button><span role="status">{copied}</span></div>
      </section>}
    </>
  );
}

export default function SavingsEstimator() {
  const [code, setCode] = useState(() => { try { return sessionStorage.getItem(CODE_KEY) || ""; } catch (e) { return ""; } });
  const [electricFiles, setElectricFiles] = useState([]);
  const [gasFiles, setGasFiles] = useState([]);
  const [photoFiles, setPhotoFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [electric, setElectric] = useState(emptyService("electric"));
  const [gas, setGas] = useState(emptyService("gas"));
  const [flags, setFlags] = useState([]); // [{ bill, flag }]
  const [plan, setPlan] = useState(NO_PLAN);
  const [done, setDone] = useState({}); // slot -> the file list last read
  const [asking, setAsking] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [review, setReview] = useState(null);
  const [home, setHome] = useState({ heating: "gas", sqft: "", pool: false });
  const [condition, setCondition] = useState("unknown");
  const [open, setOpen] = useState(false);

  const slots = [
    { key: "electric", label: "Electric bill", files: electricFiles, read: readBillFiles },
    { key: "gas", label: "Gas bill", files: gasFiles, read: readBillFiles },
    { key: "photos", label: "Photos", files: photoFiles, read: readPhotoFiles },
  ];
  // Files not read yet. Slots already read are left alone, so staff corrections
  // survive when something is added later.
  const changed = slots.filter((s) => s.files.length && s.files !== done[s.key]);
  const anyFiles = slots.some((s) => s.files.length);

  // Every file in a slot swapped for different ones may mean a new customer.
  function start() {
    const swapped = changed.some((s) => done[s.key] && !s.files.some((f) => done[s.key].includes(f)));
    if (swapped) setAsking(true); else read();
  }

  async function read() {
    setAsking(false);
    setBusy(true);
    setErrors([]);
    try { sessionStorage.setItem(CODE_KEY, code); } catch (e) { /* private browsing */ }
    const results = await Promise.allSettled(changed.map((s) => s.read(s.files, code)));
    const problems = [];
    const finished = {};
    const found = {};
    let nextFlags = flags;
    results.forEach((r, i) => {
      const { key, label, files } = changed[i];
      if (r.status === "rejected") { problems.push(`${label}: ${r.reason.message}`); return; }
      if (key === "photos") {
        finished[key] = files;
        setReview(r.value);
        setCondition(conditionFromPhotos(r.value));
        return;
      }
      if (!r.value.isUtilityBill) { problems.push(`${label}: that doesn't look like an electric or gas bill.`); return; }
      finished[key] = files;
      const own = r.value.services.filter((s) => s.fuel === key);
      if (!own.length) problems.push(`${label}: no ${key} service was found on it.`);
      if (own.length > 1) problems.push(`${label}: it lists more than one ${key} meter. Only the first was used.`);
      if (own.length) found[key] = { service: own[0], own: true };
      // One statement can carry both fuels; a bill added for that fuel wins.
      const other = r.value.services.find((s) => s.fuel !== key);
      const otherSlot = key === "electric" ? "gas" : "electric";
      if (other && !found[other.fuel] && !done[otherSlot]) found[other.fuel] = { service: other, own: false };
      nextFlags = nextFlags.filter((f) => f.bill !== key).concat(r.value.flags.map((flag) => ({ bill: key, flag })));
      // Pricing flags count only from a statement that has electric service.
      if (r.value.services.some((s) => s.fuel === "electric")) {
        setPlan({ solar: r.value.flags.includes("solar_or_buyback"), credits: r.value.flags.includes("bill_credit_or_tiered_plan") || r.value.flags.includes("free_usage_periods") });
      }
    });
    if (found.electric) setElectric(toForm(found.electric.service));
    if (found.gas) setGas(toForm(found.gas.service));
    setFlags(nextFlags);
    setDone({ ...done, ...finished });
    setErrors(problems);
    if (Object.keys(finished).length) setOpen(true);
    setBusy(false);
  }

  function clearResults() {
    setElectric(emptyService("electric")); setGas(emptyService("gas"));
    setFlags([]); setPlan(NO_PLAN); setReview(null); setCondition("unknown"); setOpen(false);
    setHome({ heating: "gas", sqft: "", pool: false }); setErrors([]); setDone({}); setAsking(false);
  }

  // The swapped-in files belong to someone else: keep only those.
  function readAsNewCustomer() {
    const keep = changed.map((s) => s.key);
    if (!keep.includes("electric")) setElectricFiles([]);
    if (!keep.includes("gas")) setGasFiles([]);
    if (!keep.includes("photos")) setPhotoFiles([]);
    clearResults();
    setFresh(true);
  }

  // Runs the read once the cleared state above is in place.
  useEffect(() => { if (fresh) { setFresh(false); read(); } }); // eslint-disable-line react-hooks/exhaustive-deps

  function reset() {
    setElectricFiles([]); setGasFiles([]); setPhotoFiles([]);
    clearResults();
    window.scrollTo(0, 0);
  }

  const result = open && estimateSavings({
    home: { heating: home.heating, sqft: num(home.sqft), pool: home.pool },
    electric: toService(electric), gas: toService(gas), condition,
    flags: [plan.solar && "solar_or_buyback", plan.credits && "bill_credit_or_tiered_plan"]
      .concat(flags.map((f) => f.flag).filter((f) => ["hard_to_read", "estimated_reading", "pages_missing"].includes(f))).filter(Boolean),
  });

  return (
    <div className="est">
      <header className="est-top"><div><span>EG Comfort</span><a href="#/">Sales presentation</a></div></header>
      <main className="est-main">
        <h1>Savings estimate from bills and photos</h1>
        <p className="est-sub">Add what the customer sent. You'll check the numbers before anything goes back to them. Files aren't saved.</p>

        <section className="est-sec est-stack">
          <h2>1. Add files</h2>
          <div className="est-drops">
            <Drop title="Electric bill" hint="PDF or photos, every page. The usage chart matters most." accept="image/*,.heic,.heif,application/pdf" files={electricFiles} disabled={busy} onChange={setElectricFiles} max={BILL_PAGES} />
            <Drop title="Gas bill" hint="PDF or photos. Skip it if the home is all-electric." accept="image/*,.heic,.heif,application/pdf" files={gasFiles} disabled={busy} onChange={setGasFiles} max={BILL_PAGES} />
            <Drop title="Customer photos" hint={`Attic ducts, air handler, vents. Up to ${MAX_PHOTOS}.`} accept="image/*,.heic,.heif" files={photoFiles} disabled={busy} onChange={setPhotoFiles} max={MAX_PHOTOS} />
          </div>
          <Field label="Staff access code" type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} style={{ maxWidth: 280 }} />
          <div className="est-row">
            <button type="button" className="primary" disabled={busy || asking || !changed.length || !code} onClick={start}>{busy ? "Reading files…" : open ? "Read new files" : "Read files"}</button>
            {!open && <button type="button" disabled={busy} onClick={() => setOpen(true)}>Type the numbers in instead</button>}
            {(open || anyFiles) && <button type="button" disabled={busy} onClick={reset}>New customer</button>}
            <span role="status">{busy ? "This usually takes under a minute." : ""}</span>
          </div>
          {asking && (
            <div className="est-warn est-stack" role="alert">
              <p>You replaced files that were already read. Are the new ones for the same customer?</p>
              <div className="est-row"><button type="button" onClick={read}>Same customer</button><button type="button" onClick={readAsNewCustomer}>New customer</button></div>
            </div>
          )}
          {errors.length > 0 && <div className="est-err" role="alert">{errors.map((e) => <p key={e}>{e}</p>)}</div>}
        </section>

        {open && !busy && (
          <>
            <section className="est-sec est-stack">
              <h2>2. Check the numbers</h2>
              <p className="est-sub">Compare these with the bills. The estimate updates as you type.</p>
              {flags.length > 0 && <div className="est-warn">{flags.map((f) => <p key={f.bill + f.flag}><strong>{f.bill === "gas" ? "Gas bill" : "Electric bill"}.</strong> {FLAG_TEXT[f.flag]}</p>)}</div>}
              <div className="est-grid">
                <label className="f">Heating<select value={home.heating} onChange={(e) => setHome({ ...home, heating: e.target.value })}>
                  <option value="gas">Gas furnace</option><option value="electric">Electric or heat pump</option><option value="other">Propane or other</option>
                </select></label>
                <Field label="Square feet" inputMode="numeric" value={home.sqft} onChange={(e) => setHome({ ...home, sqft: e.target.value })} />
                <label className="f" style={{ alignSelf: "center" }}><input type="checkbox" checked={home.pool} onChange={(e) => setHome({ ...home, pool: e.target.checked })} />Has a pool</label>
                <label className="f" style={{ alignSelf: "center" }}><input type="checkbox" checked={plan.solar} onChange={(e) => setPlan({ ...plan, solar: e.target.checked })} />Has solar</label>
                <label className="f" style={{ alignSelf: "center" }}><input type="checkbox" checked={plan.credits} onChange={(e) => setPlan({ ...plan, credits: e.target.checked })} />Electric plan has bill credits, tiers or free hours</label>
              </div>
              <BillForm fuel="electric" form={electric} setForm={setElectric} />
              {home.heating === "gas" && <BillForm fuel="gas" form={gas} setForm={setGas} />}
            </section>

            <section className="est-sec est-stack">
              <h2>3. Confirm the duct condition</h2>
              {review ? (
                <>
                  {review.signs.length > 0
                    ? <ul className="est-list">{review.signs.map((s, i) => <li key={i}>Photo {s.photo}: {SIGN_TEXT[s.sign]}{WHERE_TEXT[s.where] ? `, ${WHERE_TEXT[s.where]}` : ""}{s.certainty === "possible" ? " (possible, look closer)" : ""}</li>)}</ul>
                    : <p>No duct problems are visible in the photos. That doesn't rule out leaks; only the leakage test does.</p>}
                  {review.retake.length > 0 && <p className="est-warn">Worth asking the customer for: {review.retake.map((k) => RETAKE_TEXT[k]).join("; ")}.</p>}
                </>
              ) : <p className="est-sub">No photos were reviewed. Choose what you know about the ducts.</p>}
              <label className="f" style={{ maxWidth: 420 }}>Duct condition<select value={condition} onChange={(e) => setCondition(e.target.value)}>
                {Object.keys(BANDS).map((k) => <option key={k} value={k}>{BANDS[k].label}</option>)}
              </select></label>
            </section>

            <Result result={result} sentPhotos={Boolean(review)} />
          </>
        )}
      </main>
    </div>
  );
}
