import { useState, useEffect, useRef } from "react";

// ─── Brand tokens extracted from logo ────────────────────────────────────────
// Logo: shield + house, gradient #38bdf8 (sky) → #84cc16 (lime), dark navy bg
const C = {
  bg:         "#0d1117",
  surface:    "#161c27",
  surfaceAlt: "#1a2235",
  border:     "rgba(255,255,255,0.08)",
  borderGlow: "rgba(56,189,248,0.25)",
  grad:       "linear-gradient(135deg, #0ea5e9 0%, #38bdf8 40%, #84cc16 100%)",
  gradText:   "linear-gradient(135deg, #38bdf8 0%, #a3e635 100%)",
  sky:        "#38bdf8",
  lime:       "#84cc16",
  limeLight:  "#a3e635",
  text:       "#f8fafc",
  muted:      "#94a3b8",
  faint:      "#8291a7",
};

// ─── Lead form configuration ────────────────────────────────────────────────
// The form posts to /api/lead (website/api/lead.js), which sends the lead to
// GoHighLevel and falls back to the Formspree email if GHL is unavailable.
// See docs/ghl-inbound-lead-system-plan.md.
const LEAD_ENDPOINT = "/api/lead";
// Last-resort direct email if /api/lead itself is unreachable or fails.
const FORMSPREE_ENDPOINT =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_FORMSPREE_ENDPOINT) || "";

// Keep in sync with SMS_SERVICE_TEXT / SMS_MARKETING_TEXT in website/api/lead.js.
const SMS_SERVICE_TEXT =
  "I agree to receive text messages from EG Comfort (Energy Guys Comfort, LLC) at the phone number provided about my request, including my price, photo requests, scheduling, appointment reminders, and service updates. Messages may be sent using automated technology, including an AI assistant. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase.";
const SMS_MARKETING_TEXT =
  "I agree to receive marketing text messages from EG Comfort (Energy Guys Comfort, LLC) about special offers, discounts, and seasonal promotions at the phone number provided. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase.";

// ─── Shared primitives ────────────────────────────────────────────────────────
const GradText = ({ children, style = {} }) => (
  <span style={{ background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", ...style }}>
    {children}
  </span>
);

const Label = ({ children }) => (
  <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: C.sky, marginBottom: 14 }}>
    {children}
  </div>
);

const Card = ({ children, style = {}, glow = false }) => (
  <div style={{
    background: C.surface,
    border: `1px solid ${glow ? C.borderGlow : C.border}`,
    borderRadius: 20,
    padding: 28,
    boxShadow: glow ? "0 0 32px rgba(56,189,248,0.07)" : "none",
    transition: "border-color 0.2s, transform 0.2s, box-shadow 0.2s",
    ...style,
  }}
    onMouseEnter={e => {
      e.currentTarget.style.borderColor = "rgba(56,189,248,0.3)";
      e.currentTarget.style.transform = "translateY(-2px)";
      e.currentTarget.style.boxShadow = "0 12px 32px rgba(0,0,0,0.3)";
    }}
    onMouseLeave={e => {
      e.currentTarget.style.borderColor = glow ? C.borderGlow : C.border;
      e.currentTarget.style.transform = "translateY(0)";
      e.currentTarget.style.boxShadow = glow ? "0 0 32px rgba(56,189,248,0.07)" : "none";
    }}
  >
    {children}
  </div>
);

const BtnPrimary = ({ children, onClick, href, style = {} }) => {
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15,
    border: "none", borderRadius: 12, padding: "14px 28px", cursor: "pointer",
    boxShadow: "0 4px 24px rgba(56,189,248,0.25)", transition: "all 0.2s",
    textDecoration: "none", fontFamily: "inherit", whiteSpace: "nowrap", ...style,
  };
  const hover = e => { e.currentTarget.style.filter = "brightness(1.08)"; e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 32px rgba(56,189,248,0.35)"; };
  const leave = e => { e.currentTarget.style.filter = "none"; e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "0 4px 24px rgba(56,189,248,0.25)"; };
  if (href) return <a href={href} style={base} onMouseEnter={hover} onMouseLeave={leave}>{children}</a>;
  return <button style={base} onClick={onClick} onMouseEnter={hover} onMouseLeave={leave}>{children}</button>;
};

const BtnGhost = ({ children, onClick, href, style = {} }) => {
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    background: "transparent", color: C.text, fontWeight: 600, fontSize: 15,
    border: `1px solid ${C.border}`, borderRadius: 12, padding: "13px 26px",
    cursor: "pointer", transition: "all 0.2s", textDecoration: "none",
    fontFamily: "inherit", whiteSpace: "nowrap", ...style,
  };
  const hover = e => { e.currentTarget.style.borderColor = "rgba(56,189,248,0.45)"; e.currentTarget.style.color = C.sky; };
  const leave = e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.text; };
  if (href) return <a href={href} style={base} onMouseEnter={hover} onMouseLeave={leave}>{children}</a>;
  return <button style={base} onClick={onClick} onMouseEnter={hover} onMouseLeave={leave}>{children}</button>;
};

const Divider = () => (
  <div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(56,189,248,0.15), transparent)", margin: "0" }} />
);

const navHref = id => (id.startsWith("/") ? id : `#${id}`);

