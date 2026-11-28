/* Vedic Space · Kalāḥ. Toolbar shadow on scroll and the light/dark switch shared with every Vedic Space site. */
(function(){
  var topbar = document.getElementById("topbar");
  function onScroll(){ if (topbar) topbar.classList.toggle("scrolled", window.scrollY > 4); }
  window.addEventListener("scroll", onScroll, {passive: true}); onScroll();

  // light / dark, shared with every Vedic Space site (localStorage "vs-theme")
  var mq = window.matchMedia("(prefers-color-scheme: dark)");
  function effective(){ var t = document.documentElement.getAttribute("data-theme"); return t || (mq.matches ? "dark" : "light"); }
  function paint(){
    var m = effective(), label = m === "dark" ? "Switch to light mode" : "Switch to dark mode";
    document.querySelectorAll("[data-theme-toggle]").forEach(function(b){
      b.setAttribute("data-mode", m); b.setAttribute("aria-label", label); b.title = label; });
  }
  document.addEventListener("click", function(e){
    if (!e.target.closest("[data-theme-toggle]")) return;
    var next = effective() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("vs-theme", next); } catch(err) {}
    paint();
  });
  if (mq.addEventListener) mq.addEventListener("change", paint);
  paint();
})();
