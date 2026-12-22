import { useState, useEffect, useRef, useImperativeHandle } from "react";
import { track } from "@vercel/analytics";
import { QUIZ, QUIZ_LENGTH_COPY, DIMENSIONS, DIM_LABELS, ENERGY_STAR_WORDING, quizResult, rangeLabel, SAMPLE_RESULT } from "./lib/quiz.js";
import { MARKETS, MARKET_KEYS, LOCATIONS, LOCATIONS_URL, LOCATION_STORAGE_KEY, FOOTER_LOCATIONS, NV_LIVE, marketOf, zipNote, showMarketLinks, nvPhoneNote } from "./lib/market.js";
import { LOCATION_CSS, PIN_PATH, PIN_DOT, CARET_PATH } from "./lib/locationSelect.js";
import { nvLicenseLine } from "./lib/business.js";
import { PRICE_FIRST, PRICE_EXTRA, AC_SYSTEM_CHOICES, priceFor, systemsCount, priceLine, quotedPrice, prefillFromSearch, prefillSearch, validateLead, firstInvalid, mapApiErrors, MESSAGES, photoMailto, PHONE_PATTERN, ZIP_PATTERN } from "./lib/leadForm.js";
import { PHOTO_KINDS, REQUESTED_KINDS, MAX_PHOTOS, MAX_BYTES, JPEG_QUALITY, decodeTokenPayload, tokenUsable, photoPathname, systemsNote, extForType, scaledSize } from "./lib/photos.js";
import { FAQS_NV, FAQ_NV_HOME } from "./lib/faqNv.js";
import { leadSession, saveLeadSession, loadLeadSession, clearLeadSession, timeoutSignal } from "./lib/session.js";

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
// The form posts to /api/lead (website/api/lead.js). Leads go by email
// (Formspree); GoHighLevel is used too when its keys are set.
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
  if (href) return <a href={href} onClick={onClick} style={base} onMouseEnter={hover} onMouseLeave={leave}>{children}</a>;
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
// One icon style everywhere: 48px tile, 26px stroke icon (Problem, Trust, guarantee).
const Icon = ({ name, style = {} }) => (
  <span className="eg-icon" style={style}>
    <svg viewBox="0 0 24 24" width={26} height={26} fill="none" stroke={C.sky} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  </span>
);

// "Get your price" goes to the quick price check (/#price, or /las-vegas#price
// on the Nevada pages) from every page. On the landing page itself it scrolls
// there instead of reloading; once a lead is sent the price check is gone, so
// it scrolls to the form (#cta).
const PRICE_HREF = MARKETS.TX.priceHref;
const goToPrice = e => {
  const id = document.getElementById("price") ? "price" : "cta";
  if (!document.getElementById(id)) return;
  e?.preventDefault();
  scrollTo(id);
};
const ctaProps = (home, market = "TX") => {
  const href = MARKETS[marketOf(market)].priceHref;
  return home ? { href, onClick: goToPrice } : { href };
};

const reduceMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

function scrollTo(id) {
  if (id.startsWith("/")) { window.location.href = id; return; }
  document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
}

// Shared navigation: same labels, order and sizes as the static pages in
// public/ (header 72px tall, content 1100px wide). The current page is marked
// with aria-current="page" in the nav, the menu and the footer. Each market
// (src/lib/market.js) has its own links, phone and service area.
const HEADER_H = 72;
const WRAP = 1100;
const cur = (href, current) => (href === current ? { "aria-current": "page" } : {});
// Upload timeout per photo. Tests may shorten it via window.__egUploadTimeoutMs.
const UPLOAD_TIMEOUT_MS = 60000;
const uploadTimeoutMs = () => (typeof window !== "undefined" && Number(window.__egUploadTimeoutMs) > 0 ? Number(window.__egUploadTimeoutMs) : UPLOAD_TIMEOUT_MS);
// Aeroseal pricing (PRICE_FIRST / PRICE_EXTRA / priceFor) lives in src/lib/leadForm.js.
const usd = n => "$" + n.toLocaleString("en-US");
const WARRANTY_BULLET = "10-year Aeroseal limited seal warranty, passed on to you";
const PRICE_LINE = `${usd(PRICE_FIRST)} for the first AC system, ${usd(PRICE_EXTRA)} for each additional`;
const HERO_PRICE = `${usd(PRICE_FIRST)} for the first AC system · ${usd(PRICE_EXTRA)} each additional`;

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
// Location selector: pin + current location in the header, opening a small
// menu with both locations (current one checked) and "All locations"; a
// "Location" group at the top of the compact menu. Same markup and styles
// (src/lib/locationSelect.js) as the static pages (scripts/static-pages.mjs,
// public/site.js). Shown on Nevada pages always and on Texas pages once
// NV_LIVE (src/lib/market.js). Before hydration the button is a plain link to
// /locations. A pick is saved (localStorage) for /locations to highlight; it
// never redirects anyone.
const saveLocation = k => { try { localStorage.setItem(LOCATION_STORAGE_KEY, k); } catch { /* storage off */ } };
const PinIcon = ({ size }) => (
  <svg className="loc-pin" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PIN_PATH} /><circle {...PIN_DOT} /></svg>
);

function LocationSelect({ market }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const focusRef = useRef("first");
  const L = LOCATIONS[market];
  const show = (on, where) => { focusRef.current = where; setOpen(on); if (!on && where === "button") btnRef.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const all = [...menuRef.current.querySelectorAll("a")];
    (focusRef.current === "last" ? all[all.length - 1] : menuRef.current.querySelector('[aria-checked="true"]') || all[0])?.focus();
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); btnRef.current?.focus(); } };
    const onClick = e => { if (!btnRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); };
  }, [open]);
  const onBtnKey = e => {
    if (e.key === " " || e.key === "ArrowDown") { e.preventDefault(); show(true, "first"); }
    else if (e.key === "ArrowUp") { e.preventDefault(); show(true, "last"); }
  };
  const onMenuKey = e => {
    const all = [...menuRef.current.querySelectorAll("a")];
    const i = all.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); all[e.key === "Home" ? 0 : all.length - 1].focus(); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === " ") { e.preventDefault(); document.activeElement.click(); }
  };
  return (
    <div className="loc">
      <a ref={btnRef} className="loc-btn" id="loc-btn" href={LOCATIONS_URL} role="button" aria-haspopup="menu" aria-expanded={open} aria-controls="loc-menu"
        onClick={e => { e.preventDefault(); show(!open, open ? "button" : "first"); }} onKeyDown={onBtnKey}>
        <PinIcon size={16} /><span className="sr-only">Location: </span><span className="loc-name">{L.name}</span><span className="loc-short">{L.short}</span>
        <svg className="loc-caret" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CARET_PATH} /></svg>
      </a>
      <div ref={menuRef} className="loc-menu" id="loc-menu" role="menu" aria-labelledby="loc-btn" hidden={!open} onKeyDown={onMenuKey}>
        {MARKET_KEYS.map(k => (
          <a key={k} role="menuitemradio" aria-checked={k === market} href={LOCATIONS[k].home} data-loc={k} tabIndex={-1} onClick={() => saveLocation(k)}>
            <span className="loc-ck" aria-hidden="true"></span><span>{LOCATIONS[k].name}<small>{LOCATIONS[k].region}</small></span>
          </a>
        ))}
        <div className="loc-sep" role="separator"></div>
        <a className="loc-all" role="menuitem" href={LOCATIONS_URL} tabIndex={-1}><span className="loc-ck" aria-hidden="true"></span><span>All locations</span></a>
      </div>
    </div>
  );
}

function MobileLocations({ market, onPick }) {
  return (
    <div className="mloc" role="group" aria-labelledby="mloc-h">
      <p className="mloc-h" id="mloc-h">Location</p>
      {MARKET_KEYS.map(k => (
        <a key={k} className="mloc-row" href={LOCATIONS[k].home} data-loc={k} {...(k === market ? { "aria-current": "true" } : {})} onClick={() => { saveLocation(k); onPick(); }}>
          <PinIcon size={20} /><span>{LOCATIONS[k].name}<small>{LOCATIONS[k].regionShort}</small></span>
          {k === market && <span className="mloc-cur" aria-hidden="true">✓</span>}
        </a>
      ))}
    </div>
  );
}