function scrollTo(id) {
  if (id.startsWith("/")) { window.location.href = id; return; }
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

const NAV = [["Services","solutions"],["How It Works","how"],["Results","results"],["FAQ","faq"],["HVAC Partners","/hvac-partners"]];
// Aeroseal pricing: first AC system, plus each additional system in the same home.
const PRICE_FIRST = 3000;
const PRICE_EXTRA = 400;
const priceFor = n => PRICE_FIRST + PRICE_EXTRA * (Math.max(1, n) - 1);
const usd = n => "$" + n.toLocaleString("en-US");
const PRICE_LINE = `${usd(PRICE_FIRST)} for the first AC system, ${usd(PRICE_EXTRA)} for each additional`;

// ─── Logo mark SVG (matches the uploaded logo's shield + house + EG shape) ───
function LogoIcon({ size = 40 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: "linear-gradient(135deg,#0a1628,#1a2a4a)", border: "1px solid rgba(56,189,248,0.2)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
      <img src="/logo-192.webp" width={size} height={size} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </div>
  );
}

// ─── Animated number ──────────────────────────────────────────────────────────
function AnimNum({ target, suffix = "", trigger }) {
  // Starts at the real value so the prerendered HTML (crawlers, no-JS) shows it;
  // counts up from 0 once in view, unless the visitor prefers reduced motion.
  const [val, setVal] = useState(target);
  useEffect(() => {
    if (!trigger || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let start = null, frame;
    const run = ts => {
      if (!start) start = ts;
      const t = Math.min((ts - start) / 1200, 1);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      setVal(Math.round(ease * target));
      if (t < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [trigger, target]);
  return <>{val}{suffix}</>;
}

// ═════════════════════════════════════════════════════════════════════════════
// HEADER
// ═════════════════════════════════════════════════════════════════════════════
function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 48);
    window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);

  return (
    <header style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
      background: scrolled ? "rgba(13,17,23,0.94)" : "transparent",
      backdropFilter: scrolled ? "blur(16px)" : "none",
      borderBottom: scrolled ? `1px solid ${C.border}` : "1px solid transparent",
      transition: "all 0.3s",
    }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", height: 88, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {/* Logo */}
        <a href="/" aria-label="EG Comfort home" style={{ display: "flex", alignItems: "center", gap: 14, textDecoration: "none", fontFamily: "inherit" }}>
          <LogoIcon size={64} />
          <div style={{ textAlign: "left" }}>
            <div style={{ fontSize: 19, fontWeight: 700, color: C.text, letterSpacing: "-0.01em", lineHeight: 1.15 }}>EG Comfort</div>
            <div style={{ fontSize: 12, color: C.sky, letterSpacing: "0.14em", textTransform: "uppercase" }}>Energy Guys</div>
          </div>
        </a>

        {/* Desktop nav */}
        <nav style={{ display: "flex", gap: 26 }} className="eg-nav">
          {NAV.map(([l,id]) => (
            <a key={id} href={navHref(id)} style={{ color: C.muted, fontSize: 14, fontWeight: 500, textDecoration: "none", padding: "12px 4px", transition: "color 0.2s" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text}
              onMouseLeave={e => e.currentTarget.style.color = C.muted}>{l}</a>
          ))}
        </nav>

        <div style={{ display: "flex", gap: 10 }} className="eg-cta">
          <BtnGhost href="tel:+14698636262" style={{ fontSize: 13, padding: "9px 16px" }}>(469) 863-6262</BtnGhost>
          <BtnPrimary onClick={() => scrollTo("cta")} style={{ fontSize: 13, padding: "9px 18px" }}>Get Your Price</BtnPrimary>
        </div>

        <a href="tel:+14698636262" className="eg-mcall" aria-label="Call EG Comfort at (469) 863-6262"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: "auto", marginRight: 6, background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 13, textDecoration: "none", borderRadius: 999, padding: "8px 14px" }}>
          <svg viewBox="0 0 24 24" width={15} height={15} fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z"/></svg>
          Call
        </a>
        <button onClick={() => setOpen(!open)} className="eg-ham" aria-label="Menu" style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 6 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width={22} height={22}>
            {open ? <path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /> : <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </div>

      {open && (
        <div style={{ background: "rgba(13,17,23,0.98)", borderBottom: `1px solid ${C.border}`, padding: "8px 24px 20px" }}>
          {NAV.map(([l,id]) => (
            <a key={id} href={navHref(id)} onClick={() => setOpen(false)}
              style={{ display: "block", color: C.muted, fontSize: 15, textDecoration: "none", padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
              {l}
            </a>
          ))}
          <BtnPrimary onClick={() => { scrollTo("cta"); setOpen(false); }} style={{ marginTop: 14, width: "100%", justifyContent: "center" }}>Get Your Price</BtnPrimary>
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <BtnGhost href="tel:+14698636262" style={{ flex: 1, padding: "12px 10px", fontSize: 14 }}>Call (469) 863-6262</BtnGhost>
            <BtnGhost href="mailto:admin@egcomfort.com" style={{ flex: 1, padding: "12px 10px", fontSize: 14 }}>Email us</BtnGhost>
          </div>
        </div>
      )}

      <style>{`
        @media(min-width:768px){.eg-ham,.eg-mcall{display:none!important}}
        @media(max-width:767px){.eg-nav,.eg-cta{display:none!important}}
      `}</style>
    </header>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HERO
// ═════════════════════════════════════════════════════════════════════════════
// DFW heating season (Nov–Mar) leads with cold rooms, the rest of the year with
// hot rooms. Uses the visitor's own date; the prerendered HTML uses the build date.
const heatingSeason = (d = new Date()) => [10, 11, 0, 1, 2].includes(d.getMonth());

function Hero() {
  return (
    <section id="hero" style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", overflow: "hidden", background: C.bg }}>
      {/* Radial glows */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 60% 50% at 70% 30%, rgba(14,165,233,0.12) 0%, transparent 60%), radial-gradient(ellipse 40% 40% at 20% 80%, rgba(132,204,22,0.08) 0%, transparent 50%)", pointerEvents: "none" }} />
      {/* Dot grid */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(56,189,248,0.06) 1px, transparent 1px)", backgroundSize: "32px 32px", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "100px 24px 80px", width: "100%", position: "relative", zIndex: 1 }} className="eg-hero-inner">
        {/* Pill badge */}
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(56,189,248,0.08)", border: "1px solid rgba(56,189,248,0.2)", borderRadius: 999, padding: "6px 14px", marginBottom: 28, justifySelf: "start", width: "fit-content" }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: C.lime, boxShadow: `0 0 8px ${C.lime}` }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: C.sky, letterSpacing: "0.12em", textTransform: "uppercase" }}>Aeroseal® Duct Sealing · Dallas–Fort Worth</span>
        </div>

        <h1 style={{ fontSize: "clamp(2.6rem, 5.5vw, 4.2rem)", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.03em", maxWidth: 680, marginBottom: 22 }}>
          {heatingSeason() ? "Cold rooms?" : "Hot rooms?"} High bills? Dusty house?<br />
          <GradText>Your ducts are leaking.</GradText>
        </h1>

        <button className="eg-hero-proof" onClick={() => scrollTo("results")} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "rgba(132,204,22,0.08)", border: "1px solid rgba(132,204,22,0.3)", borderRadius: 14, padding: "12px 14px", marginBottom: 22, cursor: "pointer", fontFamily: "inherit" }}>
          <span style={{ fontSize: "1.4rem", fontWeight: 800, color: C.limeLight, lineHeight: 1 }}>~$850/yr</span>
          <span style={{ fontSize: 13, color: C.text, lineHeight: 1.4 }}>less energy used in our own home after sealing, with 75% less duct leakage. <span style={{ color: C.sky }}>See the bills →</span></span>
        </button>

        <p style={{ fontSize: "1.15rem", color: C.muted, lineHeight: 1.75, maxWidth: 520, marginBottom: 36 }}>
          EG Comfort gets your duct leaks sealed from the inside with Aeroseal®, measured before and after,
          with a written report. See your price before anyone visits. No new HVAC system needed.
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
          <BtnPrimary onClick={() => scrollTo("cta")}>Get Your Price</BtnPrimary>
          <BtnGhost href="tel:+14698636262">Call (469) 863-6262</BtnGhost>
        </div>
        <button onClick={() => scrollTo("score")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.sky, fontSize: 14, fontFamily: "inherit", marginBottom: 48, textAlign: "left" }}>
          Not sure yet? Take the 60-second Home Efficiency Score →
        </button>

        {/* Trust trio */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 28px" }} className="eg-trust-row">
          {["Your price in 30 seconds", "Written before/after report", "Sealed from the inside", "We never sell HVAC equipment"].map(t => (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: C.muted }}>
              <span style={{ color: C.lime, fontWeight: 700 }}>✓</span>{t}
            </div>
          ))}
        </div>

        {/* Real results from our own home: the proof, above the fold on desktop */}
        <aside className="eg-hero-card" aria-label="Real results from our own home" style={{ background: "rgba(22,28,39,0.85)", border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 24, boxShadow: "0 0 60px rgba(56,189,248,0.10)", marginTop: 40 }}>
          <div style={{ fontSize: 12, fontWeight: 700, fontFamily: "monospace", color: C.sky, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 4 }}>Real results · our own home</div>
          <div style={{ fontSize: 13, color: C.muted, marginBottom: 18 }}>McKinney, 3,700 sq ft, two systems. A year of bills before and after.</div>
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: C.muted, marginBottom: 6 }}><span>Duct leakage</span><span style={{ color: C.limeLight, fontWeight: 700 }}>74.6% less</span></div>
            <div style={{ height: 14, width: "100%", background: "#64748b", borderRadius: "0 4px 4px 0", marginBottom: 4 }} />
            <div style={{ height: 14, width: "25.5%", background: C.lime, borderRadius: "0 4px 4px 0" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.faint, marginTop: 4 }}><span>Before 296 CFM → after 75 CFM</span><span>measured</span></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
            {[["~$850", "a year less gas & electricity used"], ["20%", "less gas in heating season"], ["1,783", "kWh less electricity"], ["No more", "furnace running nonstop"]].map(([b, t]) => (
              <div key={t} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: "1.45rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.1 }}>{b}</div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 4, lineHeight: 1.4 }}>{t}</div>
              </div>
            ))}
          </div>
          <button onClick={() => scrollTo("results")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.sky, fontSize: 14, fontFamily: "inherit", fontWeight: 600 }}>See the bills and charts →</button>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>One home, ours, not weather-adjusted; at our current utility rates. Your results will vary.</div>
        </aside>
      </div>

      <style>{`
        @media(min-width:900px){.eg-hero-proof{display:none!important}.eg-hero-inner{display:grid;grid-template-columns:1fr 420px;align-items:center;column-gap:64px}.eg-hero-card{grid-column:2!important;grid-row:1 / span 7;margin-top:0!important}}
        .eg-hero-inner > *:not(.eg-hero-card){grid-column:1}
        .eg-trust-row{grid-column:1}
      `}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// PROBLEM
// ═════════════════════════════════════════════════════════════════════════════
function Problem() {
  const problems = [
    { icon: "🌡️", title: "Uneven temperatures", body: "One room is perfect. Another is always too hot or too cold. That gap is almost always an airflow problem — not a thermostat problem." },
    { icon: "📈", title: "High bills, AC that never stops", body: "When cooled air leaks into the attic before it reaches a room, your system runs longer to make up for it, and you pay for that every month." },
    { icon: "💨", title: "Dust and air quality", body: "You dust, and it's back in two days. Leaky return ducts can pull dusty attic air into the system and blow it through every room." },
    { icon: "💸", title: "Told you need a new unit", body: "A newer, bigger system still pushes air through the same leaky ducts. Sealing them costs a fraction of a replacement, so check the ducts first." },
  ];

  return (
    <section id="problem" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <Divider />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "64px 24px 0" }}>
        <Label>The Real Problem</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          Most comfort and energy problems<br />are duct problems.
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 560, marginBottom: 52 }}>
          In most homes, the ducts run through the attic, and they leak. The air you paid to cool escapes before it reaches your rooms, and dusty attic air gets pulled back in. A new unit won't fix leaky ducts. Sealing them will.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14 }}>
          {problems.map(p => (
            <Card key={p.title}>
              <div style={{ fontSize: 28, marginBottom: 12 }}>{p.icon}</div>
              <div style={{ fontWeight: 600, color: C.text, fontSize: 15, marginBottom: 8 }}>{p.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{p.body}</p>
            </Card>
          ))}
        </div>

        {/* Callout */}
        <div style={{ marginTop: 48, borderRadius: 20, border: "1px solid rgba(132,204,22,0.2)", background: "rgba(132,204,22,0.05)", padding: "28px 32px", display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ maxWidth: 600 }}>
            <div style={{ fontWeight: 700, color: C.text, fontSize: "1.1rem", marginBottom: 6 }}>Check the ducts before you replace anything.</div>
            <div style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>A few photos and a quick call tell you whether your ducts are the problem, and what fixing them costs. We only do ducts, so we have nothing else to sell you.</div>
          </div>
          <BtnPrimary onClick={() => scrollTo("solutions")}>See What We Do</BtnPrimary>
        </div>
      </div>
      <Divider />
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// COMPARE: what homeowners spend trying to fix the same complaints
// Cost ranges are sourced (see note under the table); keep them dated.
// ═════════════════════════════════════════════════════════════════════════════
const OPTIONS = [
  { name: "New AC system", cost: "$4,000–$16,000", per: "per system (many DFW homes have two)",
    rooms: "Only if the old unit was the problem", bills: "If the old unit was inefficient", dust: "Only if the installer also seals the plenum and connections", proof: "Efficiency rating (SEER2)" },
  { name: "Solar panels", cost: "$20,000–$30,000", per: "typical cash price",
    rooms: "Doesn't fix duct leaks", bills: "Lowers what you pay for power", dust: "Doesn't fix duct leaks", proof: "Production estimate" },
  { name: "New windows", cost: "$4,500–$20,000", per: "whole house",
    rooms: "Helps sun-facing rooms", bills: "Some", dust: "Doesn't fix duct leaks", proof: "Rating on the glass" },
  { name: "Aeroseal duct sealing", cost: usd(PRICE_FIRST), per: `first system, +${usd(PRICE_EXTRA)} each additional`, ours: true,
    note: "Includes the before and after leakage tests and a written report.",
    rooms: "Often helps when leaky ducts are the cause", bills: "Less of the air you pay for is lost in the attic", dust: "Less attic dust pulled in through leaky return ducts", proof: "Leakage measured before and after" },
];
const COMPARE_ROWS = [["rooms", "Hot or cold rooms"], ["bills", "High bills"], ["dust", "Dust"], ["proof", "How you know it worked"]];

function Compare() {
  return (
    <section id="compare" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Compare Your Options</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          Before you spend thousands on a new AC,<br />solar or windows, <GradText>find out if it's the ducts.</GradText>
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 640, marginBottom: 40 }}>
          Hot rooms, high bills and dust send people shopping for a new AC, solar or windows. Those can be good investments. But if the air you pay to cool is leaking into the attic, none of them stops the leak. Sealing the ducts with Aeroseal costs a fraction of any of them.
        </p>

        <div className="eg-compare" style={{ display: "grid", gap: 12 }}>
          {OPTIONS.map(o => (
            <div key={o.name} className={o.ours ? "eg-compare-ours" : undefined} style={{
              background: o.ours ? "linear-gradient(135deg, rgba(14,165,233,0.10) 0%, rgba(132,204,22,0.06) 100%)" : C.surface,
              border: `1px solid ${o.ours ? C.borderGlow : C.border}`, borderRadius: 16, padding: "22px 22px 18px", position: "relative",
            }}>
              {o.ours && <div style={{ position: "absolute", top: -11, left: 18, background: C.grad, color: "#0d1117", fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999 }}>Start here</div>}
              <div style={{ fontWeight: 700, color: C.text, fontSize: 15, marginBottom: 6 }}>{o.name}</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: o.ours ? C.lime : C.text, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{o.cost}</div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: o.note ? 6 : 14 }}>{o.per}</div>
              {o.note && <div style={{ fontSize: 13, color: C.text, marginBottom: 14 }}>{o.note}</div>}
              <dl style={{ margin: 0, display: "grid", gap: 10 }}>
                {COMPARE_ROWS.map(([k, label]) => (
                  <div key={k}>
                    <dt style={{ fontSize: 12, color: C.faint, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "monospace" }}>{label}</dt>
                    <dd style={{ margin: "2px 0 0", fontSize: 14, color: o[k] === "Doesn't fix duct leaks" ? C.faint : o.ours ? C.text : C.muted }}>{o[k]}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 28, borderRadius: 16, border: "1px solid rgba(132,204,22,0.2)", background: "rgba(132,204,22,0.05)", padding: "22px 26px", display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ maxWidth: 640 }}>
            <div style={{ fontWeight: 700, color: C.text, fontSize: "1.05rem", marginBottom: 6 }}>Planning a new AC or solar anyway? Seal first.</div>
            <div style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>A new system on leaky ducts loses air the same way the old one did. Sealed ducts deliver the air your equipment makes. ENERGY STAR says sealing and insulating ducts can improve heating and cooling efficiency by as much as 20%; Aeroseal does the sealing part.</div>
            <div style={{ color: C.text, fontSize: 14, lineHeight: 1.6, marginTop: 10 }}>Most people come to us about a hot room, not the bill. Bill savings vary by home, so we measure your leakage instead of promising a number.</div>
          </div>
          <BtnPrimary onClick={() => scrollTo("cta")}>Get Your Price</BtnPrimary>
        </div>

        <p style={{ fontSize: 12, color: C.faint, lineHeight: 1.6, marginTop: 18, maxWidth: 900 }}>
          Typical installed costs, 2026, from public price guides; your quotes will vary. New AC: Modernize, Texas (average $5,900; most $3,900–$9,100) and North Texas Home Guide, DFW ($7,000–$16,000). Solar: EnergySage and SolarReviews, Texas averages before any incentives. Windows: Angi, whole-house projects ($4,500–$20,000). Efficiency figure: ENERGY STAR, Duct Sealing.
        </p>
      </div>
      <style>{`@media(max-width:719px){.eg-compare-ours{order:-1;margin-top:10px}}@media(min-width:720px){.eg-compare{grid-template-columns:1fr 1fr}}@media(min-width:1100px){.eg-compare{grid-template-columns:repeat(4,1fr)}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// APPROACH
// ═════════════════════════════════════════════════════════════════════════════
function Approach() {
  const steps = [
    { num: "01", title: "Get Your Price", body: `Tell us your ZIP and how many AC systems you have. Aeroseal sealing is ${PRICE_LINE}, so you see your price in seconds.` },
    { num: "02", title: "Send a Few Photos", body: "Snap your indoor unit, your return grille, the label on your outdoor unit and, if you can safely reach it, the ducts in your attic. Our team reviews them within one business day." },
    { num: "03", title: "A Quick 15-Minute Call", body: "We go over your photos, confirm your price and answer your questions by phone or video. Nobody comes to your home until you know the price." },
    { num: "04", title: "Sealing Day", body: "Aeroseal's own technicians measure your duct leakage, seal the leaks from the inside, then re-test. You get a written before/after report." },
  ];

  return (
    <section id="approach" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Our Process</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          You know the price before anyone visits.
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 520, marginBottom: 56 }}>
          Every job is measured before and after, and we only recommend the work your photos show your home needs.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14, marginBottom: 48 }}>
          {steps.map((s, i) => (
            <Card key={s.num} glow={i === 0}>
              <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, letterSpacing: "0.1em", marginBottom: 10 }}>{s.num}</div>
              <div style={{ width: 32, height: 2, borderRadius: 2, background: `linear-gradient(90deg, ${C.sky}, transparent)`, marginBottom: 18 }} />
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: C.text, marginBottom: 10 }}>{s.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{s.body}</p>
            </Card>
          ))}
        </div>

        {/* Core promise */}
        <div style={{ borderRadius: 24, border: `1px solid ${C.borderGlow}`, background: "linear-gradient(135deg, rgba(14,165,233,0.06) 0%, rgba(132,204,22,0.04) 100%)", padding: "36px 40px", textAlign: "center", maxWidth: 700, margin: "0 auto" }}>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: C.text, lineHeight: 1.5, marginBottom: 8 }}>
            "We will always show you the smartest, most cost-effective way to improve your home —
            <GradText> even if it means we do not make the most money.</GradText>"
          </div>
          <div style={{ fontSize: 13, color: C.faint, marginTop: 12 }}>EG Comfort · Energy Guys Comfort</div>
        </div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SOLUTIONS LADDER
// ═════════════════════════════════════════════════════════════════════════════
function Solutions() {
  const ladder = [
    { cost: "01", tag: "Every job",      price: "Before and after sealing",                 title: "Duct Leakage Testing", link: "/duct-leakage-testing-dallas", linkText: "What the test measures →",       body: "Your ducts are measured before sealing and again after, in CFM, so you see exactly how much leakage was eliminated.", color: C.lime },
    { cost: "02", tag: "Highest impact",   price: PRICE_LINE, title: "Aeroseal® Duct Sealing", link: "/aeroseal-duct-sealing-dallas", linkText: "Aeroseal pricing, process and FAQ →", body: "Aeroseal's own technicians seal leaks from the inside, including the ones behind walls and ceilings no one can reach, then re-test. You get a before/after report, and we manage your project start to finish. Most homes are done in one day.", color: C.sky, highlight: true },
    { cost: "03", tag: "Optional prep",  price: "Quoted after we see your photos",         title: "Duct Cleaning",           body: "For dusty systems or homes with pets, the ducts are cleaned before sealing so the system starts fresh.", color: "#818cf8" },
    { cost: "04", tag: "After sealing",  price: "Quoted after we see your photos",         title: "Attic Insulation Upgrade", body: "Once the ducts are tight, topping up attic insulation helps keep Texas heat out of the whole house. We'll tell you if your attic needs it, and if it doesn't.", color: C.limeLight },
  ];

  return (
    <section id="solutions" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <Divider />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "64px 24px 0" }}>
        <Label>Services</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          What we do. <GradText>And what it costs.</GradText>
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 540, marginBottom: 52 }}>
          One core service, done right, plus two add-ons when your photos show they're worth it. We only recommend what your home needs.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 860, margin: "0 auto" }}>
          {ladder.map((item, i) => (
            <div key={item.title} style={{
              background: item.highlight ? "linear-gradient(135deg, rgba(14,165,233,0.08) 0%, rgba(56,189,248,0.05) 100%)" : C.surface,
              border: `1px solid ${item.highlight ? C.borderGlow : C.border}`,
              borderRadius: 16, padding: "20px 24px",
              display: "flex", gap: 18, alignItems: "flex-start",
              transition: "border-color 0.2s",
            }}
              onMouseEnter={e => e.currentTarget.style.borderColor = "rgba(56,189,248,0.3)"}
              onMouseLeave={e => e.currentTarget.style.borderColor = item.highlight ? C.borderGlow : C.border}
            >
              {/* Cost indicator */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, flexShrink: 0, minWidth: 44, paddingTop: 2 }}>
                <div style={{ fontFamily: "monospace", fontSize: 12, color: item.color, fontWeight: 700 }}>{item.cost}</div>
                <div style={{ width: 2, flex: 1, background: i < ladder.length - 1 ? `linear-gradient(180deg, ${item.color}40, transparent)` : "transparent", borderRadius: 2, minHeight: 20 }} />
              </div>

              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: C.text }}>{item.title}</div>
                  <span style={{ fontFamily: "monospace", fontSize: 12, padding: "2px 8px", borderRadius: 4, background: `rgba(255,255,255,0.06)`, border: `1px solid ${item.color}40`, color: item.color, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                    {item.tag}
                  </span>
                  {item.highlight && (
                    <span style={{ fontFamily: "monospace", fontSize: 12, padding: "2px 8px", borderRadius: 4, background: "rgba(14,165,233,0.10)", color: C.sky, letterSpacing: "0.08em", textTransform: "uppercase" }}>Our core service</span>
                  )}
                </div>
                <div style={{ color: item.color, fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{item.price}</div>
                <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, margin: 0 }}>{item.body}</p>
                {item.link && <a href={item.link} style={{ display: "inline-block", marginTop: 8, color: C.sky, fontSize: 14, fontWeight: 600, textDecoration: "none" }}>{item.linkText}</a>}
              </div>
            </div>
          ))}
          <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, margin: "8px 0 0", padding: "0 6px" }}>
            <strong style={{ color: C.text }}>Crushed or disconnected ducts?</strong> Aeroseal can't reconnect a duct. If your photos show damage, a licensed HVAC contractor (yours, or one we refer) repairs it before sealing.
          </p>
        </div>

        <p style={{ textAlign: "center", fontSize: 13, color: C.faint, marginTop: 24 }}>
          Each additional AC system in the same home adds $400. Your price is confirmed on a quick call after we see your photos.
        </p>

        {/* NYT / McKinsey chart -- independent third-party validation */}
        <div style={{ maxWidth: 860, margin: "48px auto 0", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: "32px 32px 28px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <span style={{ fontFamily: "monospace", fontSize: 12, padding: "3px 10px", borderRadius: 4, background: "rgba(56,189,248,0.10)", color: C.sky, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700 }}>Independent Reporting</span>
            <span style={{ fontSize: 12, color: C.faint }}>The New York Times · McKinsey & Company</span>
          </div>
          <h3 style={{ fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.01em", lineHeight: 1.25, marginBottom: 8, color: C.text }}>
            Home Efficiency Opportunities
          </h3>
          <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, marginBottom: 24 }}>
            A McKinsey & Company analysis published by the New York Times ranked ten common home efficiency improvements by their annual energy-savings potential. <strong style={{ color: C.text }}>Sealing ducts came in first</strong>, and it is among the lower-cost improvements analyzed (2009 national data).
          </p>

          {/* Two headline stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
            <div style={{ background: "rgba(132,204,22,0.08)", border: `1px solid rgba(132,204,22,0.25)`, borderRadius: 12, padding: "18px 20px" }}>
              <div style={{ fontFamily: "monospace", fontSize: 12, color: C.lime, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>Seal Ducts — Ranked #1</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: C.lime, lineHeight: 1, marginBottom: 6 }}>510 <span style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>trillion BTUs</span></div>
              <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>Potential annual energy savings — nearly double the next-largest opportunity (basement insulation at 290).</div>
            </div>
            <div style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.border}`, borderRadius: 12, padding: "18px 20px" }}>
              <div style={{ fontFamily: "monospace", fontSize: 12, color: C.muted, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>Cost per million BTUs</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: C.text, lineHeight: 1, marginBottom: 6 }}>$4.90</div>
              <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>Much cheaper per unit of energy saved than upgrading heating equipment ($11.40) or windows ($7.30).</div>
            </div>
          </div>

          {/* Mini chart summary */}
          <div style={{ background: "rgba(0,0,0,0.15)", borderRadius: 12, padding: "16px 18px" }}>
            <div style={{ fontFamily: "monospace", fontSize: 12, color: C.muted, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, marginBottom: 10 }}>Top 5 improvements — trillions of BTUs</div>
            {[
              { name: "Seal ducts",                     val: 510, cost: "$4.90" },
              { name: "Insulate basement",              val: 290, cost: "$4.70" },
              { name: "Install programmable thermostat", val: 230, cost: "$4.20" },
              { name: "Insulate attic",                 val: 180, cost: "$5.50" },
              { name: "Upgrade heating equipment",      val: 160, cost: "$11.40" },
            ].map((row, i) => (
              <div key={row.name} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6, fontSize: 12 }}>
                <div style={{ width: 180, color: i === 0 ? C.lime : C.muted, fontWeight: i === 0 ? 700 : 400 }}>{row.name}</div>
                <div style={{ flex: 1, background: "rgba(255,255,255,0.05)", borderRadius: 4, height: 10, overflow: "hidden" }}>
                  <div style={{ width: `${(row.val / 510) * 100}%`, height: "100%", background: i === 0 ? C.lime : "rgba(132,204,22,0.4)", borderRadius: 4 }} />
                </div>
                <div style={{ width: 44, textAlign: "right", color: i === 0 ? C.lime : C.muted, fontFamily: "monospace", fontWeight: i === 0 ? 700 : 400 }}>{row.val}</div>
                <div style={{ width: 60, textAlign: "right", color: C.faint, fontFamily: "monospace", fontSize: 11 }}>{row.cost}</div>
              </div>
            ))}
            <div style={{ fontSize: 12, color: C.faint, marginTop: 10, fontStyle: "italic" }}>Source: McKinsey & Company, “Unlocking Energy Efficiency in the U.S. Economy” (2009), as charted by The New York Times. National figures for duct sealing in general, not a specific product or region. Cost figures are per million BTUs of lifetime energy savings.</div>
          </div>
        </div>
      </div>
      <Divider />
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HOW AEROSEAL WORKS (click-to-load video keeps the page fast)
// ═════════════════════════════════════════════════════════════════════════════
const AEROSEAL_VIDEO_ID = "u_duaY-CP28"; // "Aeroseal Duct Sealing Animation", official Aeroseal channel

