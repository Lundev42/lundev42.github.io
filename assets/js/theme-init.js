/*
 * Runs synchronously in <head>, before first paint.
 * - Marks the document as JS-enabled.
 * - Applies the saved colour theme, or the operating system preference, so
 *   the page never flashes the wrong colours, and gives the phone's own bars
 *   round the page the same colour.
 *
 * data-theme is a geological period: hadean, cambrian, devonian, cretaceous
 * or quaternary. data-mode is dark or light and drives the few styles shared
 * by all dark (hadean, cambrian, devonian, cretaceous) or light (quaternary)
 * themes.
 * Choices saved under the old names (dark, light, ...) are carried over.
 */
(function () {
  var root = document.documentElement;
  root.classList.add("js");

  // Arriving from another page with a section in the link (index.html#om-meg):
  // go straight to it instead of gliding down from the top. site.js lifts
  // this once the page has loaded, so in-page links glide again.
  if (location.hash) root.classList.add("arriving");
  // Opened anew at its top, the front page's photo covers About me, whose
  // mountains can wait until they are one picture (scene-paint.js). Not when
  // the browser may go back to where the reader was (reloading, going back).
  var how = window.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  if (!location.hash && how && how.type === "navigate") root.classList.add("from-top");

  var MODES = { hadean: "dark", cambrian: "dark", devonian: "dark", cretaceous: "dark", quaternary: "light" };
  var OLD = { dark: "cretaceous", light: "quaternary", white: "quaternary", green: "cambrian", purple: "hadean", natural: "devonian" };
  // browser UI colour (must match site.js)
  var UI_COLORS = { hadean: "#160c0a", cambrian: "#0c1612", devonian: "#17130e", cretaceous: "#0f1117", quaternary: "#d6dae1" };

  var theme = null;
  try { theme = localStorage.getItem("theme"); } catch (e) { /* storage unavailable */ }
  if (theme && Object.prototype.hasOwnProperty.call(OLD, theme)) theme = OLD[theme];

  if (!theme || !Object.prototype.hasOwnProperty.call(MODES, theme)) {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "quaternary" : "cretaceous";
  }
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-mode", MODES[theme]);
  var bars = document.querySelector('meta[name="theme-color"]');
  if (bars) bars.setAttribute("content", UI_COLORS[theme]);

  var lang = null;
  try { lang = localStorage.getItem("lang"); } catch (e) { /* storage unavailable */ }
  if (lang === "en" || lang === "nb") root.lang = lang;
})();