function Header({ home = true, current = "", market = "TX" }) {
  const M = MARKETS[marketOf(market)];
  const [open, setOpen] = useState(false);
  const hamRef = useRef(null);
  const panelRef = useRef(null);
  // While the menu is open: the page behind it doesn't scroll, focus moves to
  // the first item, and Escape closes it and returns focus to the menu button.
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === "Escape") { setOpen(false); hamRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    panelRef.current?.querySelector("a,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = prev[0]; body.style.overflow = prev[1];
    };
  }, [open]);
  // The close (X) button closes the menu and keeps focus on itself.
  const toggleMenu = () => { if (open) hamRef.current?.focus(); setOpen(!open); };
  const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 12, padding: "9px 16px", fontWeight: 700, fontSize: 14, textDecoration: "none", fontFamily: "inherit", whiteSpace: "nowrap" };

  return (
    <header style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, background: "rgba(13,17,23,0.92)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
      <div className="eg-head" style={{ maxWidth: WRAP, margin: "0 auto", padding: "0 24px", height: HEADER_H, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <a href={M.home} aria-label={M.key === "NV" ? "EG Comfort Las Vegas home" : "EG Comfort home"} className="eg-brand">
          <img src="/logo-192.webp" width={48} height={48} alt="" />
          <span>EG Comfort<small>Energy Guys</small></span>
        </a>

        <nav aria-label="Main" className="eg-nav">
          {M.nav.map(([l, href]) => <a key={href} href={href} {...cur(href, current)}>{l}</a>)}
        </nav>

        <div className="eg-hrow" data-track-loc="header">
          {showMarketLinks(M.key) && <LocationSelect market={M.key} />}
          <a href={`tel:${M.phoneTel}`} className="eg-hide-sm" style={{ ...btn, border: "1px solid rgba(255,255,255,0.12)", color: C.text }}>{M.phoneDisplay}</a>
          <a {...ctaProps(home, M.key)} className="eg-hide-xs" style={{ ...btn, background: C.grad, color: "#0d1117" }}>Get your price</a>
          <div className="eg-mnav">
            <button ref={hamRef} type="button" onClick={toggleMenu}
              aria-label={open ? "Close menu" : "Menu"} aria-expanded={open} aria-controls="eg-mobile-menu">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width={22} height={22} aria-hidden="true">
                {open ? <path d="M6 18 18 6M6 6l12 12" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
            <nav ref={panelRef} id="eg-mobile-menu" className="eg-mpanel" aria-label="Menu" hidden={!open} data-track-loc="mobile_menu">
              {showMarketLinks(M.key) && <MobileLocations market={M.key} onPick={() => setOpen(false)} />}
              <a {...ctaProps(home, M.key)} onClick={e => { setOpen(false); if (home) goToPrice(e); }} className="eg-mcta">Get your price</a>
              {M.menu.map(([l, href]) => <a key={href} href={href} onClick={() => setOpen(false)} {...cur(href, current)}>{l}</a>)}
              <a href={`tel:${M.phoneTel}`}>Call {M.phoneDisplay}</a>
              <a href="mailto:admin@egcomfort.com">Email admin@egcomfort.com</a>
            </nav>
          </div>
        </div>
      </div>

      <style>{`
        .eg-brand{color:#f8fafc;font-weight:700;text-decoration:none;font-size:18px;display:flex;align-items:center;gap:12px;line-height:1.15;white-space:nowrap;flex-shrink:0}
        .eg-brand img{width:48px;height:48px;border-radius:11px;border:1px solid rgba(56,189,248,.2);display:block}
        .eg-brand small{display:block;color:#38bdf8;font-size:10px;letter-spacing:.14em;text-transform:uppercase;font-weight:600}
        .eg-nav{display:flex;gap:20px}
        .eg-nav a{color:#94a3b8;text-decoration:none;font-size:14px;font-weight:500;padding:12px 2px;white-space:nowrap}
        .eg-nav a:hover{color:#f8fafc}
        .eg-nav a[aria-current="page"],.eg-mpanel a[aria-current="page"]{color:#f8fafc;font-weight:600;text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:2px}
        .eg-hrow{display:flex;gap:10px;align-items:center;flex-wrap:nowrap}
        .eg-mnav{position:relative;display:none}
        .eg-mnav > button{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:none;color:#cbd5e1;cursor:pointer;padding:0}
        .eg-mnav > button:hover{color:#f8fafc}
        .eg-mpanel{position:absolute;right:0;top:54px;min-width:240px;background:#0d1117;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:8px 18px 12px;box-shadow:0 18px 40px rgba(0,0,0,.45);max-height:calc(100vh - 80px);max-height:calc(100dvh - 80px);overflow-y:auto;overscroll-behavior:contain;isolation:isolate}
        .eg-mpanel[hidden]{display:none}
        .eg-mpanel a{display:block;color:#cbd5e1;text-decoration:none;font-size:15px;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}
        .eg-mpanel a:last-child{border-bottom:0}
        .eg-mpanel a:hover{color:#f8fafc}
        .eg-mpanel a.eg-mcta{display:flex;justify-content:center;margin:10px 0 6px;padding:12px 16px;border:0;border-radius:12px;background:${C.grad};color:#0d1117;font-weight:700}
        @media(max-width:1023px){.eg-nav{display:none}.eg-mnav{display:block}}
        @media(max-width:767px){.eg-brand img{width:40px;height:40px}}
        @media(max-width:560px){.eg-hide-sm,.eg-hide-xs{display:none!important}}
        .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
        ${LOCATION_CSS}
      `}</style>
    </header>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HERO
// ═════════════════════════════════════════════════════════════════════════════
// Nevada has no jobs of its own yet: its proof is our own McKinney, Texas home,
// labelled as such, and only the MEASURED leakage drop (the McKinney gas and
// furnace results were a winter-heating result; Las Vegas is a cooling market).
// On /las-vegas the McKinney proof is shown in full once, in #results: the hero
// card only carries the measured number and points there.
const NV_PHONE_NOTE = nvPhoneNote();
const PhoneNote = ({ style }) => (NV_PHONE_NOTE ? <p className="eg-pnote" style={{ fontSize: 12.5, color: C.faint, lineHeight: 1.5, margin: 0, ...style }}>{NV_PHONE_NOTE}</p> : null);

// A round lime check, used in the hero case-study card.
const CHECK_BG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23a3e635' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12l5 5 9-10'/%3E%3C/svg%3E\")";

function Hero({ market = "TX" }) {
  const M = MARKETS[marketOf(market)];
  const nv = M.key === "NV";
  const toResults = e => { if (document.getElementById("results")) { e.preventDefault(); scrollTo("results"); } };
  const resultsLink = nv ? { href: "#results", onClick: toResults } : { href: "/results" };
  // Texas: the measured drop plus what the homeowner reports. Nevada: the
  // measured drop only, labelled as our own Texas home.
  const wins = nv ? ["74.6% less duct leakage"] : ["75% less duct leakage", "More comfortable home", "Even heating", "Less dust"];
  return (
    <section id="hero" style={{ position: "relative", overflow: "hidden", background: C.bg }}>
      {/* Radial glows */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 60% 50% at 70% 30%, rgba(14,165,233,0.12) 0%, transparent 60%), radial-gradient(ellipse 40% 40% at 20% 80%, rgba(132,204,22,0.08) 0%, transparent 50%)", pointerEvents: "none" }} />
      {/* Dot grid */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(56,189,248,0.06) 1px, transparent 1px)", backgroundSize: "32px 32px", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: `${HEADER_H + 72}px 24px 64px`, width: "100%", position: "relative", zIndex: 1 }} className="eg-hero-inner">
        <div>
          {/* Pill badge */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(56,189,248,0.08)", border: "1px solid rgba(56,189,248,0.2)", borderRadius: 999, padding: "6px 14px", marginBottom: 28, width: "fit-content" }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: C.lime, boxShadow: `0 0 8px ${C.lime}` }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.sky, lineHeight: 1.35 }}>{nv ? "Aeroseal® duct sealing · Las Vegas Valley, Nevada" : "Aeroseal® duct sealing · McKinney & North Dallas–Fort Worth"}</span>
          </div>

          <h1 style={{ fontSize: "clamp(2.2rem, 4.4vw, 3.5rem)", fontWeight: 800, lineHeight: 1.06, letterSpacing: "-0.03em", maxWidth: 680, marginBottom: 22 }}>
            {nv ? "Hot rooms? Huge summer bills? Dust everywhere?" : "Hot or cold rooms? High bills? Dusty house?"}{" "}<br />
            <GradText>{nv ? "Check the ducts before you replace anything." : "Your leaky ducts are losing the air you pay for."}</GradText>
          </h1>
          {nv && <p className="eg-hero-nv" style={{ fontSize: "1.08rem", color: C.text, lineHeight: 1.6, maxWidth: 560, marginBottom: 22 }}>
            Upstairs too hot by 4 p.m.? AC running nonstop through an NV Energy summer? Leaky attic ducts are a common cause, and we measure yours before and after sealing.
          </p>}

          {/* Phones and tablets: the case study as one line (the card is desktop only). */}
          <a className="eg-hero-proof" {...resultsLink}>
            {nv
              ? <>Marquee case study, our own home in McKinney, Texas: <strong>74.6% less duct leakage, measured.</strong> <span>See how →</span></>
              : <>Marquee case study: <strong>75% less duct leakage.</strong> <span>See the results →</span></>}
          </a>

          {/* Phones get the short version so the buttons fit on the first screen. */}
          <p className="eg-hero-p eg-hero-short">
            Aeroseal seals your ducts from the inside, even leaks behind walls and ceilings. <strong>Leakage is measured live while it seals</strong>, so you see the leaks close.
          </p>
          <p className="eg-hero-p eg-hero-long">
            Aeroseal pressurizes your closed duct system and injects an aerosolized sealant. Escaping air carries the particles to the leaks, where they build up at the edges of the opening until it closes, sealing holes up to about 5/8 inch from the inside, including ones behind walls and ceilings. <strong>Leakage is measured live while it seals</strong>, so you see the leaks close.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: nv && NV_PHONE_NOTE ? 10 : 16 }}>
            <BtnPrimary {...ctaProps(true, M.key)}>Get your price</BtnPrimary>
            <BtnGhost href={`tel:${M.phoneTel}`}>Call {M.phoneDisplay}</BtnGhost>
          </div>
          {nv && <PhoneNote style={{ maxWidth: 520 }} />}
          <p className="eg-hero-price">{HERO_PRICE}</p>

          {/* Trust row */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 28px", marginTop: 36 }} className="eg-trust-row">
            {["Price posted up front", "Written before/after report", "Sealed from the inside", "We never sell HVAC equipment"].map(t => (
              <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: C.muted }}>
                <span style={{ color: C.lime, fontWeight: 700 }}>✓</span>{t}
              </div>
            ))}
          </div>
        </div>

        {/* The marquee case study, beside the headline on desktop. */}
        <aside className="eg-marquee" aria-labelledby="eg-mq-h">
          <p className="eg-mq-h" id="eg-mq-h">Marquee case study</p>
          {nv && <p className="eg-mq-where">Our own home in McKinney, Texas</p>}
          <ul>
            {wins.map(w => <li key={w}><strong>{w}</strong></li>)}
          </ul>
          <a className="eg-mq-see" {...resultsLink}>{nv ? "See the result →" : "See the results →"}</a>
          <p className="eg-mq-note">{nv
            ? "Leakage measured by Aeroseal's certified report. We don't have Las Vegas jobs to show yet."
            : "Leakage measured by Aeroseal's certified report; comfort results reported by the homeowner."}</p>
        </aside>
      </div>

      <style>{`
        .eg-hero-inner{display:grid}
        .eg-hero-p{font-size:1.1rem;color:${C.muted};line-height:1.75;max-width:540px;margin-bottom:32px}
        .eg-hero-p strong{color:${C.text};font-weight:600}
        .eg-hero-price{font-size:15px;font-weight:600;color:${C.text};margin:4px 0 0}
        @media(max-width:899px){
          .eg-hero-long{display:none}
          .eg-hero-inner{padding-top:${HEADER_H + 36}px!important}
          .eg-hero-inner>div:first-child{display:flex;flex-direction:column}
          .eg-hero-nv{order:1;margin:20px 0 0!important}
        }
        @media(min-width:900px){.eg-hero-short{display:none}}
        .eg-hero-proof{display:block;background:rgba(132,204,22,.1);border:1px solid rgba(132,204,22,.45);border-radius:14px;padding:13px 15px;margin-bottom:24px;text-decoration:none;color:${C.text};font-size:14.5px;line-height:1.45;box-shadow:0 0 24px rgba(132,204,22,.12)}
        .eg-hero-proof strong{color:${C.limeLight}}
        .eg-hero-proof span{color:${C.sky};font-weight:600;white-space:nowrap}
        .eg-marquee{position:relative;background:linear-gradient(160deg,rgba(22,28,39,.95),rgba(26,34,53,.95));border:1.5px solid rgba(132,204,22,.55);border-radius:22px;padding:28px 28px 22px;box-shadow:0 0 0 6px rgba(132,204,22,.06),0 0 70px rgba(56,189,248,.18),0 0 40px rgba(132,204,22,.12)}
        .eg-mq-h{font-size:15px;font-weight:800;color:${C.limeLight};margin-bottom:16px}
        .eg-mq-where{font-size:14px;color:${C.muted};margin:-8px 0 14px}
        .eg-marquee ul{list-style:none;display:flex;flex-direction:column;gap:12px;margin-bottom:20px}
        .eg-marquee li{display:flex;gap:12px;align-items:center;font-size:1.3rem;font-weight:800;line-height:1.2;color:${C.text}}
        .eg-marquee li:first-child{font-size:1.75rem}
        .eg-marquee li:first-child strong{background:${C.gradText};-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
        .eg-marquee li::before{content:"";flex-shrink:0;width:22px;height:22px;border-radius:50%;background:rgba(132,204,22,.15) ${CHECK_BG} center/14px no-repeat;border:1px solid rgba(132,204,22,.4)}
        .eg-mq-see{display:inline-flex;font-size:16px;font-weight:700;color:${C.sky};text-decoration:none;padding:4px 0}
        .eg-mq-note{font-size:12px;color:${C.faint};line-height:1.6;margin-top:12px}
        @media(max-width:899px){.eg-marquee,.eg-trust-row{display:none!important}}
        @media(min-width:900px){.eg-hero-proof{display:none!important}.eg-hero-inner{grid-template-columns:1fr 420px;column-gap:64px;align-items:start}.eg-marquee{margin-top:58px}}
      `}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// PROBLEM
// ═════════════════════════════════════════════════════════════════════════════
const PROBLEMS = {
  TX: {
    h2: <>Many comfort and energy problems<br />start in the ducts.</>,
    lead: "In many homes across America, the ducts run through the attic, and many of them leak. A new unit won't seal leaky ducts. Sealing does.",
    cards: [
      { icon: "thermo", title: "Uneven temperatures", body: "One room is fine, another is always too hot or too cold. Leaky attic ducts are a common cause." },
      { icon: "bill", title: "High bills, AC that never stops", body: "Cooled air that leaks into the attic never reaches your rooms, so the system runs longer and you pay for it." },
      { icon: "dust", title: "Dust and air quality", body: "Dust back in two days? Leaky return ducts can pull attic air in and blow it through every room." },
      { icon: "unit", title: "Told you need a new unit", body: "A new system still pushes air through the same ducts. If they leak, sealing costs a fraction of a replacement." },
    ],
  },
  NV: {
    h2: <>In Las Vegas, the ducts often sit<br />in the hottest part of the house.</>,
    lead: "In many Las Vegas Valley homes the ducts run through a vented attic, one of the hottest places in the house on a summer afternoon. Cooled air that leaks out there never reaches your rooms. A new unit won't seal the leaks. Sealing does.",
    cards: [
      { icon: "bill", title: "AC running all afternoon", body: "When cooled air leaks into a hot attic, the system runs longer to keep up, and you pay for it." },
      { icon: "thermo", title: "Rooms far from the unit", body: "The room at the end of the longest duct run is often the hottest. Leaks along the way are a common cause." },
      { icon: "dust", title: "Desert dust inside", body: "Leaky return ducts can pull dusty attic air in. Sealing them can mean less of it gets in, but it isn't a filter." },
      { icon: "unit", title: "Told you need a new unit", body: "A new system still pushes air through the same ducts. If they leak, sealing costs a fraction of a replacement." },
    ],
  },
};

// Section shell shared by the homepage sections: id, background, 1200px wrap.
const Section = ({ id, bg = C.bg, wrap = 1200, children, ...rest }) => (
  <section id={id} style={{ background: bg, padding: "72px 0" }} {...rest}>
    <div style={{ maxWidth: wrap, margin: "0 auto", padding: "0 24px" }}>{children}</div>
  </section>
);
// One H2 size for every homepage section: 28px on phones, 40px on desktop.
// The first-step heading may go to 44px.
const H2_SIZE = "clamp(1.75rem, 1rem + 2.5vw, 2.5rem)";
const H2_FIRST = "clamp(1.75rem, 1rem + 2.8vw, 2.75rem)";
const H2 = ({ children, size = H2_SIZE, style = {}, id }) => (
  <h2 id={id} style={{ fontSize: size, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14, ...style }}>{children}</h2>
);
const Lead = ({ children, style = {} }) => (
  <p style={{ color: C.muted, fontSize: "1.03rem", lineHeight: 1.7, maxWidth: 640, marginBottom: 28, ...style }}>{children}</p>
);

// Icon cards: the Problem and Trust sections use the same card, icon and type.
function IconGrid({ items }) {
  return (
    <div className="eg-icon-grid">
      {items.map(p => (
        <article key={p.title} className="eg-icon-card">
          <Icon name={p.icon} />
          <h3>{p.title}</h3>
          <p>{p.body}</p>
        </article>
      ))}
    </div>
  );
}

function Problem({ market = "TX" }) {
  const P = PROBLEMS[marketOf(market)];
  return (
    <Section id="problem" bg={C.surfaceAlt}>
      <H2>{P.h2}</H2>
      <Lead>{P.lead}</Lead>
      <IconGrid items={P.cards} />
    </Section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FIRST STEP: do nothing, do something (seal first) or do everything
// ═════════════════════════════════════════════════════════════════════════════
function FirstStep({ market = "TX" }) {
  const paths = [
    { tag: "Costs nothing today", h: "Do nothing.", body: "The hot room stays hot, the dust keeps coming back, and you keep paying to cool and heat air that leaks into the attic." },
    { tag: `From ${usd(PRICE_FIRST)} · The best first step`, h: <>Do something: <GradText>seal first.</GradText></>, pick: true,
      body: "If leaky ducts are the cause, fix the root of the problem for a fraction of the cost of new equipment, with nothing torn out. Leakage is measured before and after, so you see the difference in writing." },
    { tag: "Costs tens of thousands", h: "Do everything.", body: "New AC, new windows, solar. Tens of thousands of dollars, and the new equipment still pushes air through the same leaky ducts." },
  ];
  return (
    <Section id="first-step">
      <div style={{ maxWidth: 760 }}>
        <H2 size={H2_FIRST}>For many homes, Aeroseal is the best first step <GradText>to total home comfort.</GradText></H2>
        <Lead style={{ maxWidth: 760 }}>An efficient system starts with sealed ducts. Your furnace, AC, insulation and windows all depend on the ducts to deliver the air you pay for. Sealing fixes the root of the problem first, and it doesn't rule anything out: if you want a new furnace, AC or windows later, sealed ducts help them deliver the air you pay for.</Lead>
      </div>
      <p style={{ fontWeight: 700, fontSize: "1.15rem", color: C.text, margin: "8px 0 16px" }}>When your home has these problems, you have three options.</p>
      <div className="eg-paths">
        {paths.map(p => (
          <article key={p.tag} className={p.pick ? "eg-path eg-path-pick" : "eg-path"}>
            <div className="eg-path-tag">{p.tag}</div>
            <h3>{p.h}</h3>
            <p>{p.body}</p>
            {p.pick && <><div style={{ height: 18 }} /><BtnPrimary {...ctaProps(true, market)} style={{ marginTop: "auto", alignSelf: "flex-start" }}>Get your price</BtnPrimary></>}
          </article>
        ))}
      </div>
      {marketOf(market) === "NV" && (
        <p className="eg-first-call" style={{ color: C.muted, fontSize: 14.5, lineHeight: 1.6, margin: "18px 0 0" }}>
          Not sure yet? Call <a href={`tel:${MARKETS.NV.phoneTel}`} style={{ color: C.text, fontWeight: 600 }}>{MARKETS.NV.phoneDisplay}</a> and we'll tell you if photos make sense.
        </p>
      )}
    </Section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// COMPARE: a checkmark chart of the same problems, sealing vs a new AC vs solar.
// Cost ranges are sourced; the full table and sources are on /pricing#compare
// (public/pricing.html). Keep both in step.
// ═════════════════════════════════════════════════════════════════════════════
const COMPARE_COLS = ["Aeroseal duct sealing", "New AC system", "Solar panels"];
// Each cell: [mark, visible text, accessible label, footnote]. mark: yes | part | no.
const COMPARE_ROWS = [
  ["Uneven temperatures / hot & cold rooms", [
    ["yes", "When leaky ducts are the cause", "Yes: helps when leaky ducts are the cause", 1],
    ["part", "Partly: can't fix duct leaks", "Partly: can't fix duct leaks"],
    ["no", "No", "No: doesn't address it"],
  ]],
  ["High energy bills", [
    ["part", "Can help", "Partly: can help, varies by home", 2],
    ["part", "Partly: more efficient equipment", "Partly: more efficient equipment"],
    ["part", "Partly: offsets cost", "Partly: offsets electric cost, doesn't reduce waste"],
  ]],
  ["Dust & air quality", [
    ["yes", "Less dust pulled in through return leaks", "Yes: reduces dust pulled in through return leaks", 3],
    ["part", "Partly: better filtration, doesn't stop return leaks", "Partly: better filtration, doesn't stop return leaks"],
    ["no", "No", "No: doesn't address it"],
  ]],
  ["No equipment replacement or construction", [
    ["yes", "Sealed from the inside", "Yes: sealed from the inside, nothing replaced"],
    ["no", "Replaces the equipment", "No: replaces the equipment"],
    ["no", "Roof installation", "No: roof installation"],
  ]],
];
const COMPARE_COST = [
  [`${usd(priceFor(1))}–${usd(priceFor(3))}`, "1–3 systems, tests and report included"],
  ["$4,000–$16,000", "per system (many homes have two)"],
  ["$20,000–$30,000", "typical cash price"],
];
const MARK_SYM = { yes: "✓", part: "~", no: "✗" };

function CompareChart() {
  return (
    <Section id="compare">
      <H2 style={{ maxWidth: 820 }}>Seal first. <GradText>Then upgrade anything else.</GradText></H2>
      <Lead>A new AC or solar panels can be worth it, but neither one stops the air leaking out of your ducts. Here's how each one does on the problems above, and why sealing comes first.</Lead>

      <div className="eg-chart-card">
        <table className="eg-chart">
          <caption>✓ solves or helps · ~ partly · ✗ doesn't address</caption>
          <thead>
            <tr>
              <td />
              {COMPARE_COLS.map((c, i) => <th key={c} scope="col" className={i === 0 ? "eg-ours" : undefined}>{i === 0 && <small>Start here</small>}{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {COMPARE_ROWS.map(([row, cells]) => (
              <tr key={row}>
                <th scope="row">{row}</th>
                {cells.map(([mark, txt, label, note], i) => (
                  <td key={i} className={i === 0 ? "eg-ours" : undefined} data-col={COMPARE_COLS[i]}>
                    <span className={`eg-mark eg-${mark}`} role="img" aria-label={label}>
                      <span className="eg-sym" aria-hidden="true">{MARK_SYM[mark]}</span>
                      <span className="eg-txt" aria-hidden="true">{txt}{note && <sup>{note}</sup>}</span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Typical cost</th>
              {COMPARE_COST.map(([cost, sub], i) => (
                <td key={i} className={i === 0 ? "eg-ours" : undefined} data-col={COMPARE_COLS[i]}>
                  <span className="eg-cost">{cost}<small>{sub}</small></span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="eg-chart-foot">
        <p className="eg-promise"><b aria-hidden="true">✓</b>We guarantee your price before we ever visit.</p>
        <BtnPrimary {...ctaProps(true)}>Get your price</BtnPrimary>
      </div>
      <div className="eg-notes">
        <p><sup>1</sup> Only when leaky ducts are the cause; we'll tell you on the call if your photos point elsewhere. <sup>2</sup> Varies by home; we don't promise savings. <sup>3</sup> Reduces dust pulled in through return leaks; it isn't a filter.</p>
        <FinePrint className="eg-fine-wide" />
        <details className="eg-fine-sm">
          <summary>Sources and fine print</summary>
          <FinePrint />
        </details>
      </div>
    </Section>
  );
}

// Price fine print and the cost sources under the chart: always shown on
// desktop, folded into "Sources and fine print" on phones.
function FinePrint({ className }) {
  return (
    <div className={className}>
      <p>The price we confirm on your call is the price you pay. It only changes if your photos show a repair or cleaning is needed first (quoted separately, before any work), or your home has 5 or more systems.</p>
      <p>Typical 2026 installed costs from public price guides; your quotes will vary. New AC: Modernize, Texas (average $5,900; most $3,900–$9,100) and North Texas Home Guide, DFW ($7,000–$16,000). Solar: EnergySage and SolarReviews, Texas averages before any incentives. <a href="/pricing#compare" style={{ color: C.sky }}>Full comparison and sources →</a></p>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// HOW AEROSEAL WORKS (click-to-load video keeps the page fast)
// ═════════════════════════════════════════════════════════════════════════════
const AEROSEAL_VIDEO_ID = "u_duaY-CP28"; // "Aeroseal Duct Sealing Animation", official Aeroseal channel
// Berkeley Lab's own page on the aerosol duct-sealing technology it developed.
const LBNL_SOURCE = "https://ipo.lbl.gov/berkeley-lab-duct-sealing-innovation-saves-energy-in-buildings-around-the-world/";
const PROCESS_VIDEO_ID = "1IV73sz3Ht0"; // "Aeroseal Duct Sealing Process", official Aeroseal channel

// Click-to-load YouTube player: nothing from YouTube loads until the visitor taps play.
function VideoFacade({ id, title, label, video, location }) {
  const [play, setPlay] = useState(false);
  const frameRef = useRef(null);
  // Keyboard and screen-reader users land on the player, not on <body>.
  useEffect(() => { if (play) frameRef.current?.focus(); }, [play]);
  return (
    <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 20, overflow: "hidden", border: `1px solid ${C.borderGlow}`, background: C.surface }}>
      {play ? (
        <iframe ref={frameRef} src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&cc_load_policy=1`} title={title}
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
function WatchBand({ market = "TX" }) {
  // The "what's included" checklist lives once, next to the form (#cta).
  return (
    <section id="watch" style={{ background: C.surface, padding: "72px 0", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }} className="eg-watch">
        <div>
          <VideoFacade id={PROCESS_VIDEO_ID} title="Aeroseal duct sealing process" label="Watch the sealing process" video="process" location="watch" />
          <div style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>Video: Aeroseal, LLC, not one of our jobs or a customer's home. <a href={`https://www.youtube.com/watch?v=${PROCESS_VIDEO_ID}`} style={{ color: C.muted }}>Watch on YouTube</a>.</div>
        </div>
        <div>
          <H2>A cutting-edge fix <GradText>for an age-old problem.</GradText></H2>
          <Lead style={{ marginBottom: 8 }}>Aeroseal technology, developed at Lawrence Berkeley National Laboratory, seals your ducts from the inside, so nothing gets torn out.</Lead>
          <p style={{ fontSize: 13, color: C.faint, lineHeight: 1.6, marginBottom: 20 }}>Source: <a href={LBNL_SOURCE} style={{ color: C.muted }}>Berkeley Lab, duct sealing innovation</a>.</p>
          <div className="eg-guarantee">
            <Icon name="shield" style={{ flexShrink: 0 }} />
            <p><strong>Our guarantee: you'll see the results for yourself.</strong>We measure leakage before and after, and you get the numbers in writing.</p>
          </div>
          <BtnPrimary {...ctaProps(true, market)}>Get your price</BtnPrimary>
        </div>
      </div>
      <style>{`.eg-watch{display:grid;gap:32px}@media(min-width:900px){.eg-watch{grid-template-columns:1.1fr 1fr;gap:48px;align-items:center}}`}</style>
    </section>
  );
}

function HowItWorks({ market = "TX" }) {
  const nv = marketOf(market) === "NV";
  const steps = [
    ["Get your price", <>Your ZIP and how many AC systems, and your price shows right away. <a href={nv ? "/las-vegas/pricing" : "/pricing"} style={{ color: C.sky }}>See pricing</a>.</>],
    ["Send 4 photos", "Indoor unit, return grille, outdoor unit label and attic ducts (only if safe to reach), from your phone. We review them within one business day."],
    ["A quick 15-minute call", "We go over your photos, confirm your price and answer your questions by phone or video."],
    ["Sealing day", "Aeroseal-certified technicians measure your duct leakage, seal the leaks from the inside, then re-test. You get a written before/after report."],
  ];
  return (
    <section id="how" style={{ background: C.surfaceAlt, padding: "72px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }} className="eg-how">
        <div>
          <h2 style={{ fontSize: H2_SIZE, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 12 }}>
            You know the price <GradText>before anyone visits.</GradText>
          </h2>
          <p style={{ color: C.muted, fontSize: "1.02rem", lineHeight: 1.65, maxWidth: 520, marginBottom: 24 }}>
            The sealant mist sticks only where air escapes, so hidden leaks get sealed without tearing anything out.
          </p>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            {steps.map(([t, b], i) => (
              <li key={i} style={{ display: "flex", gap: 14 }}>
                <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, paddingTop: 3 }}>0{i + 1}</div>
                <div>
                  <div style={{ fontWeight: 700, color: C.text, marginBottom: 3 }}>{t}</div>
                  <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, margin: 0 }}>{b}</p>
                </div>
              </li>
            ))}
          </ol>
          <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.6, margin: "18px 0 0" }}>
            Duct cleaning and attic insulation are quoted after photos if your home needs them.
          </p>
          {nv
            ? <a href="/las-vegas/faq" style={{ display: "inline-block", color: C.sky, fontSize: 15, fontWeight: 600, textDecoration: "none", padding: "10px 0 0" }}>Questions about the process →</a>
            : <a href="/aeroseal-duct-sealing-dallas" style={{ display: "inline-block", color: C.sky, fontSize: 15, fontWeight: 600, textDecoration: "none", padding: "10px 0 0" }}>Full process →</a>}
        </div>
        <div>
          <VideoFacade id={AEROSEAL_VIDEO_ID} title="How Aeroseal sealant finds and seals leaks (animation)" label="How the sealant finds leaks" video="mechanism" location="how" />
          <div style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>Video: Aeroseal, LLC. <a href={`https://www.youtube.com/watch?v=${AEROSEAL_VIDEO_ID}`} style={{ color: C.muted }}>Watch on YouTube</a>.</div>
        </div>
      </div>
      <style>{`.eg-how{display:grid;gap:36px}@media(min-width:900px){.eg-how{grid-template-columns:1fr 1fr;gap:48px;align-items:center}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// MEASURED RESULTS (from Aeroseal Certified Leakage Reports; no customer details)
// ═════════════════════════════════════════════════════════════════════════════
// The full report (run table, sealing graph, a year of bills and the complete
// disclosure) lives on /results (public/results.html).
// Nevada: measured leakage only, labelled as our own Texas home. No gas-bill
// result (a winter-heating result) and no testimonial (it is about the furnace).
// Required testimonial disclosure: the quote and results are from our own home.
const CASE_STUDY_HOME = "Case study home: our own home in McKinney, Texas, sealed Oct 31, 2025.";
function Results({ market = "TX" }) {
  const nv = marketOf(market) === "NV";
  const tiles = [
    ["74.6%", "less duct leakage (measured)"],
    ["296 → 75", "CFM at 25 Pa, whole home, from Aeroseal's certified report"],
  ];
  return (
    <section id="results" style={{ background: C.bg, padding: "72px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <h2 style={{ fontSize: H2_SIZE, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 12 }}>
          Marquee case study: <GradText>{nv ? "74.6% less duct leakage, measured." : "75% less duct leakage, measured."}</GradText>
        </h2>
        <p style={{ color: C.muted, fontSize: "1.02rem", lineHeight: 1.65, maxWidth: 640, marginBottom: 24 }}>
          {nv
            ? "Our own home in McKinney, Texas: 3,700 sq ft, two HVAC systems, sealed in one day. We don't have Las Vegas jobs to show yet, so this is the proof we have: Aeroseal's certified leakage report, before and after."
            : "A 3,700 sq ft McKinney home with two HVAC systems, sealed in one day."}
        </p>
        <div className="eg-results-grid">
          <div>
            <div style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 16, padding: "18px 20px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.muted, marginBottom: 8 }}><span>Duct leakage, measured</span><span style={{ color: C.limeLight, fontWeight: 700 }}>74.6% less</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "48px 1fr", gap: "6px 10px", alignItems: "center", fontSize: 12, color: C.faint }}>
                <span>Before</span><div style={{ height: 14, width: "100%", background: "#64748b", borderRadius: "0 4px 4px 0" }} />
                <span>After</span><div style={{ height: 14, width: "25.5%", background: C.lime, borderRadius: "0 4px 4px 0" }} />
              </div>
            </div>
            <div className="eg-homecase" style={{ display: "grid", gap: 12 }}>
              {tiles.map(([big, small]) => (
                <div key={big} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: "14px 16px" }}>
                  <div style={{ fontSize: "1.3rem", fontWeight: 800, background: C.gradText, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", lineHeight: 1.15 }}>{big}</div>
                  <div style={{ color: C.muted, fontSize: 13, marginTop: 4, lineHeight: 1.45 }}>{small}</div>
                </div>
              ))}
            </div>
          </div>
          {nv ? (
          <div>
            <p style={{ color: C.text, fontSize: 15, lineHeight: 1.6, margin: "0 0 14px" }}>
              Whole-home duct leakage went from 296.2 to 75.4 CFM at 25 Pa, measured by Aeroseal's equipment before and after sealing.
            </p>
            <p style={{ color: C.text, fontSize: 15, lineHeight: 1.6, margin: "0 0 18px" }}>
              Your Las Vegas home gets the same test: leakage measured before sealing and again after, with a written report. That measured number is what we stand behind, not a promised bill.
            </p>
            <a href="/results" style={{ color: C.sky, fontSize: 15, fontWeight: 600, textDecoration: "none", display: "inline-block", padding: "6px 0" }}>See the full McKinney report →</a>
            <p style={{ fontSize: 12, color: C.faint, lineHeight: 1.6, margin: "10px 0 0" }}>{CASE_STUDY_HOME} Leakage is measured. Its bill results were mostly about gas heating in a Texas winter and say little about a Las Vegas cooling bill, so we don't quote them here. Your results will vary; we don't promise a savings amount.</p>
          </div>
          ) : (
          <div>
            <p style={{ color: C.text, fontSize: 15, lineHeight: 1.6, margin: "0 0 18px" }}>
              <strong>Observed:</strong> in the year after sealing we used about 10% less gas per day, roughly $580 a year at today's rate. That's a household result, not weather-adjusted, and not all of it is from sealing.
            </p>
            <blockquote style={{ margin: "0 0 18px", padding: "4px 0 4px 18px", borderLeft: `3px solid ${C.lime}` }}>
              <p style={{ color: C.text, fontSize: "1.05rem", lineHeight: 1.6, margin: "0 0 6px" }}>"Our furnace used to run constantly. Now it heats the house and shuts off. No more cold spots, less dust, and the house is much more comfortable in every season."</p>
              <footer style={{ color: C.muted, fontSize: 13 }}>— Stonebridge Ranch homeowner, McKinney</footer>
            </blockquote>
            <a href="/results" style={{ color: C.sky, fontSize: 15, fontWeight: 600, textDecoration: "none", display: "inline-block", padding: "6px 0" }}>See the full results →</a>
            <p style={{ fontSize: 12, color: C.faint, lineHeight: 1.6, margin: "10px 0 0" }}>{CASE_STUDY_HOME} One home. Leakage is measured; bills are observed and have several causes. Your results will vary; we don't promise a savings amount.</p>
          </div>
          )}
        </div>
      </div>
      <style>{`.eg-results-grid{display:grid;gap:28px;align-items:start}.eg-results-grid>*{min-width:0}@media(min-width:900px){.eg-results-grid{grid-template-columns:1fr 1fr;gap:48px}}.eg-homecase{grid-template-columns:1fr 1fr}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// TRUST
// ═════════════════════════════════════════════════════════════════════════════
function Trust({ market = "TX" }) {
  const nv = marketOf(market) === "NV";
  const pillars = nv ? [
    { icon: "shield", title: "Nothing else to sell", body: "We don't sell HVAC equipment. If something needs repair before sealing, your own HVAC contractor handles it." },
    { icon: "chart", title: "Measured, not promised", body: "Your leakage is measured before and after, with a written report. We don't promise a bill savings number." },
    { icon: "options", title: "10-year seal warranty", body: `${WARRANTY_BULLET}. We'll send you the warranty terms before you book.` },
    { icon: "handshake", title: "Straight answers", body: "If your photos show sealing isn't likely to help, we'll tell you on the call. No countdown timer, no pressure." },
  ] : [
    { icon: "shield", title: "Nothing else to sell", body: "We don't sell HVAC equipment. If something needs repair, a licensed HVAC contractor (yours, or one we refer) handles it." },
    { icon: "chart", title: "Measured, not promised", body: "Your leakage is measured before and after, with a written report. We don't promise a bill savings number." },
    { icon: "options", title: "Straight answers", body: "If your photos show sealing isn't likely to help, we'll tell you on the call." },
    { icon: "handshake", title: "No pressure", body: "No countdown timer. If you're not ready, the numbers will still be here when you are." },
  ];
  return (
    <section id="trust" style={{ background: C.surfaceAlt, padding: "72px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <h2 style={{ fontSize: H2_SIZE, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: nv ? 14 : 28, maxWidth: 900 }}>
          We don't sell HVAC equipment. <GradText>We sell a result we can measure.</GradText>
        </h2>
        {nv && <p style={{ color: C.muted, fontSize: "1.02rem", lineHeight: 1.7, maxWidth: 720, marginBottom: 28 }}>
          New to the Las Vegas Valley, same setup as Texas: same price, Aeroseal-certified technicians from our partner Aeroseal dealer, and the same before-and-after test and written report. All the work happens inside your ducts, so nothing on the outside of your home changes.
        </p>}
        <IconGrid items={pillars} />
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

// The quiz page's one H1; an H2 anywhere else.
function ScoreHeading({ page, children }) {
  const style = { fontSize: "clamp(1.9rem, 3.5vw, 2.6rem)", fontWeight: page ? 800 : 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 16 };
  return page ? <h1 style={style}>{children}</h1> : <h2 style={style}>{children}</h2>;
}

// Homepage card that sends people to the full quiz on /home-efficiency-score.
function ScoreTeaser() {
  return (
    <section id="score" style={{ background: C.bg, padding: "56px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <div className="eg-quiz">
          <div className="eg-gauge" aria-hidden="true">
            <svg viewBox="0 0 48 48" width={56} height={56} fill="none" strokeLinecap="round">
              <path d="M8 34a16 16 0 1 1 32 0" stroke="#1e293b" strokeWidth="5" />
              <path d="M8 34a16 16 0 0 1 27.3-11.3" stroke="url(#eg-gauge-grad)" strokeWidth="5" />
              <path d="M24 34l8-10" stroke="#f8fafc" strokeWidth="2.5" />
              <circle cx="24" cy="34" r="3" fill="#f8fafc" />
              <defs><linearGradient id="eg-gauge-grad" x1="0" x2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#a3e635" /></linearGradient></defs>
            </svg>
          </div>
          <div>
            <h2>Not sure yet? <GradText>Get your Home Efficiency Score.</GradText></h2>
            <p>{QUIZ.length} quick questions, about a minute, no email needed.</p>
          </div>
          <BtnPrimary href="/home-efficiency-score" style={{ fontSize: 16, padding: "16px 30px" }}>Take the quiz →</BtnPrimary>
        </div>
      </div>
    </section>
  );
}

function ScoreTool({ page = false }) {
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
      if (r.top < HEADER_H || r.top > window.innerHeight * 0.5) {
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
    <section id="score" style={{ background: C.surfaceAlt, padding: page ? "136px 0 72px" : "96px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 48, alignItems: "start" }} className="eg-score-grid">

          {/* Left: copy */}
          <div style={{ maxWidth: 480 }}>
            {page && <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: C.faint, marginBottom: 14 }}><a href="/" style={{ color: C.muted }}>Home</a> › Home Efficiency Score</nav>}
            <Label>Home Efficiency Score</Label>
            <ScoreHeading page={page}>See what your home<br /><GradText>actually needs.</GradText></ScoreHeading>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 28 }}>
              A simple profile of your home across five areas, plus a rough estimate of what leaky ducts could be costing you, based on the bills you enter. No email required to see your score.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                `${QUIZ_LENGTH_COPY[0].toUpperCase()}${QUIZ_LENGTH_COPY.slice(1)}`,
                "A score across five areas and what to check first",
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
            <div ref={cardRef} className="eg-score-card" style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 24, padding: 32, boxShadow: "0 0 48px rgba(56,189,248,0.08)", maxWidth: 480, scrollMarginTop: HEADER_H + 8 }}>

              {/* INTRO */}
              {isIntro && (
                <div>
                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: C.sky, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Home Efficiency Score</div>
                    <h3 ref={focusRef} tabIndex={-1} style={{ ...headStyle, fontWeight: 700, color: C.text, fontSize: 16 }}>{QUIZ_LENGTH_COPY}</h3>
                  </div>
                  {/* Sample only: a real run of the quiz (SAMPLE_ANSWER_INDEXES in lib/quiz.js), no dollar figure */}
                  <div style={{ background: C.surfaceAlt, borderRadius: 16, padding: 20, marginBottom: 20, border: "1px dashed rgba(148,163,184,0.35)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                      <div>
                        <div style={{ fontFamily: "monospace", fontSize: 12, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em" }}>Sample only</div>
                        <div style={{ fontSize: "2.8rem", fontWeight: 800, color: C.text, lineHeight: 1 }}>{sample.overall}</div>
                      </div>
                      <ScoreRing value={sample.overall} stroke={C.sky} />
                    </div>
                    {DIMENSIONS.map(k => (
                      <ScoreBar key={k} label={DIM_LABELS[k]} value={sample.dims[k]} color={DIM_COLORS[k]} />
                    ))}
                    <div style={{ marginTop: 10, fontSize: 12, color: C.faint, lineHeight: 1.5 }}>An example of what the result looks like. Yours depends on your answers.</div>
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
                          {rangeLabel([est.annualLow, est.annualHigh], "")}<span style={{ fontSize: "1rem", fontWeight: 600, color: C.muted }}> / yr</span>
                        </div>
                        <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>about {est.monthlyLow === est.monthlyHigh ? usd(est.monthlyHigh) : `${usd(est.monthlyLow)}–${usd(est.monthlyHigh)}`} per month</div>
                        {est.elec && est.gas && (
                          <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                            {[["Electric", est.elec, C.sky], ["Gas", est.gas, C.limeLight]].map(([l, [lo, hi], c]) => (
                              <div key={l} style={{ textAlign: "center" }}>
                                <div style={{ fontSize: 12, color: C.faint, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>{l}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: c }}>{rangeLabel([lo, hi])}</div>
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

                  <BtnPrimary {...ctaProps(!page)} style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}>Get your price</BtnPrimary>
                  <button onClick={reset} style={{ width: "100%", background: "none", border: "none", cursor: "pointer", color: C.faint, fontSize: 13, fontFamily: "inherit", padding: "8px 0" }}>Retake quiz</button>
                </div>
              )}

            </div>
            <p style={{ maxWidth: 480, margin: "16px 0 0", fontSize: 14.5, color: C.muted, lineHeight: 1.6 }}>
              Want a dollar range from your actual bills? <a href="/savings-estimate" style={{ color: C.sky, fontWeight: 600 }}>Use the Savings Estimate →</a>
            </p>
          </div>
        </div>
      </div>
      <style>{`@media(min-width:900px){.eg-score-grid{grid-template-columns:1fr 1fr!important}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FAQ
// ═════════════════════════════════════════════════════════════════════════════
// All questions; /faq (public/faq.html) shows every one, the homepage the
// FAQ_HOME subset. Keep the warranty wording identical on /faq, /pricing, the
// Aeroseal page and llms.txt (public/), and WARRANTY_BULLET below.
const FAQS = [
    { q: "What is the first step?", a: `Get your price: tell us your ZIP and how many AC systems you have. Then send 4 photos (the indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label and the attic ducts (only if you can safely reach them)) and we'll go over them on a quick 15-minute call. Nobody comes to your home until you know the price. Not sure yet? Take the Home Efficiency Score (${QUIZ_LENGTH_COPY}).` },
    { q: "Is there a warranty?", a: "Yes. Aeroseal's 10-year limited warranty on the seal in residential duct systems is passed on to you. It covers the seal itself. It doesn't cover later damage to the ducts or ductwork that's changed or replaced after sealing. Ask us for a copy of the warranty terms before you book; you also get them with your report." },
    { q: "Will sealing fix my hot upstairs room?", a: "Sometimes, and we'll tell you which before you pay anything. If that room's ducts leak or come apart in the attic, sealing gets more of the cooled air to the room, and the before and after test shows the change. If the cause is attic insulation, sun on west-facing windows or a duct too small for the room, sealing alone won't fix it, and we'll say so on the call. Tell us which room it is when you send your photos." },
    { q: "Who does the sealing?", a: "Aeroseal-certified technicians, either from one of Aeroseal's own service branches or from an authorized Aeroseal dealer we partner with in your area. EG Comfort sells and manages your project from your first photo to your final report, and you work with us, and pay us, start to finish. We'll tell you who's coming before sealing day." },
    { q: "Is this just another HVAC sales pitch?", a: "No. We focus on ducts. We don't sell, install or service HVAC equipment, so we have no reason to push a new system. We get your ducts sealed with Aeroseal, and we add cleaning or attic insulation only when your home needs it." },
    { q: "How does Aeroseal duct sealing work?", a: "Aeroseal-certified technicians cover your vents, protect the furnace, coil and blower, then pressurize the duct system and inject a sealant mist. It sticks only where air escapes, building up until the leaks close, including leaks no one can see or reach. They re-test, and you get a written before-and-after report." },
    { q: "What does it cost?", a: `Aeroseal duct sealing is ${PRICE_LINE} system in the same home. So 1 system is $3,250, 2 are $3,750 and 3 are $4,250. Your price is confirmed on a quick call after we see your photos. It only changes if your photos show your ducts need a repair or cleaning first (quoted separately, before any work), or your home has 5 or more systems. The price we confirm on the call is the price you pay.` },
    { q: "Is the sealant safe, and how long does it take?", a: "The sealant is water-based and cures in place inside the ducts. Most homes are done in one day." },
    { q: "What if my ducts are crushed or disconnected?", a: "Aeroseal seals holes and gaps up to about 5/8 inch; it can't reconnect a duct. If your photos show damage, a licensed HVAC contractor (yours, or one we refer) repairs it before sealing." },
    { q: "Do I need a new HVAC unit?", a: "Not necessarily, and either way it's not something we sell. In many DFW homes leaky attic ducts are a big part of the problem. Your photos, and the leakage test on sealing day, show whether yours are." },
    { q: "Who is this for?", a: "Homeowners dealing with hot and cold rooms, high bills, excessive dust, a system that runs constantly, or a house that just never feels right, no matter when the equipment was last replaced." },
    { q: "Do you work on commercial buildings?", a: "Not today; we're residential only. HVAC contractors, see our partner program.", link: ["partner program", "/hvac-partners"] },
    // OWNER-APPROVAL: FAQs on payment timing, lead time, sealing-day logistics, ducts that test tight and
    // "why not call Aeroseal directly" need owner/Aeroseal/legal answers before they can be added (audit §5 P1 #9).
];
// "What does it cost?" stays on /faq: the homepage shows the price in the hero,
// the quick price check and the form only.
const FAQ_HOME = ["What is the first step?", "Will sealing fix my hot upstairs room?", "Is there a warranty?", "Who does the sealing?", "Is the sealant safe, and how long does it take?"];

function FAQ({ market = "TX" }) {
  const nv = marketOf(market) === "NV";
  const [open, setOpen] = useState(null);
  const faqs = nv ? FAQ_NV_HOME.map(q => FAQS_NV.find(f => f.q === q)) : FAQ_HOME.map(q => FAQS.find(f => f.q === q));

  return (
    <section id="faq" style={{ background: C.surfaceAlt, padding: "72px 0" }}>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 24px" }}>
        <h2 style={{ fontSize: H2_SIZE, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 28 }}>
          Common questions.
        </h2>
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
        <a href={nv ? "/las-vegas/faq" : "/faq"} style={{ display: "inline-block", color: C.sky, fontSize: 15, fontWeight: 600, textDecoration: "none", padding: "16px 0 0" }}>All questions →</a>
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

function PhotoUpload({ token, mailtoHref, onSent }) {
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
          // A stalled upload fails after 60s so the error and email fallback show.
          abortSignal: timeoutSignal(uploadTimeoutMs()),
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
      onSent?.();
    }
  };

  if (phase === "done") {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" style={{ background: "rgba(132,204,22,0.08)", border: "1px solid rgba(132,204,22,0.3)", borderRadius: 14, padding: "18px 18px", outline: "none", margin: "0 0 4px" }}>
        <div style={{ fontWeight: 700, color: C.text, fontSize: 16, marginBottom: 4 }}>
          <span aria-hidden="true" style={{ color: C.lime, marginRight: 8 }}>✓</span>Got them.
        </div>
        <div style={{ color: C.muted, fontSize: 14.5, lineHeight: 1.6 }}>Next: we review your photos and reach out within one business day to set up your 15-minute call.</div>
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
// Non-blocking note under a ZIP field when the ZIP looks like it's outside
// this page's market (src/lib/market.js). Never stops the form. The live
// region is always in the page (empty until there's something to say) so
// screen readers announce the text when it appears; the ZIP input points at
// it with aria-describedby.
function ZipNote({ market, zip, id, off = false }) {
  const n = off ? null : zipNote(market, zip);
  return (
    <div id={id} role="status" aria-live="polite" style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, marginTop: n ? 6 : 0 }}>
      {n && <>{n.text}{n.linkText && <><a href={n.href} style={{ color: C.sky }}>{n.linkText}</a>.</>}</>}
    </div>
  );
}

// ref: { prefill({ acSystems, zip }) } for the quick price check.
// restored: a saved lead (src/lib/session.js) to reopen on the photo step.
// onStage: "photos" after a lead succeeds, "done" once photos are sent.
// market: "TX" or "NV", sent with the lead (api/lead.js tags and routes it).
function LeadForm({ ref, restored, onStage, market = "TX" }) {
  const M = MARKETS[marketOf(market)];
  // ?systems=1..5 (service pages' price tables) and ?zip= (the quick price
  // check) prefill the form.
  const [data, setData] = useState(() => {
    const base = { acSystems: "", zip: "", name: "", phone: "", email: "", issue: "", message: "", smsService: false, smsMarketing: false, eg_hp: "" };
    if (restored) return { ...base, acSystems: restored.acSystems, zip: restored.zip, name: restored.firstName };
    return typeof window !== "undefined" ? { ...base, ...prefillFromSearch(window.location.search) } : base;
  });
  const loadedAt = useRef(0);
  useEffect(() => { loadedAt.current = Date.now(); }, []);
  const [status, setStatus] = useState(restored ? "success" : "idle");
  const [errors, setErrors] = useState({});
  const [photoToken, setPhotoToken] = useState(restored ? restored.token : "");
  // Came from the quick price check: price and ZIP are in, ask for contact details.
  const [handoff, setHandoff] = useState(() => !restored && typeof window !== "undefined" && Boolean(prefillFromSearch(window.location.search).zip));
  const alertRef = useRef(null);
  const successRef = useRef(null);
  const focusSuccess = useRef(false);

  useImperativeHandle(ref, () => ({
    prefill({ acSystems, zip }) {
      setData(d => ({ ...d, acSystems: AC_SYSTEM_CHOICES.includes(acSystems) ? acSystems : d.acSystems, zip: zip || d.zip }));
      setErrors(errs => { const next = { ...errs }; delete next.acSystems; if (zip) delete next.zip; return next; });
      setHandoff(true);
    },
  }), []);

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
  // Focus the success heading after a submit (not when restored on reload).
  useEffect(() => { if (status === "success" && focusSuccess.current) { focusSuccess.current = false; successRef.current?.focus(); } }, [status]);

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
    const succeed = (token = "") => {
      track("lead_submitted", { systems: data.acSystems, market: M.key });
      saveLeadSession(leadSession({ token, name: data.name, acSystems: data.acSystems, zip: data.zip, market: M.key }));
      focusSuccess.current = true;
      setStatus("success");
      onStage?.("photos");
    };
    const fail = () => { focusTarget.current = "alert"; setStatus("error"); };
    const payload = { ...data, market: M.key, fillMs: loadedAt.current ? Date.now() - loadedAt.current : null, pageUrl: window.location.href, referrer: document.referrer };
    try {
      const res = await fetch(LEAD_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const token = json && typeof json.photoToken === "string" ? json.photoToken : "";
        if (token) setPhotoToken(token);
        succeed(token);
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
        body: JSON.stringify({ ...payload, _subject: `${M.key === "NV" ? "[NV] " : ""}New website lead (site API down)` }),
      });
      if (res.ok) succeed(); else fail();
    } catch {
      fail();
    }
  };

  if (status === "success") {
    const firstName = data.name.trim().split(/\s+/)[0];
    return (
      <div id="eg-photos" style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: "32px 28px", textAlign: "left" }}>
        <div style={{ fontSize: 30, color: C.lime, marginBottom: 6, lineHeight: 1 }} aria-hidden="true">✓</div>
        <div style={{ fontSize: 14, color: C.muted, marginBottom: 6 }}>Thanks{firstName ? `, ${firstName}` : ""}. We got your request.</div>
        <h3 ref={successRef} tabIndex={-1} style={{ fontWeight: 800, fontSize: 21, lineHeight: 1.3, color: C.text, marginBottom: 6, outline: "none" }}>
          {data.acSystems === "5+"
            ? "Next step: send 4 photos so we can confirm your price."
            : <>Next step: send 4 photos so we can confirm your <span style={{ color: C.limeLight }}>{usd(priceFor(systems))}</span> price.</>}
        </h3>
        <div style={{ fontSize: 13, color: C.faint, marginBottom: 16 }}>
          {data.acSystems === "5+" ? "Aeroseal duct sealing for 5 or more AC systems" : `Aeroseal duct sealing for ${systems} AC system${systems > 1 ? "s" : ""}`}
        </div>
        {tokenUsable(photoToken) ? <PhotoUpload token={photoToken} mailtoHref={photoMailto(data)} onSent={() => { clearLeadSession(); onStage?.("done"); }} /> : <>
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
    "aria-describedby": errors[f] ? `eg-e-${f}` : ({ acSystems: "eg-h-acSystems", zip: "eg-f-zipnote" })[f],
    value: data[f], onChange: update(f), style: styleFor(f), onFocus, onBlur: blurFor(f),
  });
  const fieldError = f => errors[f] ? (
    <div id={`eg-e-${f}`} style={{ fontSize: 13, color: "#fca5a5", marginTop: 6 }}>{errors[f]}</div>
  ) : null;
  const errorCount = Object.keys(errors).length;

  return (
    <form id="eg-form" onSubmit={submit} noValidate aria-label="Get your price" style={{ position: "relative", background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: 28, display: "flex", flexDirection: "column", gap: 16, boxShadow: "0 0 48px rgba(56,189,248,0.06)" }}>
      <h3 style={{ fontWeight: 700, fontSize: 16, color: C.text }}>{handoff ? "Where should we send your photo link?" : "Get your price"}</h3>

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
        <ZipNote market={M.key} zip={data.zip} id="eg-f-zipnote" off={Boolean(errors.zip)} />
      </div>

      <div>
        <label htmlFor="eg-f-name" style={labelStyle}>Name</label>
        <input required autoComplete="name" {...fieldProps("name")} />
        {fieldError("name")}
      </div>

      <div className="eg-form-2">
        <div>
          <label htmlFor="eg-f-phone" style={labelStyle}>Phone</label>
          <input required type="tel" autoComplete="tel" inputMode="tel" pattern={PHONE_PATTERN} placeholder={M.phonePlaceholder} {...fieldProps("phone")} />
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
          <option value="oneRoom">One room is too hot or too cold</option>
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
          Couldn't submit — please call <a href={`tel:${M.phoneTel}`} style={{ color: "#fca5a5" }}>{M.phoneDisplay}</a> or email <a href="mailto:admin@egcomfort.com" style={{ color: "#fca5a5" }}>admin@egcomfort.com</a>.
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
        {status === "submitting" ? "Sending…" : "Start my photo review"}
      </button>
      {/* OWNER-APPROVAL: "one business day" reply time is an owner commitment carried over from the existing form copy. */}
      <div style={{ fontSize: 12.5, color: C.faint, textAlign: "center", marginTop: -6 }}>No visit, no obligation. We reply within one business day.</div>
    </form>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// QUICK PRICE CHECK (step 1; step 2 is the main form at #cta, prefilled)
// ═════════════════════════════════════════════════════════════════════════════
function QuickPrice({ onContinue, market = "TX" }) {
  const [acSystems, setAcSystems] = useState("");
  const [zip, setZip] = useState("");
  const [err, setErr] = useState({});
  const line = priceLine(acSystems);
  const cut = line.indexOf(". ");
  const n = systemsCount(acSystems);
  const what = acSystems === "5+" ? "5 or more systems" : n === 1 ? "1 system" : `${n} systems`;
  const submit = e => {
    e.preventDefault();
    const z = zip.trim();
    const next = {};
    if (!acSystems) next.acSystems = MESSAGES.acSystems;
    if (z && !/^\d{5}(-\d{4})?$/.test(z)) next.zip = MESSAGES.zip;
    setErr(next);
    if (Object.keys(next).length) { document.getElementById(next.acSystems ? "eg-q-sys-1" : "eg-q-zip")?.focus(); return; }
    onContinue({ acSystems, zip: z });
  };
  const chip = on => ({
    minWidth: 52, minHeight: 44, padding: "10px 14px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700,
    background: on ? "rgba(56,189,248,0.14)" : C.surfaceAlt, color: on ? C.text : C.muted, border: `1px solid ${on ? C.sky : C.border}`,
    display: "inline-flex", alignItems: "center", justifyContent: "center", position: "relative",
  });
  return (
    <section id="price" data-track-loc="price_check" style={{ background: C.bg, padding: "56px 0" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <form onSubmit={submit} noValidate aria-labelledby="eg-q-title" className="eg-quick" style={{ background: C.surface, border: `1px solid ${C.borderGlow}`, borderRadius: 20, padding: "24px 24px 22px", boxShadow: "0 0 48px rgba(56,189,248,0.06)" }}>
          <div>
            <h2 id="eg-q-title" style={{ fontSize: H2_SIZE, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 8 }}>Get your price in seconds.</h2>
            <p style={{ color: C.muted, fontSize: 14.5, lineHeight: 1.6, margin: 0 }}>{PRICE_LINE}.</p>
          </div>
          <div>
            <fieldset style={{ border: 0, padding: 0, margin: "0 0 14px" }} aria-describedby={err.acSystems ? "eg-q-e-sys" : undefined}>
              <legend style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>How many AC systems?</legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {AC_SYSTEM_CHOICES.map(v => (
                  <label key={v} style={chip(acSystems === v)}>
                    <input id={`eg-q-sys-${v[0]}`} type="radio" name="eg-q-sys" value={v} checked={acSystems === v}
                      onChange={() => { setAcSystems(v); setErr(x => ({ ...x, acSystems: undefined })); }}
                      style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
                    {v}
                  </label>
                ))}
              </div>
              {err.acSystems && <div id="eg-q-e-sys" style={{ fontSize: 13, color: "#fca5a5", marginTop: 6 }}>{err.acSystems}</div>}
            </fieldset>
            <div aria-live="polite" style={{ marginBottom: line ? 16 : 0 }}>
              {line && <>
                <div className="eg-quick-price" style={{ fontSize: "clamp(1.5rem, 5vw, 2rem)", fontWeight: 800, color: C.text, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
                  {what}: <span style={{ color: C.lime }}>{acSystems === "5+" ? `quoted on your call (from ${usd(priceFor(5))})` : `${quotedPrice(acSystems)} total`}</span>
                </div>
                <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.55, marginTop: 6 }}>{line.slice(cut + 2)}</div>
              </>}
            </div>
            <div className="eg-quick-row">
              <div>
                <label htmlFor="eg-q-zip" style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 6 }}>ZIP code</label>
                <input id="eg-q-zip" autoComplete="postal-code" inputMode="numeric" maxLength={10} placeholder="5-digit ZIP" value={zip}
                  onChange={e => { setZip(e.target.value); setErr(x => ({ ...x, zip: undefined })); }}
                  aria-invalid={err.zip ? true : undefined} aria-describedby={err.zip ? "eg-q-e-zip" : "eg-q-zipnote"}
                  style={{ width: "100%", padding: "12px 14px", background: C.surfaceAlt, border: `1px solid ${err.zip ? "#f87171" : C.border}`, borderRadius: 10, color: C.text, fontFamily: "inherit", fontSize: 16 }} />
                {err.zip && <div id="eg-q-e-zip" style={{ fontSize: 13, color: "#fca5a5", marginTop: 6 }}>{err.zip}</div>}
              </div>
              <button type="submit" style={{ alignSelf: "end", minHeight: 48, background: C.grad, color: "#0d1117", fontWeight: 700, fontSize: 15, border: "none", borderRadius: 12, padding: "12px 24px", cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 24px rgba(56,189,248,0.25)" }}>Continue</button>
            </div>
            <ZipNote market={market} zip={zip} id="eg-q-zipnote" off={Boolean(err.zip)} />
            <p style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.55, margin: "12px 0 0" }}>Next: your name and number so we can review your photos. No visit, no obligation.</p>
          </div>
        </form>
      </div>
      <style>{`.eg-quick{display:grid;gap:20px}.eg-quick label:has(input:focus-visible){outline:2px solid #38bdf8;outline-offset:2px}.eg-quick-row{display:grid;gap:12px}@media(min-width:480px){.eg-quick-row{grid-template-columns:1fr auto}}@media(min-width:900px){.eg-quick{grid-template-columns:1fr 1.2fr;gap:40px;align-items:center;padding:28px 32px!important}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// CTA
// ═════════════════════════════════════════════════════════════════════════════
function CTA({ formRef, restored, onStage, market = "TX" }) {
  const M = MARKETS[marketOf(market)];
  return (
    <section id="cta" style={{ background: C.bg, padding: "72px 0", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 60% 80% at 50% 50%, rgba(14,165,233,0.08) 0%, transparent 70%)", pointerEvents: "none" }} />
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", position: "relative", zIndex: 1 }}>
        <div className="eg-cta-grid" style={{ display: "grid", gridTemplateColumns: "1fr", gap: 48, alignItems: "start" }}>
          <div>
            <h2 style={{ fontSize: H2_SIZE, fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.1, marginBottom: 18 }}>
              Take the best first step.<br /><GradText>Your price, then a quick photo check.</GradText>
            </h2>
            <p style={{ color: C.muted, fontSize: "1.05rem", lineHeight: 1.7, marginBottom: 28 }}>
              Your price appears as soon as you choose your AC systems. Then send 4 photos from your phone, and we confirm everything on a quick 15-minute call. No pressure, no sales games.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
              {[
                `Aeroseal® sealing: ${PRICE_LINE}`,
                "Sealed by Aeroseal-certified technicians, measured before and after",
                "Written before/after leakage report included",
                WARRANTY_BULLET,
              ].map(t => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.muted }}>
                  <span style={{ color: C.lime, fontWeight: 700, fontSize: 12 }}>✓</span>{t}
                </div>
              ))}
            </div>

            <div className="eg-cta-talk" style={{ borderTop: `1px solid ${C.border}`, paddingTop: 24 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.faint, marginBottom: 10 }}>Prefer to talk?</div>
              <a href={`tel:${M.phoneTel}`} style={{ color: C.text, fontSize: 20, fontWeight: 700, textDecoration: "none", display: "block", marginBottom: 4 }}>{M.phoneDisplay}</a>
              {M.key === "NV" && <PhoneNote style={{ marginBottom: 6 }} />}
              <a href="mailto:admin@egcomfort.com" style={{ color: C.muted, fontSize: 14, textDecoration: "none" }}>admin@egcomfort.com</a>
            </div>
          </div>

          <LeadForm ref={formRef} restored={restored} onStage={onStage} market={M.key} />
        </div>
      </div>
      <style>{`@media(max-width:899px){.eg-cta-talk{display:none}.eg-cta-grid{gap:28px!important}}@media(min-width:900px){.eg-cta-grid{grid-template-columns:1fr 1fr!important;gap:64px!important}}.eg-form-2{display:grid;gap:16px}@media(min-width:520px){.eg-form-2{grid-template-columns:1fr 1fr}}`}</style>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FOOTER
// ═════════════════════════════════════════════════════════════════════════════
function Footer({ current = "", market = "TX" }) {
  const M = MARKETS[marketOf(market)];
  const link = { display: "block", color: C.faint, fontSize: 13, textDecoration: "none", padding: "5px 0", transition: "color 0.2s" };
  return (
    <footer data-track-loc="footer" style={{ background: "rgba(7,10,15,0.98)", borderTop: `1px solid ${C.border}` }}>
      <div style={{ maxWidth: WRAP, margin: "0 auto", padding: "56px 24px 36px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 40, marginBottom: 48 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <LogoIcon size={52} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 16, color: C.text }}>EG Comfort</div>
                <div style={{ fontSize: 12, color: C.sky, letterSpacing: "0.14em", textTransform: "uppercase" }}>Energy Guys</div>
              </div>
            </div>
            <p style={{ color: C.faint, fontSize: 13, lineHeight: 1.65, margin: "0 0 14px" }}>{M.key === "NV"
              ? "EG Comfort (Energy Guys Comfort, LLC) offers Aeroseal® duct sealing for homes across the Las Vegas Valley, managed start to finish. Duct cleaning and attic insulation quoted after photos when needed."
              : "EG Comfort (Energy Guys Comfort, LLC) is a Texas-based residential energy-efficiency company offering Aeroseal® duct sealing, managed start to finish. Duct cleaning and attic insulation quoted after photos when needed."}</p>
            <a href={`tel:${M.phoneTel}`} style={{ color: C.muted, fontSize: 13, display: "block", marginBottom: 6, textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text} onMouseLeave={e => e.currentTarget.style.color = C.muted}>{M.phoneDisplay}</a>
            {M.key === "NV" && <PhoneNote style={{ fontSize: 12, marginBottom: 6 }} />}
            <a href="mailto:admin@egcomfort.com" style={{ color: C.muted, fontSize: 13, textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.color = C.text} onMouseLeave={e => e.currentTarget.style.color = C.muted}>admin@egcomfort.com</a>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Pages</div>
            <nav aria-label="Footer" className="eg-foot-nav">
              {M.footer.map(([l, href]) => (
                <a key={href} href={href} {...cur(href, current)} style={href === current ? { ...link, color: C.text } : link}
                  onMouseEnter={e => e.currentTarget.style.color = C.muted} onMouseLeave={e => e.currentTarget.style.color = C.faint}>{l}</a>
              ))}
            </nav>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.faint, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Service Area</div>
            <p style={{ color: C.faint, fontSize: 12, lineHeight: 1.8, margin: "0 0 10px" }}>
              {M.area}
            </p>
            {showMarketLinks(M.key) && <nav aria-label="Locations" className="eg-foot-mkts fmkts" style={{ fontSize: 13, lineHeight: 1.6 }}>
              <span className="fmkts-h">Locations:</span>{" "}
              {FOOTER_LOCATIONS.map(([l, href, k], i) => (
                <span key={href}>{i > 0 && <> <span className="fmkts-dot" aria-hidden="true">·</span> </>}<a href={href} {...(k === M.key ? { "aria-current": "true" } : {})} style={{ ...link, display: "inline-block", color: k === M.key ? C.text : C.muted }}>{l}</a></span>
              ))}
            </nav>}
          </div>
        </div>
        <div style={{ height: 1, background: `linear-gradient(90deg, transparent, ${C.border}, transparent)`, marginBottom: 20 }} />
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
          <p style={{ color: C.faint, fontSize: 12, margin: 0 }}>© {new Date().getFullYear()} Energy Guys Comfort, LLC. All rights reserved.</p>
          {/* Nevada license line: only once Nevada is live (tests require the license constants then). */}
          {M.key === "NV" && NV_LIVE && nvLicenseLine() && <p style={{ color: C.faint, fontSize: 12, margin: 0, flexBasis: "100%" }}>{nvLicenseLine()}</p>}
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

// Homepage section styles (Problem/Trust icon cards, first-step options,
// compare chart, guarantee, quiz teaser). Inline styles can't do media queries.
const HOME_CSS = `
  .eg-icon{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:12px;background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.18)}
  .eg-icon-grid{display:grid;gap:12px}
  @media(min-width:640px){.eg-icon-grid{grid-template-columns:1fr 1fr}}
  @media(min-width:1100px){.eg-icon-grid{grid-template-columns:repeat(4,1fr)}}
  .eg-icon-card{background:${C.surface};border:1px solid ${C.border};border-radius:20px;padding:22px 22px 20px;transition:border-color .2s}
  .eg-icon-card:hover{border-color:rgba(56,189,248,.3)}
  .eg-icon-card .eg-icon{margin-bottom:14px}
  .eg-icon-card h3{font-size:1.3rem;font-weight:700;line-height:1.25;letter-spacing:-.01em;margin-bottom:8px;color:${C.text}}
  .eg-icon-card p{color:${C.muted};font-size:14.5px;line-height:1.6}
  .eg-guarantee{display:flex;gap:14px;align-items:flex-start;background:linear-gradient(135deg,rgba(132,204,22,.12),rgba(56,189,248,.08));border:1.5px solid rgba(132,204,22,.5);border-radius:16px;padding:18px 20px;margin:4px 0 24px}
  .eg-guarantee p{font-size:15.5px;line-height:1.6;color:${C.text}}
  .eg-guarantee strong{color:${C.limeLight};font-size:1.12rem;display:block;margin-bottom:2px}
  .eg-paths{display:grid;gap:16px;margin-top:8px}
  @media(min-width:900px){.eg-paths{grid-template-columns:1fr 1.15fr 1fr;align-items:stretch}}
  .eg-path{background:${C.surface};border:1px solid ${C.border};border-radius:18px;padding:24px 22px;display:flex;flex-direction:column}
  .eg-path-tag{font-size:14px;font-weight:700;color:${C.faint};margin-bottom:10px}
  .eg-path h3{font-size:1.35rem;line-height:1.25;margin-bottom:10px;color:${C.text}}
  .eg-path p{color:${C.muted};font-size:15px;line-height:1.65}
  .eg-path-pick{border:1.5px solid rgba(132,204,22,.6);background:linear-gradient(160deg,rgba(132,204,22,.10),rgba(56,189,248,.06));box-shadow:0 0 48px rgba(132,204,22,.12)}
  .eg-path-pick .eg-path-tag{color:${C.limeLight}}
  .eg-chart-card{background:${C.surface};border:1px solid ${C.border};border-radius:20px;padding:8px;overflow:hidden}
  .eg-chart{width:100%;border-collapse:separate;border-spacing:0;font-size:15px}
  .eg-chart caption{caption-side:bottom;text-align:left;padding:10px 12px 4px;font-size:13px;color:${C.faint};line-height:1.6}
  .eg-chart th,.eg-chart td{padding:16px 18px;text-align:center;vertical-align:middle;border-bottom:1px solid ${C.border}}
  .eg-chart thead th{font-size:15px;font-weight:700;color:${C.text};vertical-align:bottom}
  .eg-chart tbody th{text-align:left;font-weight:600;color:${C.text};width:32%}
  .eg-chart tbody tr:last-child th,.eg-chart tbody tr:last-child td{border-bottom:0}
  .eg-chart .eg-ours{background:linear-gradient(180deg,rgba(14,165,233,.12),rgba(132,204,22,.08));border-left:1.5px solid rgba(56,189,248,.45);border-right:1.5px solid rgba(56,189,248,.45)}
  .eg-chart thead .eg-ours{border-top:1.5px solid rgba(56,189,248,.45);border-radius:14px 14px 0 0}
  .eg-chart tbody tr:last-child .eg-ours{border-bottom:1.5px solid rgba(56,189,248,.45);border-radius:0 0 14px 14px}
  .eg-chart thead .eg-ours small{display:block;font-size:13px;color:${C.limeLight};font-weight:700;margin-bottom:4px}
  .eg-mark{display:inline-flex;flex-direction:column;align-items:center;gap:4px}
  .eg-sym{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;font-weight:800;font-size:16px;line-height:1}
  .eg-yes .eg-sym{background:rgba(132,204,22,.16);color:${C.limeLight};border:1px solid rgba(132,204,22,.45)}
  .eg-part .eg-sym{background:rgba(245,158,11,.14);color:#fbbf24;border:1px solid rgba(245,158,11,.4)}
  .eg-no .eg-sym{background:rgba(248,113,113,.1);color:#fca5a5;border:1px solid rgba(248,113,113,.3)}
  .eg-txt{font-size:14px;font-weight:600;color:${C.muted};line-height:1.35;max-width:190px}
  .eg-yes .eg-txt{color:${C.text}}
  .eg-chart sup,.eg-notes sup{color:${C.sky};font-weight:700}
  .eg-cost{font-size:1.05rem;font-weight:800;color:${C.text};letter-spacing:-.01em;line-height:1.25}
  .eg-cost small{display:block;font-size:14px;font-weight:500;color:${C.faint};letter-spacing:0}
  .eg-ours .eg-cost{color:${C.lime}}
  .eg-chart-foot{display:flex;flex-wrap:wrap;gap:14px 24px;align-items:center;justify-content:space-between;margin-top:22px}
  .eg-promise{display:flex;gap:10px;align-items:center;font-size:1.05rem;font-weight:700;color:${C.text}}
  .eg-promise b{color:${C.lime}}
  .eg-notes{margin-top:18px;display:grid;gap:6px;max-width:900px}
  .eg-notes p{font-size:13px;color:${C.faint};line-height:1.6}
  .eg-fine-wide{display:grid;gap:6px}
  .eg-fine-sm{display:none}
  .eg-fine-sm summary{cursor:pointer;font-size:14px;font-weight:600;color:${C.muted};padding:10px 0;min-height:44px}
  .eg-fine-sm[open] summary{margin-bottom:4px}
  .eg-fine-sm > div{display:grid;gap:6px}
  @media(max-width:719px){
    .eg-chart-card{padding:0;background:none;border:0;overflow:visible}
    .eg-chart thead{display:none}
    .eg-chart,.eg-chart tbody{display:block}
    .eg-chart tbody tr{display:grid;grid-template-columns:1fr;background:${C.surface};border:1px solid ${C.border};border-radius:16px;margin-bottom:12px;overflow:hidden}
    .eg-chart caption{display:block;padding:0 2px 12px;caption-side:top}
    .eg-chart tbody th{display:block;order:-2;width:auto;padding:14px 16px 10px;font-size:1.05rem;border-bottom:1px solid ${C.border}}
    .eg-chart tbody td{display:grid;grid-template-columns:minmax(76px,34%) 1fr;align-items:center;gap:12px;text-align:left;padding:11px 16px;border-bottom:1px solid ${C.border}}
    .eg-chart tbody td::before{content:attr(data-col);font-size:13.5px;font-weight:600;color:${C.muted};line-height:1.3}
    .eg-chart tbody td.eg-ours{order:-1;border:0;border-bottom:1px solid rgba(56,189,248,.3);border-radius:0!important}
    .eg-chart tbody td.eg-ours::before{color:${C.text};font-weight:700}
    .eg-chart tbody tr td:last-child{border-bottom:0}
    .eg-mark{flex-direction:row-reverse;justify-self:end;gap:8px}
    .eg-txt{text-align:right;max-width:none}
    .eg-cost{text-align:right;justify-self:end}
    .eg-fine-wide{display:none}
    .eg-fine-sm{display:block}
  }
  .eg-quiz{display:grid;gap:22px;align-items:center;border-radius:22px;border:1.5px solid rgba(56,189,248,.45);background:linear-gradient(135deg,rgba(14,165,233,.14) 0%,rgba(132,204,22,.08) 100%);padding:28px;box-shadow:0 0 60px rgba(56,189,248,.12)}
  @media(min-width:760px){.eg-quiz{grid-template-columns:auto 1fr auto;gap:28px;padding:32px 36px}}
  .eg-gauge{width:84px;height:84px;border-radius:20px;background:rgba(13,17,23,.6);border:1px solid rgba(56,189,248,.35);display:flex;align-items:center;justify-content:center}
  .eg-quiz h2{font-size:${H2_SIZE};font-weight:800;line-height:1.2;letter-spacing:-.02em;margin-bottom:8px;color:${C.text}}
  .eg-quiz p{color:${C.muted};font-size:15.5px;line-height:1.6}
`;

// Shared frame for the React pages: global styles, skip link, header, sticky
// mobile bar, footer and click analytics. mbar: "lead" (Call + Get your price),
// "photos" (Call + Send photos) or "done" (hidden).
// current: this page's path, for aria-current in the menu and footer.
function Shell({ home, current = "", mbar = "lead", market = "TX", children }) {
  const M = MARKETS[marketOf(market)];
  // The sticky bar steps aside while the form (or the photo step) is on screen,
  // so it never covers the fields or the submit button.
  const [formInView, setFormInView] = useState(false);
  useEffect(() => {
    if (mbar === "done" || typeof IntersectionObserver === "undefined") return;
    const el = document.getElementById(mbar === "photos" ? "eg-photos" : "eg-form");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setFormInView(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => { io.disconnect(); setFormInView(false); };
  }, [mbar]);

  // Analytics: phone taps and "Get your price" clicks anywhere on the page.
  useEffect(() => {
    const onClick = e => {
      const el = e.target.closest?.("a, button");
      if (!el) return;
      if (el.matches('a[href^="tel:"]')) { track("call_click", { location: trackLocation(el), market: M.key }); return; }
      if (/^Get your price$/i.test(el.textContent.trim())) track("cta_click", { location: trackLocation(el), market: M.key });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [M.key]);

  return (
    <div className="eg-root" style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif", WebkitFontSmoothing: "antialiased" }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
        [id] { scroll-margin-top: ${HEADER_H + 8}px; }
        :focus-visible { outline: 2px solid #38bdf8; outline-offset: 3px; }
        /* Links and buttons, gradient ones included: a dark gap ring under the
           sky outline so it shows against the gradient and its glow. */
        a:focus-visible, button:focus-visible, summary:focus-visible, [role="button"]:focus-visible { outline: 2px solid #38bdf8; outline-offset: 3px; box-shadow: 0 0 0 3px #0d1117 !important; }
        .eg-skip { position: absolute; left: -9999px; top: 8px; z-index: 200; background: #38bdf8; color: #0d1117; padding: 10px 14px; border-radius: 8px; font-weight: 700; }
        .eg-skip:focus { left: 8px; }
        .eg-mbar { display: none; }
        @media (max-width: 719px) {
          main > section:not(#hero) { padding-top: 48px !important; padding-bottom: 48px !important; }
          .eg-foot-nav { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
        }
        @media (max-width: 1023px) {
          .eg-mbar { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 90;
            padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: rgba(13,17,23,0.93); backdrop-filter: blur(8px); border-top: 1px solid rgba(255,255,255,0.08); }
          .eg-mbar a { display: flex; align-items: center; justify-content: center; height: 48px; border-radius: 12px; font-weight: 700; font-size: 15px; text-decoration: none; }
          .eg-root { padding-bottom: 72px; }
          /* Room for the sticky bar under the hero buttons and the calculator. */
          main > section#hero { padding-bottom: 72px; }
          main > section#price { padding-bottom: 128px !important; }
        }
        @media (max-width: 719px) { main > section#price { padding-bottom: 120px !important; } }
        @media (min-width: 600px) and (max-width: 1023px) { .eg-mbar { padding-left: max(16px, calc(50% - 280px)); padding-right: max(16px, calc(50% - 280px)); } }
        ${HOME_CSS}
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 3px; }
      `}</style>
      <a href="#main" className="eg-skip">Skip to content</a>
      <Header home={home} current={current} market={M.key} />
      {mbar !== "done" && !formInView && (
        <nav className="eg-mbar" aria-label={mbar === "photos" ? "Call or send photos" : "Call or book"} data-track-loc="mobile_bar">
          <a href={`tel:${M.phoneTel}`} style={{ border: `1px solid ${C.border}`, color: C.text }}>Call</a>
          {mbar === "photos"
            ? <a href="#eg-photos" style={{ background: C.grad, color: "#0d1117" }}>Send photos</a>
            : <a {...ctaProps(home, M.key)} style={{ background: C.grad, color: "#0d1117" }}>Get your price</a>}
        </nav>
      )}
      <main id="main">{children}</main>
      <Footer current={current} market={M.key} />
    </div>
  );
}

export default function EGComfortWebsite() {
  return <LandingPage market="TX" />;
}

// /las-vegas: the Nevada landing page (prerendered to dist/las-vegas.html;
// head tags and the Nevada business JSON-LD from src/lib/pages.js). Same
// components as the homepage with market="NV".
export function LasVegasPage() {
  return <LandingPage market="NV" />;
}

function LandingPage({ market }) {
  const nv = market === "NV";
  // A lead sent earlier in this tab reopens on the photo step after a reload.
  // Only a lead from this market's page (Texas or Nevada) reopens here.
  const [restored] = useState(() => (typeof window !== "undefined" ? loadLeadSession(market) : null));
  const [stage, setStage] = useState(restored ? "photos" : "lead");
  const formRef = useRef(null);

  // Deep links (/#how, /#results, /#faq, /#cta, /?systems=2#cta): the page
  // renders client-side after the browser's own hash jump, so jump again once
  // laid out, and once more on the next frame in case layout shifted.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const jump = () => document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
    let f2;
    const f1 = requestAnimationFrame(() => { jump(); f2 = requestAnimationFrame(jump); });
    return () => { cancelAnimationFrame(f1); cancelAnimationFrame(f2); };
  }, []);

  // Quick price check -> main form: prefill, keep the answers in the URL (a
  // reload keeps them), scroll to the form and put the cursor in Name.
  const continueToForm = vals => {
    track("cta_click", { location: "price_check", market });
    formRef.current?.prefill(vals);
    try { window.history.replaceState(null, "", `${window.location.pathname}${prefillSearch(vals)}#cta`); } catch { /* ignore */ }
    // Scroll the form card itself to just under the header: on phones the
    // section heading and checklist sit far above it. If the card is taller
    // than the screen, put the Name field on screen instead.
    requestAnimationFrame(() => {
      const form = document.getElementById("eg-form");
      const name = document.getElementById("eg-f-name");
      if (!form || !name) return;
      const behavior = reduceMotion() ? "auto" : "smooth";
      const top = form.getBoundingClientRect().top + window.scrollY - (HEADER_H + 8);
      const nameBottom = name.getBoundingClientRect().bottom + window.scrollY;
      const target = nameBottom - top + 16 > window.innerHeight ? nameBottom + 16 - window.innerHeight : top;
      window.scrollTo({ top: Math.max(0, target), behavior });
      name.focus({ preventScroll: true });
    });
  };

  return (
    <Shell home mbar={stage === "lead" ? "lead" : stage} market={market} current={nv ? "/las-vegas" : ""}>
      <Hero market={market} />
      <WatchBand market={market} />
      {stage === "lead" && <QuickPrice onContinue={continueToForm} market={market} />}
      <Problem market={market} />
      <FirstStep market={market} />
      {/* The comparison's cost ranges are Texas price guides, and the quiz and
          savings estimate use North Texas rates: Texas page only. */}
      {!nv && <CompareChart />}
      <HowItWorks market={market} />
      <Results market={market} />
      <Trust market={market} />
      {!nv && <ScoreTeaser />}
      <FAQ market={market} />
      <CTA formRef={formRef} restored={restored} onStage={setStage} market={market} />
    </Shell>
  );
}

// /home-efficiency-score: the quiz on its own page (prerendered to
// dist/home-efficiency-score.html; head tags from src/lib/pages.js).
export function ScorePage() {
  return (
    <Shell home={false} current="/home-efficiency-score">
      <ScoreTool page />
      <section aria-label="About the score" style={{ background: C.bg, padding: "56px 0 72px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 24px" }}>
          <h2 style={{ fontSize: "1.4rem", fontWeight: 700, marginBottom: 10 }}>Ready for a real number?</h2>
          <p style={{ color: C.muted, fontSize: 15, lineHeight: 1.7, marginBottom: 20 }}>
            The score is a rough guide. Aeroseal duct sealing is {PRICE_LINE}, with leakage measured before and after and a written report. Get your price, send 4 photos, and we confirm everything on a quick 15-minute call. Nobody visits until you know the price.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <BtnPrimary href={PRICE_HREF}>Get your price</BtnPrimary>
            <BtnGhost href="/aeroseal-duct-sealing-dallas">How Aeroseal works</BtnGhost>
          </div>
        </div>
      </section>
    </Shell>
  );
}
