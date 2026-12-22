import { useState, useEffect, useRef } from "react";
import { track } from "@vercel/analytics";
import { QUIZ, QUIZ_LENGTH_COPY, DIMENSIONS, DIM_LABELS, ENERGY_STAR_WORDING, quizResult, SAMPLE_RESULT } from "./lib/quiz.js";
import { PHONE_DISPLAY, PHONE_TEL } from "./lib/business.js";
import { PRICE_FIRST, PRICE_EXTRA, priceFor, systemsCount, priceLine, systemsFromSearch, validateLead, firstInvalid, mapApiErrors, photoMailto, PHONE_PATTERN, ZIP_PATTERN } from "./lib/leadForm.js";
import { PHOTO_KINDS, REQUESTED_KINDS, MAX_PHOTOS, MAX_BYTES, JPEG_QUALITY, decodeTokenPayload, tokenUsable, photoPathname, systemsNote, extForType, scaledSize } from "./lib/photos.js";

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
      if (!reduceMotion()) e.currentTarget.style.transform = "translateY(-2px)";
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
  const hover = e => { e.currentTarget.style.filter = "brightness(1.08)"; if (!reduceMotion()) e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 32px rgba(56,189,248,0.35)"; };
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

// Simple stroke icons in the brand palette (replace the old emoji icons).
const ICON_PATHS = {
  thermo:  "M14 14.76V4a2 2 0 0 0-4 0v10.76a4 4 0 1 0 4 0zM12 9v7",
  bill:    "M3 17l6-6 4 4 8-8M15 7h6v6",
  dust:    "M4 8h10a3 3 0 1 0-3-3M4 12h14a3 3 0 1 1-3 3M4 16h6",
  unit:    "M3 5h18v10H3zM7 19h10M12 15v4M7 10h.01M11 10h6",
  shield:  "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  options: "M4 6h16M4 12h10M4 18h6",
  chart:   "M4 20V10M10 20V4M16 20v-7M22 20H2",
  handshake: "M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z",
};
const Icon = ({ name, size = 28 }) => (
  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: size + 16, height: size + 16, borderRadius: 12, background: "rgba(56,189,248,0.08)", border: "1px solid rgba(56,189,248,0.18)" }}>
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={C.sky} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  </span>
);

const Divider = () => (
  <div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(56,189,248,0.15), transparent)", margin: "0" }} />
);

const navHref = id => (id.startsWith("/") ? id : `#${id}`);

const reduceMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

function scrollTo(id) {
  if (id.startsWith("/")) { window.location.href = id; return; }
  document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
}

