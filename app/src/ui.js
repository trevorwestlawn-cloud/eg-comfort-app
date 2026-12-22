// Formatting, design tokens and shared building blocks.
export var fmt = function(n) { return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n); };

export var T = {
  // Backgrounds -- warm off-white, easy on older eyes
  bg:           "#F5F4F1",        // warm page background
  surface:      "#FFFFFF",        // card / panel surface
  surfaceHigh:  "#F0EEE9",        // slightly raised surface
  surfaceBorder:"#E2DFDA",        // subtle card borders

  // Text -- high contrast for readability
  textPrimary:  "#1A1A1A",        // near-black body text
  textSec:      "#4A4A4A",        // secondary text
  textMuted:    "#888580",        // placeholder / captions
  white:        "#FFFFFF",

  // Brand gradient -- blue -> teal -> green (matches logo)
  // Used ONLY for primary buttons, progress bar, key accents
  gradStart:    "#2F80ED",
  gradMid:      "#2BB3A3",
  gradEnd:      "#27D17F",
  grad:         "linear-gradient(135deg, #2F80ED 0%, #2BB3A3 55%, #27D17F 100%)",

  // Accent green (single tone for inline use)
  accent:       "#1A9E6B",
  accentLight:  "#E8F7F0",
  accentMid:    "#2BB3A3",

  // Semantic
  positive:     "#1A9E6B",
  positiveD:    "#E8F7F0",
  warn:         "#B07D1A",
  warnD:        "#FBF4E0",
  danger:       "#C0392B",
  dangerD:      "#FCECEA",
  info:         "#2369C4",
  infoD:        "#E8F0FB",

  // Legacy aliases
  dark:         "#1A1A1A",
  mid:          "#4A4A4A",
  muted:        "#888580",
  border:       "#E2DFDA",
  gold:         "#B07D1A",
  goldLight:    "#FBF4E0",
  red:          "#C0392B",
  redLight:     "#FCECEA",
  orange:       "#C05A28",
  orangeLight:  "#FEF0E8",

  // Geometry -- generous for tap targets
  radius:       "12px",
  radiusSm:     "8px",
  radiusLg:     "16px",

  // Shadows -- soft, readable depth
  shadow:       "0 1px 4px rgba(0,0,0,0.07), 0 2px 12px rgba(0,0,0,0.05)",
  shadowMd:     "0 4px 20px rgba(0,0,0,0.10)",
  shadowGlow:   "0 0 0 3px rgba(27,158,107,0.18)",

  // Typography -- Inter for clarity
  font:         "'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif",
  sans:         "'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif",
};


export function Card({ children, style, onClick, selected }) {
  return (
    <div onClick={onClick} style={Object.assign({
      background: T.surface,
      border: "1.5px solid " + (selected ? T.accent : T.border),
      borderRadius: T.radius,
      padding: "20px",
      boxShadow: selected ? T.shadowGlow : T.shadow,
      transition: "all 0.2s",
      cursor: onClick ? "pointer" : "default",
    }, style)}>
      {children}
    </div>
  );
}

export function SecTitle({ children, sub }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <h2 style={{ fontFamily: T.sans, fontSize: 26, fontWeight: 800, color: T.textPrimary, margin: 0, lineHeight: 1.2, letterSpacing: "-0.3px" }}>{children}</h2>
      {sub && <p style={{ fontFamily: T.sans, fontSize: 15, color: T.textSec, marginTop: 8, marginBottom: 0, lineHeight: 1.55 }}>{sub}</p>}
    </div>
  );
}

function getYouTubeId(url) {
  if (!url) return null;
  // Handles: youtu.be/ID, youtube.com/embed/ID, youtube.com/watch?v=ID
  var m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|watch\?v=|v\/))([\w-]{11})/);
  return m ? m[1] : null;
}

