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
    if (a && window.va) window.va("event", { name: "call_click", data: { page: location.pathname } });
  });
})();