const NAV = [["Services","solutions"],["How It Works","how"],["Results","results"],["FAQ","faq"],["HVAC Partners","/hvac-partners"]];
// Aeroseal pricing (PRICE_FIRST / PRICE_EXTRA / priceFor) lives in src/lib/leadForm.js.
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
  const hamRef = useRef(null);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 48);
    window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);
  // Escape closes the mobile menu and returns focus to the menu button.
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === "Escape") { setOpen(false); hamRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
      background: scrolled || open ? "rgba(13,17,23,0.94)" : "transparent",
      backdropFilter: scrolled ? "blur(16px)" : "none",
      borderBottom: scrolled ? `1px solid ${C.border}` : "1px solid transparent",
      transition: "all 0.3s",
    }}>
      <div className="eg-head" style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", height: 88, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        {/* Logo */}
        <a href="/" aria-label="EG Comfort home" className="eg-logo" style={{ display: "flex", alignItems: "center", gap: 14, textDecoration: "none", fontFamily: "inherit", flexShrink: 0 }}>
          <LogoIcon size={64} />
          <div style={{ textAlign: "left" }}>
            <div style={{ fontSize: 19, fontWeight: 700, color: C.text, letterSpacing: "-0.01em", lineHeight: 1.15, whiteSpace: "nowrap" }}>EG Comfort</div>
            <div style={{ fontSize: 12, color: C.sky, letterSpacing: "0.14em", textTransform: "uppercase", whiteSpace: "nowrap" }}>Energy Guys</div>
          </div>
        </a>

        {/* Desktop nav (1024px and up) */}
        <nav aria-label="Main" style={{ display: "flex" }} className="eg-nav">
          {NAV.map(([l,id]) => (
            <a key={id} href={navHref(id)} style={{ color: C.muted, fontSize: 14, fontWeight: 500, textDecoration: "none", padding: "12px 4px", transition: "color 0.2s", whiteSpace: "nowrap" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text}
              onMouseLeave={e => e.currentTarget.style.color = C.muted}>{l}</a>
          ))}
        </nav>

        <div style={{ display: "flex", gap: 10, flexShrink: 0 }} className="eg-cta" data-track-loc="header">
          <BtnGhost href={`tel:${PHONE_TEL}`} style={{ fontSize: 13, padding: "9px 16px" }}>{PHONE_DISPLAY}</BtnGhost>
          <BtnPrimary onClick={() => scrollTo("cta")} style={{ fontSize: 13, padding: "9px 18px" }}>Get Your Price</BtnPrimary>
        </div>

        <a href={`tel:${PHONE_TEL}`} className="eg-mcall" data-track-loc="header_mobile" aria-label={`Call EG Comfort at ${PHONE_DISPLAY}`}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: "auto", marginRight: 6, background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 13, textDecoration: "none", borderRadius: 999, padding: "8px 14px" }}>
          <svg viewBox="0 0 24 24" width={15} height={15} fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z"/></svg>
          Call
        </a>
        <button ref={hamRef} type="button" onClick={() => setOpen(o => !o)} className="eg-ham"
          aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="eg-mobile-menu"
          style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 11, margin: -5 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width={22} height={22} aria-hidden="true">
            {open ? <path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /> : <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </div>

      <div id="eg-mobile-menu" className="eg-mmenu" hidden={!open} data-track-loc="mobile_menu"
        style={{ background: "rgba(13,17,23,0.98)", borderBottom: `1px solid ${C.border}`, padding: "8px 24px 20px" }}>
        <nav aria-label="Menu">
          {NAV.map(([l,id]) => (
            <a key={id} href={navHref(id)} onClick={() => setOpen(false)}
              style={{ display: "block", color: C.muted, fontSize: 15, textDecoration: "none", padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
              {l}
            </a>
          ))}
        </nav>
        <BtnPrimary onClick={() => { scrollTo("cta"); setOpen(false); }} style={{ marginTop: 14, width: "100%", justifyContent: "center" }}>Get Your Price</BtnPrimary>
        <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
          <BtnGhost href={`tel:${PHONE_TEL}`} style={{ flex: 1, padding: "12px 10px", fontSize: 14 }}>Call {PHONE_DISPLAY}</BtnGhost>
          <BtnGhost href="mailto:admin@egcomfort.com" style={{ flex: 1, padding: "12px 10px", fontSize: 14 }}>Email us</BtnGhost>
        </div>
      </div>

      <style>{`
        .eg-nav{gap:26px}
        @media(min-width:1024px){.eg-ham,.eg-mcall,.eg-mmenu{display:none!important}}
        @media(min-width:1024px) and (max-width:1179px){.eg-nav{gap:18px}}
        @media(max-width:1023px){.eg-nav,.eg-cta{display:none!important}}
        @media(max-width:374px){.eg-head{padding:0 12px!important;gap:8px!important}.eg-logo{gap:10px!important}.eg-logo > div:first-child{width:48px!important;height:48px!important}.eg-mcall{margin-right:0!important}}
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
          <span style={{ fontSize: 12, fontWeight: 600, color: C.sky, letterSpacing: "0.12em", textTransform: "uppercase" }}>Aeroseal® duct sealing · McKinney & North Dallas–Fort Worth</span>
        </div>

        <h1 style={{ fontSize: "clamp(2.4rem, 4.4vw, 3.6rem)", fontWeight: 800, lineHeight: 1.06, letterSpacing: "-0.03em", maxWidth: 680, marginBottom: 22 }}>
          {heatingSeason() ? "Cold rooms?" : "Hot rooms?"} High bills? Dusty house?<br />
          <GradText>Check the ducts before you replace anything.</GradText>
        </h1>

        <button className="eg-hero-proof" onClick={() => scrollTo("results")} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "rgba(132,204,22,0.08)", border: "1px solid rgba(132,204,22,0.3)", borderRadius: 14, padding: "12px 14px", marginBottom: 22, cursor: "pointer", fontFamily: "inherit" }}>
          <span style={{ fontSize: 13, color: C.text, lineHeight: 1.45 }}>Our own home: <strong style={{ color: C.limeLight }}>75% less duct leakage, measured.</strong> In the year after, we used about 10% less gas per day. <span style={{ color: C.sky }}>See the results →</span></span>
        </button>

        <p style={{ fontSize: "1.15rem", color: C.muted, lineHeight: 1.75, maxWidth: 520, marginBottom: 36 }}>
          Aeroseal® seals your ducts from the inside: {usd(PRICE_FIRST)} for your first AC system, {usd(PRICE_EXTRA)} for each additional.
          Leakage is measured before and after, with a written report. You see your price and send photos before anyone visits,
          and it works with the system you already have.
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
          <BtnPrimary onClick={() => scrollTo("cta")}>Get Your Price</BtnPrimary>
          <BtnGhost href={`tel:${PHONE_TEL}`}>Call {PHONE_DISPLAY}</BtnGhost>
        </div>
        <button onClick={() => scrollTo("score")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.sky, fontSize: 14, fontFamily: "inherit", marginBottom: 48, textAlign: "left" }}>
          Not sure yet? Take the Home Efficiency Score ({QUIZ_LENGTH_COPY}) →
        </button>

        {/* Trust trio */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 28px" }} className="eg-trust-row">
          {["Price posted, no surprises", "Written before/after report", "Sealed from the inside", "We never sell HVAC equipment"].map(t => (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: C.muted }}>
              <span style={{ color: C.lime, fontWeight: 700 }}>✓</span>{t}
            </div>
          ))}
        </div>

        {/* Real results from our own home: the proof, above the fold on desktop */}
        <aside className="eg-hero-card" aria-label="Real results from our own home" style={{ background: "rgba(22,28,39,0.85)", border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 24, boxShadow: "0 0 60px rgba(56,189,248,0.10)", marginTop: 40 }}>
          <div style={{ fontSize: 12, fontWeight: 700, fontFamily: "monospace", color: C.sky, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 4 }}>Real results · our own home</div>
          <div style={{ fontSize: 13, color: C.muted, marginBottom: 18 }}>McKinney, 3,700 sq ft, two systems. Leakage measured; about a year of bills before and after.</div>
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: C.muted, marginBottom: 6 }}><span>Duct leakage</span><span style={{ color: C.limeLight, fontWeight: 700 }}>74.6% less</span></div>
            <div style={{ height: 14, width: "100%", background: "#64748b", borderRadius: "0 4px 4px 0", marginBottom: 4 }} />
            <div style={{ height: 14, width: "25.5%", background: C.lime, borderRadius: "0 4px 4px 0" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.faint, marginTop: 4 }}><span>Before 296 CFM → after 75 CFM</span><span>measured</span></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
            {[["75%", "less duct leakage, measured"], ["~10%", "less gas per day (observed, full year)"], ["~$580", "a year less gas used, at today's rate (observed)"], ["Nonstop → normal", "furnace run time (our observation)"]].map(([b, t]) => (
              <div key={t} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: "1.45rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.1 }}>{b}</div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 4, lineHeight: 1.4 }}>{t}</div>
              </div>
            ))}
          </div>
          <button onClick={() => scrollTo("results")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.sky, fontSize: 14, fontFamily: "inherit", fontWeight: 600 }}>See the leakage report and bills →</button>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>One home, ours. Observed bills, not weather-adjusted; not all of the change is from sealing. Your results will vary.</div>
        </aside>
      </div>

      <style>{`
        @media(max-width:899px){.eg-hero-card{display:none!important}}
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
    { icon: "thermo", title: "Uneven temperatures", body: "One room is perfect. Another is always too hot or too cold. That gap is often an airflow problem, and leaky attic ducts are a common cause." },
    { icon: "bill", title: "High bills, AC that never stops", body: "When cooled air leaks into the attic before it reaches a room, your system runs longer to make up for it, and you pay for that every month." },
    { icon: "dust", title: "Dust and air quality", body: "You dust, and it's back in two days. Leaky return ducts can pull dusty attic air into the system and blow it through every room." },
    { icon: "unit", title: "Told you need a new unit", body: "A newer, bigger system still pushes air through the same ducts. If they leak, sealing costs a fraction of a replacement, so check the ducts first." },
  ];

  return (
    <section id="problem" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <Divider />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "64px 24px 0" }}>
        <Label>The Real Problem</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          Many comfort and energy problems<br />start in the ducts.
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 560, marginBottom: 52 }}>
          In many DFW homes the ducts run through the attic, and many of them leak. The air you paid to cool can escape before it reaches your rooms, and dusty attic air can get pulled back in. A new unit won't seal leaky ducts. Sealing does.
        </p>

        <div className="eg-problem-grid" style={{ display: "grid", gridTemplateColumns: "minmax(min(300px,100%),1fr)", gap: 14 }}>
          {problems.map(p => (
            <Card key={p.title}>
              <div style={{ marginBottom: 14 }}><Icon name={p.icon} /></div>
              <div style={{ fontWeight: 600, color: C.text, fontSize: 15, marginBottom: 8 }}>{p.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{p.body}</p>
            </Card>
          ))}
        </div>

        {/* Callout */}
        <div style={{ marginTop: 48, borderRadius: 20, border: "1px solid rgba(132,204,22,0.2)", background: "rgba(132,204,22,0.05)", padding: "28px 32px", display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ maxWidth: 600 }}>
            <div style={{ fontWeight: 700, color: C.text, fontSize: "1.1rem", marginBottom: 6 }}>Not sure it's your ducts?</div>
            <div style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>A few photos and a quick call tell you whether your ducts are likely part of the problem, and what sealing them costs.</div>
          </div>
          <BtnPrimary onClick={() => scrollTo("solutions")}>See What We Do</BtnPrimary>
        </div>
      </div>
      <Divider />
      <style>{`@media(min-width:640px){.eg-problem-grid{grid-template-columns:1fr 1fr!important}}@media(min-width:1100px){.eg-problem-grid{grid-template-columns:repeat(4,1fr)!important}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// COMPARE: what homeowners spend trying to fix the same complaints
// Cost ranges are sourced (see note under the table); keep them dated.
// ═════════════════════════════════════════════════════════════════════════════
const OPTIONS = [
  { name: "New AC system", cost: "$4,000–$16,000", per: "per system (many DFW homes have two)",
    rooms: "Only if the old unit was the problem", bills: "If the old unit was inefficient", dust: "Only if the installer also seals the connections where the ducts meet the unit", proof: "Efficiency rating (SEER2)" },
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
    { num: "02", title: "Send 4 Photos", body: "Upload them from your phone right after you see your price: the indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label and the attic ducts (only if you can safely reach them). We review them within one business day." },
    { num: "03", title: "A Quick 15-Minute Call", body: "We go over your photos, confirm your price and answer your questions by phone or video." },
    { num: "04", title: "Sealing Day", body: "Aeroseal-certified technicians measure your duct leakage, seal the leaks from the inside, then re-test. You get a written before/after report." },
  ];

  return (
    <section id="approach" style={{ background: C.bg, padding: "0 0 96px" }}>
      <Divider />
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "96px 24px 0" }}>
        <Label>Our Process</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          You know the price before anyone visits.
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 520, marginBottom: 56 }}>
          Every job is measured before and after, and we only recommend the work your photos show your home needs.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(240px,100%), 1fr))", gap: 14 }}>
          {steps.map((s, i) => (
            <Card key={s.num} glow={i === 0}>
              <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, letterSpacing: "0.1em", marginBottom: 10 }}>{s.num}</div>
              <div style={{ width: 32, height: 2, borderRadius: 2, background: `linear-gradient(90deg, ${C.sky}, transparent)`, marginBottom: 18 }} />
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: C.text, marginBottom: 10 }}>{s.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{s.body}</p>
            </Card>
          ))}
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
    { cost: "01", tag: "Testing included", price: PRICE_LINE, title: "Aeroseal® Duct Sealing", link: "/aeroseal-duct-sealing-dallas", linkText: "Aeroseal pricing, process and FAQ →", link2: "/duct-leakage-testing-dallas", link2Text: "What the leakage test measures →", body: "Aeroseal-certified technicians seal leaks from the inside, including ones behind walls and ceilings that are hard to reach. Includes before/after leakage testing and a written report, and we manage your project start to finish. Most homes are done in one day.", color: C.sky, highlight: true },
    { cost: "02", tag: "Optional prep",  price: "Quoted after we see your photos",         title: "Duct Cleaning",           body: "For dusty systems or homes with pets, the ducts are cleaned before sealing so the system starts fresh.", color: "#818cf8" },
    { cost: "03", tag: "After sealing",  price: "Quoted after we see your photos",         title: "Attic Insulation Upgrade", body: "Once the ducts are tight, topping up attic insulation helps keep Texas heat out of the whole house. We'll tell you if your attic needs it, and if it doesn't.", color: C.limeLight },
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
                {item.link && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px", marginTop: 8 }}>
                    <a href={item.link} style={{ color: C.sky, fontSize: 14, fontWeight: 600, textDecoration: "none", padding: "4px 0" }}>{item.linkText}</a>
                    {item.link2 && <a href={item.link2} style={{ color: C.sky, fontSize: 14, fontWeight: 600, textDecoration: "none", padding: "4px 0" }}>{item.link2Text}</a>}
                  </div>
                )}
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

        <p style={{ maxWidth: 860, margin: "20px auto 0", fontSize: 13, color: C.muted, lineHeight: 1.6, textAlign: "center" }}>
          In a 2009 national analysis by McKinsey & Company, charted by The New York Times, sealing ducts ranked first of ten common home efficiency improvements for potential energy savings (national figures for duct sealing in general, not a specific product or region).
        </p>
      </div>
      <Divider />
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HOW AEROSEAL WORKS (click-to-load video keeps the page fast)
// ═════════════════════════════════════════════════════════════════════════════
const AEROSEAL_VIDEO_ID = "u_duaY-CP28"; // "Aeroseal Duct Sealing Animation", official Aeroseal channel
const PROCESS_VIDEO_ID = "1IV73sz3Ht0"; // "Aeroseal Duct Sealing Process", official Aeroseal channel

// Click-to-load YouTube player: nothing from YouTube loads until the visitor taps play.
function VideoFacade({ id, title, label, video, location }) {
  const [play, setPlay] = useState(false);
  return (
    <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 20, overflow: "hidden", border: `1px solid ${C.borderGlow}`, background: C.surface }}>
      {play ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&cc_load_policy=1`} title={title}
          allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
      ) : (
        <button type="button" onClick={() => { track("video_play", { video, location }); setPlay(true); }} aria-label={`Play video: ${title}`}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, padding: 0, cursor: "pointer", background: C.surface }}>
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" width={480} height={360}
            onError={e => { e.currentTarget.style.display = "none"; }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(13,17,23,0.85), rgba(13,17,23,0) 55%)" }} />
          <span style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 72, height: 72, borderRadius: "50%", background: C.grad, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 32px rgba(0,0,0,0.4)" }}>
            <svg viewBox="0 0 24 24" width={28} height={28} fill="#0d1117" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          </span>
          {label && <span aria-hidden="true" style={{ position: "absolute", left: 16, bottom: 14, color: C.text, fontWeight: 700, fontSize: 15 }}>{label}</span>}
        </button>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// WATCH (early real-process video, right after the hero)