export function VideoCard({ video }) {
  if (!video) return null;
  var base = { background: T.surface, border: "1px solid " + T.border, borderRadius: T.radius, overflow: "hidden", boxShadow: T.shadow };

  if (!video.url || !video.url.trim()) {
    return (
      <div style={Object.assign({}, base, { padding: "20px 22px" })}>
        <div style={{ fontFamily: T.sans, fontSize: 13, fontWeight: 700, color: T.dark, marginBottom: 5 }}>{video.title}</div>
        <div style={{ fontFamily: T.sans, fontSize: 13, color: T.textMuted, marginBottom: 12 }}>{video.caption}</div>
        <div style={{ background: T.border, borderRadius: T.radiusSm, padding: "10px", textAlign: "center", fontFamily: T.sans, fontSize: 12, color: T.muted }}>Video URL not set -- add url in CONFIG.videos</div>
      </div>
    );
  }

  var ytId = getYouTubeId(video.url);

  // YouTube: show thumbnail with play button, tap opens video in new tab
  if (ytId) {
    var thumbUrl = "https://img.youtube.com/vi/" + ytId + "/hqdefault.jpg";
    var watchUrl = "https://www.youtube.com/watch?v=" + ytId;
    return (
      <div style={base}>
        <div style={{ padding: "14px 18px 10px" }}>
          <div style={{ fontFamily: T.sans, fontSize: 13, fontWeight: 700, color: T.dark }}>{video.title}</div>
          <div style={{ fontFamily: T.sans, fontSize: 12, color: T.muted }}>{video.caption}</div>
        </div>
        <a href={watchUrl} target="_blank" rel="noreferrer" aria-label={"Watch: " + video.title} style={{ display: "block", position: "relative", textDecoration: "none", background: "linear-gradient(135deg, #1c2b22, " + T.accent + ")" }}>
          <img
            src={thumbUrl}
            alt=""
            onError={function(e) { e.currentTarget.style.visibility = "hidden"; }}
            style={{ width: "100%", height: 200, objectFit: "cover", display: "block" }}
          />
          {/* Play button overlay */}
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "rgba(0,0,0,0.28)",
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "rgba(255,255,255,0.92)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 4px 18px rgba(0,0,0,0.3)",
            }}>
              <div style={{
                width: 0, height: 0,
                borderTop: "10px solid transparent",
                borderBottom: "10px solid transparent",
                borderLeft: "18px solid " + T.accent,
                marginLeft: 4,
              }} />
            </div>
          </div>
        </a>
        <div style={{ padding: "10px 18px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: T.sans, fontSize: 11, color: T.muted }}>Tap to watch on YouTube</span>
          <a href={watchUrl} target="_blank" rel="noreferrer" style={{ fontFamily: T.sans, fontSize: 12, fontWeight: 700, color: T.accent, textDecoration: "none" }}>Open video</a>
        </div>
      </div>
    );
  }

  // Non-YouTube direct video file
  if (video.embedType === "video") {
    return (
      <div style={base}>
        <div style={{ padding: "14px 18px 8px" }}>
          <div style={{ fontFamily: T.sans, fontSize: 13, fontWeight: 700, color: T.dark }}>{video.title}</div>
          <div style={{ fontFamily: T.sans, fontSize: 12, color: T.muted }}>{video.caption}</div>
        </div>
        <video src={video.url} controls style={{ width: "100%", display: "block", maxHeight: 240 }} />
      </div>
    );
  }

  // Generic link fallback for anything else
  return (
    <div style={Object.assign({}, base, { padding: "18px 22px", display: "flex", justifyContent: "space-between", alignItems: "center" })}>
      <div>
        <div style={{ fontFamily: T.sans, fontSize: 13, fontWeight: 700, color: T.dark, marginBottom: 4 }}>{video.title}</div>
        <div style={{ fontFamily: T.sans, fontSize: 12, color: T.muted }}>{video.caption}</div>
      </div>
      <a href={video.url} target="_blank" rel="noreferrer" style={{ background: T.accent, color: T.white, fontFamily: T.sans, fontSize: 13, fontWeight: 600, padding: "9px 18px", borderRadius: T.radiusSm, textDecoration: "none", whiteSpace: "nowrap", flexShrink: 0, marginLeft: 16 }}>Open Video</a>
    </div>
  );
}
