import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import { newVisit, applyPatch, sendKey, isSaved, FLOWS, stepInfo, todoFor, CONCERNS } from "./visit";
import { clearPhotos } from "./photoStore";
import { StartScreen, HomeScreen, DiscoverScreen, WalkScreen, FindingsScreen, SolutionScreen, HandoffScreen, DecideScreen } from "./screens";
import { SignIn } from "./SignIn";
import { getSession, signOut } from "./api";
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
  try {
    const v = { ...newVisit(), ...JSON.parse(localStorage.getItem(KEY) || "{}") };
    // The page closed while an estimate was on its way; we never saw the answer.
    return v.sending === "busy" ? { ...v, sending: "unsure" } : v;
  } catch { return newVisit(); }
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

// The server checks the sign-in on every request. This only remembers who it was,
// so the app still opens for them with no signal.
const USER = "eg-user";
function loadUser() {
  if (process.env.NODE_ENV === "development") return "Local test"; // npm start has no api/
  try { return localStorage.getItem(USER) || ""; } catch { return ""; }
}
export default function App() {
  const [user, setUser] = useState(loadUser);
  const remember = useCallback((name) => {
    setUser(name);
    try { if (name) localStorage.setItem(USER, name); else localStorage.removeItem(USER); } catch { /* private mode */ }
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") return undefined;
    const out = () => remember("");
    window.addEventListener("eg-signed-out", out);
    getSession().then((r) => remember(r.name), (e) => { if (e.status === 401) out(); });
    return () => window.removeEventListener("eg-signed-out", out);
  }, [remember]);
  // Visit stays mounted while signed out, so a save that ran out of time isn't lost.
  return <Visit user={user} onSignIn={remember} onSignOut={() => signOut().then(() => remember(""), () => window.alert("You need a connection to sign out."))} />;
}

function Visit({ user, onSignIn, onSignOut }) {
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

  // Slow answers and late photos must never land in the next family's visit, so
  // every change is tied to the visit that was open when it started.
  const currentId = useRef(visit.id);
  currentId.current = visit.id;
  const isCurrent = useCallback((id) => currentId.current === id, []);
  const visitId = visit.id;
  const update = useCallback((patch) => setVisit((v) => (v.id === visitId ? applyPatch(v, patch) : v)), [visitId]);

  // Browser Back moves one step back instead of leaving the app.
  useEffect(() => {
    window.history.replaceState({ visit: visitId, step: visit.step }, "");
    const back = (e) => { if (e.state && e.state.visit === visitId) { update({ step: e.state.step }); setCoach(false); } };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [visitId, update]); // eslint-disable-line react-hooks/exhaustive-deps

  const main = useRef(null);

  if (!user) return <div className="app"><main className="main"><SignIn onSignIn={onSignIn} midVisit={Boolean(visit.role)} /></main></div>;
  if (!visit.role) {
    return <div className="app"><main className="main"><StartScreen advisor={user} onStart={(role) => setVisit({ ...newVisit(), role, advisor: user })} onOpen={setVisit} onSignOut={onSignOut} /></main></div>;
  }

  const flow = FLOWS[visit.role];
  const step = Math.min(visit.step, flow.length - 1);
  const id = flow[step];
  const Screen = SCREENS[id];
  const todo = todoFor(visit, id);
  const go = (n) => {
    if (n !== step) window.history.pushState({ visit: visit.id, step: n }, "");
    update({ step: n }); setCoach(false); window.scrollTo(0, 0);
    if (main.current) main.current.focus({ preventScroll: true });
  };
  const last = step === flow.length - 1;

  function endVisit() {
    const handed = visit.handedOff === sendKey(visit), unsaved = visit.photos.filter((p) => !p.url).length;
    const warn = (isSaved(visit) ? "" : !visit.sent ? "This visit has not been saved to the CRM.\n" : visit.sent.key !== sendKey(visit) ? "This visit changed after it was saved to the CRM.\n" : "")
      + (visit.role === "setter" && visit.outcome !== "notfit" && !handed && !isSaved(visit) ? "The advisor won't have everything you noted.\n" : "")
      + (unsaved ? unsaved + " photo(s) are only on this device and will be deleted.\n" : "");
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
      <main className="main" ref={main} tabIndex={-1} aria-label={stepInfo(id).label} style={{ outline: "none" }}>
        {saveFailed && <div className="alert" role="alert">This device isn't saving the visit. Don't close or refresh this page until you've sent it.</div>}
        <Screen key={visit.id + id} visit={visit} update={update} isCurrent={isCurrent} goTo={(s) => go(flow.indexOf(s))} openCoach={setCoach} />
      </main>
      <footer className="foot">
        <div className="foot-row">
          <button className="btn" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
          {todo.length ? <button className="foot-left" onClick={() => setCoach(true)}>{todo.length} left on this step</button> : <span className="foot-left" />}
          {last
            ? <button className="btn dark" onClick={endVisit}>End visit</button>
            : <button className="btn primary" onClick={() => go(step + 1)}>Next: {stepInfo(flow[step + 1]).label}</button>}
        </div>
      </footer>
    </div>
  );
}
