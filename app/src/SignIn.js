import { useState } from "react";
import { SecTitle } from "./ui";
import { signIn } from "./api";

export function SignIn({ onSignIn, midVisit }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState({ busy: false, error: "" });
  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, error: "" });
    try { onSignIn((await signIn(code)).name); } catch (err) { setState({ busy: false, error: err.offline ? "You need a connection to sign in." : err.message }); }
  }
  return (
    <form onSubmit={submit} style={{ maxWidth: 420, margin: "0 auto" }}>
      <img src={process.env.PUBLIC_URL + "/logo.webp"} alt="EG Comfort" width="96" height="96" style={{ display: "block", marginBottom: 20 }} />
      <SecTitle sub={midVisit ? "Your visit is still saved on this device." : "For EG Comfort setters and home energy advisors."}>Sign in</SecTitle>
      <div className="panel">
        <div className="field">
          <label htmlFor="code">Your access code</label>
          <input id="code" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        {state.error && <div className="alert" role="alert" style={{ marginTop: 12 }}>{state.error}</div>}
        <button className="btn primary" style={{ marginTop: 14 }} disabled={state.busy || !code.trim()}>{state.busy ? "Signing in…" : "Sign in"}</button>
      </div>
    </form>
  );
}
