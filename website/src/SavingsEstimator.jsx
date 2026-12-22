import { useEffect, useState } from "react";
import { estimateSavings, ductCondition, rangeText, spendText, coversText, summaryText, DISCLAIMER } from "./lib/savings.js";
import { prepareFile, batches } from "./lib/uploadFiles.js";
import { AC_SYSTEM_CHOICES } from "./lib/leadForm.js";

// The calculator on /savings-estimate. All math runs in the browser. Files go
// to /api/read-bill and /api/review-photos only when the visitor presses the
// button, and nothing is stored on either side.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const UNITS = { electric: ["kWh"], gas: ["CCF", "MCF", "therms"] };
const BILL_PAGES = 10;
const MAX_PHOTOS = 8;
const IMAGES = "image/*,.heic,.heif";

const FLAG_TEXT = {
  budget_or_average_billing: "You're on budget or average billing, so the amount due isn't what this month cost. Check the charges below.",
  past_due_included: "The bill includes a past-due balance. Leave it out of the charges below.",
  estimated_reading: "The meter reading was estimated, so this month's usage may be off.",
  pages_missing: "Some pages of the bill seem to be missing.",
  hard_to_read: "Parts of the bill were hard to read. Please check every number.",
};
const SHAKY = ["estimated_reading", "pages_missing", "hard_to_read"];
const SIGN_TEXT = {
  disconnected_duct: "A duct that may be disconnected", open_gap_or_hole: "A gap or hole", torn_inner_liner: "A torn duct liner",
  failed_tape_at_joint: "Tape coming loose at a joint", open_plenum_seam: "An open seam on the main duct box",
  dirt_streaks_at_joint: "Dirt streaks at a joint", crushed_or_kinked_duct: "A crushed or kinked duct (needs a repair, not sealing)",
  torn_outer_jacket: "A torn outer jacket (needs a repair, not sealing)", mastic_or_sealant_present: "Sealant already in place",
};
const METHOD_TEXT = { history: "12 months of usage", scaled: "A few months, scaled up", size: "Home size only" };
const CONFIDENCE_TEXT = {
  good: "Good. We used a year of usage and your own rates.",
  medium: "Medium. Some numbers are approximate or use typical local figures.",
  low: "Low. Treat the numbers as a rough first look.",
};

const EMPTY_HOME = { heating: "", systems: "", acAge: "unknown", sqft: "", ducts: "unknown", history: "unknown", pool: false };
const EMPTY_PLAN = { solar: false, credits: false };
const NO_FILES = { electric: [], gas: [], photos: [] };
const emptyBill = (fuel) => ({ unit: UNITS[fuel][0], usage: "", periodEnd: "", periodDays: "", currentCharges: "", fixedCharges: "", months: {}, source: "none" });

const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
const text = (n) => (n == null ? "" : String(n));
// Accepts "2,100" and "$171.40". null when blank or not a number.
const num = (s) => { const t = String(s ?? "").replace(/[$,\s]/g, ""); return t === "" || !(Number(t) >= 0) ? null : Number(t); };
const isBad = (s) => String(s ?? "").trim() !== "" && num(s) == null;

function toForm(s) {
  return {
    unit: s.unit, usage: text(s.usage), periodEnd: s.periodEnd || "", periodDays: text(s.periodDays), currentCharges: text(s.currentCharges),
    fixedCharges: text(s.fixedCharges), months: Object.fromEntries(s.history.map((h) => [h.month, String(h.usage)])), source: s.historySource,
  };
}
function toService(f) {
  const history = Object.keys(f.months).filter((m) => num(f.months[m]) != null).map((month) => ({ month, usage: num(f.months[month]) }));
  if (num(f.usage) == null && !history.length) return null;
  return { unit: f.unit, usage: num(f.usage), periodEnd: f.periodEnd || null, periodDays: num(f.periodDays) || null, currentCharges: num(f.currentCharges), fixedCharges: num(f.fixedCharges), history, historySource: f.source };
}

// The 12 months to show, ending with the bill's month (or this month).
function monthKeys(f) {
  const known = Object.keys(f.months).sort();
  const last = [f.periodEnd.slice(0, 7) || new Date().toISOString().slice(0, 7), known[known.length - 1] || ""].sort().pop();
  const end = Number(last.slice(0, 4)) * 12 + Number(last.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, i) => { const n = end - 11 + i; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; });
}

