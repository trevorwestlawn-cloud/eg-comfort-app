import { useState } from "react";
import { T, Card, SecTitle, VideoCard } from "./ui";
import { CASE_STUDY } from "./salesModel";

// Education screens: how sealing works, our own home, and the Aeroseal Q&A.
const VIDEOS = [
  { title: "How Aeroseal duct sealing works", caption: "Whiteboard video by Aeroseal", url: "https://www.youtube.com/watch?v=K3JAR0dCNhc" },
  { title: "See the sealing process", caption: "Animation by Aeroseal", url: "https://www.youtube.com/watch?v=u_duaY-CP28" },
];

function BeforeAfterMonths({ rows, unit }) {
  var max = Math.max.apply(null, rows.map(function(r) { return Math.max(r[1], r[2]); }));
  return (
    <div>
      <div style={{ display: "flex", gap: 18, marginBottom: 12, fontFamily: T.sans, fontSize: 12, color: T.textSec }}>
        {[["Before", "#9A9690"], ["After", T.accent]].map(function(l) {
          return <span key={l[0]}><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: l[1], marginRight: 6 }} />{l[0]}</span>;
        })}
      </div>
      {rows.map(function(r) {
        return (
          <div key={r[0]} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
            <div style={{ width: 32, fontFamily: T.sans, fontSize: 12, fontWeight: 700, color: T.textSec }}>{r[0]}</div>
            <div style={{ flex: 1 }}>
              <div style={{ width: (r[1] / max) * 100 + "%", height: 8, background: "#9A9690", borderRadius: 3, marginBottom: 2 }} />
              <div style={{ width: (r[2] / max) * 100 + "%", height: 8, background: T.accent, borderRadius: 3 }} />
            </div>
            <div style={{ width: 130, textAlign: "right", fontFamily: T.sans, fontSize: 12, color: T.textSec }}>{r[1].toLocaleString()} → {r[2].toLocaleString()} {unit}</div>
          </div>
        );
      })}
    </div>
  );
}

export function RealExampleScreen() {
  var st = useState("gas"); var tab = st[0]; var setTab = st[1];
  var tiles = [
    [CASE_STUDY.leakPct, "less duct leakage (measured): " + CASE_STUDY.leakBefore + " → " + CASE_STUDY.leakAfter + " CFM at 25 Pa, Aeroseal certified reports"],
    ["~10% less gas per day", "observed over the 12 billing months after sealing, about $580 a year at the December 2026 rate"],
    ["1,783 kWh less", "electricity, Jan–Nov (observed). Not credited to sealing"],
  ];
  return (
    <div>
      <SecTitle
        children="We Had Our Own Home Sealed First"
        sub="A 3,700 sq ft McKinney home with two HVAC systems. The leakage is measured; the bills are what we observed."
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        {tiles.map(function(t) {
          return (
            <Card key={t[0]} style={{ flex: "1 1 200px" }}>
              <div style={{ fontFamily: T.sans, fontSize: 22, fontWeight: 800, color: T.accent, marginBottom: 5 }}>{t[0]}</div>
              <div style={{ fontFamily: T.sans, fontSize: 13, color: T.textSec, lineHeight: 1.5 }}>{t[1]}</div>
            </Card>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {[["gas", "Gas (every billing month)"], ["elec", "Electricity (Jan–Nov)"]].map(function(t) {
          var sel = tab === t[0];
          return (
            <button key={t[0]} onClick={function() { setTab(t[0]); }} style={{
              flex: 1, padding: "11px", borderRadius: T.radiusSm, fontFamily: T.sans, fontSize: 14, fontWeight: sel ? 700 : 500,
              border: "2px solid " + (sel ? T.accent : T.border), background: sel ? T.accentLight : T.surface, color: sel ? T.accent : T.textSec, cursor: "pointer",
            }}>{t[1]}</button>
          );
        })}
      </div>
      <Card><BeforeAfterMonths rows={CASE_STUDY[tab]} unit={tab === "gas" ? "CCF" : "kWh"} /></Card>
      <p style={{ fontFamily: T.sans, fontSize: 13, color: T.textSec, lineHeight: 1.65, margin: "16px 0 0" }}>{CASE_STUDY.note}</p>
    </div>
  );
}

export function TechnologyIntroScreen() {
  return (
    <div>
      <SecTitle children="What Duct Sealing Actually Does" sub="Your equipment makes the air. Your ducts deliver it. Sealing fixes the delivery." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginBottom: 28 }}>
        <div style={{ background: "#FFF5F5", border: "1px solid #EEDADA", borderRadius: T.radius, padding: "22px" }}>
          <div style={{ fontFamily: T.sans, fontSize: 11, fontWeight: 700, color: T.red, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 12 }}>Before -- Leaking System</div>
          {["In a typical house, about 20-30% of the air moving through the ducts is lost (ENERGY STAR)","Dust and allergens pulled in from unconditioned spaces","System may run longer to keep up, using more energy"].map(function(t) {
            return <div key={t} style={{ display: "flex", gap: 8, marginBottom: 9, fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.55 }}><span style={{ color: "#C05050", flexShrink: 0 }}>x</span>{t}</div>;
          })}
        </div>
        <div style={{ background: T.accentLight, border: "1px solid " + T.accent + "44", borderRadius: T.radius, padding: "22px" }}>
          <div style={{ fontFamily: T.sans, fontSize: 11, fontWeight: 700, color: T.accent, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 12 }}>After -- Sealed System</div>
          {["More conditioned air reaches the rooms it was paid to reach","Reduced pathways for dust and allergen intrusion","The system may not have to run as long to keep up"].map(function(t) {
            return <div key={t} style={{ display: "flex", gap: 8, marginBottom: 9, fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.55 }}><span style={{ color: T.accent, flexShrink: 0, fontWeight: 700 }}>+</span>{t}</div>;
          })}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 }}>
        {[
          ["1", "Protect",  "Aeroseal-certified technicians cover your vents and isolate the furnace, coil and blower, then measure how much the ducts leak."],
          ["2", "Seal",     "They pressurize the ducts and inject a water-based sealant mist. It sticks where air escapes, building up until the leaks close."],
          ["3", "Prove",    "They re-test, and you get a written before/after report."],
        ].map(function(s) {
          return (
            <div key={s[0]} style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: T.accent, color: T.white, fontFamily: T.font, fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{s[0]}</div>
              <div><div style={{ fontFamily: T.sans, fontSize: 13, fontWeight: 700, color: T.dark, marginBottom: 4 }}>{s[1]}</div><div style={{ fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.6 }}>{s[2]}</div></div>
            </div>
          );
        })}
      </div>
      <p style={{ fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.65, margin: "0 0 20px" }}>EG Comfort manages your project, and you work with us, and pay us, start to finish. Aeroseal seals holes and gaps up to about 5/8 inch; it can't reconnect a duct. If a duct is damaged, a licensed HVAC contractor (yours, or one we refer) repairs it first. Most homes are done in one day.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 14, marginBottom: 24 }}>
        {VIDEOS.map(function(v) { return <VideoCard key={v.url} video={v} />; })}
      </div>
      <AerosealModule />
    </div>
  );
}

