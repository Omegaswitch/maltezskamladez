// The look of Správa: light, dark, or the same as the device. Loaded in <head> before anything is drawn, so the wrong look never flashes (the CSP allows no script inside the page).
// The choice is kept in this browser only: a bright office and a phone at night want different ones. admin/src/theme.ts is its other half.
(function () {
  var KEY = "sprava-theme", root = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)"), now;
  function read() { try { var v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "device"; } catch (e) { return "device"; } }
  function apply() {
    var next = now === "device" ? (mq.matches ? "dark" : "light") : now;
    if (root.dataset.theme === next) return;
    root.setAttribute("data-switching", ""); root.dataset.theme = next;
    getComputedStyle(root).color;  // all colours change in one frame, without the fading of single parts
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.removeAttribute("data-switching"); }); });
  }
  // seen by somebody: the old look fades into the new one as one picture (styles.css, ::view-transition), instead of in one hard step
  function tell() {
    var change = function () { apply(); dispatchEvent(new Event("themechange")); }, next = now === "device" ? (mq.matches ? "dark" : "light") : now;
    if (!document.startViewTransition || document.hidden || root.dataset.theme === next || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
    document.startViewTransition(change).finished.catch(function () {});
  }
  now = read(); apply();
  window.spravaTheme = { get: function () { return now; }, set: function (v) { now = v; try { v === "device" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, v); } catch (e) { /* storage unavailable */ } tell(); } };
  mq.addEventListener("change", function () { if (now === "device") tell(); });  // follows the device at once, and never becomes a choice
  addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) { now = read(); tell(); } });  // the other tabs
})();