function HowItWorks() {
  const [play, setPlay] = useState(false);
  const steps = [
    ["Protect", "Aeroseal's technicians cover your vents and isolate the furnace, coil and blower so only the ductwork is sealed."],
    ["Seal", "They pressurize the ducts and inject a water-based sealant mist. It sticks only where air escapes, building up until the leaks close."],
    ["Prove", "Leakage is tracked live as it drops. Then they re-test, and you get a written before/after report."],
  ];
  return (
    <section id="how" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }} className="eg-how">
        <div>
          <Label>How Aeroseal® Works</Label>
          <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
            Sealed from the inside.<br /><GradText>Proven with numbers.</GradText>
          </h2>
          <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 520, marginBottom: 32 }}>
            Most duct leaks are hidden behind walls, under insulation and in places no one can reach. Aeroseal finds and seals them from the inside, without tearing anything out.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {steps.map(([t, b], i) => (
              <div key={t} style={{ display: "flex", gap: 14 }}>
                <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, paddingTop: 3 }}>0{i + 1}</div>
                <div>
                  <div style={{ fontWeight: 700, color: C.text, marginBottom: 4 }}>{t}</div>
                  <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, margin: 0 }}>{b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 20, overflow: "hidden", border: `1px solid ${C.borderGlow}`, background: C.surface }}>
            {play ? (
              <iframe src={`https://www.youtube-nocookie.com/embed/${AEROSEAL_VIDEO_ID}?autoplay=1&rel=0`} title="How Aeroseal duct sealing works"
                allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
            ) : (
              <button onClick={() => setPlay(true)} aria-label="Play video: how Aeroseal duct sealing works"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, padding: 0, cursor: "pointer", background: `center / cover no-repeat url(https://i.ytimg.com/vi/${AEROSEAL_VIDEO_ID}/hqdefault.jpg)` }}>
                <span style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 72, height: 72, borderRadius: "50%", background: C.grad, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 32px rgba(0,0,0,0.4)" }}>
                  <svg viewBox="0 0 24 24" width={28} height={28} fill="#0d1117" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </button>
            )}
          </div>
          <div style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>Video: Aeroseal, LLC. <a href={`https://www.youtube.com/watch?v=${AEROSEAL_VIDEO_ID}`} style={{ color: C.muted }}>Watch on YouTube</a>.</div>
        </div>
      </div>
      <style>{`.eg-how{display:grid;gap:48px}@media(min-width:900px){.eg-how{grid-template-columns:1fr 1fr;align-items:center}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// MEASURED RESULTS (from Aeroseal Certified Leakage Reports; no customer details)
// ═════════════════════════════════════════════════════════════════════════════
const RESULT_RUNS = [
  { system: "System 1", ducts: "Supply", before: 59.35, after: 13.13, pct: 77.9 },
  { system: "System 1", ducts: "Return", before: 57.11, after: 9.55, pct: 83.3 },
  { system: "System 2", ducts: "Supply", before: 122.1, after: 26.27, pct: 78.5 },
  { system: "System 2", ducts: "Return", before: 57.68, after: 26.43, pct: 54.2 },
];
const RESULTS_NOTE = "Results from our own home: an EG Comfort owner's house in McKinney, TX (3,700 sq ft, two HVAC systems), sealed in one day in October 2025. Leakage measured in CFM at 25 Pa by the Aeroseal system before and after sealing, as shown on the Aeroseal Certified Leakage Reports. Results vary from home to home.";

function Results() {
  const stats = [
    ["296 → 75", "CFM of duct leakage, whole home"],
    ["75%", "less duct leakage"],
    ["7.5″ → 3.8″", "all the leaks combined, as one square hole"],
  ];
  const cell = { padding: "12px 10px", borderBottom: `1px solid ${C.border}`, fontSize: 14 };
  return (
    <section id="results" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Real Results</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          We had our own home sealed first.<br /><GradText>75% less duct leakage.</GradText>
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 620, marginBottom: 40 }}>
          Before we offered it to anyone else, we had our own ducts sealed: a 3,700 sq ft McKinney home with two HVAC systems. Here are the numbers. Every job ends with an Aeroseal certified leakage report like this one.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 40 }}>
          {stats.map(([v, l]) => (
            <Card key={l} glow>
              <div style={{ fontSize: "2rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.1 }}>{v}</div>
              <div style={{ color: C.muted, fontSize: 14, marginTop: 6 }}>{l}</div>
            </Card>
          ))}
        </div>
        <div className="eg-results-grid">
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: "8px 18px 18px", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", color: C.text }}>
              <caption style={{ textAlign: "left", color: C.muted, fontSize: 13, padding: "12px 10px 4px" }}>Duct leakage, CFM at 25 Pa</caption>
              <thead>
                <tr style={{ color: C.muted, textAlign: "left" }}>
                  <th scope="col" style={{ ...cell, fontWeight: 600 }}>Ducts</th>
                  <th scope="col" style={{ ...cell, fontWeight: 600, textAlign: "right" }}>Before</th>
                  <th scope="col" style={{ ...cell, fontWeight: 600, textAlign: "right" }}>After</th>
                  <th scope="col" style={{ ...cell, fontWeight: 600, textAlign: "right" }}>Reduction</th>
                </tr>
              </thead>
              <tbody>
                {RESULT_RUNS.map(r => (
                  <tr key={r.system + r.ducts}>
                    <th scope="row" style={{ ...cell, fontWeight: 500, textAlign: "left" }}>{r.system} · {r.ducts}</th>
                    <td style={{ ...cell, textAlign: "right", color: C.muted }}>{r.before.toFixed(1)}</td>
                    <td style={{ ...cell, textAlign: "right" }}>{r.after.toFixed(1)}</td>
                    <td style={{ ...cell, textAlign: "right", color: C.lime, fontWeight: 700 }}>{r.pct}%</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" style={{ ...cell, borderBottom: 0, fontWeight: 700, textAlign: "left" }}>Whole home</th>
                  <td style={{ ...cell, borderBottom: 0, textAlign: "right", color: C.muted }}>296.2</td>
                  <td style={{ ...cell, borderBottom: 0, textAlign: "right", fontWeight: 700 }}>75.4</td>
                  <td style={{ ...cell, borderBottom: 0, textAlign: "right", color: C.lime, fontWeight: 800 }}>74.6%</td>
                </tr>
              </tbody>
            </table>
          </div>
          <figure style={{ margin: 0, background: "#fff", borderRadius: 20, padding: 14, border: `1px solid ${C.border}` }}>
            <img src="/results/mckinney-sealing-graph.webp" width={620} height={705} loading="lazy"
              alt="Aeroseal sealing graph: System 2 supply duct leakage falling from 122.1 to 26.3 CFM over about 23 minutes of sealing"
              style={{ width: "100%", height: "auto", display: "block" }} />
            <figcaption style={{ color: "#334155", fontSize: 13, padding: "10px 4px 0", lineHeight: 1.5 }}>
              The Aeroseal machine records leakage as it drops. System 2 supply ducts: 122.1 → 26.3 CFM in about 23 minutes.
            </figcaption>
          </figure>
        </div>
        <p style={{ color: C.faint, fontSize: 12, lineHeight: 1.6, marginTop: 20, maxWidth: 820 }}>{RESULTS_NOTE}</p>
      </div>
      <style>{`.eg-results-grid{display:grid;gap:20px;align-items:start}@media(min-width:900px){.eg-results-grid{grid-template-columns:1.2fr 1fr}}`}</style>
    </section>
  );
}

// ─── Our own home: before/after charts ──────────────────────────────────────
// Billing months from our Atmos gas and Grayson-Collin electric bills.
// Sealed Oct 31, 2025. Gas: the 12 billing months before (Nov 2024–Oct 2025)
// vs the 12 after (Nov 2025–Oct 2026); Nov 2024 is read from the bill's chart.
// Electricity: Jan–Nov 2025 vs Jan–Nov 2026 (co-op bill history).
const HOME_GAS = [["Nov",213,182],["Dec",347,372],["Jan",538,431],["Feb",462,269],["Mar",226,181],["Apr",170,167],["May",111,128],["Jun",35,81],["Jul",40,65],["Aug",31,51],["Sep",85,70],["Oct",99,51]];
const HOME_ELEC = [["Jan",1697,1531],["Feb",2565,1630],["Mar",1982,1057],["Apr",1816,1572],["May",1917,1460],["Jun",2247,2254],["Jul",2261,3154],["Aug",3046,3424],["Sep",3931,3852],["Oct",2737,2833],["Nov",1784,1433]];
const BEFORE_INK = "#64748b";
const num = n => n.toLocaleString("en-US");

function Legend({ before, after }) {
  const sw = c => <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: c, marginRight: 6 }} />;
  return (
    <div style={{ display: "flex", gap: 16, fontSize: 12, color: C.muted, flexWrap: "wrap" }}>
      <span>{sw(BEFORE_INK)}{before}</span><span>{sw(C.lime)}{after}</span>
    </div>
  );
}

function BeforeAfterChart({ title, unit, rows, before, after, summary }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(...rows.flatMap(r => [r[1], r[2]]));
  const tb = rows.reduce((a, r) => a + r[1], 0), ta = rows.reduce((a, r) => a + r[2], 0);
  const h = hover == null ? null : rows[hover];
  const pct = (b, a) => Math.round((1 - a / b) * 100);
  const readout = h
    ? `${h[0]}: ${num(h[1])} → ${num(h[2])} ${unit} (${h[2] <= h[1] ? `${pct(h[1], h[2])}% less` : `${-pct(h[1], h[2])}% more`})`
    : summary(tb, ta);
  return (
    <figure style={{ margin: 0, background: "rgba(255,255,255,0.02)", border: `1px solid ${C.border}`, borderRadius: 14, padding: "18px 18px 12px" }}>
      <figcaption style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline", marginBottom: 6 }}>
        <span style={{ fontWeight: 700, color: C.text, fontSize: 15 }}>{title}</span>
        <Legend before={before} after={after} />
      </figcaption>
      <div aria-live="polite" style={{ fontSize: 13, color: C.text, minHeight: 20, marginBottom: 10 }}>{readout}</div>
      <div role="img" aria-label={`${title}: ${summary(tb, ta)}`} style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 170, borderBottom: `1px solid ${C.border}` }} onMouseLeave={() => setHover(null)}>
        {rows.map((r, i) => (
          <button key={r[0]} type="button" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
            aria-label={`${r[0]}: before ${num(r[1])}, after ${num(r[2])} ${unit}`}
            style={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, background: hover === i ? "rgba(255,255,255,0.05)" : "transparent", border: 0, padding: "0 1px", cursor: "pointer", borderRadius: 4 }}>
            <span style={{ width: "45%", height: `${(r[1] / max) * 100}%`, background: BEFORE_INK, borderRadius: "4px 4px 0 0" }} />
            <span style={{ width: "45%", height: `${(r[2] / max) * 100}%`, background: C.lime, borderRadius: "4px 4px 0 0" }} />
          </button>
        ))}
      </div>
      <div aria-hidden="true" style={{ display: "flex", gap: 4, marginTop: 6 }}>
        {rows.map(r => <span key={r[0]} style={{ flex: 1, textAlign: "center", fontSize: 11, color: C.faint }}>{r[0]}</span>)}
      </div>
      <details style={{ marginTop: 10 }}>
        <summary style={{ fontSize: 12, color: C.muted, cursor: "pointer" }}>See the numbers</summary>
        <table style={{ width: "100%", fontSize: 12, color: C.muted, borderCollapse: "collapse", marginTop: 8 }}>
          <thead><tr><th style={{ textAlign: "left" }}>Month</th><th style={{ textAlign: "right" }}>{before}</th><th style={{ textAlign: "right" }}>{after}</th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r[0]}><td>{r[0]}</td><td style={{ textAlign: "right" }}>{num(r[1])}</td><td style={{ textAlign: "right" }}>{num(r[2])}</td></tr>)}
            <tr><td style={{ color: C.text }}>Total</td><td style={{ textAlign: "right", color: C.text }}>{num(tb)}</td><td style={{ textAlign: "right", color: C.text }}>{num(ta)}</td></tr>
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function LeakageBars() {
  const row = (label, v, w, color) => (
    <div style={{ display: "grid", gridTemplateColumns: "64px 1fr", alignItems: "center", gap: 10, marginBottom: 8 }}>
      <span style={{ fontSize: 12, color: C.muted }}>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: `${w}%`, height: 22, background: color, borderRadius: "0 4px 4px 0" }} />
        <span style={{ fontSize: 13, color: C.text, whiteSpace: "nowrap" }}>{v} CFM</span>
      </div>
    </div>
  );
  return (
    <figure style={{ margin: 0, background: "rgba(255,255,255,0.02)", border: `1px solid ${C.border}`, borderRadius: 14, padding: 18 }}>
      <figcaption style={{ fontWeight: 700, color: C.text, fontSize: 15, marginBottom: 12 }}>Duct leakage, measured by Aeroseal's computer: <span style={{ color: C.limeLight }}>74.6% less</span></figcaption>
      {row("Before", "296", 80, BEFORE_INK)}
      {row("After", "75", 80 * 75.4 / 296.2, C.lime)}
    </figure>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// TRUST
// ═════════════════════════════════════════════════════════════════════════════
function Trust() {
  const pillars = [
    { icon: "🔍", title: "Nothing else to sell", body: "We don't sell, install or service HVAC equipment. Our advice is about your ducts, and your HVAC company stays your HVAC company." },
    { icon: "📊", title: "We show you the options", body: "You see the full picture: the problem, the possible fixes, the cost of each, and the expected outcome. You decide." },
    { icon: "💬", title: "We explain the why", body: "Every recommendation comes with data behind it. Not a gut feeling, not a sales technique — measured evidence." },
    { icon: "🤝", title: "We let you decide", body: "There is no pressure and no countdown timer. If you are not ready, the data will still be there when you are." },
  ];

  return (
    <section id="trust" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Why EG Comfort</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 52 }}>
          We only do ducts.<br />
          <GradText>So we never sell you equipment.</GradText>
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14, marginBottom: 56 }}>
          {pillars.map(p => (
            <Card key={p.title}>
              <div style={{ fontSize: 28, marginBottom: 12 }}>{p.icon}</div>
              <div style={{ fontWeight: 700, color: C.text, fontSize: 15, marginBottom: 8 }}>{p.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{p.body}</p>
            </Card>
          ))}
        </div>

        {/* Real home case study — measured before and after */}
        <div style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 24, padding: 32, boxShadow: "0 0 48px rgba(56,189,248,0.06)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, fontFamily: "monospace", color: C.sky, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 20 }}>Our own McKinney home · a year of utility bills, before and after</div>

          <div className="eg-homecase" style={{ display: "grid", gap: 14, marginBottom: 24 }}>
            {[
              ["~$850 / yr", "less gas and electricity used, priced at our December 2026 utility rates"],
              ["20% less gas", "in heating season (Nov–Mar): 1,786 → 1,435 CCF"],
              ["1,783 kWh less", "electricity, Jan–Nov 2026 vs Jan–Nov 2025 (7% lower)"],
              ["~3½ years", "for savings like ours to add up to a $3,000 sealing job"],
            ].map(([big, small]) => (
              <div key={big} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.15 }}>{big}</div>
                <div style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>{small}</div>
              </div>
            ))}
          </div>

          <div style={{ marginBottom: 14 }}><LeakageBars /></div>
          <div className="eg-homecharts" style={{ display: "grid", gap: 14, marginBottom: 24 }}>
            <BeforeAfterChart title="Gas, every billing month" unit="CCF" rows={HOME_GAS}
              before="Year before sealing" after="Year after sealing"
              summary={(b, a) => `${num(b)} → ${num(a)} CCF for the year: ${num(b - a)} CCF less (10% less per day). Tap a month.`} />
            <BeforeAfterChart title="Electricity, Jan–Nov" unit="kWh" rows={HOME_ELEC}
              before="2025 (before)" after="2026 (after)"
              summary={(b, a) => `${num(b)} → ${num(a)} kWh: ${num(b - a)} kWh less. Tap a month.`} />
          </div>

          <blockquote style={{ margin: "0 0 20px", padding: "4px 0 4px 18px", borderLeft: `3px solid ${C.lime}` }}>
            <p style={{ color: C.text, fontSize: "1.1rem", lineHeight: 1.6, margin: "0 0 6px" }}>"Our furnace used to run constantly. Now it heats the house and shuts off. No more cold spots, less dust, and the house is much more comfortable in every season."</p>
            <footer style={{ color: C.muted, fontSize: 13 }}>Stonebridge Ranch homeowner, McKinney</footer>
          </blockquote>

          <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.65 }}>
            This is our own home: we had it sealed on October 31, 2025, before we offered Aeroseal to anyone else. One home. Bills compared as metered, not adjusted for weather: winter 2026 was milder than 2025, which helped the gas numbers, and the hotter summer of 2026 used more electricity than 2025 (you can see it in July and August). Summer gas rose for reasons unrelated to the ducts. November 2024 gas is read from the bill's chart; October 2026 was a short 17-day bill, so the gas comparison is per day. Dollar value = gas saved × $2.36 per CCF plus electricity saved × $0.156 per kWh, including taxes and fees on our December 2026 bills; utility rates rose during 2026, so the same savings were worth less at last year's rates. Your home, weather and usage will differ; we don't promise a savings amount.
          </div>
        </div>
        <style>{`@media(min-width:600px){.eg-homecase{grid-template-columns:1fr 1fr}}@media(min-width:1000px){.eg-homecase{grid-template-columns:repeat(4,1fr)}}@media(min-width:900px){.eg-homecharts{grid-template-columns:1fr 1fr}}`}</style>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HOME EFFICIENCY SCORE TOOL (interactive)
// ═════════════════════════════════════════════════════════════════════════════
const QUIZ = [
  {
    q: "What's the approximate size of your home?",
    opts: [
      { label: "Under 1,500 sq ft",       scores: {}, home: { sqft: 1200 } },
      { label: "1,500 – 2,500 sq ft",     scores: {}, home: { sqft: 2000 } },
      { label: "2,500 – 4,000 sq ft",     scores: {}, home: { sqft: 3200 } },
      { label: "Over 4,000 sq ft",        scores: {}, home: { sqft: 4500 } },
    ],
  },
  {
    q: "What's your average monthly electric bill?",
    opts: [
      { label: "Under $100",              scores: {}, home: { elecBill: 75 } },
      { label: "$100 – $200",             scores: {}, home: { elecBill: 150 } },
      { label: "$200 – $350",             scores: {}, home: { elecBill: 275 } },
      { label: "Over $350",               scores: {}, home: { elecBill: 425 } },
    ],
  },
  {
    q: "What's your average monthly gas bill?",
    opts: [
      { label: "All-electric home",       scores: {}, home: { gasBill: 0 } },
      { label: "Under $40",               scores: {}, home: { gasBill: 25 } },
      { label: "$40 – $100",              scores: {}, home: { gasBill: 70 } },
      { label: "$100 – $200",             scores: {}, home: { gasBill: 150 } },
      { label: "Over $200",               scores: {}, home: { gasBill: 250 } },
    ],
  },
  {
    q: "How would you describe your home's comfort?",
    opts: [
      { label: "Comfortable throughout",     scores: { comfort: 90, airflow: 80 } },
      { label: "One or two rooms are off",    scores: { comfort: 60, airflow: 55 } },
      { label: "Multiple rooms are a problem",scores: { comfort: 35, airflow: 40 } },
      { label: "It never feels right",        scores: { comfort: 20, airflow: 25 } },
    ],
  },
  {
    q: "How are your energy bills?",
    opts: [
      { label: "Normal for my area",       scores: { savings: 80, hvac: 75 } },
      { label: "A bit high",               scores: { savings: 55, hvac: 60 } },
      { label: "High and climbing",        scores: { savings: 35, hvac: 40 } },
      { label: "Seriously high",           scores: { savings: 20, hvac: 30 } },
    ],
  },
  {
    q: "Do you notice dust or air quality issues?",
    opts: [
      { label: "No issues",         scores: { air: 85 } },
      { label: "Some dust buildup", scores: { air: 60 } },
      { label: "Noticeable dust",   scores: { air: 40 } },
      { label: "Significant issue", scores: { air: 20 } },
    ],
  },
  {
    q: "How old is your duct system?",
    opts: [
      { label: "Under 10 years",          scores: { airflow: 85, hvac: 80 } },
      { label: "10–20 years",             scores: { airflow: 65, hvac: 65 } },
      { label: "Over 20 years",           scores: { airflow: 40, hvac: 45 } },
      { label: "Not sure",                scores: { airflow: 50, hvac: 55 } },
    ],
  },
  {
    q: "Has your duct system ever been sealed or cleaned?",
    opts: [
      { label: "Yes, in the last few years", scores: { airflow: 80, air: 80 } },
      { label: "Once, long ago",             scores: { airflow: 55, air: 55 } },
      { label: "Never",                      scores: { airflow: 35, air: 40 } },
      { label: "Not sure",                   scores: { airflow: 45, air: 50 } },
    ],
  },
];

const DIM_DEFAULTS = { comfort: 70, airflow: 70, air: 70, savings: 70, hvac: 70 };
const DIM_LABELS   = { comfort: "Comfort", airflow: "Airflow", air: "Air Quality", savings: "Energy Savings", hvac: "Duct System Health" };
const DIM_COLORS   = { comfort: "#38bdf8", airflow: "#84cc16", air: "#a78bfa", savings: "#f59e0b", hvac: "#f97316" };

function ScoreBar({ label, value, color }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
        <span style={{ color: C.muted, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
        <span style={{ color, fontFamily: "monospace", fontWeight: 600 }}>{value}</span>
      </div>
      <div style={{ height: 5, borderRadius: 999, background: "rgba(30,41,59,0.8)" }}>
        <div style={{ height: "100%", width: `${value}%`, borderRadius: 999, background: color, transition: "width 1s cubic-bezier(0.4,0,0.2,1)" }} />
      </div>
    </div>
  );
}

function ScoreTool() {
  const [step, setStep]       = useState(0);
  const [answers, setAnswers] = useState({});
  const [dims, setDims]       = useState(DIM_DEFAULTS);
  const [home, setHome]       = useState({ sqft: 2500, elecBill: 150, gasBill: 70 });

  const isIntro  = step === 0;
  const isResult = step === QUIZ.length + 1;
  const qIdx     = step - 1;

  const handleAnswer = (opt) => {
    const next = { ...answers, [qIdx]: opt };
    setAnswers(next);

    if (opt.home) setHome(h => ({ ...h, ...opt.home }));

    const merged = { ...DIM_DEFAULTS };
    Object.values(next).forEach(o => {
      Object.entries(o.scores).forEach(([k, v]) => { merged[k] = Math.min(merged[k], v); });
    });
    setDims(merged);
    setStep(step + 1);
  };

  const overall = Math.round(Object.values(dims).reduce((a, b) => a + b, 0) / Object.keys(dims).length);
  const color   = overall >= 75 ? C.lime : overall >= 55 ? "#f59e0b" : "#ef4444";

  const recs = [];
  if (dims.airflow < 60) recs.push("Duct sealing (Aeroseal®) — your answers point to significant duct leakage. A few photos show whether sealing is a fit; leakage is measured on sealing day.");
  if (dims.comfort < 60) recs.push("Get your price — tell us how many AC systems you have, send a few photos, and we'll confirm on a quick call. No one visits until you know the price.");
  if (dims.air     < 55) recs.push("Duct cleaning + seal — remove accumulated dust from the duct system, then seal from the inside.");
  if (dims.hvac    < 50) recs.push("Duct review — send a few photos and we'll tell you what your ducts need, with before/after numbers on sealing day.");
  if (recs.length === 0) recs.push("Your answers don't point to a big duct problem. If a room still bothers you, send a few photos and we'll tell you honestly.");

  // Duct-related loss as a share of heating & cooling cost, capped at ENERGY STAR's
  // "as much as 20%" for sealing and insulating ducts. Heating & cooling is
  // assumed to be about half of the utility bill (HVAC_SHARE).
  const HVAC_SHARE  = 0.5;
  const wasteBand   = overall >= 85 ? [0.03, 0.05]
                    : overall >= 70 ? [0.05, 0.10]
                    : overall >= 50 ? [0.10, 0.15]
                    : [0.15, 0.20];
  const combinedBill = (home.elecBill || 0) + (home.gasBill || 0);
  const annualCost   = Math.max(combinedBill * 12, home.sqft * 1.80) * HVAC_SHARE;
  const annualLow    = Math.round(annualCost * wasteBand[0] / 50) * 50;
  const annualHigh   = Math.round(annualCost * wasteBand[1] / 50) * 50;
  const monthlyLow   = Math.round(annualLow / 12 / 5) * 5;
  const monthlyHigh  = Math.round(annualHigh / 12 / 5) * 5;
  const elecShare    = combinedBill > 0 ? (home.elecBill || 0) / combinedBill : 1;
  const elecLow      = Math.round(annualLow * elecShare / 50) * 50;
  const elecHigh     = Math.round(annualHigh * elecShare / 50) * 50;
  const gasLow       = Math.round(annualLow * (1 - elecShare) / 50) * 50;
  const gasHigh      = Math.round(annualHigh * (1 - elecShare) / 50) * 50;
  const hasGas       = (home.gasBill || 0) > 0;

  return (
    <section id="score" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <Divider />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "64px 24px 0" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 48, alignItems: "start" }} className="eg-score-grid">

          {/* Left: copy */}
          <div style={{ maxWidth: 480 }}>
            <Label>Home Efficiency Score</Label>
            <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.6rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 16 }}>
              See what your home<br /><GradText>actually needs.</GradText>
            </h2>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 20 }}>
              Answer a few quick questions. Get a real efficiency profile — plus an estimate of what your home could be wasting every year.
            </p>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 32 }}>
              No email required to see your score. If the results suggest real issues, the next step is your price: a few questions, a few photos and a quick call. No one comes to your home until you know what it costs.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                "Takes under 2 minutes",
                "Instant score across 5 areas",
                "Estimated annual waste in dollars",
                "Clear recommended next steps",
                "No obligation to book",
              ].map(t => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.muted }}>
                  <span style={{ color: C.lime, fontWeight: 700, fontSize: 12 }}>✓</span>{t}
                </div>
              ))}
            </div>
          </div>

          {/* Right: quiz card */}
          <div>
            <div style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 24, padding: 32, boxShadow: "0 0 48px rgba(56,189,248,0.08)", maxWidth: 480 }}>

              {/* INTRO */}
              {isIntro && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                    <div>
                      <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Home Efficiency Score</div>
                      <div style={{ fontWeight: 700, color: C.text, fontSize: 16 }}>{QUIZ.length} quick questions</div>
                    </div>
                    <span style={{ fontFamily: "monospace", fontSize: 9, padding: "3px 8px", borderRadius: 4, background: "rgba(56,189,248,0.1)", color: C.sky, border: `1px solid ${C.borderGlow}`, letterSpacing: "0.08em" }}>FREE</span>
                  </div>
                  {/* Sample score preview */}
                  <div style={{ background: C.surfaceAlt, borderRadius: 16, padding: 20, marginBottom: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                      <div>
                        <div style={{ fontFamily: "monospace", fontSize: 12, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em" }}>Sample output</div>
                        <div style={{ fontSize: "2.8rem", fontWeight: 800, color: C.text, lineHeight: 1 }}>62</div>
                      </div>
                      <svg viewBox="0 0 80 80" width={72} height={72}>
                        <circle cx="40" cy="40" r="30" fill="none" stroke="#1e293b" strokeWidth="8" />
                        <circle cx="40" cy="40" r="30" fill="none" stroke="url(#sg)" strokeWidth="8" strokeLinecap="round"
                          strokeDasharray={`${2*Math.PI*30*0.62} ${2*Math.PI*30}`} transform="rotate(-90 40 40)" />
                        <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#0ea5e9"/><stop offset="100%" stopColor="#84cc16"/></linearGradient></defs>
                      </svg>
                    </div>
                    {Object.entries(DIM_LABELS).slice(0, 4).map(([k, l]) => (
                      <ScoreBar key={k} label={l} value={[58, 54, 66, 45, 72, 60][Object.keys(DIM_LABELS).indexOf(k)]} color={DIM_COLORS[k]} />
                    ))}
                    <div style={{ marginTop: 12, padding: "10px 12px", background: "rgba(56,189,248,0.06)", borderRadius: 8, textAlign: "center" }}>
                      <span style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>Sample waste · </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: C.limeLight }}>$1,800–$3,200/yr</span>
                    </div>
                  </div>
                  <BtnPrimary onClick={() => setStep(1)} style={{ width: "100%", justifyContent: "center" }}>Start the Quiz →</BtnPrimary>
                </div>
              )}

              {/* QUESTION */}
              {!isIntro && !isResult && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                    <span style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, letterSpacing: "0.1em" }}>{step} / {QUIZ.length}</span>
                    <div style={{ flex: 1, margin: "0 16px", height: 4, borderRadius: 999, background: C.surfaceAlt, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${(step / QUIZ.length) * 100}%`, background: C.gradText, transition: "width 0.3s" }} />
                    </div>
                    <button onClick={() => setStep(0)} style={{ background: "none", border: "none", cursor: "pointer", color: C.faint, fontSize: 12, fontFamily: "inherit" }}>Reset</button>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 17, color: C.text, marginBottom: 20, lineHeight: 1.4 }}>{QUIZ[qIdx].q}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {QUIZ[qIdx].opts.map(opt => (
                      <button key={opt.label} onClick={() => handleAnswer(opt)}
                        style={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px", cursor: "pointer", color: C.text, fontSize: 14, fontFamily: "inherit", textAlign: "left", transition: "all 0.18s" }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = C.sky; e.currentTarget.style.background = "rgba(56,189,248,0.06)"; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.background = C.surfaceAlt; }}>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* RESULT */}
              {isResult && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                    <div>
                      <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Your Score</div>
                      <div style={{ fontSize: "2.8rem", fontWeight: 800, color, lineHeight: 1 }}>{overall}</div>
                      <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>out of 100</div>
                    </div>
                    <svg viewBox="0 0 80 80" width={72} height={72}>
                      <circle cx="40" cy="40" r="30" fill="none" stroke="#1e293b" strokeWidth="8" />
                      <circle cx="40" cy="40" r="30" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
                        strokeDasharray={`${2*Math.PI*30*(overall/100)} ${2*Math.PI*30}`} transform="rotate(-90 40 40)" />
                    </svg>
                  </div>

                  <div style={{ marginBottom: 20 }}>
                    {Object.entries(DIM_LABELS).map(([k, l]) => (
                      <ScoreBar key={k} label={l} value={dims[k]} color={DIM_COLORS[k]} />
                    ))}
                  </div>

                  <div style={{ background: "linear-gradient(135deg, rgba(56,189,248,0.08), rgba(132,204,22,0.08))", border: `1px solid ${C.borderGlow}`, borderRadius: 12, padding: 18, marginBottom: 18, textAlign: "center" }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.sky, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Possible duct-related loss</div>
                    <div style={{ fontSize: "1.9rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.1 }}>
                      ${annualLow.toLocaleString()}–${annualHigh.toLocaleString()}<span style={{ fontSize: "1rem", fontWeight: 600, color: C.muted }}> / yr</span>
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>about ${monthlyLow}–${monthlyHigh} per month</div>
                    {hasGas ? (
                      <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>Electric</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: C.sky }}>${elecLow.toLocaleString()}–${elecHigh.toLocaleString()}/yr</div>
                        </div>
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>Gas</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: C.limeLight }}>${gasLow.toLocaleString()}–${gasHigh.toLocaleString()}/yr</div>
                        </div>
                      </div>
                    ) : null}
                    <div style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>Rough estimate, not a quote or a promise of savings: about half of ~${home.elecBill || 0}/mo electric{hasGas ? ` + ~$${home.gasBill}/mo gas` : ""} goes to heating and cooling, and leaky ducts can waste up to about 20% of that (ENERGY STAR).</div>
                  </div>

                  {recs.length > 0 && (
                    <div style={{ background: "rgba(56,189,248,0.05)", border: `1px solid ${C.borderGlow}`, borderRadius: 12, padding: 16, marginBottom: 18 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: C.sky, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top recommendations</div>
                      {recs.slice(0,3).map(r => (
                        <div key={r} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                          <span style={{ color: C.lime, fontSize: 12, marginTop: 2, flexShrink: 0 }}>→</span>
                          <span style={{ color: C.muted, fontSize: 13, lineHeight: 1.5 }}>{r}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <BtnPrimary onClick={() => scrollTo("cta")} style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}>Get My Price</BtnPrimary>
                  <button onClick={() => { setStep(0); setAnswers({}); setDims(DIM_DEFAULTS); }} style={{ width: "100%", background: "none", border: "none", cursor: "pointer", color: C.faint, fontSize: 13, fontFamily: "inherit", padding: "8px 0" }}>Retake quiz</button>
                </div>
              )}

            </div>
          </div>
        </div>
      </div>
      <Divider />
      <style>{`@media(min-width:900px){.eg-score-grid{grid-template-columns:1fr 1fr!important}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FAQ
// ═════════════════════════════════════════════════════════════════════════════
function FAQ() {
  const [open, setOpen] = useState(null);
  const faqs = [
    { q: "What is the first step?", a: "Get your price: tell us your ZIP and how many AC systems you have. Then send a few photos and we'll go over them on a quick 15-minute call. Nobody comes to your home until you know the price. Not sure yet? Take the Home Efficiency Score." },
    { q: "Who does the sealing?", a: "Aeroseal's own technicians. EG Comfort manages your project from your first photo to your final report, and you work with us, and pay us, start to finish." },
    { q: "Is this just another HVAC sales pitch?", a: "No. We only do ducts. We don't sell, install or service HVAC equipment, so we have no reason to push a new system. We get your ducts sealed with Aeroseal, and we add cleaning or attic insulation only when your home needs it." },
    { q: "How does Aeroseal duct sealing work?", a: "Aeroseal's technicians cover your vents, protect the furnace, coil and blower, then pressurize the duct system and inject a sealant mist. It sticks only where air escapes, building up until the leaks close, including leaks no one can see or reach. They re-test, and you get a written before-and-after report." },
    { q: "What does it cost?", a: `Aeroseal duct sealing is ${PRICE_LINE} system in the same home. So 1 system is $3,000, 2 are $3,400 and 3 are $3,800. Your price is confirmed on a quick call after we see your photos. It only changes if your photos show your ducts need a repair or cleaning first (quoted separately, before any work), or your home has 5 or more systems. The price we confirm on the call is the price you pay.` },
    { q: "Is the sealant safe, and how long does it take?", a: "The sealant is water-based and cures in place inside the ducts. Most homes are done in one day." },
    { q: "What if my ducts are crushed or disconnected?", a: "Aeroseal seals holes and gaps up to about 5/8 inch; it can't reconnect a duct. If your photos show damage, a licensed HVAC contractor (yours, or one we refer) repairs it before sealing." },
    { q: "Do I need a new HVAC unit?", a: "Not necessarily, and either way, that is not what we sell. Most comfort and efficiency problems in DFW homes come from leaky ducts, not equipment failure. Sealing the ducts lets your existing system deliver the air it was designed to." },
    { q: "Who is this for?", a: "Homeowners dealing with hot and cold rooms, high bills, excessive dust, a system that runs constantly, or a house that just never feels right, no matter when the equipment was last replaced." },
  ];

  return (
    <section id="faq" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 24px" }}>
        <Label>FAQ</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.6rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 48 }}>
          Common questions.
        </h2>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "FAQPage",
          mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        }) }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {faqs.map(({ q, a }, i) => (
            <div key={q} style={{ background: C.surface, border: `1px solid ${open === i ? C.borderGlow : C.border}`, borderRadius: 16, overflow: "hidden", transition: "border-color 0.2s" }}>
              <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-controls={`faq-a-${i}`}
                style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, fontFamily: "inherit" }}>
                <span style={{ fontWeight: 600, fontSize: 15, color: C.text, textAlign: "left" }}>{q}</span>
                <span style={{ color: open === i ? C.sky : C.faint, fontSize: 18, flexShrink: 0, transition: "transform 0.25s", transform: open === i ? "rotate(45deg)" : "none" }}>+</span>
              </button>
              <div id={`faq-a-${i}`} hidden={open !== i} style={{ padding: "0 24px 20px" }}>
                <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.75, margin: 0 }}>{a}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// LEAD FORM
// ═════════════════════════════════════════════════════════════════════════════
function LeadForm() {
  const [data, setData] = useState({ name: "", phone: "", email: "", zip: "", acSystems: "", issue: "", message: "", smsService: false, smsMarketing: false, eg_hp: "" });
  const loadedAt = useRef(0);
  useEffect(() => { loadedAt.current = Date.now(); }, []);
  const [status, setStatus] = useState("idle");

  const update = (field) => (e) => setData(d => ({ ...d, [field]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const systems = data.acSystems === "5+" ? 5 : Number(data.acSystems) || 0;

  const submit = async (e) => {
    e.preventDefault();
    setStatus("submitting");
    const payload = { ...data, fillMs: loadedAt.current ? Date.now() - loadedAt.current : null, pageUrl: window.location.href, referrer: document.referrer };
    try {
      const res = await fetch(LEAD_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok || res.status === 400) { setStatus(res.ok ? "success" : "error"); return; }
    } catch { /* fall through to direct email */ }
    try {
      if (!FORMSPREE_ENDPOINT) throw new Error("no fallback");
      const res = await fetch(FORMSPREE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...payload, _subject: "New website lead (site API down)" }),
      });
      setStatus(res.ok ? "success" : "error");
    } catch {
      setStatus("error");
    }
  };

  if (status === "success") {
    return (
      <div style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 40, textAlign: "center" }}>
        <div style={{ fontSize: 36, color: C.lime, marginBottom: 12 }}>✓</div>
        <div style={{ fontWeight: 700, fontSize: 18, color: C.text, marginBottom: 8 }}>Thanks, {data.name.split(" ")[0] || "we got it"}!</div>
        {systems > 0 && (
          <div style={{ margin: "4px 0 14px" }}>
            <div style={{ fontSize: 13, color: C.muted }}>Aeroseal duct sealing for {systems} AC system{systems > 1 ? "s" : ""}{data.acSystems === "5+" ? " or more" : ""}</div>
            <div style={{ fontSize: 34, fontWeight: 800, color: C.text, letterSpacing: "-0.02em" }}>{usd(priceFor(systems))}{data.acSystems === "5+" ? "+" : ""}</div>
          </div>
        )}
        <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>
          Next, we'll need a few photos to confirm your price: your indoor AC unit, your return grille (where the filter goes), the label on your outdoor unit, and a wide shot of the ducts in your attic if you can safely reach it.
          {data.smsService ? " Check your texts for the list." : " We'll email you the list within one business day."}
          {" "}Then we confirm everything on a quick 15-minute call.
        </p>
      </div>
    );
  }

  const inputStyle = {
    width: "100%", padding: "12px 14px", background: C.surfaceAlt, border: `1px solid ${C.border}`,
    borderRadius: 10, color: C.text, fontFamily: "inherit", fontSize: 16, transition: "border-color 0.2s",
  };
  const onFocus = e => { e.currentTarget.style.borderColor = C.sky; };
  const onBlur  = e => { e.currentTarget.style.borderColor = C.border; };

  return (
    <form onSubmit={submit} style={{ position: "relative", background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 28, display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 0 48px rgba(56,189,248,0.06)" }}>
      <div style={{ fontWeight: 700, fontSize: 16, color: C.text, marginBottom: 4 }}>Get your price</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <input required aria-label="Name" autoComplete="name" placeholder="Name" value={data.name} onChange={update("name")} style={inputStyle} onFocus={onFocus} onBlur={onBlur} />
        <input required type="tel" aria-label="Phone" autoComplete="tel" inputMode="tel" placeholder="Phone" value={data.phone} onChange={update("phone")} style={inputStyle} onFocus={onFocus} onBlur={onBlur} />
      </div>
      <input required type="email" aria-label="Email" autoComplete="email" placeholder="Email" value={data.email} onChange={update("email")} style={inputStyle} onFocus={onFocus} onBlur={onBlur} />
      <input aria-label="ZIP code" autoComplete="postal-code" inputMode="numeric" placeholder="ZIP code" value={data.zip} onChange={update("zip")} style={inputStyle} onFocus={onFocus} onBlur={onBlur} />
      <select required aria-label="Number of AC systems" value={data.acSystems} onChange={update("acSystems")} style={{ ...inputStyle, appearance: "none", cursor: "pointer" }}>
        <option value="">How many AC systems does your home have?</option>
        <option value="1">1 system</option>
        <option value="2">2 systems</option>
        <option value="3">3 systems</option>
        <option value="4">4 systems</option>
        <option value="5+">5 or more</option>
      </select>
      {systems > 0 && (
        <div aria-live="polite" style={{ fontSize: 14, color: C.muted, padding: "2px 2px" }}>
          Aeroseal sealing: <strong style={{ color: C.lime }}>{usd(priceFor(systems))}{data.acSystems === "5+" ? "+" : ""}</strong>. Changes only if photos show a repair or cleaning is needed first, quoted before any work.
        </div>
      )}
      <select aria-label="Main issue" value={data.issue} onChange={update("issue")} style={{ ...inputStyle, appearance: "none", cursor: "pointer" }}>
        <option value="">What's the main issue? (optional)</option>
        <option value="hotCold">Hot and cold rooms</option>
        <option value="highBills">High energy bills</option>
        <option value="dust">Excessive dust</option>
        <option value="runtime">System runs constantly</option>
        <option value="notSure">Not sure yet</option>
      </select>
      <textarea aria-label="Anything else we should know" placeholder="Anything else we should know? (optional)" value={data.message} onChange={update("message")} rows={3} style={{ ...inputStyle, resize: "vertical", minHeight: 72 }} onFocus={onFocus} onBlur={onBlur} />
      {/* Honeypot: hidden from people, filled in by bots. Name avoids browser autofill. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>Leave this empty<input name="eg_hp" tabIndex={-1} autoComplete="off" value={data.eg_hp} onChange={update("eg_hp")} /></label>
      </div>
      {[["smsService", SMS_SERVICE_TEXT], ["smsMarketing", SMS_MARKETING_TEXT]].map(([field, text]) => (
        <label key={field} style={{ display: "flex", gap: 12, alignItems: "flex-start", minHeight: 44, padding: "4px 0", fontSize: 12.5, lineHeight: 1.55, color: C.muted, cursor: "pointer" }}>
          <input type="checkbox" checked={data[field]} onChange={update(field)} style={{ width: 20, height: 20, marginTop: 1, accentColor: C.sky, flexShrink: 0 }} />
          <span>{text}</span>
        </label>
      ))}
      <div style={{ fontSize: 12.5, color: C.muted }}>
        Both boxes are optional. <a href="/privacy.html" style={{ color: C.sky }}>Privacy Policy</a> · <a href="/terms.html" style={{ color: C.sky }}>SMS Terms</a>
      </div>
      {status === "error" && (
        <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, padding: "10px 12px", fontSize: 13, color: "#fca5a5" }}>
          Couldn't submit — please call <a href="tel:+14698636262" style={{ color: "#fca5a5" }}>(469) 863-6262</a> or email <a href="mailto:admin@egcomfort.com" style={{ color: "#fca5a5" }}>admin@egcomfort.com</a>.
        </div>
      )}
      <button type="submit" disabled={status === "submitting"} style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15,
        border: "none", borderRadius: 12, padding: "14px 28px",
        cursor: status === "submitting" ? "default" : "pointer",
        boxShadow: "0 4px 24px rgba(56,189,248,0.25)", transition: "all 0.2s",
        fontFamily: "inherit", width: "100%", marginTop: 4,
        opacity: status === "submitting" ? 0.7 : 1,
      }}>
        {status === "submitting" ? "Sending…" : "Get My Price"}
      </button>
      <div style={{ fontSize: 12, color: C.faint, textAlign: "center", marginTop: 4 }}>We reply within one business day. No spam.</div>
    </form>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// CTA
// ═════════════════════════════════════════════════════════════════════════════
function CTA() {
  return (
    <section id="cta" style={{ background: C.surfaceAlt, padding: "96px 0", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 60% 80% at 50% 50%, rgba(14,165,233,0.08) 0%, transparent 70%)", pointerEvents: "none" }} />
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", position: "relative", zIndex: 1 }}>
        <div className="eg-cta-grid" style={{ display: "grid", gridTemplateColumns: "1fr", gap: 48, alignItems: "start" }}>
          <div>
            <Label>Get Started</Label>
            <h2 style={{ fontSize: "clamp(2rem, 3.8vw, 2.6rem)", fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.1, marginBottom: 18 }}>
              Get your price<br /><GradText>in 30 seconds.</GradText>
            </h2>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 28 }}>
              Tell us how many AC systems you have and see your price right away. Then send a few photos, and we'll confirm it on a quick call. Nobody comes to your home until you know the price. No pressure, no sales games.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
              {[
                `Aeroseal® sealing: ${PRICE_LINE}`,
                "Sealed by Aeroseal's own technicians, measured before and after",
                "We reply within one business day",
              ].map(t => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.muted }}>
                  <span style={{ color: C.lime, fontWeight: 700, fontSize: 12 }}>✓</span>{t}
                </div>
              ))}
            </div>

            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Prefer to talk?</div>
              <a href="tel:+14698636262" style={{ color: C.text, fontSize: 20, fontWeight: 700, textDecoration: "none", display: "block", marginBottom: 4 }}>(469) 863-6262</a>
              <a href="mailto:admin@egcomfort.com" style={{ color: C.muted, fontSize: 14, textDecoration: "none" }}>admin@egcomfort.com</a>
            </div>
          </div>

          <LeadForm />
        </div>
      </div>
      <style>{`@media(min-width:900px){.eg-cta-grid{grid-template-columns:1fr 1fr!important;gap:64px!important}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FOOTER
// ═════════════════════════════════════════════════════════════════════════════
function Footer() {
  const services = ["Duct Leakage Testing","Aeroseal® Duct Sealing","Duct Cleaning","Attic Insulation Upgrade","Before/After Leakage Reports"];
  return (
    <footer style={{ background: "rgba(7,10,15,0.98)", borderTop: `1px solid ${C.border}` }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "56px 24px 36px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 40, marginBottom: 48 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <LogoIcon size={52} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 16, color: C.text }}>EG Comfort</div>
                <div style={{ fontSize: 12, color: C.sky, letterSpacing: "0.14em", textTransform: "uppercase" }}>Energy Guys</div>
              </div>
            </div>
            <p style={{ color: C.faint, fontSize: 13, lineHeight: 1.65, margin: "0 0 14px" }}>Energy Guys Comfort, LLC is a Texas-based residential energy-efficiency company offering Aeroseal® duct sealing, managed start to finish, plus duct cleaning and attic insulation.</p>
            <a href="tel:+14698636262" style={{ color: C.muted, fontSize: 13, display: "block", marginBottom: 6, textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text} onMouseLeave={e => e.currentTarget.style.color = C.muted}>(469) 863-6262</a>
            <a href="mailto:admin@egcomfort.com" style={{ color: C.muted, fontSize: 13, textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text} onMouseLeave={e => e.currentTarget.style.color = C.muted}>admin@egcomfort.com</a>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Services</div>
            {services.slice(0,6).map(s => (
              <a key={s} href={s.startsWith("Aeroseal") ? "/aeroseal-duct-sealing-dallas" : s.startsWith("Duct Leakage") ? "/duct-leakage-testing-dallas" : "#solutions"} style={{ display: "block", color: C.faint, fontSize: 13, textDecoration: "none", padding: "5px 0", transition: "color 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.color = C.muted} onMouseLeave={e => e.currentTarget.style.color = C.faint}>{s}</a>
            ))}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Company</div>
            {[["How It Works","how"],["Services","solutions"],["Get Your Score","score"],["Get Your Price","cta"],["FAQ","faq"],["HVAC Partners","/hvac-partners"]].map(([l,id]) => (
              <a key={id} href={navHref(id)} style={{ display: "block", color: C.faint, fontSize: 13, textDecoration: "none", padding: "5px 0", transition: "color 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.color = C.muted} onMouseLeave={e => e.currentTarget.style.color = C.faint}>{l}</a>
            ))}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Service Area</div>
            <p style={{ color: C.faint, fontSize: 12, lineHeight: 1.8, margin: 0 }}>
              Serving McKinney, Frisco, Prosper, Celina, Allen, Plano, Fairview, Lucas, Trophy Club, Southlake, Westlake, Roanoke, Keller, Colleyville, Flower Mound, Argyle and Highland Village, and the rest of Dallas–Fort Worth. Not on the list? Call us to check your area.
            </p>
          </div>
        </div>
        <div style={{ height: 1, background: `linear-gradient(90deg, transparent, ${C.border}, transparent)`, marginBottom: 20 }} />
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
          <p style={{ color: C.faint, fontSize: 12, margin: 0 }}>© {new Date().getFullYear()} Energy Guys Comfort, LLC. All rights reserved. · <a href="/privacy.html" style={{ color: C.faint }}>Privacy Policy</a> · <a href="/terms.html" style={{ color: C.faint }}>Terms</a></p>
          <p style={{ color: C.faint, fontSize: 12, margin: 0 }}>Aeroseal® is a registered trademark of Aeroseal, LLC. EG Comfort is an independent company.</p>
        </div>
      </div>
    </footer>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ROOT
// ═════════════════════════════════════════════════════════════════════════════
export default function EGComfortWebsite() {
  return (
    <div className="eg-root" style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif", WebkitFontSmoothing: "antialiased" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        html { scroll-behavior: smooth; }
        section[id] { scroll-margin-top: 84px; }
        :focus-visible { outline: 2px solid #38bdf8; outline-offset: 3px; }
        .eg-skip { position: absolute; left: -9999px; top: 8px; z-index: 200; background: #38bdf8; color: #0d1117; padding: 10px 14px; border-radius: 8px; font-weight: 700; }
        .eg-skip:focus { left: 8px; }
        .eg-mbar { display: none; }
        @media (max-width: 767px) {
          .eg-mbar { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 90;
            padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: rgba(13,17,23,0.93); backdrop-filter: blur(8px); border-top: 1px solid rgba(255,255,255,0.08); }
          .eg-mbar a { display: flex; align-items: center; justify-content: center; height: 48px; border-radius: 12px; font-weight: 700; font-size: 15px; text-decoration: none; }
          .eg-root { padding-bottom: 72px; }
        }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 3px; }
      `}</style>
      <a href="#main" className="eg-skip">Skip to content</a>
      <Header />
      <nav className="eg-mbar" aria-label="Call or book">
        <a href="tel:+14698636262" style={{ border: `1px solid ${C.border}`, color: C.text }}>Call</a>
        <a href="#cta" style={{ background: C.grad, color: "#0d1117" }}>Get Your Price</a>
      </nav>
      <main id="main">
        <Hero />
        <Problem />
        <Compare />
        <Solutions />
        <HowItWorks />
        <Results />
        <Approach />
        <Trust />
        <ScoreTool />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
