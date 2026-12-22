import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import { newVisit, FLOWS, stepInfo, todoFor, CONCERNS } from "./visit";
import { clearPhotos } from "./photoStore";
import { StartScreen, HomeScreen, DiscoverScreen, WalkScreen, FindingsScreen, SolutionScreen, HandoffScreen, DecideScreen } from "./screens";
import { TechnologyIntroScreen, RealExampleScreen } from "./learn";

const SCREENS = {
  home: HomeScreen, discover: DiscoverScreen, walk: WalkScreen, findings: FindingsScreen,
  how: TechnologyIntroScreen, proof: RealExampleScreen,
  solution: SolutionScreen, decide: DecideScreen, handoff: HandoffScreen,
};

// The visit is saved on this device after every change, so a locked screen or a
// refresh in someone's living room loses nothing.
const KEY = "eg-visit";
function load() {
  try { return { ...newVisit(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return newVisit(); }
}

function Coach({ visit, update, id, todo, focus }) {
  const c = stepInfo(id).coach;
  const box = useRef(null);
  useEffect(() => {
    const el = focus && box.current && box.current.querySelector("[data-concern=" + focus + "]");
    if (el) box.current.scrollTop = el.offsetTop - box.current.offsetTop;
  }, [focus]);
  return (
    <div className="coach" id="coach">
      <div className="coach-in" ref={box}>
        <p><b>Your goal:</b> {c.goal}</p>
        <p><b>Say:</b> "{c.say}"</p>
        <p><b>Ask:</b> "{c.ask}"</p>
        {todo.length > 0 && <><p><b>Still to do here:</b></p><ul style={{ paddingLeft: 20, marginBottom: 10 }}>{todo.map((t) => <li key={t}>{t}</li>)}</ul></>}
        <p><b>If they say…</b></p>
        {CONCERNS.map((x) => (
          <details key={x.id + (focus === x.id)} data-concern={x.id} open={focus === x.id}>
            <summary>{visit.concerns[x.id] ? "✓ " : ""}{x.title}</summary>
            <p>{x.listen}</p>
            <p><b>Say:</b> "{x.say}"</p>
            <p><b>Then:</b> {x.next}</p>
            <button className="btn small" style={{ marginBottom: 12 }} aria-pressed={Boolean(visit.concerns[x.id])} onClick={() => update((v) => ({ concerns: { ...v.concerns, [x.id]: !v.concerns[x.id] } }))}>
              {visit.concerns[x.id] ? "Noted. Undo" : "Note that this came up"}
            </button>
          </details>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [visit, setVisit] = useState(load);
  const [coach, setCoach] = useState(false); // false | true | a concern id to open
  const steps = useRef(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(visit)); setSaveFailed(false); } catch { setSaveFailed(true); }
  }, [visit]);

  useEffect(() => {
    const on = steps.current && steps.current.querySelector(".on");
    if (on) steps.current.scrollLeft = on.offsetLeft - steps.current.offsetLeft - 60;
  }, [visit.step, visit.role]);

  const update = useCallback((patch) => setVisit((v) => ({ ...v, ...(typeof patch === "function" ? patch(v) : patch) })), []);

  if (!visit.role) {
    return <div className="app"><main className="main"><StartScreen onStart={(role, advisor) => { clearPhotos().catch(() => {}); setVisit({ ...newVisit(), role, advisor }); }} onOpen={setVisit} /></main></div>;
  }

  const flow = FLOWS[visit.role];
  const step = Math.min(visit.step, flow.length - 1);
  const id = flow[step];
  const Screen = SCREENS[id];
  const todo = todoFor(visit, id);
  const go = (n) => { update({ step: n }); setCoach(false); window.scrollTo(0, 0); };
  const last = step === flow.length - 1;

  function endVisit() {
    const setterRisk = visit.role === "setter" && visit.outcome !== "notfit" && !visit.handedOff;
    const warn = (setterRisk ? "You haven't passed this visit to the advisor. They won't have the photos or notes.\n" : "") + (visit.sent ? "" : "This visit has not been sent to Housecall Pro.\n") + (visit.photos.length ? "Its " + visit.photos.length + " photo(s) will be deleted from this device.\n" : "");
    if (!window.confirm(warn + "End this visit and clear it from this device?")) return;
    clearPhotos().catch(() => {});
    setCoach(false);
    setVisit(newVisit());
    window.scrollTo(0, 0);
  }

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <img src={process.env.PUBLIC_URL + "/logo.webp"} alt="EG Comfort" />
          <div className="top-title">{visit.address || "Home visit"}</div>
          <button className="btn small" aria-expanded={Boolean(coach)} aria-controls="coach" onClick={() => setCoach((c) => !c)}>{coach ? "Close coach" : "Coach"}</button>
        </div>
        <nav className="steps" ref={steps} aria-label="Visit steps">
          {flow.map((s, i) => (
            <button key={s} className={(i === step ? "on" : "") + (i < step && !todoFor(visit, s).length ? " done" : "")} aria-current={i === step ? "step" : undefined} onClick={() => go(i)}>{stepInfo(s).label}</button>
          ))}
        </nav>
        {coach && <Coach visit={visit} update={update} id={id} todo={todo} focus={typeof coach === "string" ? coach : null} />}
      </header>
      <main className="main">
        {saveFailed && <div className="alert" role="alert">This device isn't saving the visit. Don't close or refresh this page until you've sent it.</div>}
        <Screen visit={visit} update={update} goTo={(s) => go(flow.indexOf(s))} openCoach={setCoach} />
      </main>
      <footer className="foot">
        <div className="foot-row">
          <button className="btn" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
          <button className="foot-left" onClick={() => setCoach(true)}>{todo.length ? todo.length + " left on this step" : ""}</button>
          {last
            ? <button className="btn dark" onClick={endVisit}>End visit</button>
            : <button className="btn primary" onClick={() => go(step + 1)}>Next: {stepInfo(flow[step + 1]).label}</button>}
        </div>
      </footer>
    </div>
  );
}
