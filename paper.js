/* Behaviour for the paper sections only. Owned by the paper builder. Loads after flow.js. */
(function () {
  "use strict";
  var html = document.documentElement;

  // The letter arrives once, like a sheet laid down on the desk. Animated page only (flow.js has already
  // switched the page to "still" if the motion libraries are missing); the still page leaves it sitting there.
  var sheet = document.getElementById("sheet");
  if (!sheet || !html.classList.contains("js") || !("IntersectionObserver" in window)) return;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  sheet.classList.add("pl-wait");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      // already scrolled past it (a jump to pricing): just show it, no animation behind the reader's back
      if (!e.isIntersecting && e.boundingClientRect.bottom < 0) { sheet.classList.add("pl-now"); io.disconnect(); return; }
      if (!e.isIntersecting) return;
      sheet.classList.add("pl-in");
      io.disconnect();
    });
  }, { rootMargin: "0px 0px -12% 0px", threshold: 0 });
  io.observe(sheet);
})();
