/*
 * Shared behaviour for every page:
 *   - Norwegian/English translations (strings live in each page's
 *     <script type="application/json" id="i18n-data"> block)
 *   - colour theme picker (geological periods: hadean, cambrian, devonian, cretaceous, quaternary)
 *   - scroll reveal animation
 *   - active section highlighting in the navigation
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
    var UI_COLORS = { hadean: "#160c0a", cambrian: "#0c1612", devonian: "#17130e", cretaceous: "#0f1117", quaternary: "#e8ebf0" };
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

    function setOpen(open, returnFocus) {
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
    document.addEventListener("click", function (e) {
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

  /* ── Hero fade-in (index page only) ── */
  var hero = document.getElementById("hjem");
  if (hero) {
    requestAnimationFrame(function () { hero.classList.add("loaded"); });
  }

  /* ── Scroll reveal ── */
  (function () {
    var reveals = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      forEach(reveals, function (el) { el.classList.add("visible"); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    forEach(reveals, function (el) { obs.observe(el); });
  })();

  /* ── Active nav highlighting (in-page links only) ── */
  (function () {
    var sections = document.querySelectorAll("section[id]");
    var navLinks = document.querySelectorAll('nav ul a[href^="#"]');
    if (!sections.length || !navLinks.length) return;

    var scrollLocked = false;
    var unlockTimer = null;

    var linkedIds = {};
    forEach(navLinks, function (link) { linkedIds[link.getAttribute("href").substring(1)] = true; });

    function setActive(id) {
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
        if (sections[i].getBoundingClientRect().top <= line) index = i;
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
    update();
  })();

  /* ── Mountain names over the About picture ── */
  (function () {
    var section = document.getElementById("om-meg");
    var svg = section && section.querySelector(".about-peaks");
    var groups = section ? section.querySelectorAll(".peak-group") : [];
    if (!svg || !groups.length || !svg.getScreenCTM) return;

    var open = null;

    function show(name) {
      if (name) section.setAttribute("data-peak-active", name);
      else section.removeAttribute("data-peak-active");
    }

    function setOpen(name) {
      open = name;
      forEach(groups, function (g) {
        var on = g.getAttribute("data-group") === name;
        g.classList.toggle("is-open", on);
        g.querySelector(".peak-group-name").setAttribute("aria-expanded", on ? "true" : "false");
      });
      show(name);
    }

    // Spread the labels of one row apart so none overlap: they keep their
    // order and, in each run of touching labels, sit as close to their own
    // peaks as they can (on average), inside the page.
    function spread(items, width) {
      var gap = 6, runs = [];
      function settle(r) {
        var sum = 0, off = 0, offs = [];
        r.items.forEach(function (it) { offs.push(off + it.w / 2); off += it.w + gap; });
        r.w = off - gap;
        r.items.forEach(function (it, i) { sum += it.sx - offs[i]; });
        r.left = Math.min(Math.max(sum / r.items.length, 8), width - 8 - r.w);
        r.offs = offs;
      }
      items.forEach(function (it) {
        var r = { items: [it] };
        settle(r);
        while (runs.length) {
          var prev = runs[runs.length - 1];
          if (prev.left + prev.w + gap <= r.left) break;
          runs.pop();
          r = { items: prev.items.concat(r.items) };
          settle(r);
        }
        runs.push(r);
      });
      runs.forEach(function (r) {
        r.items.forEach(function (it, i) { it.x = r.left + r.offs[i]; });
      });
    }

    // Each peak is given in the picture's own units. Its name sits in a row
    // above the group's highest top, joined to its own top by a thin line;
    // the group's name sits above that row. Peaks cropped away on narrow
    // screens get no name, and a group with none in view is hidden.
    function place() {
      var m = svg.getScreenCTM();
      if (!m) return;
      var box = section.getBoundingClientRect();
      var lead = parseFloat(getComputedStyle(section).getPropertyValue("--peak-lead")) || 26;
      var pt = svg.createSVGPoint();
      forEach(groups, function (g) {
        var title = g.querySelector(".peak-group-name");
        var items = [];
        forEach(g.querySelectorAll(".peak"), function (li) {
          pt.x = parseFloat(li.getAttribute("data-x"));
          pt.y = parseFloat(li.getAttribute("data-y"));
          var p = pt.matrixTransform(m);
          var it = { li: li, sx: p.x - box.left, sy: p.y - box.top, w: li.offsetWidth, h: li.offsetHeight };
          it.x = it.sx;
          var inside = it.sx > 4 && it.sx < box.width - 4;
          li.classList.toggle("is-placed", inside);
          if (inside) items.push(it);
        });
        title.classList.toggle("is-placed", items.length > 0);
        if (!items.length) {
          if (open === g.getAttribute("data-group")) setOpen(null);
          return;
        }
        var top = Math.min.apply(null, items.map(function (it) { return it.sy; }));
        var rowH = Math.max.apply(null, items.map(function (it) { return it.h; }));
        var row = top - lead;
        spread(items, box.width);
        forEach(items, function (it) {
          var dx = it.sx - it.x, dy = it.sy - 3 - row;
          it.li.style.left = it.x + "px";
          it.li.style.top = row + "px";
          it.li.style.setProperty("--lead-len", Math.max(0, Math.sqrt(dx * dx + dy * dy)) + "px");
          it.li.style.setProperty("--lead-angle", -Math.atan2(dx, dy) + "rad");
        });
        var lo = Math.min.apply(null, items.map(function (it) { return it.sx; }));
        var hi = Math.max.apply(null, items.map(function (it) { return it.sx; }));
        var half = title.offsetWidth / 2;
        var cx = Math.min(Math.max((lo + hi) / 2, half + 8), box.width - half - 8);
        title.style.left = cx + "px";
        title.style.top = (row - rowH - 6) + "px";
      });
    }

    forEach(groups, function (g) {
      var name = g.getAttribute("data-group");
      var title = g.querySelector(".peak-group-name");
      title.addEventListener("mouseenter", function () { show(name); });
      title.addEventListener("mouseleave", function () { show(open); });
      title.addEventListener("focus", function () { show(name); });
      title.addEventListener("blur", function () { show(open); });
      title.addEventListener("click", function () { setOpen(open === name ? null : name); });
    });

    document.addEventListener("click", function (e) {
      if (open && !e.target.closest(".peak-group")) setOpen(null);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && open) setOpen(null);
    });

    place();
    window.addEventListener("resize", place);
    window.addEventListener("load", place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(place);
      ro.observe(section);
      forEach(section.querySelectorAll(".peak-group-name, .peak"), function (el) { ro.observe(el); });
    }
  })();

  /* ── Mobile menu ── */
  (function () {
    var hamburger = document.getElementById("hamburger");
    var navMenu = document.getElementById("nav-menu");
    if (!hamburger || !navMenu) return;

    function isOpen() {
      return navMenu.classList.contains("nav-open");
    }

    function toggleMenu(open) {
      var next = open !== undefined ? open : !isOpen();
      navMenu.classList.toggle("nav-open", next);
      hamburger.classList.toggle("active", next);
      hamburger.setAttribute("aria-expanded", next ? "true" : "false");
    }

    hamburger.addEventListener("click", function () { toggleMenu(); });

    forEach(navMenu.querySelectorAll("a"), function (link) {
      link.addEventListener("click", function () { toggleMenu(false); });
    });

    document.addEventListener("click", function (e) {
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
})();
