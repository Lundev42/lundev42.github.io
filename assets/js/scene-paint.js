/*
 * The North Sea drawing (subsurface.js) and the mountains in About me, shown
 * as finished pictures.
 *
 * subsurface.js draws the scene as SVG, some three thousand shapes. That
 * drawing is still the original: what everything looks like is decided there
 * and in index.html's styles. But a browser paints an SVG anew from its
 * shapes whenever something in it moves, and here the water, the boat, the
 * fish and the drill move all the time. That was 30 to 100 ms of work for the
 * graphics card for every frame, on a screen that shows a new one every 8 ms,
 * so the whole page lagged while the drawing was near the window (the owner,
 * 2026-12-28: "the site is still also lagging, find out why").
 *
 * So the browser paints each part of the drawing once, into a picture of its
 * own (a canvas), in small steps in quiet moments after the page has loaded,
 * and before the reader gets there. From then on nothing is painted from its
 * shapes again: the pictures are only moved and laid over one another, as in
 * a game, which takes the graphics card about a millisecond.
 *
 *   rock     the layers, the sky's glow and all their marks, in strips
 *   trap     the oil, the gas and the faults, which fade in when it is found
 *   well     the well, the bit and its tools, and the chips round them
 *   under    what lies under the water line, and the far sea
 *   over     the line, the platform, the boat, their lights, fish and crabs
 *   deep     the gneiss behind Ta kontakt, in strips
 *
 * The names stay as they are: real text, over the pictures. The SVG stays in
 * its place too, hidden (index.html, .is-painted), and is shown again while
 * the pictures are made anew for another window size or language. (In another
 * colour theme the old ones stay until the new ones are ready.) Where this
 * cannot work (an old browser, or anything going wrong) the SVG is what is
 * seen, moving as it did before.
 *
 * The mountains are a still picture, so they are simply painted once: see
 * the end of this file.
 *
 * Plain script, no dependencies; loaded before subsurface.js, which uses it.
 */
