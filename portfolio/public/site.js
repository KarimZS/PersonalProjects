// Loaded in <head> so a saved theme applies before the first paint. Everything else waits for the DOM.
// The page works fully without this script: it only adds the theme toggle, scroll-in and the terminal replay.
(function () {
  var root = document.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var saved = store.get("theme");
  if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.addEventListener("DOMContentLoaded", function () {
    // Theme toggle
    var btn = document.querySelector(".theme");
    if (btn) btn.addEventListener("click", function () {
      var current = root.getAttribute("data-theme") ||
        (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      var next = current === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      store.set("theme", next);
    });

    // Scroll-in: only elements that start below the fold get hidden, so nothing visible ever flashes.
    if (!reduced && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add("in"); e.target.classList.remove("pre"); io.unobserve(e.target); }
        });
      }, { rootMargin: "0px 0px -8% 0px" });
      document.querySelectorAll(".reveal").forEach(function (el) {
        if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add("pre"); io.observe(el); }
      });
    }

    // Terminal: reveal the agent run line by line, then offer a replay.
    var term = document.querySelector(".terminal");
    if (!term || reduced) return;
    var lines = term.querySelectorAll(".l");
    var replay = term.querySelector(".replay");
    var timers = [];
    function play() {
      timers.forEach(clearTimeout); timers = [];
      term.classList.add("playing");
      replay.style.visibility = "hidden";
      lines.forEach(function (l) { l.classList.remove("on"); });
      var t = 300;
      lines.forEach(function (l, i) {
        timers.push(setTimeout(function () { l.classList.add("on"); }, t));
        t += i === 0 ? 900 : i === lines.length - 2 ? 1000 : 650;
      });
      timers.push(setTimeout(function () { replay.style.visibility = "visible"; replay.tabIndex = 0; }, t));
    }
    replay.addEventListener("click", play);
    play();
  });
})();