export function AerosealModule() {
  var s1 = useState(false); var expanded   = s1[0]; var setExpanded   = s1[1];
  var s2 = useState(false); var showTech   = s2[0]; var setShowTech   = s2[1];
  var s3 = useState(null);  var openFaq    = s3[0]; var setOpenFaq    = s3[1];

  var faqs = [
    {
      id: "what",
      q: "What is used to seal the ducts, and is it safe?",
      a: "Aeroseal uses a water-based, non-toxic, low-VOC sealant that moves through the duct system as a dry mist and seals leaks from the inside. Aeroseal describes it as non-toxic and notes it has been used in homes as well as settings such as hospitals, schools, and surgery centers.",
    },
    {
      id: "smell",
      q: "Does it smell?",
      a: "There may be a very mild temporary odor during application, often compared to white glue. It typically fades within a few hours after the process is complete.",
    },
    {
      id: "coat",
      q: "Does it coat the whole duct system?",
      a: "No. The particles are intended to stay airborne until they reach leak points, where they collect and build a seal. It is designed to seal the leaks themselves rather than coat the entire duct interior.",
    },
    {
      id: "kids",
      q: "Is it safe for kids and pets?",
      a: "Aeroseal describes the sealant as non-toxic and low-VOC. The company notes it has been used in schools, hospitals, and surgery centers. There may be a mild temporary odor during application. If there are specific sensitivities in the household, it is always a good idea to discuss those with the installation team before the appointment.",
    },
  ];

  function FaqItem({ item }) {
    var isOpen = openFaq === item.id;
    return (
      <div style={{ borderBottom: "1px solid " + T.border }}>
        <button
          onClick={function() { setOpenFaq(isOpen ? null : item.id); }}
          style={{ width: "100%", background: "none", border: "none", padding: "14px 0", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", fontFamily: T.sans, fontSize: 14, fontWeight: 600, color: T.textPrimary, textAlign: "left", gap: 12 }}
        >
          <span>{item.q}</span>
          <span style={{ color: T.accent, fontSize: 18, flexShrink: 0, lineHeight: 1 }}>{isOpen ? "−" : "+"}</span>
        </button>
        {isOpen && (
          <div style={{ paddingBottom: 14, fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.7 }}>
            {item.a}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ marginTop: 28, border: "1px solid " + T.accent + "44", borderRadius: T.radius, overflow: "hidden" }}>

      {/* Header -- always visible */}
      <button
        onClick={function() { setExpanded(function(v) { return !v; }); }}
        style={{ width: "100%", background: T.accentLight, border: "none", padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: "50%", background: T.accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2C8 2 3 5 3 9.5C3 12 5.2 14 8 14C10.8 14 13 12 13 9.5C13 5 8 2 8 2Z" stroke="white" strokeWidth="1.4" strokeLinejoin="round"/>
              <path d="M8 8V11M8 6H8.01" stroke="white" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          </div>
          <div style={{ textAlign: "left" }}>
            <div style={{ fontFamily: T.sans, fontSize: 14, fontWeight: 700, color: T.accent }}>About the Aeroseal Process</div>
            <div style={{ fontFamily: T.sans, fontSize: 12, color: T.textMuted }}>What it is, how it works, safety information</div>
          </div>
        </div>
        <span style={{ color: T.accent, fontSize: 20, fontWeight: 300, flexShrink: 0 }}>{expanded ? "−" : "+"}</span>
      </button>

      {expanded && (
        <div style={{ padding: "20px 22px", background: T.surface }}>

          {/* Primary explanation */}
          <p style={{ fontFamily: T.sans, fontSize: 15, color: T.textSec, lineHeight: 1.75, margin: "0 0 18px" }}>
            Aeroseal seals duct leaks from the inside using a <strong>water-based, non-toxic, low-VOC sealant</strong>. The material is introduced into the duct system as a dry mist while the ducts are pressurized. As the particles move through the ductwork, they stay airborne until they reach leak points, where they collect and seal the gaps.
          </p>
          <p style={{ fontFamily: T.sans, fontSize: 15, color: T.textSec, lineHeight: 1.75, margin: "0 0 22px" }}>
            This is designed to seal the leaks themselves rather than coat the entire duct system.
          </p>

          {/* FAQ accordion */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontFamily: T.sans, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Common Questions</div>
            {faqs.map(function(item) { return <FaqItem key={item.id} item={item} />; })}
          </div>

          {/* Expanded technical version toggle */}
          {!showTech && (
            <button
              onClick={function() { setShowTech(true); }}
              style={{ background: "none", border: "1px solid " + T.border, borderRadius: T.radiusSm, padding: "9px 16px", fontFamily: T.sans, fontSize: 13, color: T.textSec, cursor: "pointer", marginBottom: 18 }}
            >
              Show technical details
            </button>
          )}

          {showTech && (
            <div style={{ background: T.surfaceHigh, borderRadius: T.radiusSm, padding: "16px 18px", marginBottom: 18 }}>
              <div style={{ fontFamily: T.sans, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>Technical Detail</div>
              <p style={{ fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.75, margin: "0 0 10px" }}>
                When Aeroseal is applied, the duct system is pressurized and the sealant is introduced as a fine atomized mist. The particles travel through the ductwork and collect at leakage points, where they build on the edges of the opening and seal the leak from the inside.
              </p>
              <p style={{ fontFamily: T.sans, fontSize: 14, color: T.textSec, lineHeight: 1.75, margin: 0 }}>
                Aeroseal describes the sealant as water-based, non-toxic, non-flammable, and low VOC. The company notes that a very mild temporary odor may be present during the application process and typically dissipates within a few hours.
              </p>
            </div>
          )}

          {/* External resource links */}
          <div style={{ fontFamily: T.sans, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Aeroseal Resources</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a href="https://aeroseal.com/faq/" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: T.accentLight, color: T.accent, fontFamily: T.sans, fontSize: 13, fontWeight: 600, padding: "9px 16px", borderRadius: T.radiusSm, textDecoration: "none", border: "1px solid " + T.accent + "33" }}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><circle cx="6.5" cy="6.5" r="5.5" stroke="#1A9E6B" strokeWidth="1.2"/><path d="M6.5 4V7M6.5 9H6.51" stroke="#1A9E6B" strokeWidth="1.2" strokeLinecap="round"/></svg>
              Learn More About Aeroseal
            </a>
            <a href="https://aeroseal.com/industries/residential-retrofit/homeowners/" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: T.surface, color: T.textSec, fontFamily: T.sans, fontSize: 13, fontWeight: 600, padding: "9px 16px", borderRadius: T.radiusSm, textDecoration: "none", border: "1px solid " + T.border }}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M1.5 6.5L6.5 2L11.5 6.5V11.5H8.5V8.5H4.5V11.5H1.5V6.5Z" stroke="#4A4A4A" strokeWidth="1.2" strokeLinejoin="round"/></svg>
              Aeroseal for Homeowners
            </a>
            {showTech && (
              <a href="https://aeroseal.com/resource-library/data-sheets/" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: T.surface, color: T.textSec, fontFamily: T.sans, fontSize: 13, fontWeight: 600, padding: "9px 16px", borderRadius: T.radiusSm, textDecoration: "none", border: "1px solid " + T.border }}>
                <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M3 2H8L11 5V11H3V2Z" stroke="#4A4A4A" strokeWidth="1.2" strokeLinejoin="round"/><path d="M8 2V5H11" stroke="#4A4A4A" strokeWidth="1.2" strokeLinejoin="round"/></svg>
                Technical Product Information
              </a>
            )}
          </div>

          {/* Compliance note */}
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid " + T.border, fontFamily: T.sans, fontSize: 11, color: T.textMuted, lineHeight: 1.6 }}>
            Aeroseal is a separate company from EG Comfort. Safety descriptions above are sourced from Aeroseal published materials. Actual installation conditions vary. Discuss any specific sensitivities with your installation team prior to service.
          </div>
        </div>
      )}
    </div>
  );
}
