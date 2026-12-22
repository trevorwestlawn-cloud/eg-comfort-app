// Shared behaviour for the static pages: compact menu, call-click analytics, footer year.
(function () {
  var yr = document.getElementById("yr");
  if (yr) yr.textContent = new Date().getFullYear();

  // Compact menu (<details class="mnav">): close on Escape, outside click or link click.
  var menu = document.querySelector("details.mnav");
  if (menu) {
    var summary = menu.querySelector("summary");
    var sync = function () { summary.setAttribute("aria-expanded", menu.open ? "true" : "false"); };
    sync();
    menu.addEventListener("toggle", sync);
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

  // Vercel Web Analytics custom event for phone-number clicks.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (a && window.va) window.va("event", { name: "call_click", data: { page: location.pathname, market: location.pathname.indexOf("/las-vegas") === 0 ? "NV" : "TX" } });
  });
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