// What was read, in one line, so mistakes are easy to spot.
function readSummary(name, s) {
  const n = s.history.length;
  const chart = s.historySource === "read_from_chart" ? " (read from the chart, so approximate)" : "";
  return [
    `${name} bill: ${s.usage == null ? "usage not found" : `${s.usage.toLocaleString("en-US")} ${s.unit}`}`,
    s.currentCharges == null ? "charges not found" : `$${s.currentCharges.toLocaleString("en-US")}`,
    n ? `${n} month${n === 1 ? "" : "s"} of usage${chart}` : "no usage chart found",
  ].join(", ");
}

async function post(path, files) {
  let resp;
  try {
    resp = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files }) });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data) throw new Error((data && data.message) || "That didn't work. Try again, or type your numbers in.");
  return data;
}

async function readFiles(key, files) {
  const photos = key === "photos";
  const prepared = await Promise.all(files.map((f) => prepareFile(f, { maxEdge: photos ? 1600 : 2400 })));
  const groups = batches(prepared, BILL_PAGES);
  if (groups.length > 1) throw new Error(photos ? "Those photos are too large together. Remove one or two and try again." : "That bill is too large. Add just the pages with the charges and the usage chart.");
  return post(photos ? "/api/review-photos" : "/api/read-bill", groups[0]);
}

function Field({ label, hint, ...props }) {
  const bad = props.inputMode && isBad(props.value);
  return <label className="f">{label}<input {...props} aria-invalid={bad || undefined} />{bad ? <small className="bad">Enter a number</small> : hint && <small>{hint}</small>}</label>;
}

