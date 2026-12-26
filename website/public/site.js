// Shared behaviour for the static pages: compact menu, location selector, call-click analytics, footer year.
(function () {
  var yr = document.getElementById("yr");
  if (yr) yr.textContent = new Date().getFullYear();

  // Compact menu (<details class="mnav">): close on Escape, outside click or link click.
  // While open, the page behind it doesn't scroll and focus moves to the first item.
  var menu = document.querySelector("details.mnav");
  if (menu) {
    var summary = menu.querySelector("summary");
    var root = document.documentElement;
    var sync = function () {
      summary.setAttribute("aria-expanded", menu.open ? "true" : "false");
      root.style.overflow = menu.open ? "hidden" : "";
      document.body.style.overflow = menu.open ? "hidden" : "";
    };
    sync();
    menu.addEventListener("toggle", function () {
      sync();
      var first = menu.open && menu.querySelector(".mnav-panel a");
      if (first) first.focus();
    });
    summary.addEventListener("click", function () { if (menu.open) summary.focus(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.open) { menu.open = false; summary.focus(); }
    });
    document.addEventListener("click", function (e) {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
    menu.querySelectorAll(".mnav-panel a").forEach(function (a) {
      a.addEventListener("click", function () { menu.open = false; });
    });
  }

  // Location selector (header): without JS the button is a link to /locations;
  // here it opens a small menu. Esc or Tab closes it (Esc returns focus to the
  // button), arrow keys / Home / End move through the items.
  var lb = document.getElementById("loc-btn"), lm = document.getElementById("loc-menu");
  if (lb && lm) {
    var items = function () { return Array.prototype.slice.call(lm.querySelectorAll("a")); };
    var isOpen = function () { return !lm.hidden; };
    var setOpen = function (on, focus) {
      lm.hidden = !on;
      lb.setAttribute("aria-expanded", on ? "true" : "false");
      if (on) {
        var all = items(), cur = lm.querySelector('[aria-checked="true"],[aria-current="page"]');
        (focus === "last" ? all[all.length - 1] : cur || all[0]).focus();
      } else if (focus) lb.focus();
    };
    lb.addEventListener("click", function (e) { e.preventDefault(); setOpen(!isOpen(), isOpen() ? "button" : "first"); });
    lb.addEventListener("keydown", function (e) {
      if (e.key === " " || e.key === "ArrowDown") { e.preventDefault(); setOpen(true, "first"); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setOpen(true, "last"); }
    });
    lm.addEventListener("keydown", function (e) {
      var all = items(), i = all.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length].focus(); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); all[e.key === "Home" ? 0 : all.length - 1].focus(); }
      else if (e.key === "Tab") setOpen(false);
      else if (e.key === " ") { e.preventDefault(); document.activeElement.click(); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) { e.preventDefault(); setOpen(false, "button"); } });
    document.addEventListener("click", function (e) { if (isOpen() && !lb.contains(e.target) && !lm.contains(e.target)) setOpen(false); });
  }

  // A picked location (selector, compact menu, /locations) is remembered so
  // /locations can highlight it. Never used to redirect.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-loc]");
    if (!a) return;
    try { localStorage.setItem("egc_market", a.getAttribute("data-loc")); } catch { /* storage off */ }
  });

  // Vercel Web Analytics custom event for phone-number clicks.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (a && window.va) window.va("event", { name: "call_click", data: { page: location.pathname, market: location.pathname.indexOf("/las-vegas") === 0 ? "NV" : "TX" } });
  });
})();

// Sticky bar (.mbar, phones only): steps aside while a form on the page is on
// screen (e.g. #partner-form), so it never covers the fields, the submit button
// or the status/error line. Same IntersectionObserver approach as the React
// pages (Shell in src/EGComfortWebsite.jsx).
(function () {
  var bar = document.querySelector(".mbar");
  var forms = Array.prototype.slice.call(document.querySelectorAll("main form"));
  if (!bar || !forms.length || typeof IntersectionObserver === "undefined") return;
  var seen = new Map();
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { seen.set(e.target, e.isIntersecting); });
    var off = Array.from(seen.values()).some(Boolean);
    bar.classList.toggle("mbar-off", off);
    if (off) { bar.setAttribute("aria-hidden", "true"); bar.setAttribute("inert", ""); }
    else { bar.removeAttribute("aria-hidden"); bar.removeAttribute("inert"); }
  }, { threshold: 0 });
  forms.forEach(function (f) { io.observe(f); });
})();

// Click-to-load YouTube: <div class="video" data-yt="ID" data-title="…" data-name="process">
(function () {
  document.querySelectorAll(".video[data-yt]").forEach(function (v) {
    var b = v.querySelector("button");
    if (!b) return;
    b.addEventListener("click", function () {
      if (window.va) window.va("event", { name: "video_play", data: { video: v.dataset.name || v.dataset.yt, location: location.pathname } });
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + v.dataset.yt + "?autoplay=1&rel=0&playsinline=1&cc_load_policy=1";
      f.title = v.dataset.title || "Video";
      f.allow = "autoplay; encrypted-media; picture-in-picture";
      f.allowFullscreen = true;
      v.innerHTML = "";
      v.appendChild(f);
      f.focus();
    });
  });
})();

// Open a <details> question when the URL points at it (e.g. /faq#warranty).
(function () {
  var open = function () {
    var id = decodeURIComponent(location.hash.slice(1));
    var d = id && document.getElementById(id);
    if (d && d.tagName === "DETAILS") { d.open = true; d.scrollIntoView(); }
  };
  open();
  window.addEventListener("hashchange", open);
})();

// Pages both markets share (/results, /privacy, /terms, /hvac-partners,
// /locations, 404: <header data-shared>). The HTML is Texas. When the
// visitor's saved location (egc_market) is Las Vegas, the header, menu and
// sticky-bar phone become the Las Vegas number and every "Get your price"
// link (/#price, /?systems=N#price) goes to /las-vegas#price instead. Links
// tied to one location (data-loc, e.g. the /locations cards) and the footer's
// list of both locations are left alone. Without JS, everything stays Texas.
(function () {
  var h = document.querySelector("header[data-shared]");
  if (!h) return;
  var m = null;
  try { m = localStorage.getItem("egc_market"); } catch { m = null; }
  if (m !== "NV") return;
  var tel = h.getAttribute("data-nv-tel"), nv = h.getAttribute("data-nv-phone"), tx = h.getAttribute("data-tx-phone");
  document.querySelectorAll('header a[href^="tel:"], .mbar a[href^="tel:"]').forEach(function (a) {
    a.setAttribute("href", "tel:" + tel);
    if (tx && a.textContent.indexOf(tx) >= 0) a.textContent = a.textContent.replace(tx, nv);
  });
  document.querySelectorAll('a[href^="/#price"], a[href^="/?"]').forEach(function (a) {
    var href = a.getAttribute("href");
    if (a.hasAttribute("data-loc") || !/^\/(\?[^#]*)?#price$/.test(href)) return;
    a.setAttribute("href", "/las-vegas" + href.slice(1));
  });
})();
