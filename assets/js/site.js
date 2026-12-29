/*
 * Shared behaviour for every page:
 *   - Norwegian/English translations (strings live in each page's
 *     <script type="application/json" id="i18n-data"> block)
 *   - colour theme picker (geological periods: hadean, cambrian, devonian, cretaceous, quaternary)
 *   - active section highlighting in the navigation
 *   - short explanations for glossary terms (bacheloroppgave.html)
 *   - mobile (hamburger) menu
 *
 * Plain ES5, no dependencies, no inline event handlers (keeps the
 * Content-Security-Policy strict: script-src 'self').
 */
(function () {
  "use strict";

  var root = document.documentElement;

  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ }
  }

  function forEach(list, fn) {
    Array.prototype.forEach.call(list, fn);
  }

  /* ── Touch screens ── */
  // A click or tap anywhere. iPhones send no click for a tap on plain text
  // or an empty spot, so there the finger lifting is what counts (a finger
  // that scrolls the page ends in pointercancel instead).
  function onPress(fn) {
    document.addEventListener("click", fn);
    document.addEventListener("pointerup", function (e) {
      if (e.pointerType !== "mouse") fn(e);
    });
  }

  // iPhones show the pressed look of a button (:active) only on a page that
  // listens for touches.
  document.addEventListener("touchstart", function () {}, { passive: true });

  // The page menu and the colour menu: opening one closes the other.
  var closeOpenMenu = null;
  function menuOpens(close) {
    if (closeOpenMenu && closeOpenMenu !== close) closeOpenMenu();
    closeOpenMenu = close;
  }

  /* ── Translations ── */
  var translations = {};
  var dataEl = document.getElementById("i18n-data");
  if (dataEl) {
    try {
      translations = JSON.parse(dataEl.textContent);
    } catch (e) {
      if (window.console) console.error("Could not parse translations", e);
    }
  }

  function currentDict() {
    return translations[root.lang] || translations.nb || {};
  }

  function setMeta(selector, value) {
    var el = document.querySelector(selector);
    if (el && value) el.setAttribute("content", value);
  }

  // parts of a page that build text in code (the glossary pop-ups)
  // redraw themselves when the language changes
  var langHooks = [];

  function setLanguage(lang) {
    var dict = translations[lang];
    if (!dict) return;

    root.lang = lang;
    storageSet("lang", lang);

    if (dict["page.title"]) document.title = dict["page.title"];
    setMeta('meta[name="description"]', dict["meta.description"]);
    setMeta('meta[property="og:title"]', dict["page.title"]);
    setMeta('meta[property="og:description"]', dict["meta.description"]);
    setMeta('meta[property="og:locale"]', lang === "en" ? "en_US" : "nb_NO");
    setMeta('meta[property="og:locale:alternate"]', lang === "en" ? "nb_NO" : "en_US");

    forEach(document.querySelectorAll("[data-i18n]"), function (el) {
      var value = dict[el.getAttribute("data-i18n")];
      if (value != null) el.textContent = value;
    });

    // Only used for static, author-written strings that contain markup
    // (links, line breaks, the course table). Never feed user input here.
    forEach(document.querySelectorAll("[data-i18n-html]"), function (el) {
      var value = dict[el.getAttribute("data-i18n-html")];
      if (value != null) el.innerHTML = value;
    });

    forEach(document.querySelectorAll("[data-i18n-alt]"), function (el) {
      var value = dict[el.getAttribute("data-i18n-alt")];
      if (value != null) el.alt = value;
    });

    forEach(document.querySelectorAll("[data-i18n-aria-label]"), function (el) {
      var value = dict[el.getAttribute("data-i18n-aria-label")];
      if (value != null) el.setAttribute("aria-label", value);
    });

    langHooks.forEach(function (fn) { fn(lang); });
  }

  var langToggle = document.querySelector(".lang-toggle");
  if (langToggle) {
    langToggle.addEventListener("click", function () {
      setLanguage(root.lang === "en" ? "nb" : "en");
    });
  }

  var savedLang = storageGet("lang");
  setLanguage(savedLang && translations[savedLang] ? savedLang : (root.lang in translations ? root.lang : "nb"));

  /* ── Colour theme picker ── */
  (function () {
    var toggle = document.getElementById("theme-toggle");
    var menu = document.getElementById("theme-menu");
    if (!toggle || !menu) return;

    // Theme → light/dark mode (must match theme-init.js) and browser UI colour
    var MODES = { hadean: "dark", cambrian: "dark", devonian: "dark", cretaceous: "dark", quaternary: "light" };
    var UI_COLORS = { hadean: "#160c0a", cambrian: "#0c1612", devonian: "#17130e", cretaceous: "#0f1117", quaternary: "#d6dae1" };
    var OLD = { dark: "cretaceous", light: "quaternary", white: "quaternary", green: "cambrian", purple: "hadean", natural: "devonian" };
    var options = menu.querySelectorAll(".theme-option");
    var picker = toggle.parentNode;

    function isTheme(value) {
      return !!value && Object.prototype.hasOwnProperty.call(MODES, value);
    }

    function applyTheme(theme, persist) {
      if (!isTheme(theme)) theme = "cretaceous";
      root.setAttribute("data-theme", theme);
      root.setAttribute("data-mode", MODES[theme]);
      if (persist) storageSet("theme", theme);
      setMeta('meta[name="theme-color"]', UI_COLORS[theme]);
      forEach(options, function (option) {
        option.setAttribute("aria-pressed", option.getAttribute("data-theme-value") === theme ? "true" : "false");
      });
    }

    function isOpen() {
      return toggle.getAttribute("aria-expanded") === "true";
    }

    function shut() {
      setOpen(false);
    }

    function setOpen(open, returnFocus) {
      if (open) menuOpens(shut);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      menu.classList.toggle("open", open);
      if (open) {
        (menu.querySelector('[aria-pressed="true"]') || options[0]).focus();
      } else if (returnFocus) {
        toggle.focus();
      }
    }

    toggle.addEventListener("click", function () {
      setOpen(!isOpen());
    });

    forEach(options, function (option) {
      option.addEventListener("click", function () {
        applyTheme(option.getAttribute("data-theme-value"), true);
        setOpen(false, true);
      });
    });

    // Escape closes the menu, arrow keys / Home / End move between themes
    picker.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false, true);
        return;
      }
      var list = Array.prototype.slice.call(options);
      var index = list.indexOf(document.activeElement);
      var next = null;
      if (e.key === "ArrowDown") next = list[(index + 1) % list.length];
      else if (e.key === "ArrowUp") next = list[(index - 1 + list.length) % list.length];
      else if (e.key === "Home") next = list[0];
      else if (e.key === "End") next = list[list.length - 1];
      if (next) {
        e.preventDefault();
        next.focus();
      }
    });

    // Close when focus or a click moves elsewhere
    onPress(function (e) {
      if (isOpen() && !picker.contains(e.target)) setOpen(false);
    });
    picker.addEventListener("focusout", function (e) {
      if (isOpen() && e.relatedTarget && !picker.contains(e.relatedTarget)) setOpen(false);
    });

    // theme-init.js already picked saved > system preference > Kritt.
    // Only an explicit choice is persisted, so visitors who never choose
    // keep following their operating system setting. A choice saved under
    // an old theme name is stored again under its new name.
    var saved = storageGet("theme");
    if (saved && Object.prototype.hasOwnProperty.call(OLD, saved)) {
      applyTheme(OLD[saved], true);
    } else {
      applyTheme(isTheme(saved) ? saved : root.getAttribute("data-theme"), false);
    }
  })();

  /* Re-enable transitions once the initial theme is in place */
  requestAnimationFrame(function () {
    document.body.classList.remove("no-transition");
  });

  /* ── Where "Om meg" belongs in the page ──
     The front picture lifts off "Om meg" while that section stands still
     under it (.front in index.html, position: sticky), so the section's own
     box says where it waits, not where in the page it is. What the menu needs
     is its resting place: it ends where the block of the two ends. "stay" is
     how much further up the picture's edge is by then, for the section stands
     still a little longer than the picture takes to go. Every other section
     is where its box says. */
  function restingBox(section) {
    var r = section.getBoundingClientRect();
    var front = section.id === "om-meg" ? section.closest(".front") : null;
    var bottom = front ? front.getBoundingClientRect().bottom : r.bottom;
    var stay = front ? bottom - r.height - front.querySelector("#hjem").getBoundingClientRect().bottom : 0;
    return { top: bottom - r.height, bottom: bottom, height: r.height, stay: stay };
  }

  /* ── Active nav highlighting (in-page links only) ── */
  (function () {
    var sections = document.querySelectorAll("section[id]");
    var navLinks = document.querySelectorAll('nav ul a[href^="#"]');
    if (!sections.length || !navLinks.length) return;

    var scrollLocked = false;
    var unlockTimer = null;

    var linkedIds = {};
    forEach(navLinks, function (link) { linkedIds[link.getAttribute("href").substring(1)] = true; });

    var activeId = null;
    function setActive(id) {
      if (id === activeId) return; // (asked on every step of the scrolling)
      activeId = id;
      forEach(navLinks, function (link) {
        var isActive = link.getAttribute("href") === "#" + id;
        link.classList.toggle("nav-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    // Work out the current section from scratch on every scroll, in both
    // directions: it is the last section whose top has passed a line 30 %
    // down the viewport (or the last section once the page bottom is
    // reached). A section without its own nav link (Kontakt) keeps the
    // link of the nearest section above it highlighted.
    function update() {
      if (scrollLocked) return;
      var line = window.innerHeight * 0.3;
      var index = 0;
      for (var i = 0; i < sections.length; i++) {
        var r = restingBox(sections[i]);
        if (r.top - r.stay <= line) index = i;
      }
      if ((window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 2)) {
        index = sections.length - 1;
      }
      while (index > 0 && !linkedIds[sections[index].id]) index--;
      setActive(sections[index].id);
    }

    // Highlight a clicked link immediately and pause tracking while the
    // smooth scroll is running.
    forEach(navLinks, function (link) {
      link.addEventListener("click", function () {
        setActive(link.getAttribute("href").substring(1));
        scrollLocked = true;
        clearTimeout(unlockTimer);
        unlockTimer = setTimeout(function () { scrollLocked = false; update(); }, 800);
      });
    });

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        update();
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // Arriving from another page at a section (index.html#bakgrunn): the
    // page starts at its top and only jumps to the section a moment later,
    // so working it out from the scroll would light Hjem first and then
    // the section. Light the section's link at once and keep to it until
    // the page has settled there (or the visitor scrolls on their own).
    var arriving = location.hash.length > 1 && linkedIds[location.hash.substring(1)] && document.getElementById(location.hash.substring(1));
    if (arriving) {
      setActive(location.hash.substring(1));
      scrollLocked = true;
      var release = function () {
        if (!scrollLocked) return;
        clearTimeout(unlockTimer);
        scrollLocked = false;
        ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (ev) { window.removeEventListener(ev, release); });
        update();
      };
      ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (ev) { window.addEventListener(ev, release, { passive: true }); });
      var settle = function () { unlockTimer = setTimeout(release, 900); };
      if (document.readyState === "complete") settle(); else window.addEventListener("load", settle);
    } else {
      update();
    }
  })();

  /* ── The drifting light behind Bakgrunn ──
     The four pools of light are wider than the window and lie over each
     other under a mask as tall as the section: moved by the browser itself,
     all of that was put together again for every frame, 60 times a second,
     and held the scrolling back. Here the same light is painted small, an
     eighth of its size (it is so soft that nothing of it is lost), and the
     browser only has to stretch one little picture. It drifts a few pixels
     a second, so a dozen paintings a second are plenty. Where the pools lie,
     how big they are and their colours still come from the page's CSS.
     In a wide window the picture has the ground the light falls on in it as
     well: the page's colour and gradient and the section's own. Nothing can
     be seen through it then, so the browser leaves out those two, each as
     large as the window, in every frame. (The ground is painted once, at a
     quarter of its size: at an eighth, the dots that soften the steps between
     two dark colours would be large enough to be seen.)
     Without this script, and for readers who want less motion, the CSS's own
     pools are shown. */
  (function () {
    var box = document.querySelector("#bakgrunn > .aurora");
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!box || !calm || !window.IntersectionObserver || !window.ResizeObserver) return;
    var SMALL = 8, GROUND = 4, EVERY = 80;
    // seconds one way, seconds into it at the start, the tilt, the colour
    // (as aurora-drift has them in index.html)
    var DRIFT = [[34, 0, 0, 1], [41, 14, -14, 3], [47, 6, 0, 2], [38, 22, 0, 1]];
    // where the drift has come to: across and down (in the pool's own widths
    // and heights) and its size, at the start, half way and at the end
    var PATH = [[0, 0, 1], [-0.06, 0.05, 1.1], [0.05, -0.04, 0.94]];
    // (not where the computer's own colours take the place of the page's, as
    // in Windows' high contrast)
    var wide = window.matchMedia("(min-width: 769px) and (forced-colors: none)");
    var canvas = null, ctx = null, light = null, soil = null, pools = null, ground = null, seen = false, timer = 0;

    // the gradients in an element's background, the lowest first: where each
    // begins and ends, in px down from the section's top, and its colours.
    // null if they are not written as expected here
    function gradients(el) {
      var css = getComputedStyle(el), r = el.getBoundingClientRect(), y = r.top - box.getBoundingClientRect().top;
      if (css.backgroundImage === "none") return [];
      var sizes = css.backgroundSize.split(","), places = css.backgroundPosition.split(",");
      var all = css.backgroundImage.split(/,\s*(?=linear-gradient)/).map(function (g, i) {
        var stops = [], m, re = /((?:rgba?|oklab|color)\([^()]*\))\s+(-?[\d.]+)px/g;
        while ((m = re.exec(g))) stops.push([m[1], +m[2]]);
        // (one size for all of them is written once)
        var size = parseFloat(sizes[i % sizes.length].trim().split(" ")[1]);
        var place = parseFloat(places[i % places.length].trim().split(" ")[1]);
        if (stops.length < 2 || isNaN(size) || isNaN(place)) return null;
        var from = y + (r.height - size) * place / 100, up = /^linear-gradient\(to top/.test(g);
        // (faded out: the colour before it, not black)
        stops.forEach(function (s, q) {
          if (q && /^rgba\(0, 0, 0, 0\)$/.test(s[0])) s[0] = stops[q - 1][0].replace(/[\d.]+\)$/, "0)");
        });
        return { top: from, size: size, start: up ? from + size : from, end: up ? from : from + size, stops: stops };
      });
      return all.indexOf(null) < 0 ? all.reverse() : null;
    }
    function groundNow() {
      try {
        var a = gradients(document.body), b = gradients(box.parentNode), all = a && b && a.concat(b);
        (all || []).forEach(function (g) {
          g.fill = ctx.createLinearGradient(0, g.start, 0, g.end);
          g.stops.forEach(function (s) { g.fill.addColorStop(Math.min(1, s[1] / g.size), s[0]); });
        });
        return all;
      } catch (e) { return null; } // (a browser that does not know these colours on a canvas)
    }

    // a canvas for the light, with the ground under it or see-through (which
    // of the two is settled for good when a canvas is made)
    function lay(whole) {
      var was = canvas;
      function other() { return document.createElement("canvas").getContext("2d"); }
      canvas = document.createElement("canvas");
      ctx = canvas.getContext("2d", { alpha: !whole });
      light = whole ? other() : ctx;
      soil = whole ? other() : null;
      if (was) box.replaceChild(canvas, was); else box.appendChild(canvas);
      return !!ctx;
    }

    // ease-in-out, cubic-bezier(0.42, 0, 0.58, 1)
    function ease(x) {
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 18; i++) {
        t = (lo + hi) / 2;
        if (3 * (1 - t) * (1 - t) * t * 0.42 + 3 * (1 - t) * t * t * 0.58 + t * t * t < x) lo = t; else hi = t;
      }
      return t * t * (3 - 2 * t);
    }

    function measure() {
      var w = box.offsetWidth, h = box.offsetHeight;
      if (!w || !h) { pools = null; return; }
      var had = !!ground;
      ground = wide.matches ? groundNow() : null;
      if (!!ground !== had) lay(!!ground);
      light.canvas.width = Math.ceil(w / SMALL);
      light.canvas.height = Math.ceil(h / SMALL);
      if (ground) {
        canvas.width = soil.canvas.width = Math.ceil(w / GROUND);
        canvas.height = soil.canvas.height = Math.ceil(h / GROUND);
      }
      var css = getComputedStyle(box);
      pools = Array.prototype.map.call(box.querySelectorAll("span"), function (el, i) {
        var d = DRIFT[i];
        var colour = css.getPropertyValue("--aurora-" + d[3]).trim();
        return {
          w: el.offsetWidth, h: el.offsetHeight,
          x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2,
          time: d[0], into: d[1], turn: d[2] * Math.PI / 180,
          colour: colour, gone: colour.replace(/[\d.]+\s*\)$/, "0)")
        };
      });
    }

    // the light by itself
    function shine() {
      var g = light, w = g.canvas.width, h = g.canvas.height, kx = w / box.offsetWidth, ky = h / box.offsetHeight;
      var now = performance.now() / 1000;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, w, h);
      pools.forEach(function (p) {
        var at = ((now + p.into) / p.time) % 2;
        if (at > 1) at = 2 - at;                      // there and back again
        var leg = at < 0.5 ? 0 : 1, k = ease(at * 2 - leg);
        var a = PATH[leg], b = PATH[leg + 1];
        var mix = function (i) { return a[i] + (b[i] - a[i]) * k; };
        g.setTransform(kx, 0, 0, ky, 0, 0);
        g.translate(p.x, p.y);
        g.rotate(p.turn);
        g.translate(mix(0) * p.w, mix(1) * p.h);
        g.scale(mix(2) * p.w / 2, mix(2) * p.h / 2);
        var pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        pool.addColorStop(0, p.colour);
        pool.addColorStop(1, p.gone);
        g.fillStyle = pool;
        g.fillRect(-1, -1, 2, 2);
      });
      // fading out at the top and the foot, as the mask in the CSS does
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "destination-in";
      var fade = g.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(0, "rgba(0, 0, 0, 0)");
      fade.addColorStop(0.14, "#000");
      fade.addColorStop(0.86, "#000");
      fade.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = fade;
      g.fillRect(0, 0, w, h);
    }

    // the ground by itself: the page's colour, and the gradients on it
    function dig(colour) {
      ground.colour = colour;
      soil.setTransform(1, 0, 0, soil.canvas.height / box.offsetHeight, 0, 0);
      soil.fillStyle = colour;
      soil.fillRect(0, 0, soil.canvas.width, box.offsetHeight);
      ground.forEach(function (g) {
        soil.fillStyle = g.fill;
        soil.fillRect(0, g.top, soil.canvas.width, g.size);
      });
    }

    function paint() {
      if (!pools) return;
      shine();
      if (!ground) return;
      // (the page's colour as it is now: it eases over to a new theme's)
      var colour = getComputedStyle(document.body).backgroundColor;
      if (colour !== ground.colour) dig(colour);
      ctx.drawImage(soil.canvas, 0, 0);
      ctx.drawImage(light.canvas, 0, 0, canvas.width, canvas.height);
    }

    // in a new theme: at once, and on until the page's colour has come over
    var over = 0;
    function recolour() {
      var going = performance.now() < over;
      over = performance.now() + 400;
      measure();
      paint();
      if (!going) requestAnimationFrame(function on() {
        paint();
        if (ground && performance.now() < over) requestAnimationFrame(on);
      });
    }

    function run() {
      clearInterval(timer);
      timer = 0;
      var on = !calm.matches;
      box.classList.toggle("is-painted", on);
      if (!on) return;
      measure();
      paint();
      if (seen) timer = setInterval(function () { if (!document.hidden) paint(); }, EVERY);
    }

    if (!lay(false)) { box.removeChild(canvas); return; }
    run();
    // (the page's own gradient lies at its foot: it moves with the page's height)
    var sizes = new ResizeObserver(function () { if (!calm.matches) { measure(); paint(); } });
    sizes.observe(box);
    sizes.observe(document.body);
    new MutationObserver(function () { if (!calm.matches) recolour(); })
      .observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    new IntersectionObserver(function (entries) {
      seen = entries[entries.length - 1].isIntersecting;
      run();
    }, { rootMargin: "100px 0px" }).observe(box);
    [calm, wide].forEach(function (m) { if (m.addEventListener) m.addEventListener("change", run); });
  })();

  /* ── Mountain names over the About picture ── */
  (function () {
    var section = document.getElementById("om-meg");
    var svg = section && section.querySelector(".about-peaks");
    var groups = section ? section.querySelectorAll(".peak-group") : [];
    if (!svg || !groups.length || !svg.getScreenCTM) return;

    var open = {};      // groups whose peak names are showing (any number)
    var hovered = null;

    function outlines() {
      forEach(section.querySelectorAll(".peak-outline"), function (path) {
        var name = path.getAttribute("data-group");
        path.classList.toggle("is-on", !!open[name] || hovered === name);
      });
    }

    function toggle(g, on) {
      var name = g.getAttribute("data-group");
      if (on) open[name] = true; else delete open[name];
      g.classList.toggle("is-open", on);
      g.querySelector(".peak-group-name").setAttribute("aria-expanded", on ? "true" : "false");
      outlines();
    }

    // Simple geometry for laying out the names.
    function hitBox(a, b, pad) {
      return a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad;
    }
    function cross(p1, p2, p3, p4) {
      function o(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
      return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
    }
    function lineHitsBox(p, q, r0, pad) {
      pad = pad || 0;
      var r = { l: r0.l - pad, r: r0.r + pad, t: r0.t - pad, b: r0.b + pad };
      var inside = function (pt) { return pt.x > r.l && pt.x < r.r && pt.y > r.t && pt.y < r.b; };
      if (inside(p) || inside(q)) return true;
      var c = [{ x: r.l, y: r.t }, { x: r.r, y: r.t }, { x: r.r, y: r.b }, { x: r.l, y: r.b }];
      for (var i = 0; i < 4; i++) if (cross(p, q, c[i], c[(i + 1) % 4])) return true;
      return false;
    }

    // Each peak's name goes a little above its own top. Every name has a
    // set of possible spots (straight above, a step or more higher, a little
    // to either side). A spot costs more the longer its line is, and much
    // more if the name covers another name, its line passes through or close
    // to another name, crosses another line, runs in front of a mountain or
    // swaps places with a neighbouring peak's name.
    function spots(it, lead, width) {
      var list = [];
      var tip = { x: it.sx, y: it.sy - 3 };
      // heights in half steps of a name's own height above its top,
      // plus a hand-set data-lift between those steps (e.g. 0.25)
      var ks = [];
      for (var q = 0; q <= 4; q += 0.5) ks.push(q);
      if (it.pinned && it.lift % 0.5) ks.push(it.lift);
      for (var ki = 0; ki < ks.length; ki++) {
        var k = ks[ki], ideal = it.ideal;
        if (ki >= 9) {
          // a name lifted between steps keeps the line length it would
          // have had at its usual height: it moves up and a little inwards
          var len0 = Math.sqrt((it.ideal - it.sx) * (it.ideal - it.sx) + lead * lead);
          var up = lead + k * (it.h + 4);
          var side = Math.sqrt(Math.max(0, len0 * len0 - up * up));
          ideal = it.sx + (it.ideal < it.sx ? -side : side);
        }
        for (var s = 0; s <= 24; s++) {
          var dx = (s % 2 ? 1 : -1) * Math.ceil(s / 2) * it.w * 0.15;
          var x = Math.min(Math.max(ideal + dx, it.w / 2 + 8), width - it.w / 2 - 8);
          var y = it.sy - lead - k * (it.h + 4);
          var len = Math.sqrt((x - it.sx) * (x - it.sx) + (y - it.sy) * (y - it.sy));
          var cut = len > 24 ? 18 / len : 0;
          list.push({
            x: x, y: y, tip: tip, foot: { x: x, y: y }, group: it.group, sx: it.sx, pinned: it.pinned, between: ki >= 9,
            // the line short of its last few pixels: tops of neighbouring
            // peaks sit close together, so only the rest must keep its distance
            near: { x: tip.x + (x - tip.x) * cut, y: tip.y + (y - tip.y) * cut },
            r: { l: x - it.w / 2, r: x + it.w / 2, t: y - it.h, b: y },
            // a name with a chosen spot holds to it; the others keep their
            // lines short
            base: it.pinned
              ? Math.abs(x - ideal) * 6 + Math.abs(k - it.lift) * (it.h + 4) * 1.5 + (it.sy - y) * 0.2
              : Math.abs(x - it.ideal) * 0.6 + len * 0.6 + len * len / 120
          });
        }
      }
      return list;
    }

    // The part of a spot's cost that doesn't depend on the other names:
    // its line, the space above the picture and the rock.
    function fixedCost(c, blocks, rock) {
      var cost = c.base, r = c.r, foot = c.foot, tip = c.tip;
      if (r.t < 4) cost += 2000;
      for (var k = 0; k < blocks.length; k++) if (hitBox(r, blocks[k], 12)) cost += 2000;
      // a line running in front of the rock, away from its own top
      var lo = Math.min(c.x, tip.x), hi = Math.max(c.x, tip.x);
      for (var j = 1; j < rock.length; j++) {
        var a = rock[j - 1], b = rock[j];
        if (a.line !== b.line) continue;
        if (Math.max(a.x, b.x) < lo || Math.min(a.x, b.x) > hi) continue;
        if (Math.abs(a.x - tip.x) + Math.abs(a.y - tip.y) < 12) continue;
        if (cross(foot, tip, a, b)) cost += 500;
      }
      // a hand-placed name may sit over the rock if that's where it was put
      for (j = 0; j < rock.length && !c.pinned; j++) {
        var q = rock[j];
        if (q.x > r.l - 2 && q.x < r.r + 2 && q.y > r.t - 2 && q.y < r.b + 2) cost += 12;
      }
      return cost;
    }

    function score(c, others) {
      var cost = c.fixed, r = c.r, foot = c.foot, tip = c.tip;
      for (var i = 0; i < others.length; i++) {
        var o = others[i];
        if (hitBox(r, o.r, 4)) return cost + 5000;
        if (cross(foot, tip, o.foot, o.tip)) cost += 400;
        // a name lifted by hand between steps may sit close to a line
        var close = !c.between && !o.between;
        if (lineHitsBox(foot, tip, o.r, 2)) cost += 500;
        else if (close && lineHitsBox(foot, c.near, o.r, 8)) cost += 40;
        if (lineHitsBox(o.foot, o.tip, r, 2)) cost += 500;
        else if (close && lineHitsBox(o.foot, o.near, r, 8)) cost += 40;
        if (o.group === c.group && (o.sx - c.sx) * (o.foot.x - c.x) < 0) cost += 300;
      }
      return cost;
    }

    // spots are kept cheapest-first, so the search can stop early
    function spot(it, others) {
      var best = null;
      for (var i = 0; i < it.spots.length; i++) {
        var c = it.spots[i];
        if (best && c.fixed >= best.cost) break;
        var cost = score(c, others);
        if (!best || cost < best.cost) best = { c: c, cost: cost };
      }
      return best;
    }

    // Place the names one after another in many different orders, tidy the
    // best few by moving each name again knowing where all the others are,
    // then give the worst-placed name a few other spots and let its
    // neighbours settle around it. The tidiest result wins.
    function layout(items, lead, width, blocks, rock) {
      items.forEach(function (it) {
        it.spots = spots(it, lead, width);
        it.spots.forEach(function (c) { c.fixed = fixedCost(c, blocks, rock); });
        it.spots.sort(function (a, b) { return a.fixed - b.fixed; });
      });
      var bySy = items.slice().sort(function (a, b) { return a.sy - b.sy; });
      var orders = [
        bySy,
        items.slice().sort(function (a, b) { return a.sx - b.sx; }),
        items.slice().sort(function (a, b) { return b.sx - a.sx; })
      ];
      items.forEach(function (first) {
        orders.push([first].concat(bySy.filter(function (it) { return it !== first; })));
      });
      var seed = 7;
      for (var n = 0; n < 10; n++) {
        var o = items.slice();
        for (var i = o.length - 1; i > 0; i--) {
          seed = (seed * 16807) % 2147483647;
          var j = seed % (i + 1), t = o[i];
          o[i] = o[j]; o[j] = t;
        }
        orders.push(o);
      }

      function others(plan, skip) {
        var out = [];
        for (var i = 0; i < plan.length; i++) if (plan[i] && i !== skip) out.push(plan[i].c);
        return out;
      }
      function settle(plan, which, passes) {
        for (var pass = 0; pass < passes; pass++) {
          var changed = false;
          which.forEach(function (i) {
            var nb = spot(items[i], others(plan, i));
            if (!plan[i] || nb.c !== plan[i].c) changed = true;
            plan[i] = nb;
          });
          if (!changed) break;
        }
      }
      function total(plan) {
        var sum = 0;
        for (var i = 0; i < plan.length; i++) {
          plan[i].cost = score(plan[i].c, others(plan, i));
          sum += plan[i].cost;
        }
        return sum;
      }
      var all = items.map(function (_, i) { return i; });

      var plans = orders.map(function (order) {
        var plan = new Array(items.length);
        order.forEach(function (it) {
          var i = items.indexOf(it);
          plan[i] = spot(it, others(plan, i));
        });
        return { plan: plan, total: total(plan) };
      });
      plans.sort(function (a, b) { return a.total - b.total; });

      var best = null;
      plans.slice(0, 4).forEach(function (cand) {
        var plan = cand.plan.slice();
        settle(plan, all, 4);
        var sum = total(plan);
        // repair: try the worst name elsewhere and let its group settle
        for (var round = 0; round < 3; round++) {
          var w = 0;
          for (var i = 1; i < plan.length; i++) if (plan[i].cost > plan[w].cost) w = i;
          if (plan[w].cost < 250) break;
          var mates = all.filter(function (k) { return k !== w && items[k].group === items[w].group; });
          var free = plan.map(function (p, k) { return mates.indexOf(k) < 0 && k !== w ? p : null; });
          var picks = items[w].spots.map(function (c) {
            return { c: c, cost: score(c, others(free, w)) };
          }).sort(function (a, b) { return a.cost - b.cost; }).slice(0, 12);
          var improved = false;
          picks.forEach(function (pick) {
            var trial = plan.slice();
            mates.forEach(function (k) { trial[k] = null; });
            trial[w] = pick;
            mates.slice().sort(function (a, b) { return items[a].sy - items[b].sy; }).forEach(function (k) {
              trial[k] = spot(items[k], others(trial, k));
            });
            settle(trial, mates, 2);
            var tsum = total(trial);
            if (tsum < sum - 1) { plan = trial; sum = tsum; improved = true; }
          });
          if (!improved) break;
        }
        if (!best || sum < best.total) best = { plan: plan, total: sum };
      });
      if (best) best.plan.forEach(function (p, i) { items[i].x = p.c.x; items[i].y = p.c.y; });
    }

    // Points along every outline, in screen pixels, so names can keep off
    // the mountains they describe.
    function rockPoints(m, box) {
      var pts = [];
      forEach(section.querySelectorAll(".peak-outline"), function (path) {
        if (!path.getTotalLength) return;
        var len = path.getTotalLength();
        for (var i = 0; i <= 160; i++) {
          var p = path.getPointAtLength(len * i / 160).matrixTransform(m);
          pts.push({ x: p.x - box.left, y: p.y - box.top, line: path });
        }
      });
      return pts;
    }

    // Peaks are given in the picture's own units. A group's name sits just
    // above its highest top; opening the group lifts it clear of the names
    // of its peaks. Peaks cropped away on narrow screens get no name, and a
    // group with none in view is hidden.
    function place() {
      var m = svg.getScreenCTM();
      if (!m) return;
      var box = section.getBoundingClientRect();
      var lead = parseFloat(getComputedStyle(section).getPropertyValue("--peak-lead")) || 15;
      var pt = svg.createSVGPoint();
      var all = [], per = [];
      forEach(groups, function (g) {
        var items = [];
        forEach(g.querySelectorAll(".peak"), function (li) {
          pt.x = parseFloat(li.getAttribute("data-x"));
          pt.y = parseFloat(li.getAttribute("data-y"));
          var p = pt.matrixTransform(m);
          var it = { li: li, group: g, sx: p.x - box.left, sy: p.y - box.top, w: li.offsetWidth, h: li.offsetHeight };
          // a few names sit a little to one side of their top by choice
          // data-nudge: a spot chosen by hand, in name widths left (-) or
          // right (+) of the top
          var nudge = li.getAttribute("data-nudge");
          it.pinned = nudge !== null;
          // data-lift: how many name heights higher than usual it sits
          it.lift = parseFloat(li.getAttribute("data-lift")) || 0;
          it.ideal = it.sx + (parseFloat(nudge) || 0) * it.w;
          it.x = it.sx;
          it.y = it.sy - lead;       // bottom of the name
          var inside = it.w > 0 && it.sx > 4 && it.sx < box.width - 4;   // (no width: not shown)
          li.classList.toggle("is-placed", inside);
          if (inside) { items.push(it); all.push(it); }
        });
        per.push({ g: g, items: items });
      });
      // the text and the photo above the picture stay clear of the names
      var blocks = [];
      forEach(section.querySelectorAll(".text-col > *, .media-col img"), function (el) {
        var b = el.getBoundingClientRect();
        if (b.width && b.height) blocks.push({ l: b.left - box.left, r: b.right - box.left, t: b.top - box.top, b: b.bottom - box.top });
      });
      layout(all, lead, box.width, blocks, rockPoints(m, box));
      forEach(all, function (it) {
        var dx = it.sx - it.x, dy = it.sy - 3 - it.y;
        it.li.style.left = it.x + "px";
        it.li.style.top = it.y + "px";
        it.li.style.setProperty("--lead-len", Math.max(0, Math.sqrt(dx * dx + dy * dy)) + "px");
        it.li.style.setProperty("--lead-angle", -Math.atan2(dx, dy) + "rad");
      });
      per.forEach(function (o) {
        var title = o.g.querySelector(".peak-group-name");
        var items = o.items;
        title.classList.toggle("is-placed", items.length > 0);
        if (!items.length) {
          if (open[o.g.getAttribute("data-group")]) toggle(o.g, false);
          return;
        }
        var top = Math.min.apply(null, items.map(function (it) { return it.sy; }));
        var labelsTop = Math.min.apply(null, items.map(function (it) { return it.y - it.h; }));
        var lo = Math.min.apply(null, items.map(function (it) { return it.sx; }));
        var hi = Math.max.apply(null, items.map(function (it) { return it.sx; }));
        var half = title.offsetWidth / 2;
        var cx = Math.min(Math.max((lo + hi) / 2, half + 8), box.width - half - 8);
        var bottom = top - 8;
        title.style.left = cx + "px";
        title.style.top = bottom + "px";
        title.style.setProperty("--open-lift", Math.max(0, bottom - (labelsTop - 10)) + "px");
      });
    }

    forEach(groups, function (g) {
      var name = g.getAttribute("data-group");
      var title = g.querySelector(".peak-group-name");
      function hover(on) { hovered = on ? name : (hovered === name ? null : hovered); outlines(); }
      // (a mouse or the keyboard on the name; a finger never leaves it again,
      // and the ridge would stay lit after the names have been put away)
      title.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover(true); });
      title.addEventListener("pointerleave", function () { hover(false); });
      title.addEventListener("focus", function () { if (title.matches(":focus-visible")) hover(true); });
      title.addEventListener("blur", function () { hover(false); });
      title.addEventListener("click", function () { toggle(g, !open[name]); });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") forEach(groups, function (g) { toggle(g, false); });
    });

    // "Dolomittene, Italia" in the corner shows or hides the mountain names
    var caption = section.querySelector(".scene-caption");
    if (caption) {
      caption.addEventListener("click", function () {
        var on = !section.classList.contains("names-on");
        section.classList.toggle("names-on", on);
        caption.setAttribute("aria-expanded", on ? "true" : "false");
        if (!on) {
          forEach(groups, function (g) { toggle(g, false); });
          hovered = null;
          outlines();
        }
        place();
      });
    }

    // many size changes can arrive at once; lay the names out once per frame
    var queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      (window.requestAnimationFrame || setTimeout)(function () { queued = false; place(); });
    }

    place();
    window.addEventListener("resize", schedule);
    window.addEventListener("load", schedule);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(schedule);
      ro.observe(section);
      forEach(section.querySelectorAll(".peak-group-name, .peak"), function (el) { ro.observe(el); });
    }
  })();

  /* ── "Om meg" lands with the picture's bottom edge at the window's
     bottom, so the whole Dolomites picture and its caption are in view.
     Only on a window taller than the section and the menu bar together
     does the section's top go to the window's top instead (the picture is
     then fully in view anyway); a little taller than that, the top of the
     section simply slides under the menu bar, so no strip of Bakgrunn
     shows under the picture. On a phone the section is a good deal taller
     than the window, and it lands with its heading just under the menu bar
     instead: the picture's foot at the window's foot left the heading, and
     on a small phone most of the words, above the window. ── */
  (function () {
    var root = document.documentElement;
    var section = document.getElementById("om-meg");

    // Arriving from another page (see theme-init.js): the jump to the section
    // is instant; once the page has settled, in-page links glide again.
    function settled() {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { root.classList.remove("arriving"); });
      });
    }
    if (document.readyState === "complete") settled();
    else window.addEventListener("load", settled);

    if (!section) return;
    // (the same screens as the shorter --about-stay in index.html)
    var phone = window.matchMedia && window.matchMedia("(max-width: 768px), (max-height: 600px)");
    function target(focused) {
      var r = restingBox(section);
      var view = window.innerHeight;
      var bar = parseFloat(getComputedStyle(root).getPropertyValue("--nav-height")) || 0;
      var y = r.height + bar < view ? r.top : r.bottom - view;
      // It stands still there for a while (.front in index.html): half way
      // through, so that a little scrolling up or down leaves it in place.
      var held = parseFloat(getComputedStyle(section).top) || 0;
      if (phone && phone.matches) {
        // (what the keyboard has reached can lie below the window there:
        // then the section's foot is where to go)
        var inView = !focused || held + focused.getBoundingClientRect().bottom - section.getBoundingClientRect().top <= view;
        if (inView) y = r.top - held - r.stay / 2;
      } else if (Math.abs(held + r.height - view) <= 1) {
        y -= r.stay / 2;
      }
      return Math.round(window.scrollY + y);
    }
    function go(focused) {
      var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: target(focused), behavior: calm ? "auto" : "smooth" });
    }
    forEach(document.querySelectorAll('a[href="#om-meg"]'), function (link) {
      link.addEventListener("click", function (e) {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go();
        if (history.pushState && location.hash !== "#om-meg") history.pushState(null, "", "#om-meg");
      });
    });

    // From here on the front picture lifts off the section, which waits under
    // it (.front in index.html). Where it waits depends on how tall it is.
    // (Not before now: a link from another page straight to the section is
    // followed by the browser itself first, and it would look for the section
    // where it waits.)
    var front = section.closest(".front");
    if (front && window.ResizeObserver) {
      var measure = function () { front.style.setProperty("--about-h", section.getBoundingClientRect().height + "px"); };
      measure();
      front.classList.add("lifts");
      new ResizeObserver(measure).observe(section);
    }

    // The keyboard can reach a button in the section while it still waits
    // under the picture. The browser would stay up there, for it takes the
    // section to be in view already (or never gets to its foot), so the page
    // goes on to the section here, once the browser has made its own move.
    section.addEventListener("focusin", function (e) {
      var waiting = restingBox(section).top - section.getBoundingClientRect().top > 1;
      if (waiting && e.target.matches(":focus-visible")) requestAnimationFrame(function () { go(e.target); });
    });

    // Coming from another page to index.html#om-meg lands the same way as
    // the menu link, straight away. Then, until the page has settled (a few
    // seconds after it has loaded, or after a page opened in the background
    // is shown), the picture's bottom edge is kept on the window's bottom
    // edge whatever still moves it: a late font, a scroll bar that shows up
    // and makes the page a little narrower, a window that changes height,
    // the browser's own jump to #om-meg. Meanwhile the browser's own
    // "hold the page still" nudges (scroll anchoring) are off, so only this
    // code moves the page. It stops for good as soon as the reader scrolls:
    // by wheel, touch, keys or mouse (a press on the scroll bar counts), or
    // by a long move that nothing on the page explains (the scroll bar
    // dragged in a browser that does not report the press). A small move
    // the reader did not make is undone.
    if (location.hash === "#om-meg" && root.classList.contains("arriving")) {
      var watching = true;
      var until = Infinity;
      var last = null;
      var inputs = ["wheel", "touchstart", "keydown", "pointerdown", "mousedown"];
      var align;
      var stop = function () {
        if (!watching) return;
        watching = false;
        root.style.overflowAnchor = "";
        inputs.forEach(function (t) { window.removeEventListener(t, stop, true); });
        window.removeEventListener("resize", align);
      };
      inputs.forEach(function (t) {
        window.addEventListener(t, stop, { passive: true, capture: true });
      });
      root.style.overflowAnchor = "none";
      align = function () {
        if (!watching) return;
        if (performance.now() > until) { stop(); return; }
        var r = restingBox(section);
        var now = { y: window.scrollY, top: r.top + window.scrollY, h: r.height, view: window.innerHeight };
        // A long move although the section and the window kept their place
        // and size, and not to the section's top, where the browser itself
        // jumps to: that is the reader, dragging the scroll bar.
        if (last && Math.abs(now.y - last.y) >= 40 && Math.abs(now.top - last.top) < 1 &&
            Math.abs(now.h - last.h) < 1 && now.view === last.view && Math.abs(r.top) >= 1) {
          stop();
          return;
        }
        var t = target();
        if (Math.abs(t - now.y) >= 1) {
          var was = root.style.scrollBehavior;
          root.style.scrollBehavior = "auto";
          window.scrollTo(0, t);
          root.style.scrollBehavior = was;
          now.y = window.scrollY;
        }
        last = now;
      };
      var loop = function () {
        align();
        if (watching) requestAnimationFrame(loop);
      };
      var settle = function () {
        if (document.prerendering) return; // still in the background: wait to be shown
        until = performance.now() + 3000;
        align();
      };
      align();
      requestAnimationFrame(loop);
      window.addEventListener("resize", align);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(align);
      if (document.readyState === "complete") settle();
      else window.addEventListener("load", settle);
      if (document.prerendering) document.addEventListener("prerenderingchange", settle, { once: true });
    }
  })();

  /* ── Glossary terms (bacheloroppgave.html) ──
     A dotted term in the text is a link to its entry in the glossary at
     the bottom of the page, and without JavaScript it simply jumps there.
     Here, pressing it opens a short explanation next to the word instead.
     The box goes into the page straight after the term, so the keyboard
     reaches it next and a screen reader reads it in place. */
  (function () {
    if (!document.querySelector(".glossary")) return;

    var POP_ID = "term-pop";
    var pop = null;    // the open explanation, if any
    var opener = null; // the term that opened it

    function termOf(el) {
      while (el && el.nodeType === 1) {
        if (el.tagName === "A" && el.classList.contains("term")) return el;
        el = el.parentNode;
      }
      return null;
    }

    function entryFor(link) {
      var hash = link.getAttribute("href") || "";
      if (hash.charAt(0) !== "#") return null;
      var entry = document.getElementById(hash.slice(1));
      return entry && entry.classList.contains("gloss-item") ? entry : null;
    }

    function markTerms() {
      forEach(document.querySelectorAll("a.term"), function (link) {
        link.setAttribute("aria-expanded", link === opener ? "true" : "false");
      });
    }

    function close(returnFocus) {
      if (!pop) return;
      if (pop.parentNode) pop.parentNode.removeChild(pop);
      pop = null;
      if (opener) {
        opener.setAttribute("aria-expanded", "false");
        opener.removeAttribute("aria-controls");
        if (returnFocus && document.body.contains(opener)) opener.focus();
      }
      opener = null;
    }

    // Below the term, or above it when there is no room below; always
    // inside the window. Measured from where left/top 0 lands, so it works
    // whichever element the box is positioned against.
    function place() {
      if (!pop || !opener) return;
      var rects = opener.getClientRects();
      if (!rects.length) return;
      var first = rects[0];
      var last = rects[rects.length - 1];
      var edge = 16;
      var gap = 8;
      pop.style.left = "0px";
      pop.style.top = "0px";
      var origin = pop.getBoundingClientRect();
      var viewW = document.documentElement.clientWidth;
      var left = Math.max(edge, Math.min(last.left, viewW - origin.width - edge));
      var top = last.bottom + gap;
      var navBar = document.querySelector("nav");
      var navBottom = navBar ? navBar.getBoundingClientRect().bottom : 0;
      if (top + origin.height > window.innerHeight - edge && first.top - gap - origin.height > navBottom + edge) {
        top = first.top - gap - origin.height;
        left = Math.max(edge, Math.min(first.left, viewW - origin.width - edge));
      }
      pop.style.left = Math.round(left - origin.left) + "px";
      pop.style.top = Math.round(top - origin.top) + "px";
    }

    function open(link) {
      var entry = entryFor(link);
      if (!entry) return;
      close(false);
      var dict = currentDict();
      var dt = entry.querySelector("dt");
      var dd = entry.querySelector("dd");

      pop = document.createElement("span");
      pop.className = "term-pop";
      pop.id = POP_ID;
      pop.setAttribute("role", "group");
      pop.setAttribute("aria-labelledby", POP_ID + "-title");

      var title = document.createElement("span");
      title.className = "term-pop-title";
      title.id = POP_ID + "-title";
      title.textContent = dt ? dt.textContent : link.textContent;

      var text = document.createElement("span");
      text.className = "term-pop-text";
      text.textContent = dd ? dd.textContent : "";

      var more = document.createElement("a");
      more.className = "term-pop-more";
      more.href = "#" + entry.id;
      more.textContent = dict["thesis.glossary.more"] || "Se hele ordlisten";

      var shut = document.createElement("button");
      shut.type = "button";
      shut.className = "term-pop-close";
      shut.setAttribute("aria-label", dict["thesis.glossary.close"] || "Lukk forklaringen");
      shut.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';

      pop.appendChild(title);
      pop.appendChild(text);
      pop.appendChild(more);
      pop.appendChild(shut);
      link.parentNode.insertBefore(pop, link.nextSibling);

      opener = link;
      link.setAttribute("aria-expanded", "true");
      link.setAttribute("aria-controls", POP_ID);
      place();
    }

    document.addEventListener("click", function (e) {
      var link = termOf(e.target);
      if (link && entryFor(link)) {
        // a new tab or window still follows the link
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (link === opener) close(true);
        else open(link);
        return;
      }
      if (!pop || !pop.contains(e.target)) return;
      if (e.target.closest(".term-pop-close")) {
        close(true);
      } else if (e.target.closest(".term-pop-more")) {
        // let the jump to the glossary happen first
        setTimeout(function () { close(false); }, 0);
      }
    });

    // a click or tap anywhere else closes it (another term opens its own)
    onPress(function (e) {
      if (pop && !pop.contains(e.target) && !termOf(e.target)) close(false);
    });

    document.addEventListener("keydown", function (e) {
      if (pop && (e.key === "Escape" || e.key === "Esc")) close(true);
    });

    // close once the keyboard moves on past the term and its explanation
    document.addEventListener("focusin", function (e) {
      if (pop && e.target !== opener && !pop.contains(e.target)) close(false);
    });

    window.addEventListener("resize", place);

    // switching language rebuilds the text (and the terms in it)
    langHooks.push(function () {
      close(false);
      markTerms();
    });

    markTerms();
  })();

  /* ── Tables too wide for a small phone (bacheloroppgave.html) ──
     Their right-hand edge fades out while there is more to see that way. */
  forEach(document.querySelectorAll(".table-wrap"), function (wrap) {
    function mark() {
      wrap.classList.toggle("more-right", wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft > 4);
    }
    mark();
    wrap.addEventListener("scroll", mark, { passive: true });
    if (window.ResizeObserver) {
      var size = new ResizeObserver(mark);
      size.observe(wrap);
      if (wrap.firstElementChild) size.observe(wrap.firstElementChild);
    } else {
      window.addEventListener("resize", mark);
    }
  });

  /* ── Mobile menu ── */
  (function () {
    var hamburger = document.getElementById("hamburger");
    var navMenu = document.getElementById("nav-menu");
    if (!hamburger || !navMenu) return;

    function isOpen() {
      return navMenu.classList.contains("nav-open");
    }

    function shut() {
      toggleMenu(false);
    }

    function toggleMenu(open) {
      var next = open !== undefined ? open : !isOpen();
      if (next) menuOpens(shut);
      navMenu.classList.toggle("nav-open", next);
      hamburger.classList.toggle("active", next);
      hamburger.setAttribute("aria-expanded", next ? "true" : "false");
    }

    hamburger.addEventListener("click", function () { toggleMenu(); });

    forEach(navMenu.querySelectorAll("a"), function (link) {
      link.addEventListener("click", function () { toggleMenu(false); });
    });

    onPress(function (e) {
      if (isOpen() && !e.target.closest("nav")) toggleMenu(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && isOpen()) {
        toggleMenu(false);
        hamburger.focus();
      }
    });

    // Close the menu if the viewport grows past the mobile breakpoint
    if (window.matchMedia) {
      var desktop = window.matchMedia("(min-width: 769px)");
      var onChange = function (mq) { if (mq.matches) toggleMenu(false); };
      if (desktop.addEventListener) desktop.addEventListener("change", onChange);
      else if (desktop.addListener) desktop.addListener(onChange);
    }
  })();

  /* ── The mountains in About me (index page) ──
     In a wide window they are made into one picture (scene-paint.js) while
     the front photo still covers them (.from-top, theme-init.js). A reader
     who scrolls before it is ready sees the drawing itself that long. (Not
     at the first pixel of scrolling: what comes out from under the photo
     first is the picture's foot, faded into the page's own colour.) */
  (function () {
    var section = document.getElementById("om-meg");
    if (!section) return;
    function show() { section.classList.add("land-drawn"); }
    var wide = window.matchMedia && window.matchMedia("(min-width: 769px)").matches;
    if (!wide || window.scrollY > 0) show();
    else window.addEventListener("scroll", function () { setTimeout(show, 200); }, { once: true, passive: true });
  })();

  /* ── The North Sea drawing (index page): not on phones ──
     Its scripts wait in a template at the end of the page. They are added in
     a window wider than a phone's, at once or when the window grows to it. */
  (function () {
    var waiting = document.getElementById("wide-scripts");
    if (!waiting || !waiting.content || !window.matchMedia) return;
    var wide = window.matchMedia("(min-width: 769px)");
    function add() {
      if (!waiting || !wide.matches) return;
      forEach(waiting.content.querySelectorAll("script"), function (from) {
        var script = document.createElement("script");
        script.src = from.getAttribute("src");
        script.async = false; // one after the other, as they stand there
        document.body.appendChild(script);
      });
      waiting = null;
    }
    add();
    if (wide.addEventListener) wide.addEventListener("change", add);
    else if (wide.addListener) wide.addListener(add);
  })();
})();
