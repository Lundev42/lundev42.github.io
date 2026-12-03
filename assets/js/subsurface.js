/*
 * Jobberfaring (index page): a drawn cross-section of the North Sea under the
 * sea surface (the surface line itself is the .ocean drawing in the first job).
 *
 * - The seabed runs through the middle of the first "Les mer" button, under a
 *   thin cover of soft sediment that passes into the rocks below it.
 * - The rocks, top down: Nordland and Hordaland Gp, the Rogaland Gp (Balder,
 *   Sele, Lista and Våle Fm), the Shetland Gp chalk with the Ekofisk Fm (red)
 *   and Tor Fm (blue) over the Hod Fm, the Cromer Knoll Gp, the Tyne Gp
 *   (Jurassic), the Smith Bank Fm (Triassic), a thick Zechstein salt (white)
 *   on its limestone, and the Rotliegend Gp. The granite basement begins where
 *   Ta kontakt begins (that section is drawn as granite in the page's CSS).
 * - Right of the text the salt swells into a pillow and lifts the layers above
 *   it into a dome. A jacket platform drills a pilot well, bending a little,
 *   into the crest (once, when the platform comes into view) and finds oil
 *   above an oil-water contact.
 * - Fossils lie in the layers; small fish swim in the water and crabs walk on
 *   the seabed.
 *
 * Everything is placed from the page's own layout, so it fits every width.
 * It is muted behind the text and its lines stop short of the text. Phones
 * (768 px and less) get none of it, and nothing moves for visitors who ask for
 * less motion.
 */