// ═════════════════════════════════════════════════════════════════════════════
function WatchBand() {
  const points = ["No tearing out walls or ducts", "Leakage measured before and after", "Written before/after report"];
  return (
    <section id="watch" style={{ background: C.surface, padding: "72px 0", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }} className="eg-watch">
        <div>
          <VideoFacade id={PROCESS_VIDEO_ID} title="Aeroseal duct sealing process" label="Watch the sealing process" video="process" location="watch" />
          <div style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>Video: Aeroseal, LLC, not our crew or a customer's home. <a href={`https://www.youtube.com/watch?v=${PROCESS_VIDEO_ID}`} style={{ color: C.muted }}>Watch on YouTube</a>.</div>
        </div>
        <div>
          <Label>See it done</Label>
          <h2 style={{ fontSize: "clamp(1.7rem, 3.2vw, 2.4rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
            Skeptical? <GradText>Watch it done.</GradText>
          </h2>
          <p style={{ color: C.muted, fontSize: "1.02rem", lineHeight: 1.7, marginBottom: 18 }}>
            Aeroseal seals your ducts from the inside, so nothing gets torn out. And you don't have to take a video's word for it: your leakage is measured before and after, and you get the numbers in writing.
          </p>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px", display: "grid", gap: 8 }}>
            {points.map(t => <li key={t} style={{ color: C.text, fontSize: 15 }}><span style={{ color: C.lime, marginRight: 8 }}>✓</span>{t}</li>)}
          </ul>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <BtnPrimary onClick={() => scrollTo("cta")}>Get Your Price</BtnPrimary>
            <span style={{ color: C.muted, fontSize: 14 }}>{usd(PRICE_FIRST)} for your first system, {usd(PRICE_EXTRA)} each additional.</span>
          </div>
        </div>
      </div>
      <style>{`.eg-watch{display:grid;gap:32px}@media(min-width:900px){.eg-watch{grid-template-columns:1.1fr 1fr;gap:48px;align-items:center}}`}</style>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    ["Protect", "Aeroseal-certified technicians cover your vents and isolate the furnace, coil and blower so only the ductwork is sealed."],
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
            Many duct leaks are hidden behind walls, under insulation and in places that are hard to reach. Aeroseal finds and seals them from the inside, without tearing anything out.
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
          <VideoFacade id={AEROSEAL_VIDEO_ID} title="How Aeroseal sealant finds and seals leaks (animation)" label="How the sealant finds leaks" video="mechanism" location="how" />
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
const RESULTS_NOTE = "Measured: leakage in CFM at 25 Pa by the Aeroseal system before and after sealing, from the Aeroseal Certified Leakage Reports. Results vary from home to home.";
const BILLS_NOTE = "This is our own home, sealed on October 31, 2025, before we offered Aeroseal to anyone else. One home. The duct leakage drop is the measured result. The bill numbers are observed household results with several causes: weather, utility rates, how we used the house, and the sealing. We compared like periods: gas for the 12 billing months before sealing (Nov 2024–Oct 2025) against the 12 after (Nov 2025–Oct 2026), per day, because October 2026 was a short 17-day bill; electricity for Jan–Nov 2025 against Jan–Nov 2026. Nothing is weather-adjusted. Winter 2026 was milder than 2025, which helped the gas numbers, and the hotter summer of 2026 used more electricity (you can see it in July and August). Our heat is gas only, so most of the electricity change is not from the ducts, and we don't credit it to sealing. November 2024 gas is read from the bill's chart. Dollar figure: about 246 CCF less gas a year × $2.36 per CCF, including taxes and fees on our December 2026 bill, is about $580. Utility rates rose during 2026, so the same gas was worth less at last year's rates. Your home, weather and usage will differ; we don't promise a savings amount.";

function Results() {
  const tiles = [
    ["74.6%", "less duct leakage (measured): 296 → 75 CFM, Aeroseal's certified report"],
    ["~10% less gas per day", "≈$580/yr at today's rate (observed, full year); 20% less Nov–Mar in a milder winter"],
    ["1,783 kWh less electricity", "Jan–Nov (observed; mostly winter and spring, so we don't credit it to sealing)"],
  ];
  const cell = { padding: "12px 10px", borderBottom: `1px solid ${C.border}`, fontSize: 14 };
  const sub = { fontSize: 12, fontWeight: 700, fontFamily: "monospace", color: C.sky, letterSpacing: "0.1em", textTransform: "uppercase", margin: "0 0 14px" };
  return (
    <section id="results" style={{ background: C.surfaceAlt, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Our own McKinney home · measured leakage and about a year of bills</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          We had our own home sealed first.<br /><GradText>75% less duct leakage, measured.</GradText>
        </h2>
        <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 640, marginBottom: 40 }}>
          Before we offered it to anyone else, we had our own ducts sealed: a 3,700 sq ft McKinney home with two HVAC systems, sealed in one day. The leakage numbers are measured. The bill numbers are what we observed, with everything else that changes a bill. {/* OWNER-APPROVAL: "certified report on every job" pending Aeroseal's written confirmation (audit §8). */}Every job ends with an Aeroseal certified leakage report like this one.
        </p>
        <div className="eg-homecase" style={{ display: "grid", gap: 14, marginBottom: 40 }}>
          {tiles.map(([big, small]) => (
            <div key={big} style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 16, padding: "18px 20px" }}>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.15 }}>{big}</div>
              <div style={{ color: C.muted, fontSize: 14, marginTop: 6, lineHeight: 1.5 }}>{small}</div>
            </div>
          ))}
        </div>

        <h3 style={sub}>Measured · duct leakage before and after sealing</h3>
        <div className="eg-results-grid">
          <div>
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
            <p style={{ color: C.text, fontSize: 14, lineHeight: 1.6, margin: "14px 4px 0" }}>
              In plain English: all the leaks combined went from a <strong>7.5″ square hole</strong> to a <strong>3.8″</strong> one, or from 8.0 to 2.0 CFM per 100 sq ft of floor.
            </p>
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
        <p style={{ color: C.faint, fontSize: 12, lineHeight: 1.6, margin: "16px 0 44px", maxWidth: 820 }}>{RESULTS_NOTE}</p>

        <h3 style={sub}>Observed · our utility bills, about a year before and after</h3>
        <div className="eg-homecharts" style={{ display: "grid", gap: 14, marginBottom: 24 }}>
          <BeforeAfterChart title="Gas, every billing month (observed)" unit="CCF" rows={HOME_GAS}
            before="Year before sealing" after="Year after sealing"
            summary={(b, a) => `${num(b)} → ${num(a)} CCF over 12 billing months (the last one was short): about 10% less per day. Tap a month.`} />
          <BeforeAfterChart title="Electricity, Jan–Nov (observed)" unit="kWh" rows={HOME_ELEC}
            before="2025 (before)" after="2026 (after)"
            summary={(b, a) => `${num(b)} → ${num(a)} kWh: ${num(b - a)} kWh less, mostly in winter and spring. Not credited to sealing. Tap a month.`} />
        </div>

        <blockquote style={{ margin: "0 0 20px", padding: "4px 0 4px 18px", borderLeft: `3px solid ${C.lime}` }}>
          <p style={{ color: C.text, fontSize: "1.1rem", lineHeight: 1.6, margin: "0 0 6px" }}>"Our furnace used to run constantly. Now it heats the house and shuts off. No more cold spots, less dust, and the house is much more comfortable in every season."</p>
          <footer style={{ color: C.muted, fontSize: 13 }}>— From the EG Comfort owner’s own home, McKinney</footer>
        </blockquote>

        <p style={{ fontSize: 12, color: C.faint, lineHeight: 1.65, margin: 0, maxWidth: 980 }}>{BILLS_NOTE}</p>
      </div>
      <style>{`.eg-results-grid{display:grid;gap:20px;align-items:start}.eg-results-grid>*,.eg-homecharts>*,.eg-homecharts figure{min-width:0}.eg-results-grid img{max-width:100%;height:auto}@media(min-width:900px){.eg-results-grid{grid-template-columns:1.2fr 1fr}}@media(min-width:760px){.eg-homecase{grid-template-columns:repeat(3,1fr)}}@media(min-width:900px){.eg-homecharts{grid-template-columns:1fr 1fr}}`}</style>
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
        <summary style={{ fontSize: 12, color: C.muted, cursor: "pointer", padding: "6px 0", minHeight: 24 }}>See the numbers</summary>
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

// ═════════════════════════════════════════════════════════════════════════════
// TRUST
// ═════════════════════════════════════════════════════════════════════════════
function Trust() {
  const pillars = [
    { icon: "shield", title: "Nothing else to sell", body: "Our advice is about your ducts. Your HVAC company stays your HVAC company, and if something needs repair, a licensed HVAC contractor (yours, or one we refer) handles it." },
    { icon: "options", title: "We show you the options", body: "You see what your photos show, what sealing costs, what it can and can't fix, and when a licensed HVAC contractor is the better call. You decide." },
    { icon: "chart", title: "Measured, not promised", body: "Your leakage is measured before and after sealing, and you get the written report. We don't promise a bill savings number." },
    { icon: "handshake", title: "No pressure", body: "There's no countdown timer. If you're not ready, the numbers will still be here when you are." },
  ];

  return (
    <section id="trust" style={{ background: C.bg, padding: "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <Label>Why EG Comfort</Label>
        <h2 style={{ fontSize: "clamp(1.9rem, 3.5vw, 2.75rem)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 52, maxWidth: 900 }}>
          We don't sell HVAC equipment.<br />
          <GradText>So the only thing we sell you is a result we can measure.</GradText>
        </h2>

        <div className="eg-problem-grid" style={{ display: "grid", gridTemplateColumns: "minmax(min(260px,100%),1fr)", gap: 14, marginBottom: 48 }}>
          {pillars.map(p => (
            <Card key={p.title}>
              <div style={{ marginBottom: 14 }}><Icon name={p.icon} /></div>
              <div style={{ fontWeight: 700, color: C.text, fontSize: 15, marginBottom: 8 }}>{p.title}</div>
              <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{p.body}</p>
            </Card>
          ))}
        </div>

        <div style={{ borderRadius: 24, border: `1px solid ${C.borderGlow}`, background: "linear-gradient(135deg, rgba(14,165,233,0.06) 0%, rgba(132,204,22,0.04) 100%)", padding: "32px 36px", textAlign: "center", maxWidth: 700, margin: "0 auto" }}>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: C.text, lineHeight: 1.5 }}>
            If your photos show sealing isn't likely to help,<GradText> we'll tell you on the call.</GradText>
          </div>
        </div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HOME EFFICIENCY SCORE TOOL (interactive)
// ═════════════════════════════════════════════════════════════════════════════
const DIM_COLORS   = { comfort: "#38bdf8", airflow: "#84cc16", air: "#a78bfa", savings: "#f59e0b", hvac: "#f97316" };
const scoreColor = v => (v >= 75 ? C.lime : v >= 55 ? "#f59e0b" : "#ef4444");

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

function ScoreRing({ value, stroke }) {
  return (
    <svg viewBox="0 0 80 80" width={72} height={72} aria-hidden="true">
      <circle cx="40" cy="40" r="30" fill="none" stroke="#1e293b" strokeWidth="8" />
      <circle cx="40" cy="40" r="30" fill="none" stroke={stroke} strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${2 * Math.PI * 30 * (value / 100)} ${2 * Math.PI * 30}`} transform="rotate(-90 40 40)" />
    </svg>
  );
}

// What the visitor entered, in words, for the estimate caption.
function billsText({ elecBill, gasBill }) {
  const parts = [];
  if (elecBill) parts.push(`~$${elecBill}/mo electric`);
  if (gasBill) parts.push(`~$${gasBill}/mo gas`);
  return parts.join(" + ");
}

function ScoreTool() {
  const empty = () => QUIZ.map(() => null);
  const [step, setStep]       = useState(0);
  const [answers, setAnswers] = useState(empty);
  const cardRef  = useRef(null);
  const focusRef = useRef(null);
  const moved    = useRef(false);

  const isIntro  = step === 0;
  const isResult = step === QUIZ.length + 1;
  const qIdx     = step - 1;

  // On every step after the first click: keep the card in view (it can sit
  // below the fold on phones) and move focus to the new question or result.
  useEffect(() => {
    if (!moved.current) return;
    const card = cardRef.current;
    if (card) {
      const r = card.getBoundingClientRect();
      if (r.top < 88 || r.top > window.innerHeight * 0.5) {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    }
    focusRef.current?.focus({ preventScroll: true });
  }, [step]);

  const go = n => { moved.current = true; setStep(n); };
  const reset = () => { setAnswers(empty()); go(0); };

  const handleAnswer = (opt) => {
    const next = answers.map((a, i) => (i === qIdx ? opt : a));
    setAnswers(next);
    if (step === QUIZ.length) {
      const r = quizResult(next);
      track("quiz_complete", { score: r.overall, estimate: r.estimate ? `${r.estimate.annualLow}-${r.estimate.annualHigh}` : "none" });
    }
    go(step + 1);
  };

  const result  = isResult ? quizResult(answers) : null;
  const est     = result?.estimate;
  const sample  = SAMPLE_RESULT;
  const headStyle = { outline: "none" };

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
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 28 }}>
              A simple profile of your home across five areas, plus a rough estimate of what leaky ducts could be costing you, based on the bills you enter. No email required to see your score.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                `${QUIZ_LENGTH_COPY[0].toUpperCase()}${QUIZ_LENGTH_COPY.slice(1)}`,
                "Instant score across 5 areas",
                "Rough yearly estimate from your own bills",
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
            <div ref={cardRef} className="eg-score-card" style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 24, padding: 32, boxShadow: "0 0 48px rgba(56,189,248,0.08)", maxWidth: 480, scrollMarginTop: 96 }}>

              {/* INTRO */}
              {isIntro && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                    <div>
                      <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Home Efficiency Score</div>
                      <h3 ref={focusRef} tabIndex={-1} style={{ ...headStyle, fontWeight: 700, color: C.text, fontSize: 16 }}>{QUIZ_LENGTH_COPY}</h3>
                    </div>
                    <span style={{ fontFamily: "monospace", fontSize: 9, padding: "3px 8px", borderRadius: 4, background: "rgba(56,189,248,0.1)", color: C.sky, border: `1px solid ${C.borderGlow}`, letterSpacing: "0.08em" }}>FREE</span>
                  </div>
                  {/* Sample result: a real run of the quiz (SAMPLE_ANSWER_INDEXES in lib/quiz.js) */}
                  <div style={{ background: C.surfaceAlt, borderRadius: 16, padding: 20, marginBottom: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                      <div>
                        <div style={{ fontFamily: "monospace", fontSize: 12, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em" }}>Sample result</div>
                        <div style={{ fontSize: "2.8rem", fontWeight: 800, color: C.text, lineHeight: 1 }}>{sample.overall}</div>
                      </div>
                      <ScoreRing value={sample.overall} stroke={C.sky} />
                    </div>
                    {DIMENSIONS.map(k => (
                      <ScoreBar key={k} label={DIM_LABELS[k]} value={sample.dims[k]} color={DIM_COLORS[k]} />
                    ))}
                    <div style={{ marginTop: 12, padding: "10px 12px", background: "rgba(56,189,248,0.06)", borderRadius: 8, textAlign: "center" }}>
                      <span style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>Sample estimate · </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: C.limeLight, whiteSpace: "nowrap" }}>{usd(sample.estimate.annualLow)}–{usd(sample.estimate.annualHigh)}/yr</span>
                    </div>
                  </div>
                  <BtnPrimary onClick={() => go(1)} style={{ width: "100%", justifyContent: "center" }}>Start the Quiz →</BtnPrimary>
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
                    <button onClick={reset} style={{ background: "none", border: "none", cursor: "pointer", color: C.faint, fontSize: 12, fontFamily: "inherit", padding: "8px 4px" }}>Reset</button>
                  </div>
                  <h3 ref={focusRef} tabIndex={-1} id="eg-quiz-q" style={{ ...headStyle, fontWeight: 700, fontSize: 17, color: C.text, marginBottom: 20, lineHeight: 1.4 }}>{QUIZ[qIdx].q}</h3>
                  <div role="group" aria-labelledby="eg-quiz-q" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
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
                      <h3 ref={focusRef} tabIndex={-1} style={{ ...headStyle, fontFamily: "monospace", fontSize: 12, fontWeight: 400, color: C.sky, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Your Score</h3>
                      <div style={{ fontSize: "2.8rem", fontWeight: 800, color: scoreColor(result.overall), lineHeight: 1 }}>{result.overall}</div>
                      <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>out of 100</div>
                    </div>
                    <ScoreRing value={result.overall} stroke={scoreColor(result.overall)} />
                  </div>

                  <div style={{ marginBottom: 20 }}>
                    {DIMENSIONS.map(k => (
                      <ScoreBar key={k} label={DIM_LABELS[k]} value={result.dims[k]} color={DIM_COLORS[k]} />
                    ))}
                  </div>

                  <div style={{ background: "linear-gradient(135deg, rgba(56,189,248,0.08), rgba(132,204,22,0.08))", border: `1px solid ${C.borderGlow}`, borderRadius: 12, padding: 18, marginBottom: 18, textAlign: "center" }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.sky, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Possible duct-related loss (rough estimate)</div>
                    {est ? (
                      <>
                        <div style={{ fontSize: "1.9rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.1 }}>
                          {usd(est.annualLow)}–{usd(est.annualHigh)}<span style={{ fontSize: "1rem", fontWeight: 600, color: C.muted }}> / yr</span>
                        </div>
                        <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>about {usd(est.monthlyLow)}–{usd(est.monthlyHigh)} per month</div>
                        {est.elec && est.gas && (
                          <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                            {[["Electric", est.elec, C.sky], ["Gas", est.gas, C.limeLight]].map(([l, [lo, hi], c]) => (
                              <div key={l} style={{ textAlign: "center" }}>
                                <div style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>{l}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: c }}>{usd(lo)}–{usd(hi)}/yr</div>
                              </div>
                            ))}
                          </div>
                        )}
                        <div style={{ fontSize: 12, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>
                          Not a quote or a promise of savings. We assume about half of the {billsText(result.home)} you entered goes to heating and cooling. ENERGY STAR says {ENERGY_STAR_WORDING}; this estimate never goes above that.
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>
                        No dollar estimate, because no bill was entered. For scale: ENERGY STAR says {ENERGY_STAR_WORDING}.
                      </div>
                    )}
                  </div>

                  <div style={{ background: "rgba(56,189,248,0.05)", border: `1px solid ${C.borderGlow}`, borderRadius: 12, padding: 16, marginBottom: 18 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.sky, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top recommendations</div>
                    {result.recs.map(r => (
                      <div key={r} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                        <span style={{ color: C.lime, fontSize: 12, marginTop: 2, flexShrink: 0 }}>→</span>
                        <span style={{ color: C.muted, fontSize: 13, lineHeight: 1.5 }}>{r}</span>
                      </div>
                    ))}
                  </div>

                  <BtnPrimary onClick={() => scrollTo("cta")} style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}>Get My Price</BtnPrimary>
                  <a href="/savings-estimate" style={{ display: "block", textAlign: "center", color: C.sky, fontSize: 14, padding: "10px 0" }}>Try an estimate from your own bills</a>
                  <button onClick={reset} style={{ width: "100%", background: "none", border: "none", cursor: "pointer", color: C.faint, fontSize: 13, fontFamily: "inherit", padding: "8px 0" }}>Retake quiz</button>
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
    { q: "What is the first step?", a: `Get your price: tell us your ZIP and how many AC systems you have. Then send 4 photos (the indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label and the attic ducts (only if you can safely reach them)) and we'll go over them on a quick 15-minute call. Nobody comes to your home until you know the price. Not sure yet? Take the Home Efficiency Score (${QUIZ_LENGTH_COPY}).` },
    { q: "Who does the sealing?", a: "Aeroseal-certified technicians. EG Comfort manages your project from your first photo to your final report, and you work with us, and pay us, start to finish." },
    { q: "Is this just another HVAC sales pitch?", a: "No. We only do ducts. We don't sell, install or service HVAC equipment, so we have no reason to push a new system. We get your ducts sealed with Aeroseal, and we add cleaning or attic insulation only when your home needs it." },
    { q: "How does Aeroseal duct sealing work?", a: "Aeroseal-certified technicians cover your vents, protect the furnace, coil and blower, then pressurize the duct system and inject a sealant mist. It sticks only where air escapes, building up until the leaks close, including leaks no one can see or reach. They re-test, and you get a written before-and-after report." },
    { q: "What does it cost?", a: `Aeroseal duct sealing is ${PRICE_LINE} system in the same home. So 1 system is $3,000, 2 are $3,400 and 3 are $3,800. Your price is confirmed on a quick call after we see your photos. It only changes if your photos show your ducts need a repair or cleaning first (quoted separately, before any work), or your home has 5 or more systems. The price we confirm on the call is the price you pay.` },
    { q: "Is the sealant safe, and how long does it take?", a: "The sealant is water-based and cures in place inside the ducts. Most homes are done in one day." },
    { q: "What if my ducts are crushed or disconnected?", a: "Aeroseal seals holes and gaps up to about 5/8 inch; it can't reconnect a duct. If your photos show damage, a licensed HVAC contractor (yours, or one we refer) repairs it before sealing." },
    { q: "Do I need a new HVAC unit?", a: "Not necessarily, and either way it's not something we sell. In many DFW homes leaky attic ducts are a big part of the problem. Your photos, and the leakage test on sealing day, show whether yours are." },
    { q: "Who is this for?", a: "Homeowners dealing with hot and cold rooms, high bills, excessive dust, a system that runs constantly, or a house that just never feels right, no matter when the equipment was last replaced." },
    { q: "Do you work on commercial buildings?", a: "Not today; we're residential only. HVAC contractors, see our partner program.", link: ["partner program", "/hvac-partners"] },
    // OWNER-APPROVAL: FAQs on payment timing, warranty, lead time, sealing-day logistics, ducts that test tight and
    // "why not call Aeroseal directly" need owner/Aeroseal/legal answers before they can be added (audit §5 P1 #9).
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
          {faqs.map(({ q, a, link }, i) => (
            <div key={q} style={{ background: C.surface, border: `1px solid ${open === i ? C.borderGlow : C.border}`, borderRadius: 16, overflow: "hidden", transition: "border-color 0.2s" }}>
              <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-controls={`faq-a-${i}`}
                style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, fontFamily: "inherit" }}>
                <span style={{ fontWeight: 600, fontSize: 15, color: C.text, textAlign: "left" }}>{q}</span>
                <span style={{ color: open === i ? C.sky : C.faint, fontSize: 18, flexShrink: 0, transition: "transform 0.25s", transform: open === i ? "rotate(45deg)" : "none" }}>+</span>
              </button>
              <div id={`faq-a-${i}`} hidden={open !== i} style={{ padding: "0 24px 20px" }}>
                <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.75, margin: 0 }}>
                  {link ? <>{a.slice(0, a.indexOf(link[0]))}<a href={link[1]} style={{ color: C.sky }}>{link[0]}</a>{a.slice(a.indexOf(link[0]) + link[0].length)}</> : a}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// PHOTO UPLOAD (success screen)
// ═════════════════════════════════════════════════════════════════════════════
// Photos go from the browser straight to Vercel Blob (api/photo-upload.js signs
// each upload), then api/photos.js tells the team. Rules and text live in
// src/lib/photos.js. The blob client is loaded only when sending.

// Downscale to MAX_EDGE as JPEG (also drops EXIF, e.g. GPS). If the browser
// can't decode the file (HEIC on desktop Chrome), upload the original.
async function preparePhoto(file) {
  try {
    if (typeof createImageBitmap !== "function") throw new Error("no decoder");
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = scaledSize(bmp.width, bmp.height);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    canvas.getContext("2d").drawImage(bmp, 0, 0, width, height);
    if (bmp.close) bmp.close();
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", JPEG_QUALITY));
    if (!blob) throw new Error("encode failed");
    return { blob, type: "image/jpeg", ext: "jpg" };
  } catch {
    const fromName = (/\.(heic|heif|png|webp|jpe?g)$/i.exec(file.name || "") || [])[1];
    const type = file.type || (fromName ? `image/${fromName.toLowerCase().replace("jpg", "jpeg")}` : "");
    const ext = extForType(type);
    return ext ? { blob: file, type, ext } : null;
  }
}

const PhotoIcon = ({ size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
  </svg>
);

function PhotoUpload({ token, mailtoHref }) {
  const payload = decodeTokenPayload(token);
  const [items, setItems] = useState([]); // { id, kind, n, file, preview, status, progress, url, reported, noPreview }
  const [phase, setPhase] = useState("idle"); // idle | sending | done | error
  const [notice, setNotice] = useState({});   // kind -> message
  const [formMsg, setFormMsg] = useState("");
  const [live, setLive] = useState("");
  const inputs = useRef({});
  const addBtns = useRef({});
  const counters = useRef({});
  const nextId = useRef(1);
  const itemsRef = useRef(items);
  const doneRef = useRef(null);
  const errRef = useRef(null);
  const focusAfter = useRef(null);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => () => itemsRef.current.forEach(i => URL.revokeObjectURL(i.preview)), []);
  useEffect(() => {
    const t = focusAfter.current;
    if (!t) return;
    focusAfter.current = null;
    if (t === "done") {
      // The checklist collapses under the reader, so bring the confirmation
      // into view once layout has settled, then focus it.
      requestAnimationFrame(() => {
        const el = doneRef.current;
        if (!el) return;
        el.scrollIntoView({ block: "center", behavior: "instant" });
        el.focus({ preventScroll: true });
      });
    }
    else if (t === "error") errRef.current?.focus();
    else addBtns.current[t]?.focus();
  }, [items, phase, formMsg]);

  const patch = (id, p) => setItems(list => list.map(i => (i.id === id ? { ...i, ...p } : i)));
  const sending = phase === "sending";

  const addFiles = (kind, fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const room = MAX_PHOTOS - itemsRef.current.length;
    const accepted = [];
    let notPhotos = 0;
    let overLimit = 0;
    for (const file of files) {
      const n = (counters.current[kind] || 0) + 1;
      const looksImage = (file.type || "").startsWith("image/") || /\.(heic|heif)$/i.test(file.name || "");
      if (!looksImage) { notPhotos++; continue; }
      if (accepted.length >= room || n > MAX_PHOTOS) { overLimit++; continue; }
      counters.current[kind] = n;
      accepted.push({ id: nextId.current++, kind, n, file, preview: URL.createObjectURL(file), status: "ready", progress: 0, url: "", reported: false, noPreview: false });
    }
    const msg = overLimit ? `Up to ${MAX_PHOTOS} photos in total. Email us any others.` : notPhotos ? "Only photos can be added here." : "";
    setNotice(m => ({ ...m, [kind]: msg }));
    if (accepted.length) { setItems(list => [...list, ...accepted]); setFormMsg(""); }
    if (phase === "error" || phase === "done") setPhase("idle");
  };

  const remove = (item) => {
    URL.revokeObjectURL(item.preview);
    focusAfter.current = item.kind;
    setItems(list => list.filter(i => i.id !== item.id));
  };

  const send = async () => {
    if (sending) return;
    if (!items.length) { focusAfter.current = "error"; setFormMsg("Add at least 1 photo first."); setPhase("error"); return; }
    setFormMsg("");
    setPhase("sending");
    const queue = itemsRef.current.filter(i => i.status !== "done");
    const total = queue.length;
    let finished = 0;
    let failed = 0;
    const uploaded = itemsRef.current.filter(i => i.status === "done" && !i.reported).map(i => ({ id: i.id, kind: i.kind, url: i.url }));
    if (total) setLive(`Uploading ${total} photo${total > 1 ? "s" : ""}…`);
    let upload = null;
    if (total) {
      try { ({ upload } = await import("@vercel/blob/client")); } catch { upload = null; }
    }
    const one = async (item) => {
      patch(item.id, { status: "uploading", progress: 0 });
      try {
        if (!upload) throw new Error("uploader unavailable");
        const prepared = await preparePhoto(item.file);
        if (!prepared || prepared.blob.size > MAX_BYTES) throw new Error("unsupported");
        const res = await upload(photoPathname(payload.ref, item.kind, item.n, prepared.ext), prepared.blob, {
          access: "public",
          handleUploadUrl: "/api/photo-upload",
          clientPayload: token,
          contentType: prepared.type,
          onUploadProgress: ({ percentage }) => patch(item.id, { progress: Math.round(percentage) }),
        });
        patch(item.id, { status: "done", progress: 100, url: res.url });
        uploaded.push({ id: item.id, kind: item.kind, url: res.url });
      } catch {
        failed++;
        patch(item.id, { status: "error", progress: 0 });
      }
      finished++;
      setLive(`Uploaded ${finished - failed} of ${total} photo${total > 1 ? "s" : ""}.`);
    };
    // Three at a time keeps phones responsive on slow connections.
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, total) }, async () => {
      while (next < queue.length) await one(queue[next++]);
    }));

    let reportFailed = false;
    if (uploaded.length) {
      try {
        const res = await fetch("/api/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ photoToken: token, photos: uploaded.map(({ kind, url }) => ({ kind, url })) }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const ids = new Set(uploaded.map(u => u.id));
        setItems(list => list.map(i => (ids.has(i.id) ? { ...i, reported: true } : i)));
        track("photos_uploaded", { count: uploaded.length });
      } catch {
        reportFailed = true;
      }
    }
    if (failed || reportFailed) {
      track("photos_upload_error", { failed: failed || 0 });
      setLive("");
      focusAfter.current = "error";
      setFormMsg("Some photos didn't upload. Try again, or email them to admin@egcomfort.com.");
      setPhase("error");
    } else {
      setLive("");
      focusAfter.current = "done";
      setPhase("done");
    }
  };

  if (phase === "done") {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" style={{ background: "rgba(132,204,22,0.08)", border: "1px solid rgba(132,204,22,0.3)", borderRadius: 14, padding: "18px 18px", outline: "none", margin: "0 0 4px" }}>
        <div style={{ fontWeight: 700, color: C.text, fontSize: 16, marginBottom: 4 }}>
          <span aria-hidden="true" style={{ color: C.lime, marginRight: 8 }}>✓</span>Got them.
        </div>
        <div style={{ color: C.muted, fontSize: 14.5, lineHeight: 1.6 }}>We'll review your photos and reach out to set up your 15-minute call.</div>
      </div>
    );
  }

  const count = items.length;
  const missing = REQUESTED_KINDS.slice(0, 3).some(k => !items.some(i => i.kind === k.kind));
  const note = systemsNote(payload && payload.sys);
  const smallBtn = {
    display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, padding: "10px 14px",
    background: "rgba(56,189,248,0.08)", border: "1px solid rgba(56,189,248,0.3)", borderRadius: 10,
    color: C.sky, fontWeight: 600, fontSize: 14, fontFamily: "inherit", cursor: sending ? "default" : "pointer",
  };

  return (
    <div>
      {note && (
        <div style={{ background: "rgba(56,189,248,0.07)", border: `1px solid ${C.borderGlow}`, borderRadius: 12, padding: "10px 14px", fontSize: 14, color: C.text, lineHeight: 1.55, marginBottom: 14 }}>{note}</div>
      )}
      <ol aria-label="Photo checklist" style={{ listStyle: "none", margin: "0 0 16px", padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {PHOTO_KINDS.map((k, idx) => {
          const mine = items.filter(i => i.kind === k.kind);
          const howId = `eg-ph-how-${k.kind}`;
          return (
            <li key={k.kind} style={{ background: C.surfaceAlt, border: `1px solid ${mine.length ? "rgba(132,204,22,0.35)" : C.border}`, borderRadius: 14, padding: "14px 14px 12px" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <span aria-hidden="true" style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12.5, fontWeight: 700, background: mine.length ? C.lime : "rgba(56,189,248,0.12)", color: mine.length ? "#0d1117" : C.sky }}>
                  {mine.length ? "✓" : k.optional ? "+" : idx + 1}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: C.text, lineHeight: 1.35 }}>
                    {k.name}
                    {mine.length > 0 && <span style={{ fontWeight: 600, fontSize: 12.5, color: C.limeLight, marginLeft: 8 }}>{mine.length} added</span>}
                  </div>
                  <div id={howId} style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.55, marginTop: 3 }}>{k.how}</div>
                  {mine.length > 0 && (
                    <ul aria-label={`${k.name}: photos added`} style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {mine.map((it, j) => {
                        const alt = `${k.name.replace(/ \(.*\)$/, "")} photo ${j + 1}`;
                        return (
                          <li key={it.id} style={{ position: "relative", width: 68, height: 68, borderRadius: 10, overflow: "hidden", background: C.surface, border: `1px solid ${it.status === "error" ? "#f87171" : C.border}` }}>
                            {it.noPreview
                              ? <span role="img" aria-label={alt} style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", color: C.muted }}><PhotoIcon size={22} /></span>
                              : <img src={it.preview} alt={alt} onError={() => patch(it.id, { noPreview: true })} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                            {it.status === "uploading" && (
                              <div role="progressbar" aria-label={`${alt} upload`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={it.progress} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 5, background: "rgba(0,0,0,0.5)" }}>
                                <div style={{ width: `${Math.max(6, it.progress)}%`, height: "100%", background: C.sky, transition: "width 0.2s" }} />
                              </div>
                            )}
                            {it.status === "done" && <span aria-label="uploaded" style={{ position: "absolute", right: 4, bottom: 4, width: 20, height: 20, borderRadius: 10, background: C.lime, color: "#0d1117", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>✓</span>}
                            {it.status === "error" && <span aria-label="didn't upload" style={{ position: "absolute", left: 4, bottom: 4, width: 20, height: 20, borderRadius: 10, background: "#f87171", color: "#0d1117", fontSize: 13, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>!</span>}
                            {it.status !== "done" && !sending && (
                              <button type="button" onClick={() => remove(it)} aria-label={`Remove ${alt}`}
                                style={{ position: "absolute", top: 2, right: 2, width: 28, height: 28, borderRadius: 14, border: "none", background: "rgba(13,17,23,0.8)", color: C.text, fontSize: 16, lineHeight: 1, cursor: "pointer", fontFamily: "inherit" }}>×</button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <button type="button" ref={el => { addBtns.current[k.kind] = el; }} disabled={sending} aria-describedby={howId}
                      onClick={() => inputs.current[k.kind]?.click()} style={{ ...smallBtn, opacity: sending ? 0.6 : 1 }}>
                      <PhotoIcon />{mine.length ? "Add another" : "Add photo"}<span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>: {k.name}</span>
                    </button>
                    <input type="file" accept="image/*" multiple hidden ref={el => { inputs.current[k.kind] = el; }}
                      data-kind={k.kind} aria-label={`Choose photos: ${k.name}`}
                      onChange={e => { addFiles(k.kind, e.target.files); e.target.value = ""; }} />
                    {notice[k.kind] && <span role="status" style={{ fontSize: 12.5, color: "#fca5a5" }}>{notice[k.kind]}</span>}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div aria-live="polite" style={{ fontSize: 13.5, color: C.muted, minHeight: live ? 20 : 0, marginBottom: live ? 8 : 0 }}>{live}</div>
      {phase === "error" && formMsg && (
        <div ref={errRef} tabIndex={-1} role="alert" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, color: "#fca5a5", marginBottom: 12, outline: "none" }}>
          {formMsg.includes("admin@egcomfort.com")
            ? <>Some photos didn't upload. Try again, or email them to <a href={mailtoHref} style={{ color: "#fca5a5" }}>admin@egcomfort.com</a>.</>
            : formMsg}
        </div>
      )}
      <button type="button" onClick={send} disabled={sending} style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%",
        background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15, border: "none", borderRadius: 12,
        padding: "14px 20px", cursor: sending ? "default" : "pointer", fontFamily: "inherit",
        boxShadow: "0 4px 24px rgba(56,189,248,0.25)", opacity: sending ? 0.7 : 1,
      }}>
        <PhotoIcon />{sending ? "Sending…" : phase === "error" && count ? "Try again" : count ? `Send my photos (${count})` : "Send my photos"}
      </button>
      <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.6, margin: "10px 0 0" }}>
        {count && missing ? "Send what you have — we'll help with the rest on the call." : `Up to ${MAX_PHOTOS} photos. Your phone will offer the camera or your photo library.`}
      </p>
      <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: "6px 0 0" }}>
        <a href={mailtoHref} onClick={() => track("photo_email_click")} style={{ color: C.sky }}>Prefer email? Email my photos instead</a>
      </p>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// LEAD FORM
// ═════════════════════════════════════════════════════════════════════════════
function LeadForm() {
  // ?systems=1..5 (from the service pages' price table) preselects the AC-system count.
  const [data, setData] = useState(() => ({
    acSystems: typeof window !== "undefined" ? systemsFromSearch(window.location.search) : "",
    zip: "", name: "", phone: "", email: "", issue: "", message: "", smsService: false, smsMarketing: false, eg_hp: "",
  }));
  const loadedAt = useRef(0);
  useEffect(() => { loadedAt.current = Date.now(); }, []);
  const [status, setStatus] = useState("idle");
  const [errors, setErrors] = useState({});
  const [photoToken, setPhotoToken] = useState("");
  const alertRef = useRef(null);
  const successRef = useRef(null);

  const update = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setData(d => ({ ...d, [field]: value }));
    if (errors[field]) setErrors(errs => { const next = { ...errs }; delete next[field]; return next; });
  };
  const systems = systemsCount(data.acSystems);

  // Focus the first invalid field (or the error box) once it has rendered.
  const focusTarget = useRef(null);
  useEffect(() => {
    const t = focusTarget.current;
    if (!t) return;
    focusTarget.current = null;
    const el = t === "alert" ? alertRef.current : document.getElementById(`eg-f-${t}`);
    el?.focus();
  }, [errors, status]);
  useEffect(() => { if (status === "success") successRef.current?.focus(); }, [status]);

  const showErrors = (errs) => {
    setErrors(errs);
    focusTarget.current = firstInvalid(errs);
    setStatus("idle");
  };

  const submit = async (e) => {
    e.preventDefault();
    const clientErrors = validateLead(data);
    if (Object.keys(clientErrors).length) { showErrors(clientErrors); return; }
    setErrors({});
    setStatus("submitting");
    const succeed = () => { track("lead_submitted", { systems: data.acSystems }); setStatus("success"); };
    const fail = () => { focusTarget.current = "alert"; setStatus("error"); };
    const payload = { ...data, fillMs: loadedAt.current ? Date.now() - loadedAt.current : null, pageUrl: window.location.href, referrer: document.referrer };
    try {
      const res = await fetch(LEAD_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json && typeof json.photoToken === "string") setPhotoToken(json.photoToken);
        succeed();
        return;
      }
      if (res.status === 400) {
        const json = await res.json().catch(() => null);
        const apiErrors = mapApiErrors(json && json.fields);
        if (Object.keys(apiErrors).length) showErrors(apiErrors); else fail();
        return;
      }
    } catch { /* fall through to direct email */ }
    try {
      if (!FORMSPREE_ENDPOINT) throw new Error("no fallback");
      const res = await fetch(FORMSPREE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...payload, _subject: "New website lead (site API down)" }),
      });
      if (res.ok) succeed(); else fail();
    } catch {
      fail();
    }
  };

  if (status === "success") {
    const firstName = data.name.trim().split(/\s+/)[0];
    return (
      <div style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: "32px 28px", textAlign: "left" }}>
        <div style={{ fontSize: 30, color: C.lime, marginBottom: 6, lineHeight: 1 }} aria-hidden="true">✓</div>
        <div style={{ fontSize: 14, color: C.muted, marginBottom: 6 }}>Thanks{firstName ? `, ${firstName}` : ""}. We got your request.</div>
        <h3 ref={successRef} tabIndex={-1} style={{ fontWeight: 800, fontSize: 21, lineHeight: 1.3, color: C.text, marginBottom: 6, outline: "none" }}>
          Next step: send 4 photos so we can confirm your <span style={{ color: C.limeLight }}>{usd(priceFor(systems))}{data.acSystems === "5+" ? "+" : ""}</span> price.
        </h3>
        <div style={{ fontSize: 13, color: C.faint, marginBottom: 16 }}>
          Aeroseal duct sealing for {systems} AC system{systems > 1 ? "s" : ""}{data.acSystems === "5+" ? " or more" : ""}
        </div>
        {tokenUsable(photoToken) ? <PhotoUpload token={photoToken} mailtoHref={photoMailto(data)} /> : <>
        <ol style={{ margin: "0 0 20px", paddingLeft: 22, color: C.text, fontSize: 14.5, lineHeight: 1.6 }}>
          {REQUESTED_KINDS.map(k => (
            <li key={k.kind} style={{ marginBottom: 8 }}>
              <strong style={{ fontWeight: 700 }}>{k.name}</strong>
              <div style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.55 }}>{k.how}</div>
            </li>
          ))}
        </ol>
        {systems >= 2 && <div style={{ fontSize: 14, color: C.text, lineHeight: 1.55, marginBottom: 14 }}>{systemsNote(data.acSystems)}</div>}
        <a href={photoMailto(data)} onClick={() => track("photo_email_click")}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15, borderRadius: 12, padding: "14px 20px", textDecoration: "none", boxShadow: "0 4px 24px rgba(56,189,248,0.25)" }}>
          <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18v12H3zM3 7l9 6 9-6" /></svg>
          Email my photos
        </a>
        <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.6, margin: "12px 0 0" }}>
          Can't get one? Send what you have and we'll help on the call. Photos go to <a href="mailto:admin@egcomfort.com" style={{ color: C.sky }}>admin@egcomfort.com</a>.
        </p>
        </>}
        {/* OWNER-APPROVAL: "within one business day" repeats the reply time the form already promised; confirm it also covers setting up the call. */}
        <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.6, margin: "8px 0 0" }}>
          We reply within one business day, then confirm everything on a quick 15-minute call.
        </p>
      </div>
    );
  }

  const inputStyle = {
    width: "100%", padding: "12px 14px", background: C.surfaceAlt, border: `1px solid ${C.border}`,
    borderRadius: 10, color: C.text, fontFamily: "inherit", fontSize: 16, transition: "border-color 0.2s",
  };
  const errStyle = { ...inputStyle, border: "1px solid #f87171" };
  const styleFor = f => (errors[f] ? errStyle : inputStyle);
  const onFocus = e => { e.currentTarget.style.borderColor = C.sky; };
  const blurFor = f => e => { e.currentTarget.style.borderColor = errors[f] ? "#f87171" : C.border; };
  const labelStyle = { display: "block", fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 6 };
  const optStyle = { fontWeight: 400, color: C.faint };
  // Shared props for each validated field: label link, error wiring, focus target.
  const fieldProps = f => ({
    id: `eg-f-${f}`,
    "aria-invalid": errors[f] ? true : undefined,
    "aria-describedby": errors[f] ? `eg-e-${f}` : (f === "acSystems" ? "eg-h-acSystems" : undefined),
    value: data[f], onChange: update(f), style: styleFor(f), onFocus, onBlur: blurFor(f),
  });
  const fieldError = f => errors[f] ? (
    <div id={`eg-e-${f}`} style={{ fontSize: 13, color: "#fca5a5", marginTop: 6 }}>{errors[f]}</div>
  ) : null;
  const errorCount = Object.keys(errors).length;

  return (
    <form onSubmit={submit} noValidate aria-label="Get your price" style={{ position: "relative", background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 28, display: "flex", flexDirection: "column", gap: 16, boxShadow: "0 0 48px rgba(56,189,248,0.06)" }}>
      <div style={{ fontWeight: 700, fontSize: 16, color: C.text }}>See your price</div>

      <div>
        <label htmlFor="eg-f-acSystems" style={labelStyle}>How many AC systems?</label>
        <select required {...fieldProps("acSystems")} style={{ ...styleFor("acSystems"), appearance: "none", cursor: "pointer" }}>
          <option value="">Choose…</option>
          <option value="1">1 system</option>
          <option value="2">2 systems</option>
          <option value="3">3 systems</option>
          <option value="4">4 systems</option>
          <option value="5+">5 or more</option>
        </select>
        <div id="eg-h-acSystems" style={{ fontSize: 12.5, color: C.faint, marginTop: 6 }}>Not sure? Count your thermostats or outdoor units.</div>
        {fieldError("acSystems")}
        <div aria-live="polite" style={{ fontSize: 14, color: C.muted, lineHeight: 1.55, marginTop: systems ? 10 : 0 }}>
          {systems > 0 && (() => {
            const line = priceLine(data.acSystems);
            const cut = line.indexOf(". ");
            return <><strong style={{ color: C.lime }}>{line.slice(0, cut + 1)}</strong>{line.slice(cut + 1)}</>;
          })()}
        </div>
      </div>

      <div>
        <label htmlFor="eg-f-zip" style={labelStyle}>ZIP code</label>
        <input required autoComplete="postal-code" inputMode="numeric" pattern={ZIP_PATTERN} maxLength={10} placeholder="5-digit ZIP" {...fieldProps("zip")} />
        {fieldError("zip")}
      </div>

      <div>
        <label htmlFor="eg-f-name" style={labelStyle}>Name</label>
        <input required autoComplete="name" {...fieldProps("name")} />
        {fieldError("name")}
      </div>

      <div className="eg-form-2">
        <div>
          <label htmlFor="eg-f-phone" style={labelStyle}>Phone</label>
          <input required type="tel" autoComplete="tel" inputMode="tel" pattern={PHONE_PATTERN} placeholder="(469) 555-0100" {...fieldProps("phone")} />
          {fieldError("phone")}
        </div>
        <div>
          <label htmlFor="eg-f-email" style={labelStyle}>Email</label>
          <input required type="email" autoComplete="email" {...fieldProps("email")} />
          {fieldError("email")}
        </div>
      </div>

      <div>
        <label htmlFor="eg-f-issue" style={labelStyle}>Main issue <span style={optStyle}>(optional)</span></label>
        <select id="eg-f-issue" value={data.issue} onChange={update("issue")} style={{ ...inputStyle, appearance: "none", cursor: "pointer" }}>
          <option value="">Choose…</option>
          <option value="hotCold">Hot and cold rooms</option>
          <option value="highBills">High energy bills</option>
          <option value="dust">Excessive dust</option>
          <option value="runtime">System runs constantly</option>
          <option value="notSure">Not sure yet</option>
        </select>
      </div>
      <div>
        <label htmlFor="eg-f-message" style={labelStyle}>Anything else we should know? <span style={optStyle}>(optional)</span></label>
        <textarea id="eg-f-message" value={data.message} onChange={update("message")} rows={3} style={{ ...inputStyle, resize: "vertical", minHeight: 72 }} onFocus={onFocus} onBlur={e => { e.currentTarget.style.borderColor = C.border; }} />
      </div>
      {/* Honeypot: hidden from people, filled in by bots. Name avoids browser autofill. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>Leave this empty<input name="eg_hp" tabIndex={-1} autoComplete="off" value={data.eg_hp} onChange={update("eg_hp")} /></label>
      </div>

      <fieldset style={{ border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px 8px", margin: "4px 0 0" }}>
        <legend style={{ fontSize: 13, fontWeight: 600, color: C.text, padding: "0 6px" }}>Optional: text updates</legend>
        {[["smsService", SMS_SERVICE_TEXT], ["smsMarketing", SMS_MARKETING_TEXT]].map(([field, text]) => (
          <label key={field} style={{ display: "flex", gap: 12, alignItems: "flex-start", minHeight: 44, padding: "6px 0", fontSize: 12.5, lineHeight: 1.6, color: C.muted, cursor: "pointer" }}>
            <input type="checkbox" checked={data[field]} onChange={update(field)} style={{ width: 20, height: 20, marginTop: 1, accentColor: C.sky, flexShrink: 0 }} />
            <span>{text}</span>
          </label>
        ))}
        <div style={{ fontSize: 12.5, color: C.muted, padding: "4px 0 6px" }}>
          Both boxes are optional. <a href="/privacy" style={{ color: C.sky }}>Privacy Policy</a> · <a href="/terms" style={{ color: C.sky }}>SMS Terms</a>
        </div>
      </fieldset>

      {errorCount > 0 && (
        <div style={{ fontSize: 13, color: "#fca5a5" }} role="status">
          Please fix the {errorCount === 1 ? "highlighted field" : `${errorCount} highlighted fields`} above.
        </div>
      )}
      {status === "error" && (
        <div ref={alertRef} tabIndex={-1} role="alert" data-track-loc="form_error" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, padding: "10px 12px", fontSize: 13, color: "#fca5a5" }}>
          Couldn't submit — please call <a href={`tel:${PHONE_TEL}`} style={{ color: "#fca5a5" }}>{PHONE_DISPLAY}</a> or email <a href="mailto:admin@egcomfort.com" style={{ color: "#fca5a5" }}>admin@egcomfort.com</a>.
        </div>
      )}
      <button type="submit" disabled={status === "submitting"} style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15,
        border: "none", borderRadius: 12, padding: "14px 28px",
        cursor: status === "submitting" ? "default" : "pointer",
        boxShadow: "0 4px 24px rgba(56,189,248,0.25)", transition: "all 0.2s",
        fontFamily: "inherit", width: "100%",
        opacity: status === "submitting" ? 0.7 : 1,
      }}>
        {status === "submitting" ? "Sending…" : "Start My Photo Review"}
      </button>
      {/* OWNER-APPROVAL: "one business day" reply time is an owner commitment carried over from the existing form copy. */}
      <div style={{ fontSize: 12.5, color: C.faint, textAlign: "center", marginTop: -6 }}>No visit, no obligation. We reply within one business day.</div>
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
              Your price,<br /><GradText>then a quick photo check.</GradText>
            </h2>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 28 }}>
              Choose how many AC systems you have and your price appears right away. Then upload 4 photos of your system from your phone, and we confirm everything on a quick 15-minute call. No pressure, no sales games.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
              {[
                `Aeroseal® sealing: ${PRICE_LINE}`,
                "Sealed by Aeroseal-certified technicians, measured before and after",
                "Written before/after leakage report included",
              ].map(t => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.muted }}>
                  <span style={{ color: C.lime, fontWeight: 700, fontSize: 12 }}>✓</span>{t}
                </div>
              ))}
            </div>

            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Prefer to talk?</div>
              <a href={`tel:${PHONE_TEL}`} style={{ color: C.text, fontSize: 20, fontWeight: 700, textDecoration: "none", display: "block", marginBottom: 4 }}>{PHONE_DISPLAY}</a>
              <a href="mailto:admin@egcomfort.com" style={{ color: C.muted, fontSize: 14, textDecoration: "none" }}>admin@egcomfort.com</a>
            </div>
          </div>

          <LeadForm />
        </div>
      </div>
      <style>{`@media(min-width:900px){.eg-cta-grid{grid-template-columns:1fr 1fr!important;gap:64px!important}}.eg-form-2{display:grid;gap:16px}@media(min-width:520px){.eg-form-2{grid-template-columns:1fr 1fr}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FOOTER
// ═════════════════════════════════════════════════════════════════════════════
function Footer() {
  const services = ["Duct Leakage Testing","Aeroseal® Duct Sealing","Duct Cleaning","Attic Insulation Upgrade","Before/After Leakage Reports"];
  return (
    <footer data-track-loc="footer" style={{ background: "rgba(7,10,15,0.98)", borderTop: `1px solid ${C.border}` }}>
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
            <p style={{ color: C.faint, fontSize: 13, lineHeight: 1.65, margin: "0 0 14px" }}>EG Comfort (Energy Guys Comfort, LLC) is a Texas-based residential energy-efficiency company offering Aeroseal® duct sealing, managed start to finish, plus duct cleaning and attic insulation.</p>
            <a href={`tel:${PHONE_TEL}`} style={{ color: C.muted, fontSize: 13, display: "block", marginBottom: 6, textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text} onMouseLeave={e => e.currentTarget.style.color = C.muted}>{PHONE_DISPLAY}</a>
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
            {[["How It Works","how"],["Services","solutions"],["Get Your Score","score"],["Savings Estimate","/savings-estimate"],["Get Your Price","cta"],["FAQ","faq"],["HVAC Partners","/hvac-partners"]].map(([l,id]) => (
              <a key={id} href={navHref(id)} style={{ display: "block", color: C.faint, fontSize: 13, textDecoration: "none", padding: "5px 0", transition: "color 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.color = C.muted} onMouseLeave={e => e.currentTarget.style.color = C.faint}>{l}</a>
            ))}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Service Area</div>
            <p style={{ color: C.faint, fontSize: 12, lineHeight: 1.8, margin: 0 }}>
              Serving McKinney, Frisco, Allen, Plano, Prosper, Celina, Fairview, Lucas, Trophy Club, Southlake, Westlake, Roanoke, Keller, Colleyville, Flower Mound, Argyle and Highland Village, and the rest of Dallas–Fort Worth. Not on the list? Call us to check your area.
            </p>
          </div>
        </div>
        <div style={{ height: 1, background: `linear-gradient(90deg, transparent, ${C.border}, transparent)`, marginBottom: 20 }} />
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
          <p style={{ color: C.faint, fontSize: 12, margin: 0 }}>© {new Date().getFullYear()} Energy Guys Comfort, LLC. All rights reserved. · <a href="/privacy" style={{ color: C.faint }}>Privacy Policy</a> · <a href="/terms" style={{ color: C.faint }}>Terms</a></p>
          <p style={{ color: C.faint, fontSize: 12, margin: 0 }}>Aeroseal® is a registered trademark of Aeroseal, LLC. EG Comfort is an independent company.</p>
        </div>
      </div>
    </footer>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ROOT
// ═════════════════════════════════════════════════════════════════════════════
// Where a click happened, for analytics: an explicit data-track-loc, else the
// enclosing section's id. Never includes anything the visitor typed.
function trackLocation(el) {
  return el.closest("[data-track-loc]")?.dataset.trackLoc || el.closest("section[id]")?.id || "page";
}

export default function EGComfortWebsite() {
  // Deep links (/#how, /#score, /#results, /#faq, /#cta, /?systems=2#cta): the
  // page renders client-side after the browser's own hash jump, so jump again
  // once laid out, and once more on the next frame in case layout shifted.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const jump = () => document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
    let f2;
    const f1 = requestAnimationFrame(() => { jump(); f2 = requestAnimationFrame(jump); });
    return () => { cancelAnimationFrame(f1); cancelAnimationFrame(f2); };
  }, []);

  // Analytics: phone taps and "Get Your Price" clicks anywhere on the page.
  useEffect(() => {
    const onClick = e => {
      const el = e.target.closest?.("a, button");
      if (!el) return;
      if (el.matches('a[href^="tel:"]')) { track("call_click", { location: trackLocation(el) }); return; }
      if (/^Get (Your|My) Price$/.test(el.textContent.trim())) track("cta_click", { location: trackLocation(el) });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <div className="eg-root" style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif", WebkitFontSmoothing: "antialiased" }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
        section[id] { scroll-margin-top: 84px; }
        :focus-visible { outline: 2px solid #38bdf8; outline-offset: 3px; }
        .eg-skip { position: absolute; left: -9999px; top: 8px; z-index: 200; background: #38bdf8; color: #0d1117; padding: 10px 14px; border-radius: 8px; font-weight: 700; }
        .eg-skip:focus { left: 8px; }
        .eg-mbar { display: none; }
        @media (max-width: 1023px) {
          .eg-mbar { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 90;
            padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: rgba(13,17,23,0.93); backdrop-filter: blur(8px); border-top: 1px solid rgba(255,255,255,0.08); }
          .eg-mbar a { display: flex; align-items: center; justify-content: center; height: 48px; border-radius: 12px; font-weight: 700; font-size: 15px; text-decoration: none; }
          .eg-root { padding-bottom: 72px; }
        }
        @media (min-width: 600px) and (max-width: 1023px) { .eg-mbar { padding-left: max(16px, calc(50% - 280px)); padding-right: max(16px, calc(50% - 280px)); } }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 3px; }
      `}</style>
      <a href="#main" className="eg-skip">Skip to content</a>
      <Header />
      <nav className="eg-mbar" aria-label="Call or book" data-track-loc="mobile_bar">
        <a href={`tel:${PHONE_TEL}`} style={{ border: `1px solid ${C.border}`, color: C.text }}>Call</a>
        <a href="#cta" style={{ background: C.grad, color: "#0d1117" }}>Get Your Price</a>
      </nav>
      <main id="main">
        <Hero />
        <WatchBand />
        <Problem />
        <Compare />
        <Approach />
        <Solutions />
        <HowItWorks />
        <Results />
        <Trust />
        <ScoreTool />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
