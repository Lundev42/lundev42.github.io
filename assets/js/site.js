/*
 * Shared behaviour for every page:
 *   - Norwegian/English translations (strings live in each page's
 *     <script type="application/json" id="i18n-data"> block)
 *   - colour theme picker (geological periods: hadean, cambrian, devonian, cretaceous, quaternary)
 *   - scroll reveal animation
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

  // parts of a page that build text in code (the Earth's history clock)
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

    // Any other button with data-apply-theme (the Earth's history cards)
    // picks that period as the colour theme too
    document.addEventListener("click", function (e) {
      var button = e.target.closest ? e.target.closest("[data-apply-theme]") : null;
      if (button) applyTheme(button.getAttribute("data-apply-theme"), true);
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
    // Fade in once the top of a block is a little way into the window. (A
    // share of the block's height would never be reached by a block taller
    // than a few windows, which would then stay invisible.)
    }, { threshold: 0, rootMargin: "0px 0px -10% 0px" });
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
          var inside = it.sx > 4 && it.sx < box.width - 4;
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
      title.addEventListener("mouseenter", function () { hover(true); });
      title.addEventListener("mouseleave", function () { hover(false); });
      title.addEventListener("focus", function () { hover(true); });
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
     shows under the picture. ── */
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
    function target() {
      var r = section.getBoundingClientRect();
      var view = window.innerHeight;
      var bar = parseFloat(getComputedStyle(root).getPropertyValue("--nav-height")) || 0;
      return Math.round(window.scrollY + (r.height + bar < view ? r.top : r.bottom - view));
    }
    forEach(document.querySelectorAll('a[href="#om-meg"]'), function (link) {
      link.addEventListener("click", function (e) {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: target(), behavior: calm ? "auto" : "smooth" });
        if (history.pushState && location.hash !== "#om-meg") history.pushState(null, "", "#om-meg");
      });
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
        var r = section.getBoundingClientRect();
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

  /* ── Earth's history (geologi.html) ──
     A column of rock layers, the oldest at the bottom, drawn next to the
     list of periods. Picking a period (click, tap, arrow keys or the
     Older/Younger buttons) shows its card. "True time" stretches each layer
     to its real length, and lines tie the names to their thin layers. ── */
  (function () {
    var box = document.querySelector(".eh");
    if (!box) return;
    var NS = "http://www.w3.org/2000/svg";
    var AGE = 4567; // million years
    var svg = box.querySelector(".eh-svg");
    var list = box.querySelector(".eh-list");
    var tabs = Array.prototype.slice.call(list.querySelectorAll(".eh-tab"));
    var panels = box.querySelectorAll(".eh-panel");
    var panelBox = box.querySelector(".eh-panels");
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var layers = Array.prototype.map.call(list.querySelectorAll(".eh-tab, .eh-gap"), function (el) {
      var layer = {
        el: el,
        id: el.getAttribute("data-eh"),
        start: parseFloat(el.getAttribute("data-start")),
        end: parseFloat(el.getAttribute("data-end")),
        color: el.getAttribute("data-color"),
        pattern: el.getAttribute("data-pattern"),
        width: parseFloat(el.getAttribute("data-width")) || 1,
        tab: el.classList.contains("eh-tab")
      };
      el.style.setProperty("--eh-c", layer.color);
      return layer;
    });

    function make(name, attrs, parent) {
      var el = document.createElementNS(NS, name);
      for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) el.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(el);
      return el;
    }

    // map-style rock patterns, drawn over each layer's colour
    var INK = "rgba(0,0,0,0.3)";
    var PATTERNS = {
      till: [14, 10, '<circle cx="3" cy="3" r="1.6"/><circle cx="10" cy="7" r="2.2"/><circle cx="6" cy="8.5" r="0.9"/>'],
      hatch: [6, 6, '<path d="M0 6 L6 0 M-1 1 L1 -1 M5 7 L7 5"/>'],
      chalk: [16, 8, '<path d="M0 0.5 H16 M0 4.5 H16 M4 0.5 V4.5 M12 4.5 V8.5"/>'],
      lava: [14, 10, '<path d="M2 2 L4 6 L6 2 M9 6 L11 10 L13 6"/>'],
      sand: [8, 8, '<circle cx="2" cy="2" r="0.8" fill="' + INK + '"/><circle cx="6" cy="5" r="0.7" fill="' + INK + '"/><circle cx="3" cy="7" r="0.6" fill="' + INK + '"/>'],
      shale: [10, 4, '<path d="M0 1 H7 M5 3 H10"/>'],
      pebbles: [18, 12, '<ellipse cx="4" cy="4" rx="2.6" ry="1.6"/><ellipse cx="12" cy="9" rx="2.2" ry="1.4"/><circle cx="14" cy="2.5" r="1"/>'],
      gneiss: [20, 8, '<path d="M0 4 Q5 0 10 4 T20 4"/>'],
      magma: [12, 12, '<path d="M1 9 L4 6 L7 8 L11 4" stroke="rgba(255,230,160,0.55)"/>']
    };

    var defsBuilt = false;
    function buildDefs() {
      var defs = make("defs", {}, svg);
      Object.keys(PATTERNS).forEach(function (key) {
        var p = PATTERNS[key];
        var pat = make("pattern", { id: "eh-p-" + key, width: p[0], height: p[1], patternUnits: "userSpaceOnUse" }, defs);
        var g = make("g", { fill: "none", stroke: INK, "stroke-width": "0.8" }, pat);
        g.innerHTML = p[2];
      });
      // light from the left, like a cliff face
      var shade = make("linearGradient", { id: "eh-shade", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
      make("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": "0.18" }, shade);
      make("stop", { offset: "0.5", "stop-color": "#000", "stop-opacity": "0" }, shade);
      make("stop", { offset: "1", "stop-color": "#000", "stop-opacity": "0.24" }, shade);
      defsBuilt = true;
    }

    var geo = null;   // sizes and the two layouts, from the list's own rows
    var parts = null; // the drawn elements
    var t = 0;        // 0 = equal heights, 1 = true time
    var mode = 0;
    var current = -1;

    function measure() {
      var W = svg.getBoundingClientRect().width;
      var first = layers[0].el, last = layers[layers.length - 1].el;
      var top = first.offsetTop, bottom = last.offsetTop + last.offsetHeight;
      var tick = Math.round(W * 0.2), link = Math.round(W * 0.17);
      geo = { W: W, H: list.offsetHeight, tick: tick, col: W - tick - link, link: link, top: top, span: bottom - top };
      layers.forEach(function (l) {
        l.even = [l.el.offsetTop, l.el.offsetTop + l.el.offsetHeight];
        l.row = l.el.offsetTop + l.el.offsetHeight / 2;
        l.real = [top + l.end / AGE * geo.span, top + l.start / AGE * geo.span];
      });
    }

    function build() {
      measure();
      while (svg.lastChild && svg.lastChild.nodeName !== "defs") svg.removeChild(svg.lastChild);
      if (!defsBuilt) buildDefs();
      svg.setAttribute("width", geo.W);
      svg.setAttribute("height", geo.H);
      svg.setAttribute("viewBox", "0 0 " + geo.W + " " + geo.H);
      var dict = currentDict();
      var ticks = make("g", { "class": "eh-ticks" }, svg);
      var tickParts = [0, 1000, 2000, 3000, 4000].map(function (ma) {
        var label = ma ? (ma / 1000) + " " + (dict["geo.eh.bn"] || "bn") : (dict["geo.eh.now"] || "today");
        var text = make("text", { x: geo.tick - 7, "text-anchor": "end", "dominant-baseline": "middle" }, ticks);
        text.textContent = label;
        var line = make("line", { x1: geo.tick - 4, x2: geo.tick }, ticks);
        return { ma: ma, text: text, line: line };
      });
      var links = make("g", { "class": "eh-links" }, svg);
      var rock = make("g", { "class": "eh-rock" }, svg);
      parts = { ticks: ticks, tickParts: tickParts, layers: [] };
      layers.forEach(function (l, i) {
        var g = make("g", { "class": "eh-layer" + (l.tab ? " eh-pick" : " eh-gapl"), "data-eh": l.id }, rock);
        var w = geo.col * l.width;
        var x = geo.tick;
        var base = make("rect", { x: x, width: w, fill: l.color, "class": "eh-base" }, g);
        var pat = make("rect", { x: x, width: w, fill: "url(#eh-p-" + l.pattern + ")" }, g);
        var shade = make("rect", { x: x, width: w, fill: "url(#eh-shade)" }, g);
        var ring = make("rect", { x: x - 1, width: w + 2, "class": "eh-ring" }, g);
        var line = l.tab ? make("line", { "class": "eh-link", "data-eh": l.id }, links) : null;
        if (l.tab) {
          g.addEventListener("click", function () { select(tabs.indexOf(l.el), true); });
          g.addEventListener("mouseenter", function () { l.el.classList.add("is-hover"); });
          g.addEventListener("mouseleave", function () { l.el.classList.remove("is-hover"); });
        }
        parts.layers.push({ l: l, g: g, rects: [base, pat, shade], ring: ring, line: line, right: x + w });
      });
      update();
      mark();
    }

    function update() {
      if (!parts) return;
      parts.layers.forEach(function (p) {
        var l = p.l;
        var y0 = l.even[0] + (l.real[0] - l.even[0]) * t;
        var y1 = l.even[1] + (l.real[1] - l.even[1]) * t;
        if (y1 - y0 < 1.5) y1 = y0 + 1.5;
        p.rects.forEach(function (r) { r.setAttribute("y", y0.toFixed(2)); r.setAttribute("height", (y1 - y0).toFixed(2)); });
        p.ring.setAttribute("y", (y0 - 1).toFixed(2));
        p.ring.setAttribute("height", (y1 - y0 + 2).toFixed(2));
        if (p.line) {
          var mid = (y0 + y1) / 2;
          p.line.setAttribute("x1", (p.right + 3).toFixed(2));
          p.line.setAttribute("y1", mid.toFixed(2));
          p.line.setAttribute("x2", (geo.W - 2).toFixed(2));
          p.line.setAttribute("y2", l.row.toFixed(2));
        }
      });
      parts.ticks.style.opacity = t;
      parts.tickParts.forEach(function (tp) {
        var y = geo.top + tp.ma / AGE * geo.span;
        tp.text.setAttribute("y", y.toFixed(2));
        tp.line.setAttribute("y1", y.toFixed(2));
        tp.line.setAttribute("y2", y.toFixed(2));
      });
    }

    var anim = 0;
    function animateTo(target) {
      cancelAnimationFrame(anim);
      if (calm) { t = target; update(); return; }
      var from = t, t0 = null, dur = 750;
      function frame(now) {
        if (t0 === null) t0 = now;
        var k = Math.min(1, (now - t0) / dur);
        k = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        t = from + (target - from) * k;
        update();
        if (k < 1) anim = requestAnimationFrame(frame);
      }
      anim = requestAnimationFrame(frame);
    }

    forEach(box.querySelectorAll(".eh-scale-btn"), function (button) {
      button.addEventListener("click", function () {
        mode = button.getAttribute("data-scale") === "true" ? 1 : 0;
        forEach(box.querySelectorAll(".eh-scale-btn"), function (b) {
          b.setAttribute("aria-pressed", b === button ? "true" : "false");
        });
        box.classList.toggle("is-true", mode === 1);
        animateTo(mode);
      });
    });

    // ── the 24-hour clock: Earth's 4.6 billion years squeezed into one day
    function daySeconds(ma) { return (AGE - ma) / AGE * 86400; }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function clockTime(sec, seconds) {
      sec = Math.floor(sec + 1e-6);
      var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
      return pad(h) + ":" + pad(m) + (seconds ? ":" + pad(s) : "");
    }
    function point(sec, r) {
      var a = sec / 86400 * 2 * Math.PI;
      return [24 + r * Math.sin(a), 24 - r * Math.cos(a)];
    }

    function drawClock(el, color) {
      var start = daySeconds(parseFloat(el.getAttribute("data-start")));
      var end = daySeconds(parseFloat(el.getAttribute("data-end")));
      var seconds = end - start < 3600;
      var dict = currentDict();
      el.innerHTML = "";
      var face = make("svg", { viewBox: "0 0 48 48", "class": "eh-dial", "aria-hidden": "true", focusable: "false" }, el);
      make("circle", { cx: 24, cy: 24, r: 21, "class": "eh-dial-face" }, face);
      [0, 21600, 43200, 64800].forEach(function (s) {
        var a = point(s, 21), b = point(s, 17.5);
        make("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], "class": "eh-dial-tick" }, face);
      });
      var shown = Math.max(end - start, 600); // the shortest stay visible as a sliver
      var a0 = point(start, 15), a1 = point(Math.min(86400 - 1, start + shown), 15);
      var large = shown > 43200 ? 1 : 0;
      make("path", {
        d: "M" + a0[0].toFixed(2) + " " + a0[1].toFixed(2) + " A15 15 0 " + large + " 1 " + a1[0].toFixed(2) + " " + a1[1].toFixed(2),
        stroke: color, "class": "eh-dial-arc"
      }, face);
      var hand = point(start, 12);
      make("line", { x1: 24, y1: 24, x2: hand[0].toFixed(2), y2: hand[1].toFixed(2), "class": "eh-dial-hand" }, face);
      make("circle", { cx: 24, cy: 24, r: 1.8, "class": "eh-dial-hub" }, face);
      var text = document.createElement("p");
      text.className = "eh-clock-text";
      var endText = end >= 86400 ? "24:00" + (seconds ? ":00" : "") : clockTime(end, seconds);
      text.textContent = (dict["geo.eh.clock"] || "").replace("{start}", clockTime(start, seconds)).replace("{end}", endText);
      var human = el.getAttribute("data-human");
      if (human) {
        var more = document.createElement("span");
        more.className = "eh-clock-human";
        more.textContent = (dict["geo.eh.human"] || "").replace("{human}", clockTime(daySeconds(parseFloat(human)), true));
        text.appendChild(document.createTextNode(" "));
        text.appendChild(more);
      }
      el.appendChild(text);
    }

    function drawClocks() {
      forEach(panels, function (panel) {
        var tab = document.getElementById(panel.getAttribute("aria-labelledby"));
        var clock = panel.querySelector(".eh-clock");
        if (!tab) return;
        panel.style.setProperty("--eh-c", tab.getAttribute("data-color"));
        if (clock) drawClock(clock, tab.getAttribute("data-color"));
      });
    }

    // ── choosing a period
    function select(i, fromPointer) {
      if (i < 0 || i >= tabs.length) return;
      current = i;
      tabs.forEach(function (tab, k) {
        var on = k === i;
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      });
      var id = tabs[i].getAttribute("aria-controls");
      forEach(panels, function (panel) { panel.classList.toggle("is-active", panel.id === id); });
      mark();
      var older = box.querySelector('[data-step="older"]'), younger = box.querySelector('[data-step="younger"]');
      if (older) older.disabled = i === tabs.length - 1;
      if (younger) younger.disabled = i === 0;
      // on a phone the card sits below the column: bring it into view
      if (fromPointer && panelBox) {
        var r = panelBox.getBoundingClientRect();
        if (r.top > window.innerHeight - 120) panelBox.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
      }
    }

    function mark() {
      if (!parts) return;
      var id = current >= 0 ? tabs[current].getAttribute("data-eh") : null;
      parts.layers.forEach(function (p) {
        var on = p.l.id === id;
        p.g.classList.toggle("is-active", on);
        if (p.line) p.line.classList.toggle("is-active", on);
      });
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(i, true); });
      tab.addEventListener("mouseenter", function () {
        var p = parts && parts.layers.filter(function (q) { return q.l.el === tab; })[0];
        if (p) p.g.classList.add("is-hover");
      });
      tab.addEventListener("mouseleave", function () {
        if (parts) parts.layers.forEach(function (q) { q.g.classList.remove("is-hover"); });
      });
    });

    // arrow keys move up (younger) and down (older) the column
    list.addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = current - 1;
      else if (e.key === "ArrowDown" || e.key === "ArrowRight") next = current + 1;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next === null) return;
      e.preventDefault();
      next = Math.max(0, Math.min(tabs.length - 1, next));
      select(next, false);
      tabs[next].focus();
    });

    forEach(box.querySelectorAll(".eh-step"), function (button) {
      button.addEventListener("click", function () {
        select(current + (button.getAttribute("data-step") === "older" ? 1 : -1), false);
      });
    });

    // the "Use as colour theme" buttons and the swatches follow the theme
    function syncTheme() {
      var theme = root.getAttribute("data-theme");
      forEach(box.querySelectorAll("[data-apply-theme]"), function (button) {
        button.setAttribute("aria-pressed", button.getAttribute("data-apply-theme") === theme ? "true" : "false");
      });
      tabs.forEach(function (tab) {
        tab.classList.toggle("is-theme", tab.getAttribute("data-theme-period") === theme);
      });
    }
    if (window.MutationObserver) {
      new MutationObserver(syncTheme).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    }

    box.classList.add("is-ready");
    select(tabs.length - 1, false); // start at the beginning: the Hadean
    build();
    drawClocks();
    syncTheme();

    var queued = 0;
    function rebuild() {
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(build);
    }
    if (window.ResizeObserver) new ResizeObserver(rebuild).observe(list);
    else window.addEventListener("resize", rebuild);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild);
    langHooks.push(function () { rebuild(); drawClocks(); });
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
      if (!pop) return;
      if (!pop.contains(e.target)) {
        close(false);
      } else if (e.target.closest(".term-pop-close")) {
        close(true);
      } else if (e.target.closest(".term-pop-more")) {
        // let the jump to the glossary happen first
        setTimeout(function () { close(false); }, 0);
      }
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