(function () {
  "use strict";

  var scene = document.querySelector(".geo-scene");
  var bakgrunn = document.getElementById("bakgrunn");
  if (!scene || !bakgrunn || !window.requestAnimationFrame || !document.createElementNS) return;

  var we = scene.parentElement;
  var root = document.documentElement;
  var NS = "http://www.w3.org/2000/svg";
  var SURF = 44; // the calm water line lies this far down in the .ocean drawing
  var phone = window.matchMedia("(max-width: 768px)");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var basementLabel = document.querySelector(".geo-basement-label");
  var clipOK = !window.CSS || !CSS.supports || CSS.supports("overflow-x", "clip");

  var words = {};
  try { words = JSON.parse(document.getElementById("i18n-data").textContent); } catch (e) { /* labels fall back to Norwegian */ }
  function tr(key, fallback) {
    var d = words[root.lang] || words.nb || {};
    return d[key] || fallback;
  }

  /* ── helpers ── */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function rng(seed) { // mulberry32: the same drawing on every visit
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function attrs(o) {
    var s = "";
    for (var k in o) if (o[k] != null) s += " " + k + '="' + o[k] + '"';
    return s;
  }
  function tag(name, o, inner) { return "<" + name + attrs(o) + (inner == null ? "/>" : ">" + inner + "</" + name + ">"); }

  // a raised cosine: 1 at the crest, 0 from the half-widths out; the power
  // broadens the crest (a pillow of salt is broad and steep-sided)
  function dome(x, xc, wl, wr, p) {
    var u = x < xc ? (xc - x) / wl : (x - xc) / wr;
    return u >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * Math.pow(u, p || 1.2)));
  }
  // the hollows beside a salt pillow, where the salt flowed away from
  function rim(x, xc, wl, wr) {
    var u = x < xc ? (xc - x) / wl : (x - xc) / wr;
    var d = (u - 1.2) / 0.3;
    return Math.exp(-d * d);
  }

  /* ── the layers, top down. "of" names the group a formation belongs to;
       pat is the drawn rock pattern ── */
  var UNITS = [
    { id: "nordland", name: "Nordland Gp", group: true, pat: "clay" },
    { id: "hordaland", name: "Hordaland Gp", group: true, pat: "shale" },
    { id: "balder", name: "Balder Fm", of: "rogaland", pat: "tuff" },
    { id: "sele", name: "Sele Fm", of: "rogaland", pat: "lam" },
    { id: "lista", name: "Lista Fm", of: "rogaland", pat: "shale" },
    { id: "vale", name: "Våle Fm", of: "rogaland", pat: "marl" },
    { id: "ekofisk", name: "Ekofisk Fm", of: "shetland", pat: "chalk" },
    { id: "tor", name: "Tor Fm", of: "shetland", pat: "chalk" },
    { id: "hod", name: "Hod Fm", of: "shetland", pat: "marl" },
    { id: "cromer", name: "Cromer Knoll Gp", group: true, pat: "shale" },
    { id: "tyne", name: "Tyne Gp", group: true, pat: "shale" },
    { id: "smith", name: "Smith Bank Fm", pat: "redbed" },
    { id: "salt", key: "geo.salt", name: "Salt", of: "zechstein", pat: "salt" },
    { id: "zkalk", key: "geo.zkalk", name: "Kalkstein", of: "zechstein", pat: "carb" },
    { id: "rotliegend", name: "Rotliegend Gp", group: true, pat: "dune" }
  ];
  var GROUPS = { rogaland: "Rogaland Gp", shetland: "Shetland Gp", zechstein: "Zechstein Gp" };
  // tops: 0 seabed, 1 Hordaland ... 6 Ekofisk, 7 Tor, 8 Hod ... 12 salt,
  // 13 Zechstein limestone, 14 Rotliegend, 15 basement
  // how far each top is lifted at the crest of the dome (share of the depth
  // from the reservoir down to the basement), and how wide its fold is
  var AMP = [0, 0.035, 0.147, 0.149, 0.151, 0.153, 0.155, 0.168, 0.18, 0.195, 0.215, 0.255, 0.35, 0, 0, 0];
  var WID = [0, 1.55, 1, 1, 1, 1, 1, 1, 1, 0.95, 0.9, 0.84, 0.62, 0, 0, 0];
  // a small second swell of salt further left (as in the sketch)
  var SW2 = [0, 0.003, 0.007, 0.007, 0.007, 0.008, 0.009, 0.012, 0.016, 0.022, 0.03, 0.045, 0.075, 0, 0, 0];
  // the deep units' thicknesses, as shares of reservoir-to-basement
  var DEEP = [0.09, 0.12, 0.10, 0.06, 0.09, 0.10, 0.30, 0.04, 0.10];
  var ROG = [15, 13, 19, 13]; // Balder, Sele, Lista, Våle (px)

  /* ── fossils, small line drawings centred on 0,0 ── */
  var FOSSIL = {
    foram: function (r) {
      // a coil of growing chambers
      var s = "", a = 0, rad = 0.5;
      for (var i = 0; i < 6; i++) {
        var cr = 0.45 + i * 0.16;
        var x = Math.cos(a) * rad * r * 0.5, y = Math.sin(a) * rad * r * 0.5;
        s += "M" + r1(x + cr * r * 0.5) + "," + r1(y) + "a" + r1(cr * r * 0.5) + "," + r1(cr * r * 0.5) + " 0 1 0 0,0.01";
        a += 1.15; rad += 0.32;
      }
      return s;
    },
    bivalve: function (r) {
      var s = "M" + r1(-r) + ",1 Q" + r1(-r) + "," + r1(-r * 1.15) + " 0," + r1(-r * 1.1) + " Q" + r1(r) + "," + r1(-r * 1.15) + " " + r1(r) + ",1 Z";
      for (var i = -2; i <= 2; i++) s += "M0,1.4 L" + r1(i * r * 0.42) + "," + r1(-r * 0.95 + Math.abs(i) * 0.5);
      return s;
    },
    gastropod: function (r) {
      return "M" + r1(-r * 0.5) + "," + r1(r) + " L0," + r1(-r * 1.2) + " L" + r1(r * 0.55) + "," + r1(r) + " Q0," + r1(r * 1.35) + " " + r1(-r * 0.5) + "," + r1(r) + "Z" +
        "M" + r1(-r * 0.42) + "," + r1(r * 0.35) + " L" + r1(r * 0.45) + "," + r1(r * 0.05) +
        "M" + r1(-r * 0.28) + "," + r1(-r * 0.25) + " L" + r1(r * 0.3) + "," + r1(-r * 0.45);
    },
    tooth: function (r) {
      return "M" + r1(-r * 0.6) + "," + r1(r * 0.55) + " L0," + r1(-r) + " L" + r1(r * 0.6) + "," + r1(r * 0.55) + " Q0," + r1(r * 0.2) + " " + r1(-r * 0.6) + "," + r1(r * 0.55) + "Z" +
        "M" + r1(-r * 0.7) + "," + r1(r * 0.85) + " Q0," + r1(r * 0.35) + " " + r1(r * 0.7) + "," + r1(r * 0.85);
    },
    echinoid: function (r) {
      var s = "M" + r1(r) + ",0a" + r1(r) + "," + r1(r * 0.92) + " 0 1 0 " + r1(-2 * r) + ",0a" + r1(r) + "," + r1(r * 0.92) + " 0 1 0 " + r1(2 * r) + ",0";
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / 5;
        s += "M0,0 L" + r1(Math.cos(a) * r * 0.62) + "," + r1(Math.sin(a) * r * 0.58);
      }
      return s;
    },
    belemnite: function (r) {
      return "M" + r1(-r) + "," + r1(-r * 0.2) + " L" + r1(r * 0.55) + "," + r1(-r * 0.17) + " Q" + r1(r * 1.15) + ",0 " + r1(r * 0.55) + "," + r1(r * 0.17) + " L" + r1(-r) + "," + r1(r * 0.2) + " Z M" + r1(-r) + ",0 L" + r1(-r * 0.45) + ",0";
    },
    ammonite: function (r) {
      // a flat coil with ribs on the outer whorl
      var s = "", turns = 2.6, n = 70, i, a, rad;
      for (i = 0; i <= n; i++) {
        a = i / n * turns * 2 * Math.PI;
        rad = r * (0.12 + 0.88 * i / n);
        s += (i ? "L" : "M") + r1(Math.cos(a) * rad) + "," + r1(Math.sin(a) * rad);
      }
      for (i = 0; i < 14; i++) {
        a = (turns - 1) * 2 * Math.PI + i / 14 * 2 * Math.PI;
        var f = (turns - 1 + i / 14) / turns;
        var ro = r * (0.12 + 0.88 * f), ri = ro * 0.72;
        s += "M" + r1(Math.cos(a) * ri) + "," + r1(Math.sin(a) * ri) + "L" + r1(Math.cos(a) * ro) + "," + r1(Math.sin(a) * ro);
      }
      return s;
    },
    inoceramus: function (r) {
      var s = "";
      for (var i = 1; i <= 4; i++) {
        var q = i / 4;
        s += "M" + r1(-r * q) + "," + r1(r * 0.3) + " Q" + r1(-r * q * 0.9) + "," + r1(-r * q * 0.9) + " " + r1(r * q * 0.25) + "," + r1(-r * q * 0.75) + " Q" + r1(r * q) + "," + r1(-r * q * 0.4) + " " + r1(r * q * 0.8) + "," + r1(r * 0.3);
      }
      return s + "M" + r1(-r) + "," + r1(r * 0.3) + " L" + r1(r * 0.8) + "," + r1(r * 0.3);
    }
  };

  // Mosasaur skeleton (Late Cretaceous marine reptile), head to the right,
  // about 150 x 34 units, centred on 0,0
  function mosasaur() {
    var s = "", i, x, y, a;
    // skull: long, with an open eye socket and a row of teeth
    s += "M44,-4 C52,-9 66,-8 76,-4 L78,-2 C70,-1 60,0 52,2 C49,2 46,1 44,-1 Z";
    s += "M49,-4.4 a2.4,2.1 0 1 0 0.1,0";
    s += "M52,2.2 C60,3.4 70,2 77,0.2";
    for (i = 0; i < 9; i++) s += "M" + (56 + i * 2.4) + "," + r1(0.9 - i * 0.12) + " l0.6,1.6";
    // spine: neck, back and the long tail, bending down into a fluke
    var spine = [];
    for (i = 0; i <= 60; i++) {
      x = 44 - i * 2.05;
      y = Math.sin(i / 9) * 1.4 + (i > 46 ? Math.pow((i - 46) / 14, 2) * 6 : 0);
      spine.push([x, y]);
    }
    for (i = 0; i < spine.length; i++) s += (i ? "L" : "M") + r1(spine[i][0]) + "," + r1(spine[i][1]);
    // vertebrae: short spines, shrinking down the tail
    for (i = 1; i < spine.length; i += 1) {
      var h = i < 30 ? 2.6 : 2.6 - (i - 30) * 0.07;
      s += "M" + r1(spine[i][0]) + "," + r1(spine[i][1] - 0.4) + " l-0.5," + r1(-h);
      if (i > 24) s += "M" + r1(spine[i][0]) + "," + r1(spine[i][1] + 0.4) + " l-0.4," + r1(h * 0.8);
    }
    // ribs
    for (i = 4; i < 20; i++) {
      x = spine[i][0]; y = spine[i][1];
      var len = 9 - Math.abs(i - 10) * 0.45;
      s += "M" + r1(x) + "," + r1(y + 0.6) + " q-1.5," + r1(len * 0.55) + " -3.6," + r1(len);
    }
    // paddles: an upper bone and a fan of fingers
    [[34, 2.2, 1], [8, 2.5, 0.85]].forEach(function (p) {
      var bx = p[0], by = p[1], k = p[2];
      s += "M" + bx + "," + by + " l-4," + r1(6 * k);
      for (var j = 0; j < 4; j++) {
        a = 1.95 + j * 0.22;
        s += "M" + r1(bx - 4) + "," + r1(by + 6 * k) + " l" + r1(Math.cos(a) * 9 * k) + "," + r1(Math.sin(a) * 9 * k);
      }
    });
    // the tail fin, faint
    s += "M-70,6 C-76,4 -82,8 -84,13 C-79,13 -75,11 -72,8";
    return s;
  }

  // Ichthyosaur skeleton (Jurassic): long snout, big eye ring, bent tail
  function ichthyosaur() {
    var s = "", i, x, y, a;
    s += "M34,-3 C42,-5 50,-3 60,-0.6 L60,0.4 C50,1 42,2 34,2.4 C31,1.6 31,-2 34,-3 Z";
    s += "M38.4,-0.4 a3,3 0 1 0 0.1,0";
    for (i = 0; i < 10; i++) {
      a = i / 10 * 2 * Math.PI;
      s += "M" + r1(38.5 + Math.cos(a) * 1.4) + "," + r1(-0.4 + Math.sin(a) * 1.4) + "L" + r1(38.5 + Math.cos(a) * 2.6) + "," + r1(-0.4 + Math.sin(a) * 2.6);
    }
    var spine = [];
    for (i = 0; i <= 44; i++) {
      x = 31 - i * 1.95;
      y = Math.sin(i / 8) * 0.9 + (i > 34 ? (i - 34) * 1.05 : 0);
      spine.push([x, y]);
    }
    for (i = 0; i < spine.length; i++) s += (i ? "L" : "M") + r1(spine[i][0]) + "," + r1(spine[i][1]);
    for (i = 1; i < spine.length; i++) s += "M" + r1(spine[i][0]) + "," + r1(spine[i][1] - 0.3) + " l-0.4,-2";
    for (i = 3; i < 15; i++) {
      x = spine[i][0]; y = spine[i][1];
      s += "M" + r1(x) + "," + r1(y + 0.5) + " q-1.2,4 -3,7";
    }
    // fore and hind paddles
    s += "M23,2 C20,6 17,9 12,10 C15,7 17,5 19,2.6";
    s += "M-6,2 C-8,5 -10,6 -13,6.5 C-11,4.6 -9.4,3.4 -8.4,2.2";
    // the crescent tail: the spine runs down into its lower lobe
    s += "M-50,1 C-55,-6 -60,-10 -64,-12 C-61,-6 -60,0 -57,5";
    return s;
  }

  // a dome-shaped stromatolite: laminae over a base, w wide and h high
  function stromatolite(w, h) {
    var s = "";
    for (var i = 0; i < 4; i++) {
      var q = 1 - i * 0.24, hw = w / 2 * q, hh = h * q;
      s += "M" + r1(-hw) + ",0 C" + r1(-hw) + "," + r1(-hh * 1.25) + " " + r1(hw) + "," + r1(-hh * 1.25) + " " + r1(hw) + ",0";
    }
    return s + "M" + r1(-w / 2 - 1.5) + ",0 L" + r1(w / 2 + 1.5) + ",0";
  }

  /* ── state ── */
  var built = null;        // the last drawing: geometry and animated parts
  var drillState = 0;      // 0 waiting, 1 drilling, 2 done
  var life = null;         // fish and crabs
  var running = false;
  var visible = false;
  var lastT = 0;
  var drillIO = null, sceneIO = null;

  function offsetIn(node, anc) {
    var x = 0, y = 0;
    while (node && node !== anc) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
    return node === anc ? { x: x, y: y } : null;
  }

  function measure() {
    var o = offsetIn(we, bakgrunn);
    var ocean = we.querySelector(".ocean");
    var tab = we.querySelector(".reveal-slider-tab");
    var entries = we.querySelectorAll(".timeline-entry");
    if (!o || !ocean || !tab || !entries.length) return null;
    var base = we.getBoundingClientRect();
    // positions inside .work-experience (the fade-in only shifts it), with x
    // measured from the page's left edge
    function box(node) {
      var r = node.getBoundingClientRect();
      return { l: r.left - base.left + o.x, r: r.right - base.left + o.x, t: r.top - base.top, b: r.bottom - base.top };
    }
    var oc = box(ocean);
    if (oc.r - oc.l < 1) return null;
    var col = box(we.querySelector(".timeline-entry-with-slider") || entries[0]);
    var cl = col.l, cr = col.r, dl = col.l;
    Array.prototype.forEach.call(we.querySelectorAll(".timeline-content"), function (c) {
      var b = box(c);
      cl = Math.min(cl, b.l);
      cr = Math.max(cr, b.r);
    });
    Array.prototype.forEach.call(we.querySelectorAll(".timeline-date, .timeline-marker"), function (d) {
      var b = box(d);
      if (b.r > b.l) dl = Math.min(dl, b.l);
    });
    var last = entries[entries.length - 1];
    var lastText = box(last.querySelector(".timeline-content") || last);
    var t = box(tab);
    return {
      W: bakgrunn.clientWidth,
      ox: o.x,
      surface: oc.t + SURF,
      seabed: (t.t + t.b) / 2,
      res: (lastText.t + lastText.b) / 2,
      textTop: box(entries[0]).t,
      textBottom: lastText.b,
      cl: cl, cr: cr, dl: dl,
      base: bakgrunn.offsetHeight - o.y
    };
  }

  /* ── drawing ── */
  var lastSig = "";
  function build() {
    if (phone.matches || !clipOK) { clear(); return; }
    scene.hidden = false;
    var m = measure();
    if (!m) { clear(); return; }
    // nothing to do if the page looks just as it did
    var sig = [m.W, m.ox, m.surface, m.seabed, m.res, m.textTop, m.textBottom, m.cl, m.cr, m.dl, m.base].map(Math.round).join(",") + root.lang + calm.matches;
    if (sig === lastSig && built) return;
    lastSig = sig;
    stopLife();
    if (drillState === 1) { drillState = 0; oilShown = false; scene.classList.remove("is-drilling", "is-oil"); }

    var W = m.W;
    var s = clamp((W - m.cr) / 700, 0.62, 1);          // platform scale
    var top = Math.floor(m.surface - 140 * s - 18);     // room above the sea for the derrick
    var B = m.base - top;                               // basement top: Ta kontakt's edge
    var H = Math.ceil(B) + 3;                           // (Ta kontakt covers the last pixels)
    var S = m.seabed - top, R = m.res - top, SURFY = m.surface - top;
    var O = R - S, D = B - R;
    if (O < 120 || D < 150) { clear(); return; }

    // the text and its dates are a quiet zone: rock colours are muted there,
    // lines and patterns stop short of it
    var Q = { l: m.dl - 14, r: m.cr + 14, t: m.textTop - top - 10, b: m.textBottom - top + 14 };
    var leftRoom = Q.l;
    var rightArea = W - m.cr;
    var xp = m.cr + clamp(rightArea * 0.38, 150, 420);  // the platform
    var xw = xp + 4 * s;                                // its drilling slot
    var xc = xw - 40 * s;                               // the crest; the well bends to it
    var leftMode = leftRoom >= 230;   // labels left of the text, else at the right edge
    // on narrow screens the formations are named without their groups
    var compact = !leftMode && W - xc - 185 < 110;
    // the dome's west flank comes up mostly in the open between the text
    // and the crest, so the oil there is seen whole
    var wl = clamp(xc - m.cr + 40, 200, 600);
    var wr = leftMode ? clamp((W - xc) * 0.95, 220, 620) : clamp(W - xc - (compact ? 112 : 185), 110, 620);
    var x2 = (m.cl + m.cr) / 2 - 40;

    /* the boundaries, sampled every STEP px */
    var STEP = 6, X0 = -12;
    var N = Math.ceil((W + 24) / STEP) + 1;
    var xs = new Float64Array(N), i, k;
    for (i = 0; i < N; i++) xs[i] = X0 + i * STEP;

    var reg = new Array(16);
    reg[0] = S; reg[6] = R;
    reg[5] = R - ROG[3]; reg[4] = reg[5] - ROG[2]; reg[3] = reg[4] - ROG[1]; reg[2] = reg[3] - ROG[0];
    reg[1] = S + 0.57 * (reg[2] - S);
    var acc = R;
    for (i = 0; i < DEEP.length; i++) { acc += DEEP[i] * D; reg[7 + i] = acc; }
    reg[15] = B;

    var pr = rng(20251203);
    var ph = [pr() * 6.283, pr() * 6.283, pr() * 6.283, pr() * 6.283];
    // gentle waviness, much the same in neighbouring boundaries
    var NAMP = [0.8, 3, 2.4, 2.4, 2.4, 2.4, 2.4, 2.6, 2.8, 3, 3, 3.2, 2.6, 1.1, 1.1, 0];
    var NK = [0, 1, 2.6, 2.6, 2.6, 2.6, 2.6, 3, 3.4, 4, 4.6, 5.2, 6, 7, 7.4, 0];
    function wav(x, kk) {
      var q = NK[kk];
      return NAMP[kk] * (0.62 * Math.sin(x / 83 + ph[0] + q * 0.45) + 0.28 * Math.sin(x / 37 + ph[1] + q * 0.7) + 0.1 * Math.sin(x / 17 + ph[2] + q * 1.1));
    }

    var tops = [];
    for (k = 0; k <= 15; k++) {
      var arr = new Float64Array(N);
      for (i = 0; i < N; i++) {
        var x = xs[i], y = reg[k];
        if (k === 0) {
          // roughly straight, with patches of small sand ripples
          var patch = Math.max(0, Math.sin(x / 70 + ph[3]));
          y += wav(x, 0) + 0.55 * Math.sin(x * 0.52) * patch * patch;
        } else if (k < 15) {
          y += wav(x, k);
          if (AMP[k]) y -= D * AMP[k] * (k === 12 ? dome(x, xc, wl * 0.62, wr * 0.62, 1.7) : dome(x, xc, wl * WID[k], wr * WID[k]));
          if (SW2[k]) y -= D * SW2[k] * dome(x, x2, 105, 135, 1.5);
          if (k === 12) y += D * 0.05 * rim(x, xc, wl * 0.62, wr * 0.62);
        }
        arr[i] = y;
      }
      tops.push(arr);
    }
    // the salt lifts the layers above it: none gets thinner than its minimum
    var minT = [60, 60, 12, 11, 15, 11, 0.075 * D, 0.09 * D, 0.065 * D, 0.035 * D, 0.04 * D, 10, 30, 0.035 * D, 0.08 * D];
    for (k = 11; k >= 1; k--) for (i = 0; i < N; i++) tops[k][i] = Math.min(tops[k][i], tops[k + 1][i] - minT[k]);
    for (k = 1; k <= 14; k++) for (i = 0; i < N; i++) tops[k][i] = Math.max(tops[k][i], tops[k - 1][i] + minT[k - 1]);

    function at(arr, x) {
      var f = (x - X0) / STEP, j = Math.floor(f);
      if (j < 0) return arr[0];
      if (j >= N - 1) return arr[N - 1];
      return arr[j] + (arr[j + 1] - arr[j]) * (f - j);
    }
    function mid(u, x, f) { return at(tops[u], x) + (f == null ? 0.5 : f) * (at(tops[u + 1], x) - at(tops[u], x)); }
    function trace(arr, rev, dy) {
      var out = [], j, d = dy || 0;
      if (!rev) for (j = 0; j < N; j++) out.push(r1(xs[j]) + "," + r1(arr[j] + d));
      else for (j = N - 1; j >= 0; j--) out.push(r1(xs[j]) + "," + r1(arr[j] + d));
      return out.join(" ");
    }
    function band(a, b, fa, fb) { // the area between two curves (or shares of a unit)
      var out = [], j;
      for (j = 0; j < N; j++) out.push(r1(xs[j]) + "," + r1(a[j] + (fa || 0) * (b[j] - a[j])));
      for (j = N - 1; j >= 0; j--) out.push(r1(xs[j]) + "," + r1(a[j] + (fb == null ? 1 : fb) * (b[j] - a[j])));
      return "M" + out.join(" L") + "Z";
    }
    function inQuiet(x, y, pad) { pad = pad || 0; return x > Q.l - pad && x < Q.r + pad && y > Q.t - pad && y < Q.b + pad; }

    var seabedAt = function (x) { return at(tops[0], x); };

    /* ── labels (placed first: patterns and fossils keep clear of them) ── */
    var rockSvg = scene.querySelector(".geo-rock");
    var frontSvg = scene.querySelector(".geo-front");
    rockSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
    frontSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
    rockSvg.setAttribute("width", W); rockSvg.setAttribute("height", H);
    frontSvg.setAttribute("width", W); frontSvg.setAttribute("height", H);
    scene.style.left = (-m.ox) + "px";
    scene.style.top = top + "px";
    scene.style.width = W + "px";
    scene.style.height = H + "px";

    rockSvg.innerHTML = "";
    function textWidth(str, cls) {
      var t = document.createElementNS(NS, "text");
      t.setAttribute("class", cls);
      t.textContent = str;
      rockSvg.appendChild(t);
      var w = 0;
      try { w = t.getBBox().width; } catch (e) { w = str.length * 6; }
      rockSvg.removeChild(t);
      return w || str.length * 6;
    }

    var LX = 22, RX = W - 18;
    var labels = [];   // {x, y, angle, anchor, cls, text}
    var holes = [];    // polygons kept clear of lines and patterns
    var keepOut = [];  // boxes fossils stay out of

    function unitName(u) { return u.key ? tr(u.key, u.name) : u.name; }
    function upper(t) { return t.toLocaleUpperCase(root.lang === "en" ? "en" : "nb"); }

    // a label along a unit's middle line, starting (left) or ending (right) at x
    function placeUnitLabel(ui, x, cls) {
      var u = UNITS[ui];
      var isGroup = !!u.group;
      var txt = isGroup ? upper(unitName(u)) : unitName(u);
      var c = "geo-label" + (isGroup ? " is-group" : "") + " is-" + u.id + (cls ? " " + cls : "");
      var w = textWidth(txt, c);
      var x0 = leftMode ? x : x - w, x1 = x0 + w;
      var ya = mid(ui, x0), yb = mid(ui, x1);
      var ang = Math.atan2(yb - ya, w) * 180 / Math.PI;
      labels.push({ x: leftMode ? x0 : x1, y: (ya + yb) / 2, ax: leftMode ? x0 : x1, ay: leftMode ? ya : yb, angle: ang, anchor: leftMode ? "start" : "end", cls: c, text: txt });
      var h = isGroup ? 6.5 : 7.5;
      var poly = [];
      for (var j = 0; j <= 6; j++) { var xx = x0 - 4 + (w + 8) * j / 6; poly.push([xx, mid(ui, clamp(xx, x0, x1)) - h]); }
      for (j = 6; j >= 0; j--) { xx = x0 - 4 + (w + 8) * j / 6; poly.push([xx, mid(ui, clamp(xx, x0, x1)) + h]); }
      holes.push(poly);
      keepOut.push({ l: x0 - 8, r: x1 + 8, t: Math.min(ya, yb) - h - 6, b: Math.max(ya, yb) + h + 6 });
      return w;
    }

    function placeGroup(name, first, lastU) {
      if (compact) {
        for (var cu = first; cu <= lastU; cu++) placeUnitLabel(cu, RX);
        return;
      }
      var txt = upper(name);
      var c = "geo-label is-group";
      var gw = textWidth(txt, c);
      var gx0 = leftMode ? LX : RX - gw, gx1 = gx0 + gw;
      var cx = (gx0 + gx1) / 2;
      var gy = (at(tops[first], cx) + at(tops[lastU + 1], cx)) / 2;
      labels.push({ x: leftMode ? gx0 : gx1, y: gy, ax: leftMode ? gx0 : gx1, ay: gy, angle: 0, anchor: leftMode ? "start" : "end", cls: c, text: txt });
      // the bracket, and a clear field between it and the page edge
      var xb = leftMode ? gx1 + 8 : gx0 - 8;
      var yt = at(tops[first], xb) + 3, ybt = at(tops[lastU + 1], xb) - 3;
      var tick = leftMode ? 3 : -3;
      labels.push({ bracket: "M" + r1(xb + tick) + "," + r1(yt) + " L" + r1(xb) + "," + r1(yt) + " L" + r1(xb) + "," + r1(ybt) + " L" + r1(xb + tick) + "," + r1(ybt) });
      var poly = [], j, xx, ea = leftMode ? -12 : xb - 1, eb = leftMode ? xb + 1 : W + 12;
      for (j = 0; j <= 8; j++) { xx = ea + (eb - ea) * j / 8; poly.push([xx, at(tops[first], xx) + 1.6]); }
      for (j = 8; j >= 0; j--) { xx = ea + (eb - ea) * j / 8; poly.push([xx, at(tops[lastU + 1], xx) - 1.6]); }
      holes.push(poly);
      keepOut.push({ l: ea - 6, r: eb + 6, t: Math.min(at(tops[first], ea), at(tops[first], eb)) - 4, b: Math.max(at(tops[lastU + 1], ea), at(tops[lastU + 1], eb)) + 4 });
      for (var u = first; u <= lastU; u++) placeUnitLabel(u, leftMode ? xb + 7 : xb - 7);
    }

    placeUnitLabel(0, leftMode ? LX : RX);
    placeUnitLabel(1, leftMode ? LX : RX);
    placeGroup(GROUPS.rogaland, 2, 5);
    placeGroup(GROUPS.shetland, 6, 8);
    placeUnitLabel(9, leftMode ? LX : RX);
    placeUnitLabel(10, leftMode ? LX : RX);
    placeUnitLabel(11, leftMode ? LX : RX);
    placeGroup(GROUPS.zechstein, 12, 13);
    placeUnitLabel(14, leftMode ? LX : RX);

    // "Havbunn" sits in the water just over the seabed
    var sbTxt = tr("geo.seabed", "Havbunn");
    var sbW = textWidth(sbTxt, "geo-label is-seabed");
    var sbX0 = leftMode ? LX : RX - sbW;
    var sbY = Math.min(seabedAt(sbX0), seabedAt(sbX0 + sbW)) - 7;
    labels.push({ x: leftMode ? sbX0 : sbX0 + sbW, y: sbY, ax: 0, ay: 0, angle: 0, anchor: leftMode ? "start" : "end", cls: "geo-label is-seabed", text: sbTxt });
    var seabedLabel = { l: sbX0 - 10, r: sbX0 + sbW + 10 };

    if (basementLabel) basementLabel.classList.toggle("is-right", !leftMode);

    /* ── the rock drawing ── */
    var out = [];
    var defs = [];
    // masks: rock colours muted behind the text; lines and patterns faded out
    // before it and kept clear of the labels
    function softHole(id, rect, f, strength) {
      var g = [];
      var sOp = strength;
      defs.push(
        tag("linearGradient", { id: id + "-l", x1: 0, x2: 1, y1: 0, y2: 0 }, tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": sOp })) +
        tag("linearGradient", { id: id + "-r", x1: 1, x2: 0, y1: 0, y2: 0 }, tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": sOp })) +
        tag("linearGradient", { id: id + "-t", x1: 0, x2: 0, y1: 0, y2: 1 }, tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": sOp })) +
        tag("linearGradient", { id: id + "-b", x1: 0, x2: 0, y1: 1, y2: 0 }, tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": sOp })) +
        ["tl", "tr", "bl", "br"].map(function (c) {
          return tag("radialGradient", { id: id + "-" + c, cx: c.charAt(1) === "l" ? 1 : 0, cy: c.charAt(0) === "t" ? 1 : 0, r: 1 },
            tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": sOp }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": 0 }));
        }).join("")
      );
      var l = rect.l, r = rect.r, t = rect.t, b = rect.b;
      g.push(tag("rect", { x: r1(l), y: r1(t), width: r1(r - l), height: r1(b - t), fill: "#000", "fill-opacity": sOp }));
      g.push(tag("rect", { x: r1(l - f), y: r1(t), width: f, height: r1(b - t), fill: "url(#" + id + "-l)" }));
      g.push(tag("rect", { x: r1(r), y: r1(t), width: f, height: r1(b - t), fill: "url(#" + id + "-r)" }));
      g.push(tag("rect", { x: r1(l), y: r1(t - f), width: r1(r - l), height: f, fill: "url(#" + id + "-t)" }));
      g.push(tag("rect", { x: r1(l), y: r1(b), width: r1(r - l), height: f, fill: "url(#" + id + "-b)" }));
      g.push(tag("rect", { x: r1(l - f), y: r1(t - f), width: f, height: f, fill: "url(#" + id + "-tl)" }));
      g.push(tag("rect", { x: r1(r), y: r1(t - f), width: f, height: f, fill: "url(#" + id + "-tr)" }));
      g.push(tag("rect", { x: r1(l - f), y: r1(b), width: f, height: f, fill: "url(#" + id + "-bl)" }));
      g.push(tag("rect", { x: r1(r), y: r1(b), width: f, height: f, fill: "url(#" + id + "-br)" }));
      return g.join("");
    }
    var full = { x: 0, y: 0, width: W, height: H, fill: "#fff" };
    defs.push(tag("mask", { id: "geo-mask-fill", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-mf", { l: Q.l + 16, r: Q.r - 16, t: Q.t + 10, b: Q.b - 14 }, 72, 0.72)));
    defs.push(tag("mask", { id: "geo-mask-line", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-ml", Q, 20, 1) +
      holes.map(function (p) { return tag("path", { d: "M" + p.map(function (q) { return r1(q[0]) + "," + r1(q[1]); }).join(" L") + "Z", fill: "#000" }); }).join("")));
    // the soft sediment under the seabed fades into the rock below
    defs.push(tag("linearGradient", { id: "geo-soft", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(S - 2), y2: r1(S + 16) },
      tag("stop", { offset: 0, class: "geo-soft-0" }) + tag("stop", { offset: 1, class: "geo-soft-1" })));

    /* fills: each unit, a lighter top and a darker foot, so they read as
       drawn slabs rather than flat stripes */
    var fills = [];
    for (k = 0; k < UNITS.length; k++) {
      var u = UNITS[k];
      fills.push(tag("path", { class: "geo-u geo-u-" + u.id, d: band(tops[k], tops[k + 1]) }));
      if (u.id !== "salt") {
        fills.push(tag("path", { class: "geo-hi", d: band(tops[k], tops[k + 1], 0, 0.3) }));
        fills.push(tag("path", { class: "geo-lo", d: band(tops[k], tops[k + 1], 0.76, 1) }));
      }
    }
    // soft sediment at the top of the Nordland Gp
    fills.push(tag("path", { class: "geo-soft", d: band(tops[0], tops[0].map(function (v) { return v + 16; })) }));

    /* patterns along the bedding */
    var R2 = rng(4242);
    var pats = {};
    function addPat(cls, d) { pats[cls] = (pats[cls] || "") + d; }
    function blocked(x, y) {
      if (inQuiet(x, y, 4)) return true;
      for (var j = 0; j < keepOut.length; j++) { var b = keepOut[j]; if (x > b.l && x < b.r && y > b.t && y < b.b) return true; }
      return false;
    }
    function dashes(ui, f, len, gap, cls) {
      var x = -10 + R2() * gap;
      while (x < W + 10) {
        var L = len * (0.7 + R2() * 0.6);
        var ya = mid(ui, x, f), yb = mid(ui, x + L, f);
        if (!blocked(x, ya) && !blocked(x + L, yb)) addPat(cls, "M" + r1(x) + "," + r1(ya) + "L" + r1(x + L) + "," + r1(yb));
        x += L + gap * (0.6 + R2() * 0.8);
      }
    }
    function dots(ui, density, cls, fa, fb) {
      // scattered sand grains (zero-length lines with round caps)
      fa = fa || 0.08; fb = fb || 0.92;
      var area = W * (reg[ui + 1] - reg[ui]);
      var n = Math.round(area * density / 1000);
      for (var j = 0; j < n; j++) {
        var x = R2() * W, f = fa + R2() * (fb - fa);
        var y = mid(ui, x, f);
        if (!blocked(x, y)) addPat(cls, "M" + r1(x) + "," + r1(y) + "h0.01");
      }
    }
    function bricks(ui, rows, cls) {
      for (var rr = 0; rr <= rows; rr++) {
        var f = rr / rows;
        if (rr > 0 && rr < rows) {
          // the bedding line, broken now and then
          var x = -10;
          while (x < W + 10) {
            var L = 26 + R2() * 46;
            var pts = [];
            for (var xx = x; xx <= x + L; xx += 6) {
              var yy = mid(ui, xx, f);
              if (blocked(xx, yy)) { if (pts.length > 1) addPat(cls, "M" + pts.join("L")); pts = []; continue; }
              pts.push(r1(xx) + "," + r1(yy));
            }
            if (pts.length > 1) addPat(cls, "M" + pts.join("L"));
            x += L + 6 + R2() * 14;
          }
        }
        if (rr < rows) {
          // the joints, offset row by row
          var fa = (rr + 0.12) / rows, fb = (rr + 0.88) / rows;
          for (var xj = (rr % 2 ? 6 : 17) + R2() * 4; xj < W + 10; xj += 22 + R2() * 4) {
            var y1 = mid(ui, xj, fa), y2 = mid(ui, xj, fb);
            if (!blocked(xj, y1) && !blocked(xj, y2)) addPat(cls, "M" + r1(xj) + "," + r1(y1) + "L" + r1(xj + 0.4) + "," + r1(y2));
          }
        }
      }
    }
    function vees(ui, cls) {
      for (var x = 6 + R2() * 10; x < W; x += 26 + R2() * 18) {
        var f = 0.3 + R2() * 0.4, y = mid(ui, x, f);
        if (!blocked(x, y)) addPat(cls, "M" + r1(x - 2.2) + "," + r1(y - 1.8) + "L" + r1(x) + "," + r1(y + 1.8) + "L" + r1(x + 2.2) + "," + r1(y - 1.8));
      }
    }
    function crossbeds(ui, cls) {
      // dune sets: stacks of curved, tilted lines
      for (var x = 20 + R2() * 60; x < W; x += 95 + R2() * 90) {
        var f = 0.3 + R2() * 0.35, y = mid(ui, x, f), th = (at(tops[ui + 1], x) - at(tops[ui], x)) * 0.22;
        if (blocked(x, y) || blocked(x + 30, y)) continue;
        for (var j = 0; j < 3; j++) {
          var xo = x + j * 6;
          addPat(cls, "M" + r1(xo) + "," + r1(y - th / 2) + "Q" + r1(xo + 7) + "," + r1(y - th / 2 + 1) + " " + r1(xo + 12) + "," + r1(y + th / 2));
        }
        addPat(cls, "M" + r1(x - 3) + "," + r1(y + th / 2 + 1) + "L" + r1(x + 26) + "," + r1(y + th / 2 + 1));
      }
    }
    function thick(ui) { return reg[ui + 1] - reg[ui]; }

    for (k = 0; k < UNITS.length; k++) {
      var pu = UNITS[k], pc = "geo-p geo-p-" + pu.id, n, j;
      switch (pu.pat) {
        case "clay":
          n = Math.max(2, Math.round(thick(k) / 26));
          for (j = 1; j < n; j++) dashes(k, (j + 0.5) / (n + 0.5), 7, 26, pc);
          dots(k, 0.55, pc + " is-dot", 0.03, 0.4);
          dots(k, 0.18, pc + " is-dot", 0.4, 0.96);
          break;
        case "shale":
          n = Math.max(1, Math.round(thick(k) / 17));
          for (j = 0; j < n; j++) dashes(k, (j + 0.5) / n, 8, 20, pc);
          break;
        case "lam":
          for (j = 0; j < 2; j++) dashes(k, (j + 0.5) / 2, 12, 9, pc);
          break;
        case "tuff":
          vees(k, pc);
          break;
        case "marl":
          n = Math.max(1, Math.round(thick(k) / 18));
          for (j = 0; j < n; j++) dashes(k, (j + 0.5) / n, 5, 20, pc);
          bricks(k, Math.max(1, Math.round(thick(k) / 24)), pc + " is-soft");
          break;
        case "chalk":
          bricks(k, Math.max(2, Math.round(thick(k) / 16)), pc);
          break;
        case "redbed":
          n = Math.max(2, Math.round(thick(k) / 15));
          for (j = 0; j < n; j++) dashes(k, (j + 0.5) / n, 9, 16, pc);
          dots(k, 0.25, pc + " is-dot");
          break;
        case "carb":
          bricks(k, 2, pc + " is-soft");
          break;
        case "dune":
          dots(k, 0.55, pc + " is-dot");
          crossbeds(k, pc);
          break;
        case "salt":
          // flow banding: the salt's own layering, bent with the pillow
          for (j = 1; j <= 5; j++) {
            var fr = j / 6, pts2 = [];
            for (var ii = 0; ii < N; ii++) {
              var xx2 = xs[ii];
              var yy2 = tops[12][ii] + fr * (tops[13][ii] - tops[12][ii]) + Math.sin(xx2 / 23 + j * 1.7) * 1.6 * Math.sin(Math.PI * fr);
              if (blocked(xx2, yy2)) { if (pts2.length > 1) addPat(pc, "M" + pts2.join("L")); pts2 = []; continue; }
              pts2.push(r1(xx2) + "," + r1(yy2));
            }
            if (pts2.length > 1) addPat(pc, "M" + pts2.join("L"));
          }
          break;
      }
    }

    /* sand lenses and thin dolomite stringers in the young mud */
    var lenses = "", lensDots = "", strings = "";
    function lens(ui, cx, f, len, h) {
      var top2 = [], bot = [];
      for (var x = cx - len / 2; x <= cx + len / 2 + 0.1; x += 6) {
        var q = (x - cx) / (len / 2), e = h * (1 - q * q);
        var y = mid(ui, x, f);
        top2.push(r1(x) + "," + r1(y - e * 0.45));
        bot.unshift(r1(x) + "," + r1(y + e * 0.55));
        for (var g = 0; g < e / 2.2; g++) {
          var dx = x + R2() * 6, dy = y - e * 0.4 + R2() * e * 0.85;
          if (!blocked(dx, dy)) lensDots += "M" + r1(dx) + "," + r1(dy) + "h0.01";
        }
      }
      lenses += "M" + top2.join("L") + "L" + bot.join("L") + "Z";
    }
    function stringer(ui, x0, f, len) {
      // a thin bed that thins out to nothing at both ends, as beds do
      var a = [], b = [], n = Math.max(4, Math.round(len / 6));
      for (var j = 0; j <= n; j++) {
        var x = x0 + len * j / n, q = 2 * j / n - 1;
        var e = 1.1 * Math.pow(1 - q * q, 0.6);
        var y = mid(ui, x, f);
        a.push(r1(x) + "," + r1(y - e));
        b.unshift(r1(x) + "," + r1(y + e));
      }
      strings += "M" + a.join("L") + "L" + b.slice(1, -1).join("L") + "Z";
    }
    var sides = [];
    if (leftRoom > 160) sides.push([8, leftRoom - 8]);
    sides.push([Q.r + 10, W - 8]);
    sides.forEach(function (sd, si) {
      var span = sd[1] - sd[0];
      if (span < 120) return;
      var c1 = sd[0] + span * (0.3 + R2() * 0.4);
      lens(0, c1, 0.68, Math.min(span * 0.7, 230), 7);
      if (si === sides.length - 1) lens(1, sd[0] + span * (0.2 + R2() * 0.25), 0.4, Math.min(span * 0.5, 180), 6);
      stringer(1, sd[0] + span * 0.15, 0.74, Math.min(span * 0.6, 260));
    });

    // the oil and its contact (drawn in front, later): keep shells from
    // under their two labels
    var yEk = at(tops[6], xc), yHod = at(tops[8], xc);
    // the contact sits most of the way down the closure, but no deeper than
    // where the crest comes out from behind the text, so the oil ends in a
    // natural tip on the flank rather than at the edge of the text
    var relief = reg[6] + wav(xc, 6) - yEk;
    var yOWC = yEk + 0.8 * relief;
    var xLim = Q.r + 26;
    if (xLim < xc) yOWC = Math.max(yEk + 0.3 * relief, Math.min(yOWC, at(tops[6], xLim)));
    var oilTxt = tr("geo.oil", "Olje"), owcTxt = tr("geo.owc", "Olje–vann-kontakt");
    var oilY = (yEk + yOWC) / 2 + 1;
    keepOut.push({ l: xc - 14 - textWidth(oilTxt, "geo-label is-oil"), r: xc - 2, t: oilY - 9, b: oilY + 9 });
    keepOut.push({ l: xc + 4, r: xc + 16 + textWidth(owcTxt, "geo-label is-owc"), t: yOWC + 1, b: yOWC + 18 });

    /* fossils */
    var fos = { shell: "", bone: "", strom: "" };
    var placed = [];
    function wellX(y) { return y < S ? xw : xw + (xc - xw) * clamp((y - S - 0.3 * (R - S)) / (0.7 * (R - S)), 0, 1); }
    function freeAt(x, y, rad) {
      if (x < rad + 4 || x > W - rad - 4) return false;
      if (inQuiet(x, y, rad + 8)) return false;
      if (Math.abs(x - wellX(y)) < rad + 16) return false;
      for (var j = 0; j < keepOut.length; j++) { var b = keepOut[j]; if (x + rad > b.l && x - rad < b.r && y + rad > b.t && y - rad < b.b) return false; }
      for (j = 0; j < placed.length; j++) { var p = placed[j]; var dx = p[0] - x, dy = p[1] - y; if (dx * dx + dy * dy < (p[2] + rad + 6) * (p[2] + rad + 6)) return false; }
      return true;
    }
    function dipAt(ui, x) { return Math.atan2(mid(ui, x + 6) - mid(ui, x - 6), 12) * 180 / Math.PI; }
    function scatter(ui, kind, count, size, fixedAngle) {
      var tries = 0, done = 0;
      while (done < count && tries < count * 40) {
        tries++;
        var x = 10 + R2() * (W - 20);
        var t0 = at(tops[ui], x), t1 = at(tops[ui + 1], x);
        if (t1 - t0 < size * 2 + 6) continue;
        var y = t0 + size + 3 + R2() * (t1 - t0 - 2 * size - 6);
        if (!freeAt(x, y, size)) continue;
        var ang = fixedAngle ? dipAt(ui, x) : dipAt(ui, x) + (R2() - 0.5) * 70;
        fos.shell += tag("path", { d: FOSSIL[kind](size), transform: "translate(" + r1(x) + " " + r1(y) + ") rotate(" + r1(ang) + ")" });
        placed.push([x, y, size]);
        done++;
      }
    }
    // the reptiles first: they need the most room
    function skeleton(ui, drawFn, len, scale, preferX) {
      var best = null, hh = 13 * scale;
      // its middle line: halfway down the layer, or under the text if the
      // text covers the layer's upper part there
      function line(xx) {
        var y = mid(ui, xx, 0.5);
        if (xx > Q.l - 20 && xx < Q.r + 20) y = Math.max(y, Q.b + 10 + hh);
        return y;
      }
      for (var t = 0; t < 160; t++) {
        var x = t < 40 ? preferX + (t - 20) * 9 : 20 + len * scale / 2 + R2() * (W - len * scale - 40);
        var x0 = x - len * scale / 2, x1 = x + len * scale / 2;
        var ya = line(x0), yb = line(x1), ok = true;
        for (var q = 0; q <= 8; q++) {
          var xx = x0 + (x1 - x0) * q / 8, yy = ya + (yb - ya) * q / 8;
          if (yy - hh < at(tops[ui], xx) + 2 || yy + hh > at(tops[ui + 1], xx) - 2) { ok = false; break; }
          if (Math.abs(xx - wellX(yy)) < hh + 14) { ok = false; break; }
          for (var j = 0; j < keepOut.length; j++) { var bx = keepOut[j]; if (xx > bx.l && xx < bx.r && yy + hh > bx.t && yy - hh < bx.b) { ok = false; break; } }
          if (!ok || inQuiet(xx, yy, hh * 0.6)) { ok = false; break; }
        }
        if (!ok) continue;
        best = { x: x, y: (ya + yb) / 2, a: Math.atan2(yb - ya, x1 - x0) * 180 / Math.PI };
        break;
      }
      if (!best) return false;
      fos.bone += tag("path", { d: drawFn(), transform: "translate(" + r1(best.x) + " " + r1(best.y) + ") rotate(" + r1(best.a) + ") scale(" + r1(scale * 100) / 100 + ")" });
      placed.push([best.x, best.y, len * scale / 2]);
      // keep shells away from its whole length
      for (var q2 = -3; q2 <= 3; q2++) placed.push([best.x + q2 * len * scale / 7, best.y + Math.tan(best.a * Math.PI / 180) * q2 * len * scale / 7, 16 * scale]);
      return true;
    }
    var sk = clamp(s * 1.05, 0.72, 1);
    var midText = (m.cl + m.cr) / 2;
    // the mosasaur lies under the Tor Fm: in the Hod Fm, or else a little deeper
    [[8, 1.2], [8, 0.95], [9, 0.95], [9, 0.8]].some(function (o) { return skeleton(o[0], mosasaur, 165, sk * o[1], midText); });
    [[10, 0.9], [10, 0.75]].some(function (o) { return skeleton(o[0], ichthyosaur, 122, sk * o[1], midText + 160); });  // in the Jurassic
    var wf = W / 1600;
    scatter(0, "bivalve", Math.round(5 * wf), 3.6);
    scatter(0, "gastropod", Math.round(3 * wf), 3.4);
    scatter(0, "foram", Math.round(4 * wf), 2.4);
    scatter(1, "tooth", Math.round(3 * wf), 3.2);
    scatter(1, "bivalve", Math.round(3 * wf), 3.4);
    scatter(1, "foram", Math.round(6 * wf), 2.4);
    scatter(4, "foram", Math.round(3 * wf), 2.2);
    scatter(6, "echinoid", Math.round(3 * wf), 3.6);
    scatter(6, "foram", Math.round(10 * wf), 2.4);
    scatter(7, "belemnite", Math.round(3 * wf), 5.5, true);
    scatter(7, "ammonite", Math.round(1.5 * wf), 5.6);
    scatter(7, "foram", Math.round(10 * wf), 2.4);
    scatter(8, "inoceramus", Math.round(2 * wf), 6);
    scatter(8, "foram", Math.round(6 * wf), 2.4);
    scatter(9, "belemnite", Math.round(3 * wf), 5.5, true);
    scatter(9, "ammonite", Math.round(2 * wf), 5.4);
    scatter(10, "ammonite", Math.round(4 * wf), 5.8);
    scatter(10, "belemnite", Math.round(2 * wf), 5.5, true);
    // stromatolites grow up from the foot of the Zechstein limestone
    for (var sx = 14 + R2() * 30; sx < W - 14; sx += 34 + R2() * 70) {
      if (R2() < 0.25) continue;
      var sb = at(tops[14], sx) - 1.5, st = at(tops[13], sx);
      var sh = Math.min(13, (sb - st) * 0.7);
      var swd = 9 + R2() * 10;
      if (sh < 5 || blocked(sx, sb - sh / 2) || blocked(sx - swd / 2, sb) || blocked(sx + swd / 2, sb)) continue;
      fos.strom += tag("path", { d: stromatolite(swd, sh * (0.75 + R2() * 0.25)), transform: "translate(" + r1(sx) + " " + r1(sb) + ")" });
    }

    /* boundary lines */
    var lines = [];
    var LINE = ["", "is-group", "is-group", "", "", "", "is-ekofisk", "is-tor", "", "is-group", "is-group", "is-group", "is-salt", "", "is-group"];
    for (k = 1; k <= 14; k++) lines.push(tag("path", { class: "geo-line " + LINE[k], d: "M" + trace(tops[k]).replace(/ /g, " L") }));
    lines.push(tag("path", { class: "geo-line is-base", d: "M-12," + r1(B - 0.8) + " L" + r1(W + 12) + "," + r1(B - 0.8) }));
    var seabedLine = tag("path", { class: "geo-seabed", d: "M" + trace(tops[0]).replace(/ /g, " L") });

    /* labels */
    var lab = labels.map(function (L) {
      if (L.bracket) return tag("path", { class: "geo-bracket", d: L.bracket });
      return tag("text", { class: L.cls, x: 0, y: 0, "text-anchor": L.anchor, "dominant-baseline": "central", transform: "translate(" + r1(L.ax || L.x) + " " + r1(L.ay || L.y) + ") rotate(" + r1(L.angle) + ")" }, esc(L.text));
    }).join("");

    out.push(tag("defs", {}, defs.join("")));
    out.push(tag("g", { class: "geo-fills", mask: "url(#geo-mask-fill)" },
      fills.join("") +
      tag("path", { class: "geo-lens", d: lenses }) +
      tag("path", { class: "geo-stringer", d: strings })));
    var patOut = "";
    for (var pk in pats) patOut += tag("path", { class: pk, d: pats[pk] });
    out.push(tag("g", { class: "geo-marks", mask: "url(#geo-mask-line)" },
      patOut +
      tag("path", { class: "geo-p is-dot geo-p-nordland", d: lensDots }) +
      tag("g", { class: "geo-fossils" }, fos.shell) +
      tag("g", { class: "geo-strom" }, fos.strom) +
      tag("g", { class: "geo-bones" }, fos.bone) +
      lines.join("") + seabedLine));
    out.push(tag("g", { class: "geo-labels" }, lab));
    rockSvg.innerHTML = out.join("");

    /* ── the platform, the well, the oil, fish and crabs ── */
    var front = [];
    var fdefs = [];

    // the well: down the conductor, straight on below the seabed, then
    // bending gently to the crest of the dome, into the Hod Fm under the oil
    var yFloor = SURFY - 52 * s;
    var ySea = seabedAt(xw);
    var yTD = yHod + 14;
    var kop = ySea + 0.32 * (yTD - ySea);
    var L = yTD - kop;
    var c1 = [xw, kop + 0.45 * L], c2 = [xc, yTD - 0.42 * L];
    var pts = [];
    var yy;
    for (yy = ySea; yy < kop; yy += 4) pts.push([xw, yy]);
    for (var tt = 0; tt <= 1.0001; tt += 1 / 120) {
      var a1 = 1 - tt;
      pts.push([a1 * a1 * a1 * xw + 3 * a1 * a1 * tt * c1[0] + 3 * a1 * tt * tt * c2[0] + tt * tt * tt * xc,
        a1 * a1 * a1 * kop + 3 * a1 * a1 * tt * c1[1] + 3 * a1 * tt * tt * c2[1] + tt * tt * tt * yTD]);
    }
    var cum = [0];
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    function lengthAtY(y) { for (var j = 0; j < pts.length; j++) if (pts[j][1] >= y) return cum[j]; return cum[cum.length - 1]; }
    var total = cum[cum.length - 1];
    var shoes = [Math.min(46, total * 0.08), lengthAtY(at(tops[1], xw) - 16), lengthAtY(yEk - 10), total];
    var widths = [4.2 * s, 3.3 * s, 2.5 * s, 1.7 * s];
    function sub(a, b) {
      var o2 = [];
      for (var j = 0; j < pts.length; j++) if (cum[j] >= a - 0.01 && cum[j] <= b + 0.01) o2.push(r1(pts[j][0]) + "," + r1(pts[j][1]));
      return "M" + o2.join(" L");
    }
    var well = "";
    var from = 0;
    for (k = 0; k < 4; k++) {
      well += tag("path", { class: "geo-casing c" + k, d: sub(from, shoes[k]), "stroke-width": r1(widths[k]) });
      from = shoes[k];
    }
    var shoeMarks = "";
    for (k = 0; k < 3; k++) {
      var sp = pointAt(shoes[k]);
      var hw = widths[k] / 2;
      shoeMarks += tag("path", { class: "geo-shoe", "data-at": r1(shoes[k]), d: "M" + r1(sp[0] - hw) + "," + r1(sp[1]) + "l-2.8,0 l2.8,-3.4Z M" + r1(sp[0] + hw) + "," + r1(sp[1]) + "l2.8,0 l-2.8,-3.4Z" });
    }
    function pointAt(len) {
      var j = 1;
      while (j < cum.length - 1 && cum[j] < len) j++;
      var f = (len - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
      f = clamp(f, 0, 1);
      return [pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f,
        Math.atan2(pts[j][1] - pts[j - 1][1], pts[j][0] - pts[j - 1][0]) * 180 / Math.PI - 90];
    }

    // the oil: in the Ekofisk and Tor chalk under the crest, down to a
    // horizontal oil-water contact
    var j1 = Math.round((xc - X0) / STEP), j2 = j1;
    while (j1 > 0 && tops[6][j1 - 1] < yOWC) j1--;
    while (j2 < N - 1 && tops[6][j2 + 1] < yOWC) j2++;
    // where the contact meets the top of the Ekofisk Fm on each flank
    var owcX0 = j1 > 0 ? xs[j1 - 1] + (tops[6][j1 - 1] - yOWC) / ((tops[6][j1 - 1] - tops[6][j1]) || 1) * STEP : xs[0];
    var owcX1 = j2 < N - 1 ? xs[j2] + (tops[6][j2] - yOWC) / ((tops[6][j2] - tops[6][j2 + 1]) || 1) * STEP : xs[N - 1];
    var oilTop = [];
    for (i = j1; i <= j2; i++) oilTop.push(r1(xs[i]) + "," + r1(tops[6][i]));
    var oilPath = "M" + r1(owcX0) + "," + r1(yOWC) + " L" + oilTop.join(" L") + " L" + r1(owcX1) + "," + r1(yOWC) + "Z";
    fdefs.push(tag("clipPath", { id: "geo-res" }, tag("path", { d: band(tops[6], tops[8]) })));
    fdefs.push(tag("pattern", { id: "geo-oil-dots", patternUnits: "userSpaceOnUse", width: 5, height: 5 },
      tag("path", { class: "geo-oil-dot", d: "M1.2,1.2h0.01M3.7,3.7h0.01" })));
    // like the lines, the oil stops short of the text: its bright colour
    // would make the words hard to read where the crest reaches under them
    var oil = tag("g", { class: "geo-oil", "clip-path": "url(#geo-res)" },
      tag("g", { mask: "url(#geo-mask-line)" },
        tag("path", { class: "geo-oil-fill", d: oilPath }) +
        tag("path", { d: oilPath, fill: "url(#geo-oil-dots)" })) +
      tag("path", { class: "geo-owc", mask: "url(#geo-mask-line)", d: "M" + r1(owcX0) + "," + r1(yOWC) + " L" + r1(owcX1) + "," + r1(yOWC) }));
    var oilLabels = tag("text", { class: "geo-label is-oil", x: r1(xc - 8), y: r1(oilY), "text-anchor": "end", "dominant-baseline": "central" }, esc(oilTxt)) +
      tag("text", { class: "geo-label is-owc", x: r1(xc + 10), y: r1(yOWC + 9), "text-anchor": "start", "dominant-baseline": "central" }, esc(owcTxt));

    // the platform: a steel jacket on the seabed, the deck and its modules
    var rigParts = platform(xp, SURFY, seabedAt, s);
    fdefs.push(tag("clipPath", { id: "geo-dry" }, tag("rect", { x: 0, y: 0, width: W, height: r1(SURFY) })));
    fdefs.push(tag("clipPath", { id: "geo-wet" }, tag("rect", { x: 0, y: r1(SURFY), width: W, height: r1(H - SURFY) })));

    // fish swim in the water beside the text, and crabs walk on the seabed
    var water = { top: SURFY + 16, bottom: function (x) { return seabedAt(x) - 8; } };
    var regions = [];
    if (leftRoom > 150) regions.push({ l: 14, r: leftRoom - 26, side: "left" });
    regions.push({ l: Q.r + 26, r: W - 12, side: "right" });

    front.push(tag("defs", {}, fdefs.join("")));
    front.push(oil);
    front.push(tag("g", { class: "geo-well" }, well + shoeMarks +
      tag("g", { class: "geo-bit" }, tag("circle", { class: "geo-bit-glow", r: 7 }) + tag("path", { class: "geo-bit-body", d: "M-2.6,-3.4 L2.6,-3.4 L2.2,0.8 Q0,3.8 -2.2,0.8 Z" }) + tag("path", { class: "geo-bit-teeth", d: "M-1.5,1.3 l0.7,1.3 M0,2.1 l0,1.3 M1.5,1.3 l-0.7,1.3" }))));
    front.push(tag("g", { class: "geo-fish-back" }));
    front.push(rigParts.svg);
    front.push(tag("g", { class: "geo-fish-front" }));
    front.push(tag("g", { class: "geo-crabs" }));
    front.push(tag("g", { class: "geo-oil-labels" }, oilLabels));
    frontSvg.innerHTML = front.join("");

    built = {
      W: W, H: H, s: s, xp: xp, xw: xw, xc: xc, S: S, SURFY: SURFY,
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt,
      yEkLen: lengthAtY(yEk), yFloor: yFloor,
      tops: tops, at: at, unitAt: function (y, x) { for (var q = 14; q >= 0; q--) if (y >= at(tops[q], x)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rigParts.legs, crabSkip: seabedLabel,
      casings: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-casing")),
      shoeEls: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-shoe")),
      bit: frontSvg.querySelector(".geo-bit")
    };
    built.casings.forEach(function (c) {
      var len = c.getTotalLength ? c.getTotalLength() : 0;
      c.style.strokeDasharray = r1(len + 2) + " " + r1(len + 2);
      c.dataset.len = len;
    });

    // the drilling starts when the platform comes into view
    if (drillState === 2 || calm.matches) finishDrill();
    else { showDrill(0); watchDrill(); }

    makeLife();
    watchScene();
  }

  /* the platform, in its own units (s px each): x from the jacket's middle,
     y from the sea surface, upwards negative */
  function platform(xp, sy, seabedAt, s) {
    function X(u) { return r1(xp + u * s); }
    function Yv(v) { return r1(sy + v * s); }
    function P(u, v) { return X(u) + "," + Yv(v); }
    var dTop = -22, tw = 34, bat = 0.11;
    var depth = (seabedAt(xp) - sy) / s;
    function legU(v, side) { return side * (tw + (v - dTop) * bat); }
    var bw = legU(depth, 1);
    var j = "";
    // legs, and the piles that hold them in the seabed
    j += "M" + P(-tw, dTop) + " L" + P(-bw, depth) + " M" + P(tw, dTop) + " L" + P(bw, depth);
    var pile = "M" + P(-bw, depth) + " L" + P(-bw - 1.6, depth + 13) + " M" + P(bw, depth) + " L" + P(bw + 1.6, depth + 13);
    // levels of horizontal braces, bays taller with depth, X-braces between
    var levels = [dTop + 6, 8];
    var rest = depth - 3 - 8;
    var nb = Math.max(2, Math.round(rest / 44));
    var sum = 0, g = 1.14, q;
    for (q = 0; q < nb; q++) sum += Math.pow(g, q);
    var v = 8;
    for (q = 0; q < nb; q++) { v += rest * Math.pow(g, q) / sum; levels.push(v); }
    levels.forEach(function (lv) { j += " M" + P(legU(lv, -1), lv) + " L" + P(legU(lv, 1), lv); });
    for (q = 0; q < levels.length - 1; q++) {
      var va = levels[q], vb = levels[q + 1];
      j += " M" + P(legU(va, -1), va) + " L" + P(legU(vb, 1), vb) + " M" + P(legU(va, 1), va) + " L" + P(legU(vb, -1), vb);
    }
    // the conductors the wells go down, held at each level
    var cond = "";
    [-4, 4, 12].forEach(function (cu) { cond += " M" + P(cu, -40) + " L" + P(cu, depth + 6); });
    levels.forEach(function (lv) { if (lv > dTop + 7) cond += " M" + P(-8, lv) + " L" + P(16, lv); });

    var topside = "";
    // cellar deck, deck frame, main deck
    topside += tag("path", { class: "geo-deck", d: "M" + P(-42, -25) + " H" + X(42) + " V" + Yv(-22) + " H" + X(-42) + "Z" });
    var truss = "M" + P(-tw, -25) + " L" + P(-tw, -37) + " M" + P(tw, -25) + " L" + P(tw, -37) + " M" + P(-tw / 3, -25) + " L" + P(-tw / 3, -37) + " M" + P(tw / 3, -25) + " L" + P(tw / 3, -37) +
      " M" + P(-tw, -25) + " L" + P(-tw / 3, -37) + " M" + P(-tw / 3, -25) + " L" + P(tw / 3, -37) + " M" + P(tw / 3, -25) + " L" + P(tw, -37);
    topside += tag("path", { class: "geo-steel", d: truss });
    topside += tag("path", { class: "geo-deck", d: "M" + P(-50, -40) + " H" + X(50) + " V" + Yv(-37) + " H" + X(-50) + "Z" });
    // living quarters with windows, the helideck on its roof
    topside += tag("path", { class: "geo-lq", d: "M" + P(-50, -64) + " H" + X(-26) + " V" + Yv(-40) + " H" + X(-50) + "Z" });
    var win = "";
    [-59, -52.5, -46].forEach(function (wy) { for (var wx = -47.5; wx < -28; wx += 4) win += "M" + P(wx, wy) + " h" + r1(1.8 * s); });
    topside += tag("path", { class: "geo-windows", d: win, "stroke-width": r1(1.5 * s) });
    topside += tag("path", { class: "geo-deck", d: "M" + P(-62, -69) + " H" + X(-24) + " V" + Yv(-67) + " H" + X(-62) + "Z" });
    topside += tag("path", { class: "geo-steel", d: "M" + P(-58, -67) + " L" + P(-50, -60) + " M" + P(-62, -69) + " L" + P(-64, -71) + " M" + P(-26, -69) + " L" + P(-26, -82) + " M" + P(-29, -79) + " L" + P(-23, -79) });
    // utility module and the drill floor under the derrick
    topside += tag("path", { class: "geo-mod", d: "M" + P(-26, -52) + " H" + X(-8) + " V" + Yv(-40) + " H" + X(-26) + "Z" });
    topside += tag("path", { class: "geo-mod", d: "M" + P(-8, -52) + " H" + X(16) + " V" + Yv(-40) + " H" + X(-8) + "Z" });
    topside += tag("path", { class: "geo-steel", d: "M" + P(-8, -52) + " L" + P(16, -40) + " M" + P(16, -52) + " L" + P(-8, -40) });
    // the derrick: a tapering lattice tower over the drilling slot
    var der = "M" + P(-6, -52) + " L" + P(2, -118) + " M" + P(14, -52) + " L" + P(6, -118);
    for (var dv = -52, lvl = 0; dv > -118; dv -= 8.25, lvl++) {
      var f0 = (dv + 52) / -66, f1 = (dv - 8.25 + 52) / -66;
      var la = -6 + 8 * f0, ra = 14 - 8 * f0, lb = -6 + 8 * f1, rb = 14 - 8 * f1;
      der += " M" + P(la, dv) + " L" + P(ra, dv);
      der += lvl % 2 ? " M" + P(la, dv) + " L" + P(rb, dv - 8.25) : " M" + P(ra, dv) + " L" + P(lb, dv - 8.25);
    }
    topside += tag("path", { class: "geo-steel is-derrick", d: der });
    topside += tag("path", { class: "geo-deck", d: "M" + P(1, -122) + " H" + X(7) + " V" + Yv(-118) + " H" + X(1) + "Z" });
    // process module with a vessel and pipes
    topside += tag("path", { class: "geo-mod", d: "M" + P(16, -58) + " H" + X(50) + " V" + Yv(-40) + " H" + X(16) + "Z" });
    topside += tag("path", { class: "geo-steel", d: "M" + P(28, -58) + " V" + Yv(-40) + " M" + P(40, -58) + " V" + Yv(-40) + " M" + P(16, -49) + " H" + X(50) +
      " M" + P(19, -55) + " H" + X(26) + " M" + P(19, -52) + " H" + X(26) + " M" + P(42, -58) + " V" + Yv(-66) + " M" + P(45, -58) + " V" + Yv(-63) });
    // the crane, its boom up and out over the sea
    var b0u = 46, b0v = -68, ang = 55 * Math.PI / 180, bl = 46;
    var btu = b0u + Math.cos(ang) * bl, btv = b0v - Math.sin(ang) * bl;
    var nx = Math.sin(ang) * 1.4, ny = Math.cos(ang) * 1.4;
    var boom = "M" + P(b0u - nx, b0v - ny) + " L" + P(btu, btv) + " M" + P(b0u + nx, b0v + ny) + " L" + P(btu, btv);
    for (q = 1; q < 8; q++) {
      var fq = q / 8, fq2 = (q + 0.5) / 8;
      boom += " M" + P(b0u - nx * (1 - fq) + (btu - b0u) * fq, b0v - ny * (1 - fq) + (btv - b0v) * fq) + " L" + P(b0u + nx * (1 - fq2) + (btu - b0u) * fq2, b0v + ny * (1 - fq2) + (btv - b0v) * fq2);
    }
    topside += tag("path", { class: "geo-crane", d: "M" + P(44, -58) + " L" + P(44, -66) + " M" + P(48, -58) + " L" + P(48, -66) + boom });
    topside += tag("path", { class: "geo-crane-cab", d: "M" + P(41, -70) + " H" + X(49) + " V" + Yv(-65.5) + " H" + X(41) + "Z" });
    topside += tag("path", { class: "geo-steel is-thin", d: "M" + P(btu, btv) + " L" + P(btu, btv + 15) + " M" + P(btu - 1, btv + 15) + " q1,2 2,0" });
    // flare boom, its flame lit when the well is tested
    var fu0 = 50, fv0 = -40, fa = 20 * Math.PI / 180, fl = 58;
    var ftu = fu0 + Math.cos(fa) * fl, ftv = fv0 - Math.sin(fa) * fl;
    var flare = "M" + P(fu0, fv0) + " L" + P(ftu, ftv) + " M" + P(fu0, fv0 - 6) + " L" + P(ftu, ftv);
    for (q = 1; q < 9; q++) {
      var fz = q / 9, fz2 = (q - 0.5) / 9;
      flare += " M" + P(fu0 + (ftu - fu0) * fz, fv0 + (ftv - fv0) * fz) + " L" + P(fu0 + (ftu - fu0) * fz2, fv0 - 6 * (1 - fz2) + (ftv - fv0) * fz2);
    }
    topside += tag("path", { class: "geo-steel", d: flare });
    var flame = tag("path", { class: "geo-flame", d: "M" + P(ftu, ftv) + " c" + r1(-3 * s) + "," + r1(-4 * s) + " " + r1(-1 * s) + "," + r1(-10 * s) + " " + r1(3.5 * s) + "," + r1(-14 * s) + " c" + r1(0.5 * s) + "," + r1(4 * s) + " " + r1(3.5 * s) + "," + r1(6 * s) + " " + r1(1.5 * s) + "," + r1(11 * s) + " c" + r1(-1 * s) + "," + r1(2 * s) + " " + r1(-3.5 * s) + "," + r1(3.5 * s) + " " + r1(-5 * s) + "," + r1(3 * s) + "Z" }) +
      tag("path", { class: "geo-flame-core", d: "M" + P(ftu + 0.6, ftv - 1) + " c" + r1(-1.4 * s) + "," + r1(-2.4 * s) + " " + r1(0 * s) + "," + r1(-5.5 * s) + " " + r1(1.8 * s) + "," + r1(-7.5 * s) + " c" + r1(0.6 * s) + "," + r1(2.6 * s) + " " + r1(1.4 * s) + "," + r1(4 * s) + " " + r1(0.2 * s) + "," + r1(6.4 * s) + "Z" });
    // lifeboats under the living quarters
    var boats = tag("path", { class: "geo-boat", d: "M" + P(-49, -35) + " h" + r1(7 * s) + " a" + r1(1.8 * s) + "," + r1(1.8 * s) + " 0 0 1 0," + r1(3.6 * s) + " h" + r1(-7 * s) + " a" + r1(1.8 * s) + "," + r1(1.8 * s) + " 0 0 1 0," + r1(-3.6 * s) + "Z" +
      "M" + P(-39, -35) + " h" + r1(7 * s) + " a" + r1(1.8 * s) + "," + r1(1.8 * s) + " 0 0 1 0," + r1(3.6 * s) + " h" + r1(-7 * s) + " a" + r1(1.8 * s) + "," + r1(1.8 * s) + " 0 0 1 0," + r1(-3.6 * s) + "Z" });

    var jacket = tag("path", { d: j + pile }) + tag("path", { class: "is-cond", d: cond });
    var svg = tag("g", { class: "geo-rig" },
      tag("g", { class: "geo-jacket is-wet", "clip-path": "url(#geo-wet)" }, jacket) +
      tag("g", { class: "geo-jacket", "clip-path": "url(#geo-dry)" }, jacket) +
      topside + boats + tag("g", { class: "geo-flare" }, flame));
    return { svg: svg, legs: [xp - bw * s, xp + bw * s] };
  }

  /* ── the drilling ── */
  var drillT0 = 0, drillTimes = null, oilShown = false;

  function showDrill(len) {
    var b = built;
    if (!b) return;
    var start = 0;
    b.casings.forEach(function (c, k) {
      var segLen = (b.shoes[k] - start), l = parseFloat(c.dataset.len) || segLen;
      var vis = clamp(len - start, 0, segLen) / (segLen || 1) * l;
      c.style.strokeDashoffset = r1(l + 2 - vis);
      start = b.shoes[k];
    });
    b.shoeEls.forEach(function (e) { e.classList.toggle("is-on", len >= parseFloat(e.getAttribute("data-at")) - 0.5); });
    var p = b.pointAt(Math.max(len, 0.01));
    b.bit.setAttribute("transform", "translate(" + r1(p[0]) + " " + r1(p[1]) + ") rotate(" + r1(p[2]) + ")");
    if (len >= b.yEkLen && !oilShown) { oilShown = true; scene.classList.add("is-oil"); }
  }

  function drillPlan() {
    // soft clay goes fast, the chalk slowly; the bit waits at each casing
    // point while the casing goes in
    var b = built, T = [0], Ls = [0], t = 0;
    var speed = [240, 170, 120, 120, 120, 120, 80, 80, 70, 60, 60, 60, 60, 60, 60];
    for (var j = 1; j < b.pts.length; j++) {
      var u = Math.max(0, b.unitAt(b.pts[j][1], b.pts[j][0]));
      var seg = b.cum[j] - b.cum[j - 1];
      for (var k = 0; k < 3; k++) {
        var sh = b.shoes[k];
        if (b.cum[j - 1] < sh && b.cum[j] >= sh) {
          t += (sh - b.cum[j - 1]) / speed[u];
          T.push(t); Ls.push(sh);
          t += 0.55;
          T.push(t); Ls.push(sh);
          seg = b.cum[j] - sh;
        }
      }
      t += seg / speed[u];
      T.push(t); Ls.push(b.cum[j]);
    }
    return { T: T, L: Ls };
  }

  function lenAtTime(t) {
    var T = drillTimes.T, Ls = drillTimes.L;
    if (t >= T[T.length - 1]) return Ls[Ls.length - 1];
    var lo = 0, hi = T.length - 1;
    while (hi - lo > 1) { var mi = (lo + hi) >> 1; if (T[mi] <= t) lo = mi; else hi = mi; }
    var f = (t - T[lo]) / ((T[hi] - T[lo]) || 1);
    return Ls[lo] + (Ls[hi] - Ls[lo]) * clamp(f, 0, 1);
  }

  function startDrill() {
    if (drillState !== 0 || !built) return;
    if (calm.matches) { finishDrill(); return; }
    drillState = 1;
    drillTimes = drillPlan();
    drillT0 = performance.now();
    scene.classList.add("is-drilling");
    ensureRunning();
  }

  function finishDrill() {
    drillState = 2;
    oilShown = true;
    scene.classList.remove("is-drilling");
    scene.classList.add("is-oil", "is-done");
    if (built) showDrill(built.total);
  }

  function watchDrill() {
    if (drillIO) drillIO.disconnect();
    var b = built;
    if (!("IntersectionObserver" in window)) { startDrill(); return; }
    var probe = scene.querySelector(".geo-probe");
    if (!probe) {
      probe = document.createElement("span");
      probe.className = "geo-probe";
      scene.appendChild(probe);
    }
    probe.style.top = r1(b.yFloor - 20) + "px";
    probe.style.left = r1(b.xp) + "px";
    drillIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { drillIO.disconnect(); startDrill(); } });
    }, { rootMargin: "0px 0px -25% 0px" });
    drillIO.observe(probe);
  }

  /* ── fish and crabs ── */
  function fishPath(kind) {
    if (kind === "cod") {
      return {
        body: "M13,0.6 C11,-4.6 2,-5.4 -6,-3.4 L-9.6,-1.2 L-9.6,1.4 L-6,3.4 C2,5.2 11,4.4 13,0.6 Z" +
          "M3,-4.9 q2,-2.4 4,-0.4 M-1.5,-4.8 q1.6,-2 3.2,-0.2 M-5,-3.9 q1.4,-1.6 2.6,0",
        back: "M13,0.6 C11,-4.6 2,-5.4 -6,-3.4 L-9.6,-1.2 L-9.6,-0.2 C-4,-1.6 4,-1.8 13,0.6 Z",
        tail: "M-9.2,0 L-14.4,-4.4 L-13.6,0 L-14.4,4.4 Z",
        tailX: -9.2, eye: [9.4, -0.8, 0.95], barbel: "M11.4,3 l0.6,2.2", len: 28
      };
    }
    return {
      body: "M7,0 C5.4,-2.7 0,-3 -4.6,-0.9 L-4.6,0.9 C0,3 5.4,2.7 7,0 Z",
      back: "M7,0 C5.4,-2.7 0,-3 -4.6,-0.9 L-4.6,-0.1 C-1,-0.8 3,-0.9 7,0 Z",
      tail: "M-4.3,0 L-7.8,-2.9 L-6.9,0 L-7.8,2.9 Z",
      tailX: -4.3, eye: [4.6, -0.55, 0.7], len: 15
    };
  }

  function crabPath() {
    return {
      body: "M-4.6,0.6 C-4.8,-2.4 -2.6,-3.4 0,-3.4 C2.6,-3.4 4.8,-2.4 4.6,0.6 C3,1.8 -3,1.8 -4.6,0.6 Z",
      eyes: "M-1.3,-3.2 l-0.4,-1.7 M1.3,-3.2 l0.4,-1.7",
      eyeDots: "M-1.7,-5h0.01M1.7,-5h0.01",
      clawL: "M-3.8,-1.2 L-6,-3.2 M-6,-3.2 c-1.6,-0.6 -2.2,1.2 -0.9,1.6 M-6,-3.2 c-0.6,-1.4 -2,-1.2 -1.9,0",
      clawR: "M3.8,-1.2 L6,-3.2 M6,-3.2 c1.6,-0.6 2.2,1.2 0.9,1.6 M6,-3.2 c0.6,-1.4 2,-1.2 1.9,0",
      legs: [[-4, 0.2, -6.6, -0.8, -7.8, 3], [-3.6, 1, -6, 0.6, -6.8, 3.6], [-2.8, 1.4, -4.6, 1.8, -5.2, 4], [4, 0.2, 6.6, -0.8, 7.8, 3], [3.6, 1, 6, 0.6, 6.8, 3.6], [2.8, 1.4, 4.6, 1.8, 5.2, 4]]
    };
  }

  function makeLife() {
    var b = built;
    var backG = scene.querySelector(".geo-fish-back"), frontG = scene.querySelector(".geo-fish-front"), crabG = scene.querySelector(".geo-crabs");
    var R3 = rng(77);
    var fish = [], crabs = [];
    function addFish(region, kind, g, cx, spread, depthBias) {
      var fp = fishPath(kind);
      var el = document.createElementNS(NS, "g");
      el.setAttribute("class", "geo-fish is-" + kind);
      el.innerHTML = tag("g", { class: "geo-fish-turn" },
        tag("path", { class: "geo-fish-body", d: fp.body }) + tag("path", { class: "geo-fish-backside", d: fp.back }) +
        tag("path", { class: "geo-fish-tail", d: fp.tail }) +
        (fp.barbel ? tag("path", { class: "geo-fish-fin", d: fp.barbel }) : "") +
        tag("circle", { class: "geo-fish-eye", cx: fp.eye[0], cy: fp.eye[1], r: fp.eye[2] }));
      g.appendChild(el);
      var x = clamp(cx + (R3() - 0.5) * spread, region.l + 10, region.r - 10);
      var bot = b.water.bottom(x), topW = b.water.top;
      var y = depthBias === "low" ? bot - 6 - R3() * Math.max(4, (bot - topW) * 0.25) : topW + 6 + R3() * Math.max(6, bot - topW - 14);
      fish.push({
        el: el, turnEl: el.firstChild, tail: el.querySelector(".geo-fish-tail"), tailX: fp.tailX,
        region: region, kind: kind, x: x, y: y, ty: y, dir: R3() < 0.5 ? -1 : 1, sx: 1, turn: 0,
        speed: kind === "cod" ? 9 + R3() * 5 : 14 + R3() * 8, phase: R3() * 6.28, bob: R3() * 6.28,
        wander: 3 + R3() * 6, low: depthBias === "low", cx: cx, spread: spread, nextTurn: 4 + R3() * 9, burst: 0
      });
      fish[fish.length - 1].sx = fish[fish.length - 1].dir;
    }
    b.regions.forEach(function (rg) {
      if (rg.r - rg.l < 60) return;
      if (rg.side === "right") {
        var cx = clamp(b.xp, rg.l + 40, rg.r - 40);
        var spread = Math.min(rg.r - rg.l, 300 * b.s);
        for (var q = 0; q < 7; q++) addFish(rg, "small", q % 3 === 0 ? backG : frontG, cx, spread);
        addFish(rg, "cod", frontG, cx + 60, rg.r - rg.l, "low");
        if (rg.r - rg.l > 380) addFish(rg, "cod", backG, rg.l + (rg.r - rg.l) * 0.8, 200, "low");
      } else {
        var lc = (rg.l + rg.r) / 2;
        for (var q2 = 0; q2 < 4; q2++) addFish(rg, "small", q2 % 2 ? backG : frontG, lc, rg.r - rg.l);
        addFish(rg, "cod", frontG, lc, rg.r - rg.l, "low");
      }
    });
    fish.forEach(function (f) { f.el.classList.toggle("is-back", f.el.parentNode === backG); });

    // crabs walk on stretches of seabed clear of the legs and the label
    var stretches = [];
    b.regions.forEach(function (rg) {
      var cuts = [[rg.l + 4, rg.r - 4]];
      function cut(a, z) {
        var nxt = [];
        cuts.forEach(function (c) {
          if (z <= c[0] || a >= c[1]) { nxt.push(c); return; }
          if (a > c[0]) nxt.push([c[0], a]);
          if (z < c[1]) nxt.push([z, c[1]]);
        });
        cuts = nxt;
      }
      b.legs.forEach(function (lx) { cut(lx - 14, lx + 14); });
      cut(b.crabSkip.l, b.crabSkip.r);
      cut(b.xw - 12, b.xw + 12);
      cuts.forEach(function (c) { if (c[1] - c[0] >= 50) stretches.push(c); });
    });
    stretches.sort(function (a, z) { return (z[1] - z[0]) - (a[1] - a[0]); });
    var cp = crabPath();
    stretches.slice(0, 3).forEach(function (st) {
      var el = document.createElementNS(NS, "g");
      el.setAttribute("class", "geo-crab");
      var legs = cp.legs.map(function (L, q) { return tag("path", { class: "geo-crab-leg", "data-i": q, d: "M" + L[0] + "," + L[1] + " L" + L[2] + "," + L[3] + " L" + L[4] + "," + L[5] }); }).join("");
      el.innerHTML = legs + tag("path", { class: "geo-crab-claw", d: cp.clawL }) + tag("path", { class: "geo-crab-claw is-right", d: cp.clawR }) +
        tag("path", { class: "geo-crab-body", d: cp.body }) + tag("path", { class: "geo-crab-eyes", d: cp.eyes }) + tag("path", { class: "geo-crab-eye", d: cp.eyeDots });
      crabG.appendChild(el);
      var x = st[0] + (st[1] - st[0]) * (0.3 + R3() * 0.4);
      crabs.push({ el: el, legs: Array.prototype.slice.call(el.querySelectorAll(".geo-crab-leg")), claw: el.querySelector(".geo-crab-claw.is-right"),
        l: st[0] + 8, r: st[1] - 8, x: x, dir: R3() < 0.5 ? -1 : 1, state: "pause", until: 1 + R3() * 3, t: 0, gait: R3() * 6, wave: -1 });
    });

    life = { fish: fish, crabs: crabs, t: 0 };
    drawLife(0);
  }

  function drawLife(dt) {
    var L = life, b = built;
    if (!L || !b) return;
    L.t += dt;
    var t = L.t;
    L.fish.forEach(function (f) {
      var rg = f.region;
      if (dt > 0) {
        // now and then a fish turns round, or darts off for a moment
        f.nextTurn -= dt;
        var nearL = f.x < rg.l + 12 && f.dir < 0, nearR = f.x > rg.r - 12 && f.dir > 0;
        var far = Math.abs(f.x - f.cx) > f.spread / 2 && (f.x - f.cx) * f.dir > 0;
        if (!f.turn && (nearL || nearR || far || f.nextTurn < 0)) { f.turn = 0.0001; f.nextTurn = 5 + Math.random() * 10; }
        if (!f.turn && f.burst <= 0 && Math.random() < dt * 0.04) f.burst = 0.9;
        if (f.burst > 0) f.burst -= dt;
        var boost = f.burst > 0 ? 1 + 1.4 * Math.sin(Math.PI * f.burst / 0.9) : 1;
        if (f.turn) {
          f.turn += dt / 0.65;
          if (f.turn >= 1) { f.turn = 0; f.dir = -f.dir; }
        }
        var tp = f.turn ? f.turn : 0;
        f.sx = f.turn ? f.dir * Math.cos(Math.PI * tp) : f.dir;
        var v = f.speed * boost * (0.75 + 0.25 * Math.sin(t * 0.7 + f.phase)) * (f.turn ? Math.abs(Math.cos(Math.PI * tp)) * 0.5 + 0.15 : 1);
        f.x += f.dir * v * dt * (f.turn && tp > 0.5 ? -1 : 1);
        f.x = clamp(f.x, rg.l, rg.r);
        // drift up and down a little, never out of the water
        if (Math.random() < dt * 0.25) {
          var bot = b.water.bottom(f.x), topW = b.water.top;
          f.ty = f.low ? bot - 4 - Math.random() * Math.max(4, (bot - topW) * 0.3) : topW + 6 + Math.random() * Math.max(6, bot - topW - 14);
        }
        f.y += (f.ty - f.y) * Math.min(1, dt * 0.6);
        f.phase += dt * (5 + v * 0.35) * (f.kind === "cod" ? 0.7 : 1);
      }
      var bob = Math.sin(t * 1.3 + f.bob) * 1.1;
      var botNow = b.water.bottom(f.x);
      var y = Math.min(f.y + bob, botNow);
      var pitch = clamp((f.ty - f.y) * 0.8, -10, 10);
      var wag = Math.sin(f.phase) * (f.kind === "cod" ? 13 : 17);
      f.el.setAttribute("transform", "translate(" + r1(f.x) + " " + r1(y) + ")");
      f.turnEl.setAttribute("transform", "scale(" + (Math.round(f.sx * 100) / 100 || 0.01) + " 1) rotate(" + r1(pitch + wag * 0.12) + ")");
      f.tail.setAttribute("transform", "rotate(" + r1(wag) + " " + f.tailX + " 0)");
    });
    L.crabs.forEach(function (c) {
      if (dt > 0) {
        c.until -= dt;
        if (c.state === "walk") {
          c.x += c.dir * 7 * dt;
          c.gait += dt * 9;
          if (c.x < c.l || c.x > c.r) { c.x = clamp(c.x, c.l, c.r); c.dir = -c.dir; }
          if (c.until < 0) { c.state = "pause"; c.until = 1.5 + Math.random() * 4; c.wave = Math.random() < 0.5 ? 0 : -1; }
        } else {
          if (c.wave >= 0) { c.wave += dt / 1.1; if (c.wave >= 1) c.wave = -1; }
          if (c.until < 0) { c.state = "walk"; c.until = 1.2 + Math.random() * 3; if (Math.random() < 0.45) c.dir = -c.dir; }
        }
      }
      var walking = c.state === "walk";
      var gy = b.seabedAt(c.x);
      var lift = walking ? Math.abs(Math.sin(c.gait)) * 0.45 : 0;
      c.el.setAttribute("transform", "translate(" + r1(c.x) + " " + r1(gy - 4.4 - lift) + ")");
      c.legs.forEach(function (leg, q) {
        var side = q < 3 ? -1 : 1;
        var a = walking ? Math.sin(c.gait + (q % 3) * 2.1 + (side < 0 ? 0 : Math.PI)) * 16 : 0;
        leg.setAttribute("transform", "rotate(" + r1(a * side * 0.6) + " " + (side * 3) + " 0.6)");
      });
      var wv = c.wave >= 0 ? Math.sin(Math.PI * c.wave) * -28 : 0;
      c.claw.setAttribute("transform", "rotate(" + r1(wv) + " 3.8 -1.2)");
    });
  }

  function frame(now) {
    if (!running) return;
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0;
    lastT = now;
    if (drillState === 1 && built) {
      var t = (now - drillT0) / 1000;
      showDrill(lenAtTime(t));
      if (t > drillTimes.T[drillTimes.T.length - 1] + 0.2) finishDrill();
    }
    if (visible) drawLife(dt);
    if (visible || drillState === 1) requestAnimationFrame(frame);
    else { running = false; lastT = 0; }
  }

  function ensureRunning() {
    if (calm.matches || running) return;
    running = true;
    lastT = 0;
    requestAnimationFrame(frame);
  }

  function stopLife() {
    running = false;
    lastT = 0;
    life = null;
  }

  function watchScene() {
    if (sceneIO) sceneIO.disconnect();
    if (calm.matches) return;
    if (!("IntersectionObserver" in window)) { visible = true; ensureRunning(); return; }
    sceneIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        if (visible) ensureRunning();
      });
    }, { rootMargin: "120px 0px" });
    sceneIO.observe(scene);
  }

  function clear() {
    stopLife();
    built = null;
    lastSig = "";
    scene.hidden = true;
    if (sceneIO) sceneIO.disconnect();
    if (drillIO) drillIO.disconnect();
    Array.prototype.forEach.call(scene.querySelectorAll("svg"), function (s) { s.innerHTML = ""; });
  }

  /* ── redraw when the layout, the language or the motion setting changes ── */
  var pending = 0;
  function later() {
    clearTimeout(pending);
    pending = setTimeout(function () { requestAnimationFrame(build); }, 120);
  }
  build();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
  window.addEventListener("resize", later);
  window.addEventListener("load", later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(we);
  new MutationObserver(function (ms) {
    ms.forEach(function (mu) { if (mu.attributeName === "lang") later(); });
  }).observe(root, { attributes: true, attributeFilter: ["lang"] });
  function onMedia() { later(); }
  if (phone.addEventListener) { phone.addEventListener("change", onMedia); calm.addEventListener("change", onMedia); }
  else if (phone.addListener) { phone.addListener(onMedia); calm.addListener(onMedia); }
})();
