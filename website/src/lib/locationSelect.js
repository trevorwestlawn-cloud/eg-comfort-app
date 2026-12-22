// The location selector's look, shared by the React pages (injected in the
// header's <style>) and the static pages (scripts/static-pages.mjs writes it
// into public/page.css between the LOCATION markers). One source, so the two
// can't drift. Markup: the Header in src/EGComfortWebsite.jsx and header() in
// scripts/static-pages.mjs; behaviour: the Header component and public/site.js.
//
//   .loc        header selector: .loc-btn (a link to /locations that opens
//               .loc-menu when JS runs) and .loc-menu (both locations + All)
//   .mloc       "Location" group at the top of the compact menu
//   .fmkts      footer "Locations:" line
//
// The button is 40px tall inside the 72px header, so the header height is
// unchanged. Below 1200px the button shows the short name ("Texas", "Las
// Vegas"); below 390px and between 561px and 719px the header has no room for
// it at all, and the compact menu's group stands in.

// SVG paths (24×24, stroke): map pin, caret.
export const PIN_PATH = "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z";
export const PIN_DOT = { cx: 12, cy: 10, r: 2.3 };
export const CARET_PATH = "m6 9 6 6 6-6";

export const LOCATION_CSS = `.loc{position:relative;flex-shrink:0}
.loc-btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,.12);color:#e2e8f0;font-size:13px;font-weight:600;line-height:1;text-decoration:none;white-space:nowrap;cursor:pointer}
.loc-btn:hover,.loc-btn[aria-expanded="true"]{color:#f8fafc;border-color:rgba(56,189,248,.45)}
.loc-btn svg{flex:none;display:block}
.loc-pin{color:#38bdf8}
.loc-caret{color:#94a3b8;transition:transform .15s}
.loc-btn[aria-expanded="true"] .loc-caret{transform:rotate(180deg)}
.loc-short{display:none}
.loc-menu{position:absolute;right:0;top:calc(100% + 10px);min-width:260px;background:rgba(13,17,23,.98);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:6px;box-shadow:0 18px 40px rgba(0,0,0,.45);z-index:120}
.loc-menu[hidden]{display:none}
.loc-menu a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;color:#cbd5e1;text-decoration:none;font-size:14.5px;font-weight:600;line-height:1.3;white-space:nowrap}
.loc-menu a small{display:block;color:#8291a7;font-size:12px;font-weight:500}
.loc-menu a:hover,.loc-menu a:focus{background:rgba(56,189,248,.1);color:#f8fafc;outline:none}
.loc-menu a:focus-visible{outline:2px solid #38bdf8;outline-offset:-2px}
.loc-menu a[aria-checked="true"]{color:#f8fafc}
.loc-ck{flex:none;width:16px;color:#84cc16;font-weight:700;text-align:center}
.loc-menu a[aria-checked="true"] .loc-ck::before{content:"✓"}
.loc-menu a.loc-all{color:#38bdf8;font-weight:500}
.loc-sep{height:1px;background:rgba(255,255,255,.08);margin:4px 8px}
.mloc{min-width:250px;border-bottom:1px solid rgba(255,255,255,.08);padding:6px 0 12px}
.mloc-h{margin:4px 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#8291a7;font-weight:600}
.mloc a.mloc-row{display:flex;align-items:center;gap:12px;min-height:58px;padding:9px 12px;margin:0 0 8px;border:1px solid rgba(255,255,255,.12);border-radius:12px;color:#e2e8f0;font-size:15px;font-weight:600;line-height:1.3;white-space:normal;text-decoration:none}
.mloc a.mloc-row:last-child{margin-bottom:0;border-bottom:1px solid rgba(255,255,255,.12)}
.mloc a.mloc-row svg{flex:none}
.mloc a.mloc-row small{display:block;color:#8291a7;font-size:12.5px;font-weight:500}
.mloc a.mloc-row[aria-current]{border-color:rgba(132,204,22,.5);background:rgba(132,204,22,.07);color:#f8fafc}
.mloc-cur{margin-left:auto;flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#84cc16;color:#0d1117;font-size:13px;font-weight:800}
.fmkts .fmkts-h{color:#8291a7}
.fmkts .fmkts-dot{color:#475569;padding:0 2px}
.fmkts a[aria-current]{color:#f8fafc}
@media(max-width:389px){.loc{display:none}}
@media(min-width:561px) and (max-width:719px){.loc{display:none}}
@media(max-width:1199px){.loc-name{display:none}.loc-short{display:inline}}
@media(max-width:560px){.loc-btn{padding:0 7px;gap:4px;font-size:12.5px}}`;