function Pick({ label, hint, value, onChange, options }) {
  return (
    <label className="f">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Check({ label, checked, onChange }) {
  return <label className="f check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

function Drop({ title, hint, button, accept, files, onChange, max, disabled }) {
  const [over, setOver] = useState(false);
  const add = (list) => onChange(files.concat(Array.from(list)).slice(0, max));
  return (
    <div>
      <label className={"est-drop" + (over ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) add(e.dataTransfer.files); }}>
        <strong>{title}</strong><span>{hint}</span>
        <b className={"est-pick" + (files.length ? " more" : "")} aria-hidden="true">{files.length ? "Add another page or photo" : button}</b>
        <input type="file" multiple disabled={disabled} accept={accept} aria-label={title} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </label>
      {files.length > 0 && (
        <ul className="est-files">
          {files.map((f, i) => (
            <li key={i}><span>{f.name}</span><button type="button" className="linkish" disabled={disabled} aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>Remove</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BillForm({ fuel, form, setForm }) {
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const keys = monthKeys(form);
  const filled = keys.filter((k) => num(form.months[k]) != null).length;
  return (
    <fieldset className="est-stack">
      <legend>{fuel === "electric" ? "Electric bill" : "Gas bill"}</legend>
      <div className="est-grid">
        <Field label={`Usage on this bill (${form.unit})`} inputMode="decimal" value={form.usage} onChange={set("usage")} />
        {UNITS[fuel].length > 1 && <Pick label="Unit" value={form.unit} onChange={(v) => setForm({ ...form, unit: v })} options={UNITS[fuel].map((u) => [u, u])} />}
        <Field label="Last day of billing period" type="date" value={form.periodEnd} onChange={set("periodEnd")} />
        <Field label="Days in the period" inputMode="numeric" value={form.periodDays} onChange={set("periodDays")} placeholder="30" />
        <Field label={`This month's ${fuel} charges ($)`} hint="Leave out any past-due amount" inputMode="decimal" value={form.currentCharges} onChange={set("currentCharges")} />
        <Field label="Fixed charges in that ($)" hint="Customer or base charge, if shown" inputMode="decimal" value={form.fixedCharges} onChange={set("fixedCharges")} />
      </div>
      <h3>Usage by month ({filled} of 12)</h3>
      <p className="muted">From the usage chart on your bill or your online account. This matters most, so fill in what you can.</p>
      {form.source === "read_from_chart" && <p className="est-warn">We read these from the bar chart, so they're approximate. Please compare them with your bill.</p>}
      <div className="est-months">
        {keys.map((k) => (
          <Field key={k} label={`${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`} inputMode="decimal" value={form.months[k] || ""}
            onChange={(e) => setForm({ ...form, months: { ...form.months, [k]: e.target.value } })} />
        ))}
      </div>
    </fieldset>
  );
}

function Result({ result, systems }) {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(summaryText(result)); setCopied("Copied"); }
    catch { setCopied("Your browser blocked copying."); }
    setTimeout(() => setCopied(""), 4000);
  };
  if (!result.ok) {
    return (
      <section className="card est-stack" aria-live="polite">
        <h2>We need a little more</h2>
        <ul>{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    );
  }
  const n = systems ? (systems === "5+" ? "5" : systems) : "";
  return (
    <section className="card est-stack est-result" aria-live="polite">
      <h2>What {coversText(result)} costs you now</h2>
      <p className="est-spend">{spendText(result)}<small> a year</small></p>
      <p className="muted">Our estimate from your bills. It leaves out lights, appliances, hot water and fixed charges.</p>
      <h3>Estimated savings from sealing your ducts</h3>
      <p className="est-range">{rangeText(result)}{result.high > 0 && <small> a year</small>}</p>
      <p><strong>Quality of your bill data:</strong> {CONFIDENCE_TEXT[result.confidence]}</p>
      <div className="est-scroll">
        <table>
          <thead><tr><th scope="col">Part</th><th scope="col">You spend now</th><th scope="col">Estimated savings</th><th scope="col">Based on</th></tr></thead>
          <tbody>
            {result.parts.map((p) => (
              <tr key={p.key}><th scope="row">{p.label}</th><td>{usd(p.cost[0])} – {usd(p.cost[1])}</td><td>{usd(p.savings[0])} – {usd(p.savings[1])}</td><td>{METHOD_TEXT[p.method]}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.notes.length > 0 && <ul>{result.notes.map((x) => <li key={x}>{x}</li>)}</ul>}
      <p className="muted">{DISCLAIMER}</p>
      <div className="row">
        <a className="btn btn-p" href={n ? `/?systems=${n}#cta` : "/#cta"}>Get Your Price</a>
        <button type="button" className="btn btn-g" onClick={copy}>Copy this estimate</button>
        <span role="status">{copied}</span>
      </div>
    </section>
  );
}

export default function SavingsEstimator() {
  const [canRead, setCanRead] = useState(null); // null until the server answers
  const [home, setHome] = useState(EMPTY_HOME);
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [files, setFiles] = useState(NO_FILES);
  const [done, setDone] = useState({}); // slot -> the file list last read
  const [electric, setElectric] = useState(() => emptyBill("electric"));
  const [gas, setGas] = useState(() => emptyBill("gas"));
  const [flags, setFlags] = useState([]); // [{ bill, flag }]
  const [review, setReview] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/read-bill").then((r) => r.json()).then((d) => d.enabled === true).catch(() => false).then((on) => { if (live) setCanRead(on); });
    return () => { live = false; };
  }, []);

  const set = (k) => (v) => setHome((h) => ({ ...h, [k]: v }));
  const slots = [["electric", "Electric bill"], ["gas", "Gas bill"], ["photos", "Photos"]];
  // Only new files are read, so corrections survive when one is added later.
  const changed = slots.filter(([k]) => files[k].length && files[k] !== done[k] && !(k === "gas" && home.heating !== "gas" && home.heating !== ""));
  const wasRead = done.electric || done.gas;
  const showNumbers = !canRead || typing || wasRead;

  async function read() {
    setBusy(true);
    setErrors([]);
    const results = await Promise.allSettled(changed.map(([k]) => readFiles(k, files[k])));
    const problems = [];
    const finished = {};
    const found = {};
    let nextFlags = flags;
    results.forEach((r, i) => {
      const [key, label] = changed[i];
      if (r.status === "rejected") { problems.push(`${label}: ${r.reason.message}`); return; }
      if (key === "photos") { finished[key] = files[key]; setReview(r.value); return; }
      if (!r.value.isUtilityBill) { problems.push(`${label}: that doesn't look like an electric or gas bill.`); return; }
      finished[key] = files[key];
      const own = r.value.services.filter((s) => s.fuel === key);
      if (!own.length) problems.push(`${label}: we didn't find ${key} service on it.`);
      if (own.length > 1) problems.push(`${label}: it lists more than one ${key} meter. We used the first.`);
      if (own.length) found[key] = own[0];
      // One statement can carry both fuels; a bill added for that fuel wins.
      const other = r.value.services.find((s) => s.fuel !== key);
      if (other && !found[other.fuel] && !done[other.fuel]) found[other.fuel] = other;
      nextFlags = nextFlags.filter((f) => f.bill !== key).concat(r.value.flags.map((flag) => ({ bill: key, flag })));
      if (r.value.services.some((s) => s.fuel === "electric")) {
        const has = (f) => r.value.flags.includes(f);
        setPlan({ solar: has("solar_or_buyback"), credits: has("bill_credit_or_tiered_plan") || has("free_usage_periods") });
      }
    });
    if (found.electric) setElectric(toForm(found.electric));
    if (found.gas) setGas(toForm(found.gas));
    setFlags(nextFlags);
    setDone({ ...done, ...finished });
    setErrors(problems);
    if (problems.length) setTyping(true);
    setBusy(false);
  }

  function reset() {
    setHome(EMPTY_HOME); setPlan(EMPTY_PLAN); setFiles(NO_FILES); setDone({}); setFlags([]); setReview(null); setErrors([]); setTyping(false);
    setElectric(emptyBill("electric")); setGas(emptyBill("gas"));
  }

  const usesGas = home.heating === "gas";
  const bills = { electric: toService(electric), gas: usesGas ? toService(gas) : null };
  const started = home.heating && (bills.electric || bills.gas);
  const result = started && estimateSavings({
    home: { heating: home.heating, acAge: home.acAge, sqft: num(home.sqft), pool: home.pool },
    ...bills,
    condition: ductCondition({ ducts: home.ducts, history: home.history, review }),
    flags: [plan.solar && "solar_or_buyback", plan.credits && "bill_credit_or_tiered_plan", ...flags.map((f) => f.flag).filter((f) => SHAKY.includes(f))].filter(Boolean),
  });
  const shownFlags = flags.filter((f) => FLAG_TEXT[f.flag] && (f.bill === "electric" || usesGas));

  const numberForms = (
    <>
      <BillForm fuel="electric" form={electric} setForm={setElectric} />
      {(usesGas || (!home.heating && done.gas)) && <BillForm fuel="gas" form={gas} setForm={setGas} />}
    </>
  );

  if (canRead === null) return <div className="est"><p className="card">Loading the calculator…</p></div>;

  const systemSection = (
      <section key="system" className="card est-stack">
        <h2>{canRead ? "2" : "1"}. Your system</h2>
        <div className="est-grid">
          <Pick label="How is your home heated?" hint="If your gas bill jumps in winter, it's gas." value={home.heating} onChange={set("heating")}
            options={[["", "Choose one"], ["gas", "Gas furnace"], ["heatpump", "Heat pump (electric)"], ["strips", "Electric furnace"], ["other", "Propane or other"]]} />
          <Pick label="How many AC systems?" hint="Count your thermostats or outdoor units." value={home.systems} onChange={set("systems")}
            options={[["", "Not sure"], ...AC_SYSTEM_CHOICES.map((c) => [c, c])]} />
          <Pick label="How old is your AC?" value={home.acAge} onChange={set("acAge")}
            options={[["unknown", "Not sure"], ["new", "Under 8 years"], ["mid", "8 to 15 years"], ["old", "Over 15 years"]]} />
          <Field label="Square feet" inputMode="numeric" value={home.sqft} onChange={(e) => set("sqft")(e.target.value)} />
          <Pick label="Where are your ducts?" value={home.ducts} onChange={set("ducts")}
            options={[["unknown", "Not sure"], ["attic", "Mostly in the attic"], ["inside", "Inside the living space or a spray-foamed attic"]]} />
          <Pick label="Have your ducts been worked on?" value={home.history} onChange={set("history")}
            options={[["unknown", "Not sure"], ["never", "Never sealed or replaced"], ["sealed", "Professionally sealed"], ["replaced", "Replaced in the last 10 years"], ["leaks_found", "A test or inspection found leaks"]]} />
        </div>
        <div className="est-checks">
          <Check label="We have a pool" checked={home.pool} onChange={set("pool")} />
          <Check label="We have solar" checked={plan.solar} onChange={(v) => setPlan({ ...plan, solar: v })} />
          <Check label="My electric plan has bill credits, tiers or free hours" checked={plan.credits} onChange={(v) => setPlan({ ...plan, credits: v })} />
        </div>
      </section>
  );

  const billSection = (
      <section key="bills" className="card est-stack">
        <h2>{canRead ? "1. Add your bills" : "2. Your bills"}</h2>
        {canRead && (
          <>
            <div className="est-drops">
              <Drop title="Electric bill" hint="Take a photo or choose a PDF" button="Upload electric bill" accept={IMAGES + ",application/pdf"} files={files.electric} disabled={busy} max={BILL_PAGES} onChange={(v) => setFiles((f) => ({ ...f, electric: v }))} />
              {(usesGas || home.heating === "") && <Drop title="Gas bill" hint="Take a photo or choose a PDF" button="Upload gas bill" accept={IMAGES + ",application/pdf"} files={files.gas} disabled={busy} max={BILL_PAGES} onChange={(v) => setFiles((f) => ({ ...f, gas: v }))} />}
              <Drop title="Duct photos (optional)" hint="Attic ducts and indoor unit, only if it's safe" button="Upload photos" accept={IMAGES} files={files.photos} disabled={busy} max={MAX_PHOTOS} onChange={(v) => setFiles((f) => ({ ...f, photos: v }))} />
            </div>
            <p className="est-note">Use your latest bills and include the page with the usage chart. You can cover your name, address and account number; we don't need them.</p>
            <p className="est-note">When you press the button, your files go to Anthropic, the AI company whose service reads them. We don't save them.</p>
            <div className="row">
              <button type="button" className="btn btn-p" disabled={busy || !changed.length} onClick={read}>{busy ? "Reading…" : "Read my bills"}</button>
              {!showNumbers && <button type="button" className="btn btn-g" disabled={busy} onClick={() => setTyping(true)}>Type my numbers instead</button>}
              <span role="status">{busy ? "This usually takes under a minute." : ""}</span>
            </div>
          </>
        )}
        {errors.length > 0 && <div className="est-err" role="alert">{errors.map((e) => <p key={e}>{e}</p>)}</div>}
        {showNumbers && !busy && (
          <>
            {shownFlags.length > 0 && <div className="est-warn">{shownFlags.map((f) => <p key={f.bill + f.flag}>{f.bill === "gas" ? "Gas" : "Electric"} bill: {FLAG_TEXT[f.flag]}</p>)}</div>}
            {!typing && wasRead && (
              <ul>
                {bills.electric && <li>{readSummary("Electric", bills.electric)}</li>}
                {toService(gas) && <li>{readSummary("Gas", toService(gas))}</li>}
              </ul>
            )}
            {typing || !canRead
              ? <><p>{wasRead ? "Please check these against your bill." : "Enter what you have. Your numbers stay in this browser."}</p>{numberForms}</>
              : <details className="est-check"><summary>Check or change the numbers</summary><div>{numberForms}</div></details>}
          </>
        )}
        {review && !busy && (
          <div className="est-stack">
            <h3>What we noticed in your photos</h3>
            {review.signs.length > 0
              ? <ul>{review.signs.map((s, i) => <li key={i}>{SIGN_TEXT[s.sign]}{s.certainty === "possible" ? " (hard to tell from the photo)" : ""}</li>)}</ul>
              : <p>Nothing stood out. That doesn't rule out leaks; only a leakage test can.</p>}
            <p className="muted">AI looked at these, not a technician, so they don't change your estimate.</p>
          </div>
        )}
      </section>
  );

  return (
    <div className="est">
      {canRead ? [billSection, systemSection] : [systemSection, billSection]}

      {!home.heating && (bills.electric || toService(gas)) && <p className="est-warn" role="status">Last step: choose how your home is heated to see your estimate.</p>}
      {result && !busy && <Result result={result} systems={home.systems} />}
      <p><button type="button" className="linkish" disabled={busy} onClick={reset}>Clear everything and start over</button></p>
    </div>
  );
}