(function () {
  "use strict";

  if (!window.Promise || !window.Path2D || !window.XMLSerializer || !window.Map) return;

  var NS = "http://www.w3.org/2000/svg";
  var root = document.documentElement;
  var STRIP = 256;       // a strip of the rock is this many of the screen's px high
  var FINE = 2;          // what turns or slides is kept at twice its size

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function list(l) { return Array.prototype.slice.call(l); }
  function write(node) { return new XMLSerializer().serializeToString(node); }

  // the browser's next quiet moment, or soon in any case
  function rest(go) {
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 100 });
    else setTimeout(go, 12);
  }

  function paper(w, h, kept) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, w); c.height = Math.max(1, h);
    // (kept: in the computer's own memory, not on the graphics card)
    var g = c.getContext("2d", kept ? { willReadFrequently: true } : undefined);
    if (!g) throw new Error("no canvas");
    return { c: c, g: g };
  }

  /* ── the styles: the rules that colour the drawing, as they hold now ── */
  function styles(at) {
    var rules = [];
    (function walk(l) {
      for (var i = 0; i < l.length; i++) {
        var r = l[i];
        if (r.selectorText != null) {
          var names = r.selectorText.match(/\.geo-[\w-]+/g);
          if (names) rules.push({ names: names.map(function (n) { return n.slice(1); }), css: r.cssText });
        } else if (r.media) { if (window.matchMedia(r.media.mediaText).matches) walk(r.cssRules); }
        else if (r.conditionText != null && window.CSS && CSS.supports) { if (CSS.supports(r.conditionText)) walk(r.cssRules); }
      }
    })([].concat.apply([], list(document.styleSheets).map(function (s) { try { return list(s.cssRules); } catch (e) { return []; } })));
    // the colours those rules take from the page
    var seen = {}, own = "", cs = getComputedStyle(at);
    rules.forEach(function (r) {
      (r.css.match(/var\(\s*--[\w-]+/g) || []).forEach(function (v) {
        v = v.replace(/^var\(\s*/, "");
        if (seen[v]) return;
        seen[v] = 1;
        var x = cs.getPropertyValue(v).trim();
        if (x && !/["&<>]/.test(x)) own += v + ":" + x + ";";
      });
    });
    return { rules: rules, own: own };
  }

  // some parts of the drawing (markup) as a drawing of their own, with the
  // styles, gradients, masks and patterns they use: box is the part of the
  // drawing it shows, w x h its size in px, cls the scene's classes
  function sketch(st, markup, box, w, h, cls) {
    var css = [], defs = "", ids = {}, names = { "geo-scene": 1 };
    function refs(text) {
      var m, re = /url\(\s*(?:"|'|&quot;)?#([\w-]+)|href="#([\w-]+)"/g;
      while ((m = re.exec(text))) fetchId(m[1] || m[2]);
    }
    function fetchId(id) {
      if (ids[id]) return;
      ids[id] = 1;
      var el = document.getElementById(id);
      if (!el) return;
      var text = write(el);
      defs += text;
      refs(text);
      use(text);
    }
    function use(text) {
      (text.match(/geo-[\w-]+/g) || []).forEach(function (n) { names[n] = 1; });
      st.rules.forEach(function (r, q) {
        if (css[q] || !r.names.some(function (n) { return names[n]; })) return;
        css[q] = r.css;
        refs(r.css);
      });
    }
    refs(markup);
    use(markup);
    css = css.filter(Boolean).join("\n");
    var svg = '<svg xmlns="' + NS + '" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + w + '" height="' + h + '" viewBox="' + [box.x, box.y, box.w, box.h].join(" ") +
      '" preserveAspectRatio="none" data-theme="' + (root.getAttribute("data-theme") || "") + '" data-mode="' + (root.getAttribute("data-mode") || "") + '" style="' + st.own + '">' +
      "<style><![CDATA[" + css + "\n*{animation:none!important;transition:none!important}]]></style>" +
      '<g class="' + cls + '"><defs>' + defs + "</defs>" + markup + "</g></svg>";
    return "data:image/svg+xml;charset=utf-8," + svg.replace(/%/g, "%25").replace(/#/g, "%23").replace(/\s*\n\s*/g, " ");
  }
  function load(src) {
    return new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { no(new Error("a part would not load")); };
      im.src = src;
    });
  }

  // a part of an image (its corner at x, y), painted: in the background where
  // the browser can do that, so that the page need not wait for it, else here
  function cut(im, x, y, w, h) {
    function here() {
      var p = paper(w, h, true);
      p.g.drawImage(im, -x, -y);
      return p.c;
    }
    if (!window.createImageBitmap) return Promise.resolve(here());
    return createImageBitmap(im, x, y, w, h).then(null, here);
  }

  // elements of a drawing by themselves, each in copies of the groups it
  // stands in (which colour, mask and clip it), as markup. edit may change
  // the copies first
  function only(els, edit) {
    var top = document.createElementNS(NS, "g"), made = new Map();
    function home(node) {
      if (node.nodeName.toLowerCase() === "svg") return top;
      var c = made.get(node);
      if (!c) { c = node.cloneNode(false); made.set(node, c); home(node.parentNode).appendChild(c); }
      return c;
    }
    els.forEach(function (el) { home(el.parentNode).appendChild(el.cloneNode(true)); });
    if (edit) edit(top);
    return list(top.childNodes).map(write).join("");
  }
  function strip(top, sel, names) {
    list(top.querySelectorAll(sel)).forEach(function (el) { names.forEach(function (n) { el.removeAttribute(n); }); });
  }
  function drop(top, sel) { list(top.querySelectorAll(sel)).forEach(function (el) { el.parentNode.removeChild(el); }); }

  // a colour as numbers (r, g, b from 0 to 255, a from 0 to 1)
  var dot = null;
  function rgba(colour) {
    var m = /^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\s*\)$/.exec(colour);
    if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
    dot = dot || paper(1, 1, true);
    dot.g.clearRect(0, 0, 1, 1);
    dot.g.fillStyle = colour;
    dot.g.fillRect(0, 0, 1, 1);
    var d = dot.g.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  }
  function tint(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + c[3] * a + ")"; }

  /* the flame's flicker, as in index.html (@keyframes geo-flicker): how wide
     and high it is, and how it leans (degrees) */
  var FLICKER = [[0, 1, 1, 0], [0.35, 0.93, 1.1, -6], [0.7, 1.05, 0.93, 4], [1, 0.97, 1.05, -3]];
  function ease(t) { // CSS's ease-in-out
    var lo = 0, hi = 1, m = t, q;
    for (q = 0; q < 18; q++) {
      m = (lo + hi) / 2;
      if (3 * m * (1 - m) * (1 - m) * 0.42 + 3 * m * m * (1 - m) * 0.58 + m * m * m < t) lo = m; else hi = m;
    }
    return 3 * m * m * (1 - m) + m * m * m;
  }
  function there(t, dur) { var p = (t / dur) % 2; if (p < 0) p += 2; return p > 1 ? 2 - p : p; }
  function flicker(p) {
    for (var q = 1; q < 3 && p > FLICKER[q][0]; q++);
    var a = FLICKER[q - 1], b = FLICKER[q], f = ease((p - a[0]) / (b[0] - a[0]));
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }

  /* the glow round the sea's line is a stroke 5 px wide, blurred (3.5 px):
     as the same line drawn a few times, wider and wider, each very faint,
     which comes to the same and needs no blur. Each: its width, and its
     share of the stroke's own strength */
  var GLOW = (function () {
    function phi(z) { // the normal distribution, summed up to z
      var t = 1 / (1 + 0.2316419 * Math.abs(z));
      var p = 1 - Math.exp(-z * z / 2) / 2.5066283 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return z >= 0 ? p : 1 - p;
    }
    function at(d) { return phi((2.5 - d) / 3.5) - phi((-2.5 - d) / 3.5); }
    var out = [], edges = [1.6, 3.2, 4.6, 6.2, 8.4];
    edges.forEach(function (e, q) {
      var from = q + 1 < edges.length ? at((e + edges[q + 1]) / 2) : 0;
      out.push([2 * e, at((q ? edges[q - 1] + e : e) / 2) - from]);
    });
    return out;
  })();

  window.GeoPaint = function (scene, kSvg) {
    var rockSvg = scene.querySelector(".geo-rock"), frontSvg = scene.querySelector(".geo-front");
    var api = { on: false, making: false, failed: false, make: make, stop: stop, frame: frame, ratio: 0 };
    var turn = 0;                     // which making this is; an older one gives up
    var k = 1, grid = 1, st = null, jobs = [], coming = [];
    var shown = [];                   // the canvases on the page
    var covered = [];                 // the drawings (svg) that lie hidden under them
    var b = null, P = null;           // the drawing they show, and its pictures
    var trap, well, under, over, far, lamps;
    var gone = null;                  // called when the graphics card has lost them

    // (kept: others take their place, and the drawing stays hidden)
    function stop(kept) {
      turn++;
      jobs = []; coming = []; wanted = [];
      api.on = api.making = false;
      if (!kept) covered.forEach(function (svg) { svg.classList.remove("is-painted"); });
      covered = [];
      shown.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
      shown = [];
      b = P = trap = well = under = over = far = lamps = null;
    }

    /* ── making the pictures ── */
    // the box, in the drawing's px, grown until its edges lie between px both
    // of the page and of the screen: a picture that is a fraction of a px off
    // is stretched to fit, and goes soft
    function cell(x, y, w, h) {
      var x0 = Math.floor(x / grid + 1e-6) * grid, y0 = Math.floor(y / grid + 1e-6) * grid;
      return { x: Math.round(x0 * k), y: Math.round(y0 * k),
        w: Math.max(1, Math.round((Math.ceil((x + w) / grid - 1e-6) * grid - x0) * k)), h: Math.max(1, Math.round((Math.ceil((y + h) / grid - 1e-6) * grid - y0) * k)) };
    }
    function gridOf() { for (var n = 1; n <= 20; n++) if (Math.abs(n * k - Math.round(n * k)) < 0.004) return n; return 1; }
    function boxOf(els, pad) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      els.forEach(function (el) {
        var r = el.getBBox();
        if (!r.width && !r.height) return;
        x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.width); y1 = Math.max(y1, r.y + r.height);
      });
      if (x1 < x0) return null;
      pad = pad || 0;
      return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
    }
    function within(r, x0, y0, x1, y1) {
      var a = Math.max(r.x, x0), t = Math.max(r.y, y0);
      return { x: a, y: t, w: Math.max(0.1, Math.min(r.x + r.w, x1) - a), h: Math.max(0.1, Math.min(r.y + r.h, y1) - t) };
    }

    // a picture that is wanted: w x h px of the screen, showing the box of
    // the drawing (markup). They share a few images, on which they stand one
    // under the other, each as a drawing (svg) of its own
    var wanted = [];
    function want(pic, markup, box) {
      wanted.push({ pic: pic, markup: markup, box: box });
      return pic;
    }
    function fetchWanted() {
      while (wanted.length) {
        var some = [], w = 1, h = 0;
        while (wanted.length && (!some.length || h + wanted[0].pic.h < 1600)) {
          var t = wanted.shift();
          t.top = h;
          h += t.pic.h + 2;
          w = Math.max(w, t.pic.w);
          some.push(t);
        }
        sharing(some, w, h);
      }
    }
    function sharing(some, w, h) {
      var im = null;
      jobs.push(function () {
        im = sketch(st, some.map(function (t) {
          return '<svg x="0" y="' + t.top + '" width="' + t.pic.w + '" height="' + t.pic.h + '" viewBox="' + [t.box.x, t.box.y, t.box.w, t.box.h].join(" ") + '" preserveAspectRatio="none" overflow="hidden">' + t.markup + "</svg>";
        }).join(""), { x: 0, y: 0, w: w, h: h }, w, h, "geo-scene is-oil is-done");
      }, function () { return load(im).then(function (i) { im = i; }); });
      some.forEach(function (t) {
        jobs.push(function () { coming.push(cut(im, 0, t.top, t.pic.w, t.pic.h).then(function (c) { t.pic.c = c; })); });
      });
    }
    // (what is being painted in the background, and a job that waits for it)
    function waitFor() { var all = coming; coming = []; return Promise.all(all); }
    // a picture of parts of the drawing that stay where they are
    function still(markup, box) {
      var ce = cell(box.x, box.y, box.w, box.h);
      return want(ce, markup, { x: ce.x / k, y: ce.y / k, w: ce.w / k, h: ce.h / k });
    }
    // a picture of something that moves or turns, in its own px round its
    // own middle, drawn at scale times that size, kept finer than the screen
    function loose(markup, box, scale) {
      var f = k * FINE * (scale || 1), w = Math.ceil(box.w * f), h = Math.ceil(box.h * f), at = { x: box.x, y: box.y, w: w / f, h: h / f };
      return want({ w: w, h: h, at: at }, markup, at);
    }

    // a canvas on the page, over the box, just before the element next.
    // (kept: a picture that stays as it is. In the computer's own memory the
    // browser takes it for a part of the page behind it and paints them
    // together; on the graphics card it would be one more layer over it)
    function sheet(box, next, kept) {
      var ce = cell(box.x, box.y, box.w, box.h), s = paper(ce.w, ce.h, kept);
      s.x = ce.x; s.y = ce.y; s.w = ce.w; s.h = ce.h;
      s.c.className = "geo-pic";
      s.c.setAttribute("aria-hidden", "true");
      s.c.style.cssText = "left:" + ce.x / k + "px;top:" + ce.y / k + "px;width:" + ce.w / k + "px;height:" + ce.h / k + "px;visibility:hidden";
      s.c.of = next;
      s.c.addEventListener("contextlost", gone);
      shown.push(s.c);
      next.parentNode.insertBefore(s.c, next);
      return s;
    }

    // the drawing (model) as pictures. tell() when they are ready, or when it
    // did not work; lost() when the graphics card has lost them. beside: the
    // ones from before are still on the page, so all of these are to be seen
    // at once, when the last of them is ready
    function make(model, tell, lost, beside) {
      stop();
      var mine = turn;
      api.making = true;
      function fail(e) {
        if (mine !== turn) return;
        stop();
        api.failed = true;
        if (window.console && console.warn) console.warn("The North Sea drawing stays as it is:", e);
        tell();
      }
      b = model;
      gone = function () { if (mine === turn) lost(); };
      jobs = [function () {
        k = api.ratio = window.devicePixelRatio || 1;
        grid = gridOf();
        st = styles(scene.parentElement);
        P = {};
      }, planSea, planRig, planBoat, planLife, planWell, planTrap, planSheets, function () { together(tell, beside); }];
      (function next() {
        rest(function () {
          var from = performance.now(), r;
          try {
            do {
              if (mine !== turn || !jobs.length) return;
              r = jobs.shift()();
              if (r && r.then) { r.then(next, fail); return; }
            } while (performance.now() - from < 5);
          } catch (e) { fail(e); return; }
          next();
        });
      })();
    }
    // what is painted, in which order; done() once the pictures of all that
    // moves have taken the place of their drawing
    function together(done, beside) {
      fetchWanted();
      var rock = strips(rockSvg, list(rockSvg.children).filter(function (el) { return el.tagName === "g" && !el.classList.contains("geo-labels"); }), b.W, b.H, "geo-scene");
      var deep = kSvg && !kSvg.hasAttribute("hidden") && kSvg.querySelector(".geo-deep");
      if (deep) rock = rock.concat(strips(kSvg, [deep], b.W, +kSvg.getAttribute("height"), "geo-deep-pic"));
      jobs.push(function () { return Promise.all(coming); }, launch);
      // (each canvas is laid out in a moment of its own, before it is seen)
      jobs.push(paintFar, function () { paintUnder(living()); }, function () { paintOver(living(), clock()); });
      function showRock() { show(rockSvg); if (deep) show(kSvg); }
      function showMoving() {
        api.making = false;
        api.on = true;
        frame({ all: true });
        show(frontSvg);
        done();
      }
      jobs = beside ? jobs.concat(rock, function () { showRock(); showMoving(); }) : jobs.concat(showMoving, rock, showRock);
    }
    function living() { return b.life && b.life(); }
    function clock() { return performance.now() / 1000; }
    // the pictures of one of the drawings take its place
    function show(svg) {
      shown.forEach(function (c) { if (c.of === svg) c.style.visibility = ""; });
      covered.push(svg);
      svg.classList.add("is-painted");
    }

    /* every picture there is to make */
    function one(sel) { return frontSvg.querySelector(sel); }
    function all(sel) { return list(frontSvg.querySelectorAll(sel)); }

    function planSea() {
      var W = b.W, H = b.H, sea = b.sea, z = b.zones, calmT = z.calmTop, calmB = z.calmBot, floor = z.floor;
      // the water as if it reached up to the waves' highest crests, the sand
      // and the mounds behind the legs
      P.bed = still('<g class="geo-water"><g mask="url(#geo-mask-fill)"><path class="geo-sea-water" d="M' + z.x0 + "," + (calmT - 2) + " L" + z.x1 + "," + (calmT - 2) + " L" + sea.floor + 'Z"/></g></g>' +
        only([one(".geo-sand"), one(".geo-heaps")]), within({ x: z.left, y: calmT - 1, w: W, h: H }, 0, 0, W, floor));
      P.legsWet = still(only([one(".geo-legs.is-wet")], function (t) { strip(t, "[clip-path]", ["clip-path"]); }), within(boxOf(all(".geo-legs"), 3), 0, calmT - 1, W, H));
      // the haze over what lies in the water, the mounds in front of the
      // legs and the light under the platform
      P.veil = still('<g class="geo-haze"><g mask="url(#geo-mask-fill)"><path style="fill:url(#geo-sea-haze)" d="M' + z.x0 + "," + sea.base + " L" + z.x1 + "," + sea.base + " L" + sea.floor + 'Z"/></g></g>' +
        only([one(".geo-humps"), one(".geo-underlight")]), within({ x: z.left, y: 0, w: W, h: H }, 0, sea.base - 66 * b.s, W, floor));
      // the far sea: each row by itself, down to where the next one hides
      // it, and what it fades out by
      P.rows = all(".geo-surf > g:first-child > .geo-swell").map(function (el, q, rows) {
        var r = el.getBBox(), rw = b.rows[q], under = q + 1 < rows.length ? Math.min(calmB, b.rows[q + 1].low + 2) : calmB;
        return still(only([el], function (t) { strip(t, "*", ["mask", "transform"]); }), { x: z.rowX0 - rw.L - 1, y: r.y - rw.bob - 1, w: W + 1 - (z.rowX0 - rw.L - 1), h: under + 1 - (r.y - rw.bob - 1) });
      });
      var sky = P.skyBox = { x: z.left, y: z.yHor - 24, w: W - z.left, h: calmB + 1 - (z.yHor - 24) };
      P.sky = still('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff" mask="url(#geo-mask-sky)"/>', sky);
      P.far = getComputedStyle(one(".geo-surf-far")).fill;
      var hz = getComputedStyle(one(".geo-horizon"));
      P.horizon = tint(rgba(hz.stroke), +hz.strokeOpacity);
    }

    // the platform and its lights
    function planRig() {
      var W = b.W, H = b.H;
      P.halo = getComputedStyle(one(".geo-glow-back")).display === "none" ? null :
        still(only([one(".geo-glow-back")], function (t) { strip(t, "[style]", ["style"]); }), within(boxOf([one(".geo-halo")], 1), 0, 0, W, H));
      P.legs = still(only([one(".geo-lit > .geo-legs")], function (t) { strip(t, "[clip-path]", ["clip-path"]); }), within(boxOf(all(".geo-legs"), 3), 0, 0, W, b.zones.calmBot + 1));
      P.rig = still(only([one(".geo-rig")], function (t) { drop(t, ".geo-flare"); }), within(boxOf([one(".geo-rig")], 4), 0, 0, W, H));
      var shine = getComputedStyle(one(".geo-lit > .geo-lights"));
      P.shine = { screen: shine.mixBlendMode === "screen", a: +shine.opacity };
      // (how strong they are together, and how they are added on, is left
      // to paintOver: here each is as it is by itself)
      var alone = function (t) { list(t.querySelectorAll(".geo-lights")).forEach(function (el) { el.style.opacity = 1; el.style.mixBlendMode = "normal"; }); };
      var beams = all(".geo-lit > .geo-lights > .geo-beam").filter(function (el) { return getComputedStyle(el).display !== "none"; });
      P.beams = beams.length ? still(only(beams, alone), within(boxOf(beams, 2), 0, 0, W, H)) : null;
      var lampEls = all(".geo-lit > .geo-lights > .geo-lampglow, .geo-lit > .geo-lights > .geo-bulb");
      P.lamps = still(only(lampEls, alone), within(boxOf(lampEls, 2), 0, 0, W, H));
      var fl = one(".geo-flare-light");
      P.flareLight = still(only([fl], function (t) { strip(t, "[style]", ["style"]); alone(t); }), within(boxOf([fl], 1), 0, 0, W, H));
      var spot = one(".geo-spot");
      P.spot = null;
      if (spot && getComputedStyle(spot).display !== "none") {
        var srx = +spot.getAttribute("rx"), sry = +spot.getAttribute("ry");
        P.spot = loose(only([spot], function (t) { alone(t); list(t.querySelectorAll(".geo-spot")).forEach(function (el) { el.setAttribute("cx", 0); el.setAttribute("cy", 0); }); }), { x: -srx - 1, y: -sry - 1, w: 2 * srx + 2, h: 2 * sry + 2 });
      }
      var seen = [P.beams, P.lamps, P.flareLight].filter(Boolean), lx = Infinity, ly = Infinity, lx2 = 0, ly2 = 0;
      seen.forEach(function (p) { lx = Math.min(lx, p.x); ly = Math.min(ly, p.y); lx2 = Math.max(lx2, p.x + p.w); ly2 = Math.max(ly2, p.y + p.h); });
      lamps = paper(lx2 - lx, ly2 - ly);
      lamps.x = lx; lamps.y = ly;

      // the flame and the glow round it
      var gl = one(".geo-flare-glow"), fm = one(".geo-flare").transform.baseVal.consolidate().matrix;
      P.flame = { m: fm, a: 1, parts: [[".geo-flame", 0.8, 0], [".geo-flame-core", 0.55, -0.3]].map(function (f) {
        var el = one(f[0]), r = el.getBBox();
        return { path: new Path2D(el.getAttribute("d")), fill: getComputedStyle(el).fill, ox: r.x + r.width / 2, oy: r.y + r.height, dur: f[1], late: f[2] };
      }) };
      var gr = gl.getBBox();
      P.flameGlow = still(only([gl]), { x: fm.e + gr.x * fm.a - 1, y: fm.f + gr.y * fm.d - 1, w: gr.width * fm.a + 2, h: gr.height * fm.d + 2 });
    }

    // the boat: its hull carried on down, the drawing itself (from its own
    // file) and its lamps; what of the hull lies under the water; and the
    // foam along its side. And the line it lies on
    function planBoat() {
      var dry = one(".geo-lit > .geo-ship"), pose = dry.querySelector(".geo-ship-pose"), art = pose.querySelector("image");
      var bare = function (t) { strip(t, "[clip-path]", ["clip-path"]); strip(t, ".geo-ship-pose", ["transform"]); };
      var hull = pose.querySelector(".geo-boat-hull"), sb = boxOf([pose], 6);
      var lamp = pose.querySelector(".geo-lights");
      P.ship = loose(only([hull], bare), sb);
      P.shipArt = { href: art.getAttribute("href"), m: art.transform.baseVal.consolidate().matrix, w: +art.getAttribute("width"), h: +art.getAttribute("height") };
      P.shipLamps = loose(only([lamp], bare), sb);
      P.shipLit = getComputedStyle(lamp).mixBlendMode === "screen" ? "screen" : "source-over";
      P.shipWet = loose(only([one(".geo-ship.is-wet .geo-boat-hull")], bare), boxOf([one(".geo-ship.is-wet .geo-ship-pose")], 2));
      P.foam = loose(only([one(".geo-ship-foam .geo-boat-foam")], bare), boxOf([one(".geo-ship-foam .geo-ship-pose")], 2));

      // the line's own colours, each fading in where the line begins
      function line(sel, wide) {
        var el = one(sel), cs = getComputedStyle(el), c = rgba(cs.stroke);
        return { c: c, a: +cs.strokeOpacity, w: wide || parseFloat(cs.strokeWidth) };
      }
      P.line = line(".geo-sea-ln");
      P.glow = line(".geo-sea-glow");
      P.crest = line(".geo-crest use");
    }
    // the boat's own drawing laid over its hull, and its lamps added on
    function launch() {
      return load(P.shipArt.href).then(function (im) {
        var hull = P.ship, art = P.shipArt, m = art.m, f = k * FINE, p = paper(hull.w, hull.h, true), g = p.g;
        g.drawImage(hull.c, 0, 0);
        g.setTransform(f, 0, 0, f, -hull.at.x * f, -hull.at.y * f);
        g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        g.drawImage(im, 0, 0, art.w, art.h);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = P.shipLit;
        g.drawImage(P.shipLamps.c, 0, 0);
        hull.c = p.c;
      });
    }

    // copies of parts that move, as they are when they stand at the middle
    // of their own px, straight and in front
    function free(t) {
      strip(t, "[transform]", ["transform"]);
      strip(t, "[clip-path]", ["clip-path"]);
      list(t.querySelectorAll(".is-back")).forEach(function (el) { el.classList.remove("is-back"); });
    }
    // the fish and the crabs, in parts that turn
    function planLife() {
      P.fish = {};
      ["small", "cod"].forEach(function (kind) {
        var el = one(".geo-fish.is-" + kind);
        if (!el) return;
        var tail = el.querySelector(".geo-fish-tail"), rest1 = list(el.firstChild.children).filter(function (c) { return c !== tail; });
        P.fish[kind] = { body: loose(only(rest1, free), boxOf(rest1, 1.2)), tail: loose(only([tail], free), boxOf([tail], 1)) };
      });
      var back = one(".geo-fish.is-back");
      P.backA = back ? +getComputedStyle(back).opacity : 1;
      var crab = one(".geo-crab");
      if (crab) {
        var legEls = list(crab.querySelectorAll(".geo-crab-leg")), claw = crab.querySelector(".geo-crab-claw.is-right");
        var body = list(crab.children).filter(function (c) { return legEls.indexOf(c) < 0 && c !== claw; });
        P.crab = { legs: legEls.map(function (el) { return loose(only([el], free), boxOf([el], 1.5)); }), claw: loose(only([claw], free), boxOf([claw], 1.5)), body: loose(only(body, free), boxOf(body, 1.5)) };
      }
    }

    // the well: the bit and its tools as pictures, the hole, the casing and
    // the pipe as the lines they are
    function planWell() {
      var bitSz = b.bitSz[1], bit = one(".geo-bit-shake");
      P.wheels = list(bit.querySelectorAll(".geo-bit-wheel")).map(function (w) {
        var m = w.parentNode.transform.baseVal.consolidate().matrix;
        return { pic: loose(only([w], free), boxOf([w], 0.6), bitSz), x: m.e, y: m.f };
      });
      var steel = list(bit.children).filter(function (c) { return !c.querySelector(".geo-bit-wheel"); });
      P.bit = loose(only(steel, free), boxOf(steel, 0.6), bitSz);
      P.tools = b.bhaParts.map(function (el) {
        var was = el.style.display;
        el.style.display = "";
        var pic = loose(only([el], free), boxOf(list(el.children), 0.6), bitSz);
        el.style.display = was;
        return pic;
      });
      function stroke(el) {
        var cs = getComputedStyle(el);
        return { path: new Path2D(el.getAttribute("d")), w: parseFloat(cs.strokeWidth), cap: cs.strokeLinecap, join: cs.strokeLinejoin, ink: ink(cs.stroke), a: +cs.strokeOpacity * (/geo-(pipe|dp)/.test(el.getAttribute("class")) ? 1 : +cs.opacity) };
      }
      P.holes = b.holes.map(function (el) {
        var s = stroke(el);
        s.from = parseFloat(el.getAttribute("data-from")); s.to = parseFloat(el.getAttribute("data-to"));
        return s;
      });
      P.pipes = b.pipes.map(function (el) {
        var wall = el.querySelector(".geo-pipe-wall"), shoe = el.querySelector(".geo-shoe");
        return { el: el, wallEl: wall, wall: stroke(wall), bore: stroke(el.querySelector(".geo-pipe-bore")), len: parseFloat(wall.style.strokeDasharray),
          shoeEl: shoe, shoe: new Path2D(shoe.getAttribute("d")), shoeInk: getComputedStyle(shoe).fill, set: el.classList.contains("is-set") ? -1e9 : 0 };
      });
      P.tube = all(".geo-dp-wall, .geo-dp-bore").map(stroke);
      P.string = all(".geo-dp-edge, .geo-dp").map(stroke);
      // the chips' colours, one look for each class a chip can have
      P.chips = {};
      var chip = b.chips[0].el, was = chip.getAttribute("class");
      b.chipKinds.forEach(function (kind) {
        chip.setAttribute("class", kind);
        var cs = getComputedStyle(chip);
        P.chips[kind] = { fill: cs.fill, stroke: cs.stroke, w: parseFloat(cs.strokeWidth) };
      });
      chip.setAttribute("class", was);
    }

    // the oil, the gas and the faults
    function planTrap() {
      var W = b.W, H = b.H, res = boxOf(all(".geo-breaks, .geo-oil"), 3), foot = boxOf([one(".geo-tdglow")], 1);
      var tb = { x: Math.min(res.x, foot.x), y: Math.min(res.y, foot.y) };
      tb.w = Math.max(res.x + res.w, foot.x + foot.w) - tb.x; tb.h = Math.max(res.y + res.h, foot.y + foot.h) - tb.y;
      tb = P.trapBox = within(tb, 0, 0, W, H);
      P.oil = still(only([one(".geo-oil")], function (t) { drop(t, ".geo-owc"); }), tb);
      P.owc = still(only([one(".geo-owc")]), within(boxOf([one(".geo-owc")], 2), 0, 0, W, H));
      P.foot = still(only([one(".geo-td")], function (t) { list(t.querySelectorAll(".geo-td")).forEach(function (el) { el.style.opacity = 1; }); }), within(foot, 0, 0, W, H));
      P.breaks = still(only([one(".geo-breaks")]), tb);
      P.oilEl = one(".geo-oil"); P.owcEl = one(".geo-owc"); P.footEl = one(".geo-td");
    }

    // and the canvases on which they come together
    function planSheets() {
      var W = b.W, H = b.H, z = b.zones, sky = P.skyBox, x0 = Infinity, x1 = -Infinity;
      trap = sheet(P.trapBox, frontSvg);
      b.pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); });
      well = sheet(within({ x: x0 - 26, y: b.ySea - 40, w: x1 - x0 + 52, h: H }, 0, 0, W, H), frontSvg);
      well.until = 0;
      under = sheet(within({ x: z.left, y: z.yHor - 25, w: W, h: H }, 0, 0, W, z.floor), frontSvg);
      over = sheet(within({ x: Math.min(z.seaA - 8, P.halo ? P.halo.x / k : W, P.flareLight.x / k), y: 0, w: W, h: H }, 0, 0, W, z.floor), frontSvg);
      far = cell(sky.x, sky.y, sky.w, sky.h);
      var p = paper(far.w, far.h);
      far.c = p.c; far.g = p.g;
    }

    // jobs that paint a drawing which stays as it is, in strips across the
    // page; the jobs it returns lay them out, once they are painted
    function strips(svg, els, W, H, cls) {
      var whole = cell(0, 0, W, H), im = null, tall = Math.max(1, Math.round(STRIP / k / grid)) * grid, laid = [];
      jobs.push(function () { im = els.map(write).join(""); },
        function () { im = sketch(st, im, { x: 0, y: 0, w: whole.w / k, h: whole.h / k }, whole.w, whole.h, cls); },
        function () { return load(im).then(function (i) { im = i; }); });
      for (var y = 0; y < H; y += tall) (function (y) {
        var s, painted;
        jobs.push(function () {
          s = sheet({ x: 0, y: y, w: W, h: Math.min(tall, H - y) }, svg, true);
          // (nothing past the drawing's own foot)
          painted = cut(im, 0, s.y, s.w, Math.min(s.h, Math.round(H * k) - s.y));
        });
        laid.push(function () { return painted.then(function (c) { s.g.drawImage(c, 0, 0); if (c.close) c.close(); }); });
      })(y);
      return laid;
    }

    // a stroke's colour, or its gradient (up and down the drawing)
    function ink(paintBy) {
      var id = /url\(["']?#([\w-]+)/.exec(paintBy);
      if (!id) return paintBy;
      var el = document.getElementById(id[1]), n = function (a) { return parseFloat(el.getAttribute(a)); };
      var g = paper(1, 1).g.createLinearGradient(n("x1"), n("y1"), n("x2"), n("y2"));
      list(el.querySelectorAll("stop")).forEach(function (s) {
        var cs = getComputedStyle(s);
        g.addColorStop(parseFloat(s.getAttribute("offset")), tint(rgba(cs.stopColor), +cs.stopOpacity));
      });
      return g;
    }

    /* ── laying the pictures together ── */
    function wipe(s) {
      var g = s.g;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, s.c.width, s.c.height);
      return g;
    }
    function plain(g) { g.setTransform(1, 0, 0, 1, 0, 0); }
    // in the drawing's own px
    function own(g, s) { g.setTransform(k, 0, 0, k, -s.x, -s.y); }
    // a still picture, or only its rows from y0 to y1 (px of the screen)
    function put(g, s, p, y0, y1) {
      if (y0 == null) { g.drawImage(p.c, p.x - s.x, p.y - s.y); return; }
      var a = Math.max(p.y, y0), z = Math.min(p.y + p.h, y1);
      if (z > a) g.drawImage(p.c, 0, a - p.y, p.w, z - a, p.x - s.x, a - s.y, p.w, z - a);
    }
    // a loose picture at x, y, turned by deg and drawn sx, sy times its size
    function place(g, s, p, x, y, deg, sx, sy) {
      var a = (deg || 0) * Math.PI / 180, ca = Math.cos(a) * k, sa = Math.sin(a) * k;
      sx = sx == null ? 1 : sx; sy = sy == null ? sx : sy;
      g.setTransform(ca * sx, sa * sx, -sa * sy, ca * sy, x * k - s.x, y * k - s.y);
      g.drawImage(p.c, p.at.x, p.at.y, p.at.w, p.at.h);
    }
    // the same inside a frame that is itself moved and turned (m)
    function placeIn(g, m, p, x, y, deg) {
      var a = (deg || 0) * Math.PI / 180;
      g.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
      g.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y);
      g.drawImage(p.c, p.at.x, p.at.y, p.at.w, p.at.h);
    }
    function frameOf(s, x, y, deg, sx, sy) {
      var a = (deg || 0) * Math.PI / 180, ca = Math.cos(a) * k, sa = Math.sin(a) * k;
      return { a: ca * sx, b: sa * sx, c: -sa * sy, d: ca * sy, e: x * k - s.x, f: y * k - s.y };
    }

    // the water line from x = a to x = z, as the next points of a path
    function along(path, a, z) {
      var sea = b.sea, xs = sea.xs, ys = sea.ys, n = xs.length, q;
      for (q = 0; q < n; q += 2) if (xs[q] >= a - 4 && xs[q] <= z + 4) path.lineTo(xs[q], ys[q]);
      return path;
    }

    // the far sea: its rows, each a little on to the right of where they were
    function paintFar() {
      var g = wipe(far), sea = b.sea, z = b.zones;
      own(g, far);
      g.fillStyle = P.far;
      g.fillRect(z.rowX0, z.yHor, b.W + 20 - z.rowX0, b.H);
      P.rows.forEach(function (p, q) {
        var rw = sea.rows[q];
        g.setTransform(1, 0, 0, 1, rw.dx * k, rw.dy * k);
        put(g, far, p);
      });
      own(g, far);
      g.strokeStyle = P.horizon; g.lineWidth = 1;
      g.beginPath(); g.moveTo(z.rowX0, z.yHor + 0.5); g.lineTo(b.W + 20, z.yHor + 0.5); g.stroke();
      plain(g);
      g.globalCompositeOperation = "destination-in";
      put(g, far, P.sky);
    }

    function paintFish(g, s, f, a) {
      var kind = P.fish[f.kind];
      if (!kind || f.px == null) return;
      g.globalAlpha = a;
      var m = frameOf(s, f.px, f.py, 0, Math.abs(f.sx) < 0.01 ? 0.01 : f.sx, 1);
      // (turned within its own frame, as the drawing has it: mirrored first)
      var c = Math.cos(f.rot * Math.PI / 180), i = Math.sin(f.rot * Math.PI / 180);
      m = { a: m.a * c + m.c * i, b: m.b * c + m.d * i, c: m.c * c - m.a * i, d: m.d * c - m.b * i, e: m.e, f: m.f };
      placeIn(g, m, kind.body, 0, 0, 0);
      var w = f.wag * Math.PI / 180, tx = f.tailX;
      placeIn(g, m, kind.tail, tx - tx * Math.cos(w), -tx * Math.sin(w), f.wag);
    }

    function paintCrab(g, s, c) {
      if (!P.crab || c.px == null) return;
      var m = frameOf(s, c.px, c.py, 0, 1, 1);
      function round(p, deg, x, y) { var a = deg * Math.PI / 180; placeIn(g, m, p, x - x * Math.cos(a) + y * Math.sin(a), y - x * Math.sin(a) - y * Math.cos(a), deg); }
      P.crab.legs.forEach(function (p, q) { round(p, c.la[q], q < 3 ? -3 : 3, 0.6); });
      round(P.crab.claw, c.wv, 3.8, -1.2);
      placeIn(g, m, P.crab.body, 0, 0, 0);
    }

    // what lies under the water line, and the far sea up to it
    function paintUnder(life) {
      var sea = b.sea, z = b.zones, g = wipe(under), top = Math.floor(z.calmTop * k), foot = Math.ceil(z.calmBot * k), p;
      put(g, under, P.bed, foot, 1e9);
      if (life) life.fish.forEach(function (f) { if (f.back) paintFish(g, under, f, P.backA); });
      g.globalAlpha = 1;
      // (down from the line)
      g.save();
      own(g, under);
      p = new Path2D();
      p.moveTo(z.left - 4, b.H); p.lineTo(z.left - 4, sea.base);
      along(p, z.left, b.W);
      p.lineTo(b.W + 28, b.H); p.closePath();
      g.clip(p);
      plain(g);
      put(g, under, P.bed, top - 2, foot);
      put(g, under, P.legsWet);
      place(g, under, P.shipWet, sea.pose[0], sea.pose[1], sea.pose[2]);
      g.restore();
      plain(g);
      put(g, under, P.veil);
      // (the far sea, up from the line)
      var fx = far.x - under.x, fy = far.y - under.y, cut = top - far.y;
      g.drawImage(far.c, 0, 0, far.c.width, cut, fx, fy, far.c.width, cut);
      g.save();
      own(g, under);
      p = new Path2D();
      p.moveTo(z.left - 4, z.yHor); p.lineTo(z.left - 4, sea.base);
      along(p, z.left, b.W);
      p.lineTo(b.W + 28, z.yHor); p.closePath();
      g.clip(p);
      plain(g);
      g.drawImage(far.c, 0, cut, far.c.width, far.c.height - cut, fx, fy + cut, far.c.width, far.c.height - cut);
      g.restore();
    }

    // the line itself and all that stands over it
    function paintOver(life, now) {
      var sea = b.sea, z = b.zones, g = wipe(over), p, q;
      if (P.halo) { g.globalAlpha = sea.br; put(g, over, P.halo); g.globalAlpha = 1; }
      own(g, over);
      // (it fades in where it begins)
      function inks(l) {
        var gr = g.createLinearGradient(z.seaA, 0, z.seaA2, 0);
        gr.addColorStop(0, tint(l.c, 0)); gr.addColorStop(1, tint(l.c, 1));
        return gr;
      }
      p = along(new Path2D(), z.seaA - 6, b.W + 14);
      g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = P.glow.ink = P.glow.ink || inks(P.glow);
      for (q = 0; q < GLOW.length; q++) { g.globalAlpha = P.glow.a * GLOW[q][1]; g.lineWidth = GLOW[q][0]; g.stroke(p); }
      g.strokeStyle = P.line.ink = P.line.ink || inks(P.line);
      g.globalAlpha = P.line.a; g.lineWidth = P.line.w; g.stroke(p);
      g.translate(0, -1.3);
      g.strokeStyle = P.crest.ink = P.crest.ink || inks(P.crest);
      g.globalAlpha = P.crest.a; g.lineWidth = P.crest.w; g.stroke(p);
      g.globalAlpha = 1;
      // the legs and the boat, down to the line
      var a = Math.min(P.legs.x / k, sea.pose[0] + P.ship.at.x) - 8;
      g.save();
      own(g, over);
      p = new Path2D();
      p.moveTo(a - 8, 0); p.lineTo(a - 8, sea.base);
      along(p, a, b.W);
      p.lineTo(b.W + 28, 0); p.closePath();
      g.clip(p);
      plain(g);
      put(g, over, P.legs);
      place(g, over, P.ship, sea.pose[0], sea.pose[1], sea.pose[2]);
      g.restore();
      plain(g);
      put(g, over, P.rig);
      // the flame
      g.globalAlpha = 0.6 + 0.4 * ease(there(now, 1.6));
      put(g, over, P.flameGlow);
      g.globalAlpha = 1;
      P.flame.parts.forEach(function (f) {
        var s = flicker(there(now - f.late, f.dur));
        own(g, over);
        g.transform(P.flame.m.a, P.flame.m.b, P.flame.m.c, P.flame.m.d, P.flame.m.e, P.flame.m.f);
        g.translate(f.ox, f.oy);
        g.scale(s[0], s[1]);
        g.transform(1, 0, Math.tan(s[2] * Math.PI / 180), 1, 0, 0);
        g.translate(-f.ox, -f.oy);
        g.fillStyle = f.fill;
        g.fill(f.path);
      });
      place(g, over, P.foam, sea.pose[0], sea.pose[1], sea.pose[2]);
      // the lights, together, then added onto what lies under them
      var h = wipe(lamps);
      if (P.beams) put(h, lamps, P.beams);
      if (P.spot) sea.spots.forEach(function (sp) { place(h, lamps, P.spot, sp.x, sp.y, 0); });
      plain(h);
      put(h, lamps, P.lamps);
      h.globalAlpha = sea.fl;
      put(h, lamps, P.flareLight);
      plain(g);
      g.globalAlpha = P.shine.a;
      if (P.shine.screen) g.globalCompositeOperation = "screen";
      put(g, over, lamps);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      if (life) {
        life.fish.forEach(function (f) { if (!f.back) paintFish(g, over, f, 1); });
        g.globalAlpha = 1;
        life.crabs.forEach(function (c) { paintCrab(g, over, c); });
      }
    }

    // a stretch of a line, from its start: len of it, all of it when null
    function draw(g, s, dash, off, wide) {
      g.setLineDash(dash || []);
      g.lineDashOffset = off || 0;
      g.lineCap = s.cap; g.lineJoin = s.join;
      g.lineWidth = wide == null ? s.w : wide;
      g.strokeStyle = s.ink;
      g.stroke(s.path);
    }

    function paintWell(d, chips, now) {
      var g = wipe(well), alpha = 1;
      if (d.done && well.whole && well.whole.c && !chips.some(function (c) { return c.on; })) { put(g, well, well.whole); return; }
      own(g, well);
      P.holes.forEach(function (h) {
        var got = clamp(d.len - h.from, 0, h.to - h.from), len = h.to - h.from + 2;
        if (got < 0.05) return;
        g.globalAlpha = h.a;
        draw(g, h, [len, len], len - got);
      });
      P.pipes.forEach(function (p) {
        if (!p.el.classList.contains("is-set")) return;
        if (!p.set) p.set = now;
        // (run in, and its shoe set, as the styles have them: see index.html)
        var moving = now - p.set < 1.4;
        g.globalAlpha = p.wall.a;
        var off = moving ? parseFloat(getComputedStyle(p.wallEl).strokeDashoffset) || 0 : 0;
        draw(g, p.wall, [p.len, p.len], off);
        draw(g, p.bore, [p.len, p.len], off);
        g.setLineDash([]);
        g.globalAlpha = moving ? +getComputedStyle(p.shoeEl).opacity : 1;
        g.fillStyle = p.shoeInk;
        g.fill(p.shoe);
      });
      if (!d.state) well.from = 0;
      else {
        // (the bit comes into sight as the styles have it)
        if (!well.from) well.from = now;
        if (now - well.from < 0.6) alpha = +getComputedStyle(b.bit).opacity;
        g.save(); bed(g);
        chips.forEach(function (c) { if (c.back) paintChip(g, c); });
        g.restore();
        g.globalAlpha = alpha;
        // the bit
        var m = frameOf(well, d.at[0], d.at[1], d.at[2], d.sz, d.sz), sh = d.shake, r = sh[2] * Math.PI / 180, c = Math.cos(r), i = Math.sin(r);
        m = { a: m.a * c + m.c * i, b: m.b * c + m.d * i, c: m.c * c - m.a * i, d: m.d * c - m.b * i, e: m.a * sh[0] + m.c * sh[1] + m.e, f: m.b * sh[0] + m.d * sh[1] + m.f };
        [0, 1, -1, 2].forEach(function (q) {
          if (q < 0) placeIn(g, m, P.bit, 0, 0, 0);
          else placeIn(g, m, P.wheels[q].pic, P.wheels[q].x, P.wheels[q].y, d.turn * d.dirs[q]);
        });
        // the pipe and the tools behind it
        g.save(); bed(g);
        if (d.pipe > 0) {
          var far1 = [d.pipe, b.total + 20];
          P.tube.forEach(function (s) { g.globalAlpha = alpha * s.a; draw(g, s, far1); });
          P.string.forEach(function (s, q) { g.globalAlpha = alpha * s.a; draw(g, s, far1, 0, d.pipeW[q]); });
          g.setLineDash([]);
        }
        g.globalAlpha = alpha;
        d.parts.forEach(function (t, q) { if (t.on) place(g, well, P.tools[q], t.x, t.y, t.r, d.sz); });
        chips.forEach(function (c) { if (!c.back) paintChip(g, c); });
        g.restore();
      }
      g.globalAlpha = 1;
    }
    // (the pipe, the tools and the chips show only below the seabed)
    function bed(g) { own(g, well); g.beginPath(); g.rect(-10, b.ySea - 0.5, b.W + 20, b.H); g.clip(); }
    function paintChip(g, c) {
      if (!c.on) return;
      var look = P.chips[c.cls];
      var a = c.pose[2] * Math.PI / 180, ca = Math.cos(a) * c.pose[3], sa = Math.sin(a) * c.pose[3], p = new Path2D();
      c.path = c.path || new Path2D(c.el.getAttribute("d"));
      p.addPath(c.path, { a: ca, b: sa, c: -sa, d: ca, e: c.pose[0], f: c.pose[1] });
      own(g, well);
      g.globalAlpha = c.pose[4];
      g.fillStyle = look.fill; g.fill(p);
      g.lineJoin = "round"; g.lineWidth = look.w; g.strokeStyle = look.stroke; g.stroke(p);
    }

    function paintTrap() {
      var g = wipe(trap), oil = +getComputedStyle(P.oilEl).opacity, owc = +getComputedStyle(P.owcEl).opacity, foot = +getComputedStyle(P.footEl).opacity;
      if (oil > 0) { g.globalAlpha = oil; put(g, trap, P.oil); }
      if (oil * owc > 0) { g.globalAlpha = oil * owc; put(g, trap, P.owc); }
      if (foot > 0) { g.globalAlpha = foot; put(g, trap, P.foot); }
      g.globalAlpha = 1;
      put(g, trap, P.breaks);
    }

    // once the well is finished: one picture of all of it, as it stands
    function finishWell() {
      var mine = turn, w = well;
      w.whole = { x: w.x, y: w.y, w: w.w, h: w.h, c: null };
      load(sketch(st, only([one(".geo-well")], function (t) { drop(t, ".geo-chips"); }), { x: w.x / k, y: w.y / k, w: w.w / k, h: w.h / k }, w.w, w.h, "geo-scene is-oil is-done"))
        .then(function (im) { return cut(im, 0, 0, w.w, w.h); })
        .then(function (c) { if (mine === turn) { w.whole.c = c; w.stale = true; } }, function () { /* it stays as it is drawn */ });
    }

    // one frame: what: { all, sea (the water can be seen), rows (the far
    // sea has moved on), drill, chips, life, now }
    function frame(what) {
      if (!api.on) return;
      what = what || {};
      var now = clock(), d = b.drill, life = living();
      if (what.all || what.sea) {
        if (what.all || what.rows) paintFar();
        paintUnder(life);
        paintOver(life, now);
      }
      // the well: only while the bit, its chips or a casing string moves
      if (d.oil !== trap.oil || d.done !== trap.done) { trap.oil = d.oil; trap.done = d.done; trap.until = now + (what.all ? 0 : 2.6); }
      if (what.all || now < trap.until) { paintTrap(); trap.last = false; }
      else if (!trap.last) { trap.last = true; paintTrap(); }
      if (what.well || d.seen !== well.seen) { well.seen = d.seen; well.until = now + 1.5; }
      if (d.done && !well.whole) finishWell();
      if (what.all || now < well.until || well.stale) { well.stale = false; paintWell(d, b.chips, now); well.last = false; }
      else if (!well.last) { well.last = true; paintWell(d, b.chips, now); }
    }

    return api;
  };

  /* ── The mountains in About me (index.html, .land) ──
     Some 1500 shapes, most of them cut along others. Painting them took the
     graphics card longer than all the rest of the page together, and it was
     done again for every frame while a mountain's name was pointed at or
     opened. So the browser paints them once, in the background, into one
     picture of exactly the screen's px, which then stands in their place
     (.land-painted). At the top of the page the front photo covers them that
     long; a reader who is quicker sees the shapes themselves (site.js).
     Their colours are the theme's, so in another theme, as in a window of
     another size, the picture is made again; until it is ready the old one
     stays. (In a narrow window the shapes are shown: index.html.) */
  (function () {
    var section = document.getElementById("om-meg"), svg = section && section.querySelector(".about-scene");
    var land = svg && svg.querySelector(".land"), wide = window.matchMedia("(min-width: 769px)");
    if (!land || !window.ResizeObserver || !window.MutationObserver) return;
    var pic = null, w = 0, h = 0, k = 1, turn = 0;      // k: its px per px of the page
    var made = "";                                      // what it shows: its size and the theme

    // the shapes themselves
    function plain() {
      turn++;
      made = "";
      section.classList.add("land-drawn");
      section.classList.remove("land-painted");
    }

    // the shapes as a picture of w x h px: the part of the drawing that its
    // place on the page shows, in the theme's colours. (The browser rounds
    // the place to whole px, but not the drawing's scale)
    function image() {
      var box = svg.getBoundingClientRect(), all = svg.viewBox.baseVal;
      var scale = Math.max(box.width / all.width, box.height / all.height);
      var x = all.x + (all.width - box.width / scale) / 2, y = all.y + all.height - box.height / scale;
      var colours = getComputedStyle(svg), css = "", seen = {}, shapes = write(land);
      shapes.replace(/class="(c\d+)"/g, function (all, c) {
        if (!seen[c]) css += "." + c + "{fill:" + colours.getPropertyValue("--s" + c).trim() + "}";
        seen[c] = 1;
        return all;
      });
      return load("data:image/svg+xml;charset=utf-8," + ('<svg xmlns="' + NS + '" width="' + w + '" height="' + h + '" viewBox="' +
        [x, y, w / k / scale, h / k / scale].join(" ") + '" preserveAspectRatio="none"><style>' + css + "</style>" + write(svg.querySelector("defs")) + shapes + "</svg>")
        .replace(/%/g, "%25").replace(/#/g, "%23").replace(/\s*\n\s*/g, " "));
    }

    function make() {
      var mine = ++turn, at = [w, h], what = at.concat(root.getAttribute("data-theme")).join(" ");
      if (!wide.matches || !w || !h || what === made) return;
      new Promise(function (ok) { ok(image()); }).then(function (im) {
        return mine === turn ? cut(im, 0, 0, at[0], at[1]) : null;
      }).then(function (all) {
        if (mine !== turn) return;
        pic.c.width = at[0]; pic.c.height = at[1];
        pic.g.drawImage(all, 0, 0);
        made = what;
        section.classList.add("land-painted");
      }).then(null, function () { if (mine === turn) plain(); });
    }

    // its size, in the screen's own px: as the browser itself has rounded it
    var wait = 0;
    var sizes = new ResizeObserver(function (entries) {
      var e = entries[entries.length - 1], d = e.devicePixelContentBoxSize, r = pic.c.getBoundingClientRect(), nw, nh;
      d = d && (d[0] || d);
      k = window.devicePixelRatio || 1;
      if (d && Math.abs(d.inlineSize - r.width * k) < 2) { nw = d.inlineSize; nh = d.blockSize; }
      else if (d) { // a sharp screen that is only imitated (the browser's own tools do that): these are the page's px
        k = Math.ceil(k);
        nw = d.inlineSize * k; nh = d.blockSize * k;
      } else { nw = Math.round(r.right * k) - Math.round(r.left * k); nh = Math.round(r.bottom * k) - Math.round(r.top * k); }
      if (nw === w && nh === h) return;
      var first = !w;
      w = nw; h = nh;
      clearTimeout(wait);
      // (while a window is being dragged larger the old picture is stretched)
      if (first) rest(make); else wait = setTimeout(make, 120);
    });

    function begin() {
      if (pic || !wide.matches) return;
      try { pic = paper(1, 1, true); } catch (e) { plain(); return; }
      pic.c.className = "land-pic";
      pic.c.setAttribute("aria-hidden", "true");
      svg.parentNode.insertBefore(pic.c, svg.nextSibling);
      try { sizes.observe(pic.c, { box: "device-pixel-content-box" }); } catch (e) { sizes.observe(pic.c); }
      new MutationObserver(function () { if (wide.matches) make(); else plain(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    }
    begin();
    if (wide.addEventListener) wide.addEventListener("change", begin);
  })();
})();
