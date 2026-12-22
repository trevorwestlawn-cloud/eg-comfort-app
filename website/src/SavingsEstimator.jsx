import { useState } from "react";
import { estimateSavings, ductCondition, rangeText, spendText, coversText, summaryText, DISCLAIMER } from "./lib/savings.js";
import { AC_SYSTEM_CHOICES } from "./lib/leadForm.js";

// The calculator on /savings-estimate. Visitors type their numbers in; all
// math runs in the browser and nothing is sent or stored.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const UNITS = { electric: ["kWh"], gas: ["CCF", "MCF", "therms"] };
const METHOD_TEXT = { history: "12 months of usage", scaled: "A few months, scaled up", size: "Home size only" };
const CONFIDENCE_TEXT = {
  good: "Good. We used a year of usage and your own rates.",
  medium: "Medium. Some numbers are approximate or use typical local figures.",
  low: "Low. Treat the numbers as a rough first look.",
};

const EMPTY_HOME = { heating: "", systems: "", acAge: "unknown", sqft: "", ducts: "unknown", history: "unknown", pool: false };
const EMPTY_PLAN = { solar: false, credits: false };
const emptyBill = (fuel) => ({ unit: UNITS[fuel][0], usage: "", periodEnd: "", periodDays: "", currentCharges: "", fixedCharges: "", months: {}, source: "none" });

const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
// Accepts "2,100" and "$171.40". null when blank or not a number.
const num = (s) => { const t = String(s ?? "").replace(/[$,\s]/g, ""); return t === "" || !(Number(t) >= 0) ? null : Number(t); };
const isBad = (s) => String(s ?? "").trim() !== "" && num(s) == null;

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
  const [home, setHome] = useState(EMPTY_HOME);
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [electric, setElectric] = useState(() => emptyBill("electric"));
  const [gas, setGas] = useState(() => emptyBill("gas"));
  const set = (k) => (v) => setHome((h) => ({ ...h, [k]: v }));
  function reset() {
    setHome(EMPTY_HOME); setPlan(EMPTY_PLAN);
    setElectric(emptyBill("electric")); setGas(emptyBill("gas"));
  }

  const usesGas = home.heating === "gas";
  const bills = { electric: toService(electric), gas: usesGas ? toService(gas) : null };
  const started = home.heating && (bills.electric || bills.gas);
  const result = started && estimateSavings({
    home: { heating: home.heating, acAge: home.acAge, sqft: num(home.sqft), pool: home.pool },
    ...bills,
    condition: ductCondition({ ducts: home.ducts, history: home.history }),
    flags: [plan.solar && "solar_or_buyback", plan.credits && "bill_credit_or_tiered_plan"].filter(Boolean),
  });

  return (
    <div className="est">
      <section className="card est-stack">
        <h2>1. Your system</h2>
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

      <section className="card est-stack">
        <h2>2. Your bills</h2>
        <p>Enter what you have from your bills. Your numbers stay in this browser.</p>
        <BillForm fuel="electric" form={electric} setForm={setElectric} />
        {usesGas && <BillForm fuel="gas" form={gas} setForm={setGas} />}
      </section>

      {!home.heating && (bills.electric || toService(gas)) && <p className="est-warn" role="status">Choose how your home is heated to see your estimate.</p>}
      {result && <Result result={result} systems={home.systems} />}
      <p><button type="button" className="linkish" onClick={reset}>Clear everything and start over</button></p>
    </div>
  );
}
