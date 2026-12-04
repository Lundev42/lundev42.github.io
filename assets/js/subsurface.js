/*
 * Jobberfaring (index page): a drawn cross-section of the North Sea under the
 * sea surface (the surface line itself is the .ocean drawing in the first job).
 *
 * - The seabed runs through the middle of the first "Les mer", under a thin
 *   cover of soft sediment that passes into the rocks below it.
 * - The rocks, top down: Nordland and Hordaland Gp, the Rogaland Gp (Balder,
 *   Sele, Lista and Våle Fm), the Shetland Gp chalk: the Ekofisk Fm (red),
 *   the tight zone at its foot (clay-rich, laid down just after the asteroid
 *   impact 66 million years ago), the Tor Fm (blue) and the Hod Fm; then the
 *   Cromer Knoll Gp, the Tyne Gp (Jurassic), the Smith Bank Fm (Triassic), the
 *   Zechstein salt on its limestone, and the Rotliegend Gp, which fills the
 *   half-grabens between tilted, faulted blocks of gneiss (the basement). The
 *   deepest of them run on down behind Ta kontakt (its .geo-basement drawing
 *   repeats this one's deep part there).
 * - Right of the text a dome of salt, its long side to the west, lifts the
 *   layers over it; the dome dies out upwards and is gone by the middle of
 *   the Hordaland Gp. A small second swell of salt lies far to the west. A few
 *   faults cut the dome, and small fractures crack the chalk over its crest.
 * - A jacket platform, a supply boat beside it, drills a well into the crest
 *   as the reader scrolls down, setting casing and a liner on the way, and
 *   finds a small cap of gas, oil in the Ekofisk Fm that thins out towards
 *   the tight zone, and richer oil in the Tor Fm above the oil-water contact.
 *   Once drilled, it stays so until the page is opened again.
 * - Each layer holds a few fossils of its own age; fish swim in the water and
 *   crabs walk on the seabed.
 *
 * The look is flat and painted, like the mountains in Om meg: rock colours in
 * bands of light and shade, no outlines. Across the page everything is placed
 * as a share of the page's width, so the drawing holds still when the page is
 * zoomed. Up and down it is tied to the text: the seabed to the first "Les
 * mer". Behind the text (and its dates) the rocks are left out altogether,
 * and they stop where the sea surface stops. All names stand at the right-hand
 * edge. Phones (768 px and less) get none of it, and nothing moves for
 * visitors who ask for less motion.
 */
(function () {
  "use strict";

  var scene = document.querySelector(".geo-scene");
  var bakgrunn = document.getElementById("bakgrunn");
  if (!scene || !bakgrunn || !window.requestAnimationFrame || !document.createElementNS) return;

  var we = scene.parentElement;
  var root = document.documentElement;
  var kontakt = document.getElementById("kontakt");
  var kSvg = kontakt ? kontakt.querySelector(".geo-basement") : null;
  var NS = "http://www.w3.org/2000/svg";
  var SURF = 44; // the calm water line lies this far down in the .ocean drawing
  var phone = window.matchMedia("(max-width: 768px)");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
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
  function hash2(a, b) { // a steady 0..1 for a pair of whole numbers
    var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function attrs(o) {
    var s = "";
    for (var k in o) if (o[k] != null) s += " " + k + '="' + o[k] + '"';
    return s;
  }
  function tag(name, o, inner) { return "<" + name + attrs(o) + (inner == null ? "/>" : ">" + inner + "</" + name + ">"); }
  function xy(p) { return r1(p[0]) + "," + r1(p[1]); }
  // a long line keeps only the points it needs (never off by more than tol px)
  function simplify(p, tol) {
    var n = p.length, keep = new Uint8Array(n), stack = [0, n - 1];
    keep[0] = keep[n - 1] = 1;
    while (stack.length) {
      var b = stack.pop(), a = stack.pop(), ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay;
      var L = Math.sqrt(dx * dx + dy * dy) || 1, best = 0, bi = -1;
      for (var q = a + 1; q < b; q++) {
        var d = Math.abs((p[q][0] - ax) * dy - (p[q][1] - ay) * dx) / L;
        if (d > best) { best = d; bi = q; }
      }
      if (best > tol) { keep[bi] = 1; stack.push(a, bi, bi, b); }
    }
    return p.filter(function (v, q) { return keep[q]; });
  }
  function poly(p) { return (p.length > 8 ? simplify(p, 0.3) : p).map(xy).join(" L"); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  // a dome: 1 on its crest (a flat top of half-width plat), falling to 0 over
  // wl on the left and wr on the right as a raised cosine, whose power (pl on
  // the left, pr on the right) broadens the crest and steepens the flank
  function dome(x, xc, wl, wr, pl, pr, plat) {
    var d = Math.abs(x - xc) - (plat || 0);
    if (d <= 0) return 1;
    var u = x < xc ? d / wl : d / wr;
    return u >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * Math.pow(u, x < xc ? pl : pr)));
  }
  // the hollows beside a salt dome, where the salt flowed away from
  function rim(x, xc, wl, wr) {
    var u = x < xc ? (xc - x) / wl : (x - xc) / wr;
    var d = (u - 1.12) / 0.3;
    return Math.exp(-d * d);
  }

  /* ── the layers, top down. "of" names the group a formation belongs to ── */
  var UNITS = [
    { id: "nordland", name: "Nordland Gp", group: true },
    { id: "hordaland", name: "Hordaland Gp", group: true },
    { id: "balder", name: "Balder Fm", of: "rogaland" },
    { id: "sele", name: "Sele Fm", of: "rogaland" },
    { id: "lista", name: "Lista Fm", of: "rogaland" },
    { id: "vale", name: "Våle Fm", of: "rogaland" },
    { id: "ekofisk", name: "Ekofisk Fm", of: "shetland" },
    { id: "tight", key: "geo.tight", name: "Tett sone", of: "shetland" },
    { id: "tor", name: "Tor Fm", of: "shetland" },
    { id: "hod", name: "Hod Fm", of: "shetland" },
    { id: "cromer", name: "Cromer Knoll Gp", group: true },
    { id: "tyne", name: "Tyne Gp", group: true },
    { id: "smith", name: "Smith Bank Fm" },
    { id: "salt", key: "geo.salt", name: "Salt", of: "zechstein" },
    { id: "zkalk", key: "geo.zkalk", name: "Kalkstein", of: "zechstein" },
    { id: "rotliegend", name: "Rotliegend Gp", group: true }
  ];
  var GROUPS = { rogaland: "Rogaland Gp", shetland: "Shetland Gp", zechstein: "Zechstein Gp" };
  var NU = UNITS.length; // tops 0 (the seabed) .. NU (the basement)
  var EK = 6, TZ = 7, TOR = 8, HOD = 9, SALT = 13;
  // how far each top is lifted at the crest of the dome (in 1/1600 of the
  // page's width), and how wide its fold is. The salt rises little more
  // than the layers on it: it pushes them up rather than through them. The
  // Hordaland Gp's top lies flat: the dome dies out inside it.
  var AMP = [0, 0, 69, 69.4, 69.8, 70.3, 72, 72.6, 73, 77, 82, 88, 96, 108, 0, 0, 0];
  var WID = [0, 1, 1.03, 1.03, 1.02, 1.02, 1, 1, 1, 0.97, 0.94, 0.91, 0.88, 0.85, 0, 0, 0];
  // a small second swell of salt far to the west, and how it fades upwards
  var SW2 = [0, 0, 0.3, 0.3, 0.4, 0.5, 0.7, 0.8, 1, 2.2, 4.5, 9, 18, 40, 0, 0, 0];
  // gentle waviness of each top (px), much the same in neighbouring tops
  var NAMP = [0.8, 2.4, 1.8, 1.8, 1.8, 1.8, 1.8, 1.8, 2, 2.2, 2.4, 2.4, 2.6, 2, 1, 1, 0];
  var NK = [0, 1, 2.6, 2.6, 2.6, 2.6, 2.6, 2.8, 3, 3.4, 4, 4.6, 5.2, 6, 7, 7.4, 0];
  // the deep units' shares of what is left between the chalk and the basement:
  // Cromer Knoll, Tyne, Smith Bank, salt, Zechstein limestone, Rotliegend
  var DEEP = [0.11, 0.17, 0.17, 0.35, 0.07, 0.13];
  // the basement: blocks of gneiss between steep faults (about 60 degrees).
  // From the west, two blocks tilted on faults that dip east (half-grabens),
  // then a graben: a block dropped down between the second of those and a
  // fault that dips west, and east of that a high block. For each fault:
  // where it meets the top of its footwall (x, a share of the width), that
  // crest's depth under the Zechstein's foot (d) and the depth of the
  // hanging wall's top against it (foot), both in 1/1600 of the width, and
  // which way it dips (1 east, -1 west). The deepest parts reach down behind
  // Ta kontakt. RIFT_L and RIFT_R are the depths at the page's edges.
  var RIFT = [{ x: 0.245, d: 3, foot: 130, dir: 1 }, { x: 0.505, d: 34, foot: 136, dir: 1 }, { x: 0.87, d: 8, foot: 136, dir: -1 }];
  var RIFT_L = 52, RIFT_R = 14, RIFT_COT = 0.55;
  // how the gneiss's banding leans in each block (degrees): tilted with the
  // half-graben blocks, nearly flat in the graben, the other way in the east
  var RIFT_TILT = [24, 24, 5, -12];

  /* ── fossils: small shaded drawings centred on 0,0, r about their radius.
       Each has a body, shaded as if lit from the upper left (b), its darker
       parts (d), its lines: ribs, sutures and growth lines (l), and a few
       pale highlights (h) ── */
  function circ(cx, cy, rr) {
    return "M" + r1(cx + rr) + "," + r1(cy) + "a" + r1(rr) + "," + r1(rr) + " 0 1 0 " + r1(-2 * rr) + ",0a" + r1(rr) + "," + r1(rr) + " 0 1 0 " + r1(2 * rr) + ",0Z";
  }
  function arcPath(rr, a0, a1) {
    var n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.3)), o = "";
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; o += (i ? "L" : "M") + r1(Math.cos(a) * rr) + "," + r1(Math.sin(a) * rr); }
    return o;
  }
  var FOSSIL = {
    ammonite: function (r) {
      // a coiled shell: the outer whorl ribbed, the inner whorls a spiral
      // round a dark navel
      var l = "", i, a, rad, turns = 2.4, n = 64;
      for (i = 0; i <= n; i++) {
        a = i / n * turns * 2 * Math.PI;
        rad = r * (0.15 + 0.5 * i / n);
        l += (i ? "L" : "M") + r1(Math.cos(a) * rad) + "," + r1(Math.sin(a) * rad);
      }
      for (i = 0; i < 18; i++) {
        a = i / 18 * 2 * Math.PI;
        var ri = r * 0.67, ro = r * 0.95, rm = (ri + ro) / 2;
        l += "M" + r1(Math.cos(a) * ri) + "," + r1(Math.sin(a) * ri) + "Q" + r1(Math.cos(a + 0.16) * rm) + "," + r1(Math.sin(a + 0.16) * rm) + " " + r1(Math.cos(a) * ro) + "," + r1(Math.sin(a) * ro);
      }
      return { b: circ(0, 0, r), d: circ(0, 0, r * 0.14), l: l, h: arcPath(r * 0.84, Math.PI * 1.02, Math.PI * 1.56) + arcPath(r * 0.47, Math.PI * 1.08, Math.PI * 1.5) };
    },
    belemnite: function (r) {
      // a bullet-shaped guard, hollow at its blunt end
      return {
        b: "M" + r1(-r) + "," + r1(-r * 0.24) + " L" + r1(r * 0.5) + "," + r1(-r * 0.2) + " Q" + r1(r * 1.18) + ",0 " + r1(r * 0.5) + "," + r1(r * 0.2) +
          " L" + r1(-r) + "," + r1(r * 0.24) + " Q" + r1(-r * 1.1) + ",0 " + r1(-r) + "," + r1(-r * 0.24) + "Z",
        d: "M" + r1(-r * 1.02) + "," + r1(-r * 0.13) + " L" + r1(-r * 0.5) + ",0 L" + r1(-r * 1.02) + "," + r1(r * 0.13) + "Z",
        l: "M" + r1(-r * 0.5) + ",0 L" + r1(r * 0.72) + ",0",
        h: "M" + r1(-r * 0.84) + "," + r1(-r * 0.13) + " L" + r1(r * 0.42) + "," + r1(-r * 0.11)
      };
    },
    bivalve: function (r) {
      // a ribbed clam, its hinge at the bottom
      var l = "";
      for (var i = -3; i <= 3; i++) l += "M0," + r1(r * 0.2) + " L" + r1(i * r * 0.3) + "," + r1(-r * 0.97 + i * i * r * 0.035);
      l += "M" + r1(-r * 0.8) + "," + r1(-r * 0.32) + " Q0," + r1(-r * 0.74) + " " + r1(r * 0.8) + "," + r1(-r * 0.32);
      return {
        b: "M" + r1(-r) + "," + r1(r * 0.12) + " Q" + r1(-r * 1.04) + "," + r1(-r * 1.08) + " 0," + r1(-r * 1.04) + " Q" + r1(r * 1.04) + "," + r1(-r * 1.08) + " " + r1(r) + "," + r1(r * 0.12) +
          " Q0," + r1(r * 0.5) + " " + r1(-r) + "," + r1(r * 0.12) + "Z",
        d: "", l: l,
        h: "M" + r1(-r * 0.84) + "," + r1(-r * 0.18) + " Q" + r1(-r * 0.8) + "," + r1(-r * 0.86) + " " + r1(-r * 0.1) + "," + r1(-r * 0.9)
      };
    },
    gastropod: function (r) {
      // a tall spiral shell, its opening at the bottom
      var l = "";
      for (var i = 1; i <= 4; i++) {
        var y = r * (1.1 - i * 0.48), w = 0.575 * (y + 1.25 * r) / 2.2;
        l += "M" + r1(-w) + "," + r1(y + w * 0.3) + " Q0," + r1(y - w * 0.25) + " " + r1(w) + "," + r1(y - w * 0.2);
      }
      return {
        b: "M" + r1(-r * 0.56) + "," + r1(r * 0.95) + " L0," + r1(-r * 1.25) + " L" + r1(r * 0.6) + "," + r1(r * 0.95) + " Q" + r1(r * 0.05) + "," + r1(r * 1.35) + " " + r1(-r * 0.56) + "," + r1(r * 0.95) + "Z",
        d: "M" + r1(r * 0.02) + "," + r1(r * 0.88) + " q" + r1(r * 0.34) + "," + r1(-r * 0.24) + " " + r1(r * 0.42) + "," + r1(r * 0.1) + " q" + r1(-r * 0.2) + "," + r1(r * 0.2) + " " + r1(-r * 0.42) + "," + r1(-r * 0.1) + "Z",
        l: l,
        h: "M" + r1(-r * 0.38) + "," + r1(r * 0.66) + " L" + r1(-r * 0.07) + "," + r1(-r * 0.86)
      };
    },
    echinoid: function (r) {
      // a sea urchin's test seen from above: five petals round its top
      var l = "";
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / 5, c = Math.cos(a), sn = Math.sin(a), L = r * 0.66, wd = r * 0.14;
        l += "M0,0 Q" + r1(c * L * 0.5 - sn * wd) + "," + r1(sn * L * 0.5 + c * wd) + " " + r1(c * L) + "," + r1(sn * L) + " Q" + r1(c * L * 0.5 + sn * wd) + "," + r1(sn * L * 0.5 - c * wd) + " 0,0";
      }
      return {
        b: "M" + r1(r) + ",0a" + r1(r) + "," + r1(r * 0.9) + " 0 1 0 " + r1(-2 * r) + ",0a" + r1(r) + "," + r1(r * 0.9) + " 0 1 0 " + r1(2 * r) + ",0Z",
        d: circ(0, 0, r * 0.11), l: l, h: arcPath(r * 0.8, Math.PI * 1.06, Math.PI * 1.52)
      };
    },
    inoceramus: function (r) {
      // a big, flat clam with coarse ridges round it
      var l = "", h = "";
      for (var i = 1; i <= 4; i++) {
        var q = i / 4.6;
        l += "M" + r1(-r * q) + "," + r1(r * 0.3) + " Q" + r1(-r * q * 0.92) + "," + r1(-r * q * 0.92) + " " + r1(r * q * 0.25) + "," + r1(-r * q * 0.76) +
          " Q" + r1(r * q) + "," + r1(-r * q * 0.4) + " " + r1(r * q * 0.82) + "," + r1(r * 0.3);
        h += "M" + r1(-r * q - 0.5) + "," + r1(r * 0.05) + " Q" + r1(-r * q * 0.92 - 0.45) + "," + r1(-r * q * 0.92 - 0.45) + " " + r1(r * q * 0.2) + "," + r1(-r * q * 0.8 - 0.5);
      }
      return {
        b: "M" + r1(-r) + "," + r1(r * 0.3) + " Q" + r1(-r * 0.96) + "," + r1(-r) + " " + r1(r * 0.25) + "," + r1(-r * 0.84) + " Q" + r1(r * 1.06) + "," + r1(-r * 0.46) + " " + r1(r * 0.86) + "," + r1(r * 0.3) +
          " Q0," + r1(r * 0.6) + " " + r1(-r) + "," + r1(r * 0.3) + "Z",
        d: "", l: l, h: h
      };
    },
    foram: function (r) {
      // a coil of growing chambers
      var b = "", a = 0, rad = 0.5;
      for (var i = 0; i < 6; i++) {
        var cr = (0.45 + i * 0.16) * r * 0.5;
        b += circ(Math.cos(a) * rad * r * 0.5, Math.sin(a) * rad * r * 0.5, cr);
        a += 1.15; rad += 0.32;
      }
      return { b: b, d: "", l: b, h: "" };
    },
    tooth: function (r) {
      // a shark's tooth: its enamel crown on a darker root
      return {
        b: "M" + r1(-r * 0.58) + "," + r1(r * 0.5) + " L" + r1(-r * 0.05) + "," + r1(-r) + " L" + r1(r * 0.58) + "," + r1(r * 0.5) + "Z",
        d: "M" + r1(-r * 0.74) + "," + r1(r * 0.48) + " Q0," + r1(r * 0.3) + " " + r1(r * 0.74) + "," + r1(r * 0.48) + " L" + r1(r * 0.6) + "," + r1(r * 0.82) + " Q0," + r1(r * 0.62) + " " + r1(-r * 0.6) + "," + r1(r * 0.82) + "Z",
        l: "", h: "M" + r1(-r * 0.4) + "," + r1(r * 0.3) + " L" + r1(-r * 0.08) + "," + r1(-r * 0.68)
      };
    }
  };
  /* ── the mosasaur, as a fossil skeleton. It returns { bone (filled), line
       (stroked), soft (the faint outline of a fin) }, head to the right,
       centred on 0,0 ── */
  function spineAlong(pts, n) {
    // n points spaced evenly along a polyline, each with its direction
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var total = cum[cum.length - 1], out = [], j = 1;
    for (i = 0; i < n; i++) {
      var L = total * i / (n - 1);
      while (j < cum.length - 1 && cum[j] < L) j++;
      var f = (L - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
      var a = pts[j - 1], b = pts[j];
      out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, a: Math.atan2(b[1] - a[1], b[0] - a[0]) });
    }
    return out;
  }
  function bead(v, len, h) {
    // a vertebra: a small rounded block along the backbone
    var c = Math.cos(v.a), s = Math.sin(v.a), hl = len / 2, hh = h / 2;
    function P(u, w) { return r1(v.x + u * c - w * s) + "," + r1(v.y + u * s + w * c); }
    return "M" + P(-hl, -hh * 0.7) + " Q" + P(-hl, -hh) + " " + P(-hl * 0.6, -hh) + " L" + P(hl * 0.6, -hh) + " Q" + P(hl, -hh) + " " + P(hl, -hh * 0.7) +
      " L" + P(hl, hh * 0.7) + " Q" + P(hl, hh) + " " + P(hl * 0.6, hh) + " L" + P(-hl * 0.6, hh) + " Q" + P(-hl, hh) + " " + P(-hl, hh * 0.7) + "Z";
  }
  function fan(x, y, a0, a1, n, len, taper) {
    // the finger bones of a paddle: a fan of tapering lines with joints
    var s = "";
    for (var i = 0; i < n; i++) {
      var a = a0 + (a1 - a0) * i / (n - 1), L = len * (1 - taper * Math.abs(i - (n - 1) * 0.35) / n);
      var ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
      s += "M" + r1(x) + "," + r1(y) + " L" + r1(ex) + "," + r1(ey);
      for (var k = 1; k <= 3; k++) {
        var q = k / 4, jx = x + Math.cos(a) * L * q, jy = y + Math.sin(a) * L * q;
        s += "M" + r1(jx - Math.sin(a) * 0.7) + "," + r1(jy + Math.cos(a) * 0.7) + " L" + r1(jx + Math.sin(a) * 0.7) + "," + r1(jy - Math.cos(a) * 0.7);
      }
    }
    return s;
  }

  // Mosasaur (Late Cretaceous): a long skull with an eye socket and teeth,
  // a short neck, ribs, two pairs of paddles and a long tail that bends down
  // into its fin. About 170 x 36 units.
  function mosasaur() {
    var bone = "", line = "", soft = "", i;
    // skull and lower jaw, the eye socket and nostril left open
    bone += "M40,-4.2 C46,-8.4 60,-8 76,-1.6 L76.4,-0.6 C66,-1.2 56,-0.6 47,0.6 C44,0.8 41,0.2 40,-1 Z";
    bone += "M44.6,-3.4 a2.6,2.2 0 1 0 5.2,0 a2.6,2.2 0 1 0 -5.2,0 Z M60,-4.8 l6,1.6 l-6.4,-0.4 Z";
    bone += "M41.4,1.8 C50,1.8 62,1.6 75,0.6 L74.6,1.6 C64,3.4 52,5.4 43.4,5 C41.8,4.8 41,3.6 41.4,1.8 Z";
    for (i = 0; i < 8; i++) {
      var tx = 50 + i * 3.1;
      line += "M" + r1(tx) + "," + r1(-0.3 - i * 0.06) + " l0.5,1.3 M" + r1(tx + 1.4) + "," + r1(1.5 - i * 0.02) + " l0.4,-1.3";
    }
    // backbone: neck and trunk, then the tail bending down at its end
    var sp = [];
    for (i = 0; i <= 40; i++) {
      var t = i / 40;
      sp.push([39 - 132 * t, 0.4 + 1.6 * Math.sin(2.3 * Math.PI * t) * (1 - t) + (t > 0.74 ? 13 * Math.pow((t - 0.74) / 0.26, 1.7) : 0)]);
    }
    var vs = spineAlong(sp, 46);
    for (i = 0; i < vs.length; i++) {
      var q = i / (vs.length - 1);
      bone += bead(vs[i], 2.3 * (1 - 0.35 * q), (i < 30 ? 3.3 : 3.3 - (i - 30) * 0.12) * (1 - 0.2 * q));
      // short spines above the back, and below the tail
      if (i > 2 && i < 40) line += "M" + r1(vs[i].x) + "," + r1(vs[i].y - 1.7) + " l" + r1(-0.9 + Math.sin(vs[i].a) * 0) + "," + r1(-(2.2 - q * 1.2));
      if (i > 20 && i < 42) line += "M" + r1(vs[i].x) + "," + r1(vs[i].y + 1.6) + " l-0.8," + r1(1.8 - q);
    }
    // ribs: longest at mid-trunk
    for (i = 4; i < 17; i++) {
      var v = vs[i], L = 4 + 8.5 * Math.pow(Math.sin(Math.PI * (i - 3) / 14), 0.7);
      line += "M" + r1(v.x) + "," + r1(v.y + 1.4) + " q-1.4," + r1(L * 0.55) + " -3.8," + r1(L);
    }
    // paddles: an arm bone and a fan of finger bones, inside a faint fin
    line += "M31,2.4 L27,7.4 M29.6,2.6 L25.4,7" + fan(26, 7.4, 1.75, 2.45, 4, 10, 0.5);
    soft += "M30.4,2.2 C34,10 26,19 16,19.6 C20,14 22,9 26.4,5.6 Z";
    line += "M-12,2.6 L-15.4,6.6 M-13.2,2.8 L-16.8,6.2" + fan(-15.8, 6.6, 1.85, 2.5, 4, 7.4, 0.5);
    soft += "M-12.6,2.4 C-10.6,8 -16,14 -23.4,14.4 C-20,10 -19,7.4 -15.6,5 Z";
    // the tail fin: an upper lobe over the bent end of the tail
    soft += "M-58,4.6 C-66,1 -80,-8 -92,-7.2 C-88,-1 -86,6 -93.4,13.6 C-84,11 -72,9 -60,7.6 Z";
    return { bone: bone, line: line, soft: soft, len: 172, h: 34, cx: -8 };
  }

  /* ── the drill bit: a tricone bit, its tip at 0,0 and its pin (the thread
       that screws it to the drill string) up, about 26 units tall. Its three
       cones are drawn as toothed wheels, and each turns on its own as the bit
       cuts ── */
  var BIT_W = 18.3;   // its width across the cones' teeth
  var CONES = [
    { x: -4.4, y: -5.9, r: 3.5, n: 9, dir: 1 },    // left
    { x: 4.4, y: -5.9, r: 3.5, n: 9, dir: -1 },    // right
    { x: 0, y: -4.4, r: 3.9, n: 10, dir: 1 }       // the one facing us
  ];
  function coneWheel(c) {
    // the wheel round its own middle (0,0): a ring of carbide teeth, the
    // cone, and the hub of its axle
    var teeth = "", i, n = c.n, ro = c.r + 1.25, ri = c.r - 0.2;
    for (i = 0; i < n; i++) {
      var a = i / n * 2 * Math.PI, h = Math.PI / n * 0.42;
      teeth += "M" + r1(Math.cos(a - h) * ri) + "," + r1(Math.sin(a - h) * ri) +
        "L" + r1(Math.cos(a - h * 0.45) * ro) + "," + r1(Math.sin(a - h * 0.45) * ro) +
        "L" + r1(Math.cos(a + h * 0.45) * ro) + "," + r1(Math.sin(a + h * 0.45) * ro) +
        "L" + r1(Math.cos(a + h) * ri) + "," + r1(Math.sin(a + h) * ri) + "Z";
    }
    var row = "";
    for (i = 0; i < n; i++) {
      var a2 = (i + 0.5) / n * 2 * Math.PI, rr = c.r * 0.62;
      row += "M" + r1(Math.cos(a2) * rr - 0.35) + "," + r1(Math.sin(a2) * rr) + "a0.35,0.35 0 1 0 0.7,0a0.35,0.35 0 1 0 -0.7,0";
    }
    return tag("path", { class: "geo-bit-teeth", d: teeth }) +
      tag("circle", { class: "geo-bit-cone", cx: 0, cy: 0, r: r1(c.r) }) +
      tag("path", { class: "geo-bit-row", d: row }) +
      tag("circle", { class: "geo-bit-hub", cx: 0, cy: 0, r: r1(c.r * 0.3) });
  }
  function bitSvg() {
    var cones = CONES.map(function (c, k) {
      return tag("g", { transform: "translate(" + c.x + " " + c.y + ")" }, tag("g", { class: "geo-bit-wheel w" + k }, coneWheel(c)));
    });
    return tag("g", { class: "geo-bit-shake" },
      // the two side cones, partly behind the legs that hold them; then the
      // pin with its thread, the shank, the body, and the cone in front
      cones[0] + cones[1] +
      tag("path", { class: "geo-bit-steel", d: "M-2.1,-26 h4.2 l0.5,4.4 h-5.2 Z" }) +
      tag("path", { class: "geo-bit-thread", d: "M-2.2,-24.9 h4.4 M-2.35,-23.8 h4.7 M-2.5,-22.7 h5" }) +
      tag("path", { class: "geo-bit-steel", d: "M-3.6,-21.6 h7.2 v2.2 h-7.2 Z" }) +
      tag("path", { class: "geo-bit-steel", d: "M-3.6,-19.4 h7.2 l3.6,4.6 l0.4,4.6 l-2.4,2.2 h-10.4 l-2.4,-2.2 l0.4,-4.6 Z" }) +
      tag("path", { class: "geo-bit-shade", d: "M1.2,-19.4 h2.4 l3.6,4.6 l0.4,4.6 l-2.4,2.2 h-2.6 Z" }) +
      tag("path", { class: "geo-bit-nozzle", d: "M-1.7,-11.2 a0.75,0.75 0 1 0 1.5,0 a0.75,0.75 0 1 0 -1.5,0 M0.9,-11.2 a0.75,0.75 0 1 0 1.5,0 a0.75,0.75 0 1 0 -1.5,0" }) +
      cones[2]);
  }

  /* ── state ── */
  var built = null;        // the last drawing: geometry and animated parts
  var drillState = 0;      // 0 waiting, 1 drilling, 2 done
  var life = null;         // fish and crabs
  var running = false;
  var visible = false;
  var lastT = 0;
  var sceneIO = null;

  function offsetIn(node, anc) {
    var x = 0, y = 0;
    while (node && node !== anc) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
    return node === anc ? { x: x, y: y } : null;
  }
  function docOffset(node) {
    var x = 0, y = 0;
    while (node) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
    return { x: x, y: y };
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
    // Ta kontakt: its top edge (the basement), its height, and where its
    // words are (the basement is muted behind them)
    var kTop = bakgrunn.offsetHeight - o.y, kH = 0, kText = null;
    if (kontakt && kSvg) {
      kH = kontakt.offsetHeight;
      var inner = kontakt.querySelector(".section-inner");
      if (inner) {
        var io = docOffset(inner), ko = docOffset(kontakt), ir = inner.getBoundingClientRect();
        var l = Infinity, r = -Infinity, tt = Infinity, bb = -Infinity;
        Array.prototype.forEach.call(inner.querySelectorAll("h2, p, .contact-link-btn"), function (el) {
          var rr;
          if (el.tagName === "H2" || el.tagName === "P") {
            var rg = document.createRange();
            rg.selectNodeContents(el);
            rr = rg.getBoundingClientRect();
          } else rr = el.getBoundingClientRect();
          if (rr.width < 1) return;
          l = Math.min(l, rr.left - ir.left); r = Math.max(r, rr.right - ir.left);
          tt = Math.min(tt, rr.top - ir.top); bb = Math.max(bb, rr.bottom - ir.top);
        });
        if (r > l) kText = { l: io.x - ko.x + l, r: io.x - ko.x + r, t: io.y - ko.y + tt, b: io.y - ko.y + bb };
      }
    }
    return {
      W: bakgrunn.clientWidth,
      ox: o.x,
      surface: oc.t + SURF,
      oceanL: oc.l, oceanEl: ocean, oceanR: box(ocean.parentElement).r,
      oceanGap: parseFloat(getComputedStyle(ocean).getPropertyValue("--ocean-gap")) || 14,
      oceanFade: parseFloat(getComputedStyle(ocean).getPropertyValue("--ocean-fade")) || 20,
      glints: (function () { var gl = ocean.querySelector(".ocean-glints"); return gl ? gl.getAttribute("d") : ""; })(),
      seabed: (t.t + t.b) / 2,
      res: (lastText.t + lastText.b) / 2,
      textTop: box(entries[0]).t,
      textBottom: lastText.b,
      cl: cl, cr: cr, dl: dl,
      kTop: kTop, kH: kH, kText: kText
    };
  }

  /* ── drawing ── */
  var lastSig = "";
  function build() {
    if (phone.matches || !clipOK) { clear(); return; }
    var m = measure();
    if (!m) { clear(); return; }
    // nothing to do if the page looks just as it did
    var kt = m.kText || { l: 0, r: 0, t: 0, b: 0 };
    var sig = [m.W, m.ox, m.surface, m.seabed, m.res, m.textTop, m.textBottom, m.cl, m.cr, m.dl, m.kTop, m.kH, kt.l, kt.r, kt.t, kt.b].map(Math.round).join(",") + root.lang + calm.matches;
    if (sig === lastSig && built) return;
    lastSig = sig;
    scene.hidden = false;
    stopLife();
    // a redrawn well stays drilled as far as it was (as a share of its length)
    var drillShare = built && built.total ? clamp(drillLen / built.total, 0, 1) : 0;

    var W = m.W;
    var u = W / 1600;                                   // the drawing's unit: it grows with the page
    var s = clamp(0.58 * u, 0.42, 0.82);                // the platform's scale
    var top = Math.floor(m.surface - 124 * s - 14);     // room above the sea for the derrick
    var B = m.kTop - top;                               // Ta kontakt's top edge
    var H = Math.ceil(B) + 3;                           // (Ta kontakt covers the last pixels)
    var S = m.seabed - top, R = m.res - top, SURFY = m.surface - top;
    var O = R - S, D = B - R;
    if (O < 120 || D < 220) { clear(); return; }
    var i, j, k, x, y;

    // the text and its dates: no rock is drawn behind them; the rocks stop
    // here with a short fade, as the sea surface does
    var Q = { l: m.dl - 14, r: m.cr + 14, t: m.textTop - top - 10, b: m.textBottom - top + 14 };
    var leftRoom = Q.l;
    // across the page, everything is a share of its width
    var xc = 0.73 * W;                                  // the crest of the dome
    var wl = 0.2235 * W, wr = 0.14 * W;                 // its half-widths: its long side is the west
    // the platform, and its drilling slot: a little east of the crest, so
    // that the well bends gently over to it
    var xp = xc + 0.05 * W, xw = xp + 4 * s;
    var x2 = 0.17 * W;                                  // the small second swell of salt

    /* the tops' levels away from the dome */
    var reg = new Array(NU + 1);
    reg[0] = S; reg[EK] = R;
    var rog = [Math.max(14, 12.5 * u), Math.max(13, 11 * u), Math.max(15, 15.5 * u), Math.max(13, 11 * u)];
    reg[5] = R - rog[3]; reg[4] = reg[5] - rog[2]; reg[3] = reg[4] - rog[1]; reg[2] = reg[3] - rog[0];
    reg[1] = S + 0.56 * (reg[2] - S);
    // the chalk, like the dome, is drawn the same size at every width
    var chalk = [Math.max(24, 28 * u), Math.max(6, 6 * u), Math.max(28, 44 * u), Math.max(40, 72 * u)];
    for (i = 0; i < 4; i++) reg[EK + 1 + i] = reg[EK + i] + chalk[i];
    var restD = B - reg[10];
    for (i = 0; i < DEEP.length; i++) reg[11 + i] = reg[10 + i] + DEEP[i] * restD;
    reg[NU] = B;

    /* the tops, sampled every STEP px */
    var STEP = 4, X0 = -12;
    var N = Math.ceil((W + 24) / STEP) + 1;
    var xs = new Float64Array(N);
    for (i = 0; i < N; i++) xs[i] = X0 + i * STEP;

    var pr = rng(20251203);
    var ph = [pr() * 6.283, pr() * 6.283, pr() * 6.283, pr() * 6.283];
    function wav(xx, kk) {
      var q = NK[kk], xu = xx / u;
      return NAMP[kk] * (0.62 * Math.sin(xu / 69 + ph[0] + q * 0.45) + 0.28 * Math.sin(xu / 31 + ph[1] + q * 0.7) + 0.1 * Math.sin(xu / 14 + ph[2] + q * 1.1));
    }

    /* the basement: blocks and the faults between them (see RIFT), under
       the Zechstein's foot ZB. Each fault is a straight plane down from the
       crest of its footwall; each block's top runs straight between its two
       faults (from a fault's foot where the block is its hanging wall, from
       its crest where the block is its footwall), a little rounded and
       rough. */
    var ZB = reg[15];
    var rf = RIFT.map(function (f) {
      var cy = ZB + f.d * u, fy = ZB + f.foot * u;
      return { cx: f.x * W, cy: cy, fy: fy, fx: f.x * W + f.dir * (fy - cy) * RIFT_COT, dir: f.dir };
    });
    function faultX(q, yy) { return rf[q].cx + rf[q].dir * (yy - rf[q].cy) * RIFT_COT; }
    // the blocks' tops as straight lines from (x0, y0) to (x1, y1)
    var blocks = [];
    for (i = 0; i <= rf.length; i++) {
      var fl = i ? rf[i - 1] : null, fr = i < rf.length ? rf[i] : null;
      blocks.push({
        x0: !fl ? -0.03 * W : fl.dir > 0 ? fl.fx : fl.cx, y0: !fl ? ZB + RIFT_L * u : fl.dir > 0 ? fl.fy : fl.cy,
        x1: !fr ? 1.03 * W : fr.dir > 0 ? fr.cx : fr.fx, y1: !fr ? ZB + RIFT_R * u : fr.dir > 0 ? fr.cy : fr.fy
      });
    }
    function blockLine(bk, xx) { return bk.y0 + (bk.y1 - bk.y0) * (xx - bk.x0) / (bk.x1 - bk.x0); }
    var RR = rng(4747), rough = [RR() * 6.283, RR() * 6.283];
    function riftAt(xx) {
      for (var q = 0; q <= rf.length; q++) {
        var bk = blocks[q];
        if (xx <= bk.x1 || q === rf.length) {
          if (xx < bk.x0 && q > 0) {
            // on the scarp of the fault before it: down its plane
            var f = rf[q - 1];
            return f.cy + Math.abs(xx - f.cx) / RIFT_COT;
          }
          var t = clamp((xx - bk.x0) / (bk.x1 - bk.x0), 0, 1);
          // a block's top bulges a little, and its surface is worn and uneven
          return blockLine(bk, xx) - u * (6 * Math.sin(Math.PI * t) + 1.3 * Math.sin(xx / u / 11 + rough[0]) * Math.sin(xx / u / 37 + rough[1]));
        }
      }
      return ZB;
    }
    // the hanging wall's top carried on under the footwall, which the
    // Rotliegend's layers lean against
    function hangTop(xx) {
      for (var q = 0; q < rf.length; q++) {
        if (xx <= blocks[q].x1) break;
        if (xx < blocks[q + 1].x0) return blockLine(rf[q].dir > 0 ? blocks[q + 1] : blocks[q], xx);
      }
      return blockLine(blocks[q], xx);
    }
    var bsm = new Float64Array(N);
    for (i = 0; i < N; i++) bsm[i] = riftAt(xs[i]);
    // worn edges: the crests rounded off a little
    var bsm2 = new Float64Array(N);
    for (i = 0; i < N; i++) bsm2[i] = (bsm[Math.max(0, i - 1)] + 2 * bsm[i] + bsm[Math.min(N - 1, i + 1)]) / 4;

    var mound = new Float64Array(N);
    for (i = 0; i < N; i++) { var md = (xs[i] - xp) / (0.085 * W); mound[i] = 0.17 * (S - SURFY) * Math.exp(-md * md); }
    var tops0 = [];
    for (k = 0; k <= NU; k++) {
      var arr = new Float64Array(N);
      for (i = 0; i < N; i++) {
        x = xs[i]; y = reg[k];
        if (k === 0) {
          // roughly straight, with patches of small sand ripples; raised in
          // a broad, low mound under the platform
          var patch = Math.max(0, Math.sin(x / u / 58 + ph[3]));
          y += wav(x, 0) + 0.55 * Math.sin(x / u * 0.62) * patch * patch - mound[i];
        } else if (k === NU) {
          y = bsm2[i];
        } else {
          y += wav(x, k);
          // the dome: a broad, rounded crest, its long, gentle flank to the west
          if (AMP[k]) y -= AMP[k] * u * dome(x, xc, wl * WID[k], wr * WID[k], 1.02, k === SALT ? 1.45 : 1.2, (k === SALT ? 0.02 : 0.014) * W);
          // and the small swell far to the west, steep-sided and flat-topped
          if (SW2[k]) { var w2 = 1 + 0.16 * (SALT - k); y -= SW2[k] * u * dome(x, x2, 0.036 * W * w2, 0.03 * W * w2, 1.3, 1.3, 0.04 * W); }
          if (k === SALT) y += 7 * u * rim(x, xc, wl * WID[k], wr * WID[k]);
        }
        arr[i] = y;
      }
      tops0.push(arr);
    }
    // the salt lifts the layers above it, and nothing gets thinner than its
    // minimum; the Rotliegend fills the half-grabens and thins out to
    // nothing over the highest crests
    var minT = [40, 40, 10, 9, 11, 9, chalk[0] * 0.8, chalk[1] * 0.8, chalk[2] * 0.8, chalk[3] * 0.8,
      0.5 * DEEP[0] * restD, 0.5 * DEEP[1] * restD, 14, 30, 0.6 * DEEP[4] * restD, 0];
    for (k = SALT - 1; k >= 1; k--) for (i = 0; i < N; i++) tops0[k][i] = Math.min(tops0[k][i], tops0[k + 1][i] - minT[k]);
    for (k = 1; k <= NU - 2; k++) for (i = 0; i < N; i++) tops0[k][i] = Math.max(tops0[k][i], tops0[k - 1][i] + minT[k - 1]);
    for (i = 0; i < N; i++) {
      tops0[15][i] = Math.min(tops0[15][i], tops0[NU][i]);
      tops0[14][i] = Math.min(tops0[14][i], tops0[15][i] - minT[14]);
    }
    function at0(arr2, xx) {
      var f = (xx - X0) / STEP, q = Math.floor(f);
      if (q < 0) return arr2[0];
      if (q >= N - 1) return arr2[N - 1];
      return arr2[q] + (arr2[q + 1] - arr2[q]) * (f - q);
    }

    /* the faults: steep, a little flatter with depth, dying out at both ends.
       Two form a small graben on the west side of the crest, a third cuts
       the east flank. Only the rock moves; no arrows. */
    var C0 = 0.3, C1 = 0.0005, LF = 0.05 * W;
    var FAULTS = [
      { xR: xc - 0.1 * W, dir: 1, yT: reg[1] + 0.62 * (reg[2] - reg[1]), T: 10 * u },
      { xR: xc - 0.055 * W, dir: -1, yT: reg[2] - 20, T: 8 * u },
      { xR: xc + 0.095 * W, dir: 1, yT: reg[1] + 0.74 * (reg[2] - reg[1]), T: 10 * u }
    ];
    FAULTS.forEach(function (f) { var d = R - f.yT; f.xT = f.xR - f.dir * (C0 * d + C1 * d * d); });
    function fx(f, yy) { var d = yy - f.yT; return f.xT + f.dir * (C0 * d + C1 * d * d); }
    function fdx(f, yy) { return f.dir * (C0 + 2 * C1 * (yy - f.yT)); }
    // where each ends below: the first just above the salt, the second where
    // it meets the first, the third in the Smith Bank Fm
    (function () {
      var f = FAULTS[0], yy = R;
      while (yy < B && yy < at0(tops0[SALT], fx(f, yy)) - 16) yy += 2;
      f.yB = yy;
      f = FAULTS[1]; yy = R;
      while (yy < FAULTS[0].yB && fx(f, yy) > fx(FAULTS[0], yy) + 3) yy += 2;
      f.yB = yy;
      f = FAULTS[2]; yy = R;
      while (yy < B && yy < at0(tops0[12], fx(f, yy)) + 0.45 * (at0(tops0[SALT], fx(f, yy)) - at0(tops0[12], fx(f, yy)))) yy += 2;
      f.yB = yy;
    })();
    function slip(f, yy) {
      var t = (yy - f.yT) / (f.yB - f.yT);
      return t <= 0 || t >= 1 ? 0 : f.T * Math.pow(Math.sin(Math.PI * t), 0.8);
    }
    function side(f, xx, yy) { return f.dir * (xx - fx(f, yy)); } // > 0 in the hanging wall
    // how far a point moves: down (and along the fault) in each hanging wall,
    // less so further from the fault
    function move(xx, yy, skip) {
      var dx = 0, dy = 0;
      for (var q = 0; q < FAULTS.length; q++) {
        if (q === skip) continue;
        var f = FAULTS[q], d = side(f, xx, yy);
        if (d <= 0 || d >= LF) continue;
        var sl = slip(f, yy);
        if (!sl) continue;
        var v = sl * 0.5 * (1 + Math.cos(Math.PI * d / LF));
        dy += v; dx += v * fdx(f, yy);
      }
      return [dx, dy];
    }
    function nearFault(xx, yy, pad) {
      for (var q = 0; q < FAULTS.length; q++) {
        var f = FAULTS[q];
        if (yy > f.yT - pad && yy < f.yB + pad && Math.abs(xx - fx(f, yy)) < pad) return true;
      }
      return false;
    }
    function shift(p) { var mv = move(p[0], p[1], -1); return [p[0] + mv[0], p[1] + mv[1]]; }
    // a line through the rock, broken where it crosses a fault: the two ends
    // meet the fault, one a little lower than the other
    function cut(p) {
      var out = [];
      for (var q = 0; q < p.length; q++) {
        if (q) {
          var a = p[q - 1], b = p[q], cuts = [];
          for (var g = 0; g < FAULTS.length; g++) {
            var f = FAULTS[g], ga = side(f, a[0], a[1]), gb = side(f, b[0], b[1]);
            if ((ga > 0) !== (gb > 0)) {
              var t = ga / (ga - gb), cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t;
              if (cy > f.yT && cy < f.yB) cuts.push([t, g, cx, cy, ga > 0]);
            }
          }
          cuts.sort(function (c1, c2) { return c1[0] - c2[0]; });
          for (var c = 0; c < cuts.length; c++) {
            var cu = cuts[c], f2 = FAULTS[cu[1]], other = move(cu[2], cu[3], cu[1]), sl = slip(f2, cu[3]);
            var foot = [cu[2] + other[0], cu[3] + other[1]], hang = [foot[0] + sl * fdx(f2, cu[3]), foot[1] + sl];
            if (cu[4]) { out.push(hang); out.push(foot); } else { out.push(foot); out.push(hang); }
          }
        }
        out.push(shift(p[q]));
      }
      return out;
    }

    // the tops as the faults left them: sampled (for placing things) ...
    var tops = [];
    for (k = 0; k <= NU; k++) {
      var arr3 = new Float64Array(N);
      for (i = 0; i < N; i++) arr3[i] = tops0[k][i] + move(xs[i], tops0[k][i], -1)[1];
      tops.push(arr3);
    }
    // ... and as lines, cut at the faults (for drawing).
    // A level at share f of unit kk, between its top t0 and its foot t1. In
    // the Hordaland Gp the dome dies out upwards: its upper half lies level,
    // like its flat top, and only its lower half bends over the dome.
    var Treg = reg[2] - reg[1];
    function lvl(kk, t0, t1, f) {
      if (kk !== 1) return t0 + f * (t1 - t0);
      return clamp(t0 + f * Treg + smooth((f - 0.4) / 0.6) * (t1 - t0 - Treg), t0, t1);
    }
    function frac0(kk, f) { // a line at a share of unit kk, before the faults moved it
      // (the beds of the Nordland Gp run on level under the mound)
      var p = [];
      for (var q = 0; q < N; q++) p.push([xs[q], lvl(kk, tops0[kk][q] + (kk === 0 && f > 0 ? mound[q] : 0), tops0[kk + 1][q], f)]);
      return p;
    }
    var tl = [];
    for (k = 0; k <= NU; k++) tl.push(cut(frac0(Math.min(k, NU - 1), k === NU ? 1 : 0)));

    function at(arr2, xx) { return at0(arr2, xx); }
    function mid(ui, xx, f) { return lvl(ui, at(tops[ui], xx), at(tops[ui + 1], xx), f == null ? 0.5 : f); }
    function inQuiet(xx, yy, pad) { pad = pad || 0; return xx > Q.l - pad && xx < Q.r + pad && yy > Q.t - pad && yy < Q.b + pad; }
    var seabedAt = function (xx) { return at(tops[0], xx); };
    function bandPath(a, b) { return "M" + poly(a) + " L" + poly(b.slice().reverse()) + "Z"; }
    function fracBand(kk, fa, fb) { return bandPath(cut(frac0(kk, fa)), cut(frac0(kk, fb))); }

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

    var RX = W - 18;
    var labels = [];   // {x, y, angle, anchor, cls, text}
    var holes = [];    // polygons kept clear of lines and patterns
    var keepOut = [];  // boxes fossils and marks stay out of

    function unitName(un) { return un.key ? tr(un.key, un.name) : un.name; }
    function upper(t) { return t.toLocaleUpperCase(root.lang === "en" ? "en" : "nb"); }
    function labelText(ui) { var un = UNITS[ui]; return un.group ? upper(unitName(un)) : unitName(un); }
    function labelCls(ui) { var un = UNITS[ui]; return "geo-label" + (un.group ? " is-group" : "") + " is-" + un.id; }

    // the names stand at the right-hand edge, where the layers lie level
    // beyond the dome. A group's formations stand left of its bracket; where
    // that is too wide for the level ground, formations are named alone.
    var legendW = 0;
    (function () {
      var g, first = -1;
      for (var q = 0; q < NU; q++) {
        var un = UNITS[q];
        if (un.of) {
          if (g !== un.of) { g = un.of; first = q; }
          var gw = textWidth(upper(GROUPS[un.of]), "geo-label is-group") + 15 + textWidth(labelText(q), labelCls(q));
          legendW = Math.max(legendW, gw);
        } else { g = null; legendW = Math.max(legendW, textWidth(labelText(q), labelCls(q))); }
      }
    })();
    var level = xc + 0.93 * wr;
    var compact = RX - legendW < level;

    // a label along a unit's middle line, ending at x
    function placeUnitLabel(ui, xEnd) {
      var txt = labelText(ui), c = labelCls(ui);
      var w = textWidth(txt, c);
      var x0 = xEnd - w, x1 = xEnd;
      var ya = mid(ui, x0), yb = mid(ui, x1);
      var ang = Math.atan2(yb - ya, w) * 180 / Math.PI;
      labels.push({ ax: x1, ay: yb, angle: ang, anchor: "end", cls: c, text: txt });
      var h = UNITS[ui].group ? 6.5 : 7.5;
      var pl = [];
      for (var q = 0; q <= 6; q++) { var xx = x0 - 4 + (w + 8) * q / 6; pl.push([xx, mid(ui, clamp(xx, x0, x1)) - h]); }
      for (q = 6; q >= 0; q--) { xx = x0 - 4 + (w + 8) * q / 6; pl.push([xx, mid(ui, clamp(xx, x0, x1)) + h]); }
      holes.push(pl);
      keepOut.push({ l: x0 - 8, r: x1 + 8, t: Math.min(ya, yb) - h - 6, b: Math.max(ya, yb) + h + 6 });
      return x0;
    }
    function placeGroup(name, first, lastU) {
      if (compact) {
        for (var cu = first; cu <= lastU; cu++) placeUnitLabel(cu, RX);
        return;
      }
      var txt = upper(name), c = "geo-label is-group";
      var gw = textWidth(txt, c);
      var gx0 = RX - gw, cx = RX - gw / 2;
      var gy = (at(tops[first], cx) + at(tops[lastU + 1], cx)) / 2;
      labels.push({ ax: RX, ay: gy, angle: 0, anchor: "end", cls: c, text: txt });
      // the bracket, and a clear field from it to the page's edge
      var xb = gx0 - 8;
      var yt = at(tops[first], xb) + 3, ybt = at(tops[lastU + 1], xb) - 3;
      labels.push({ bracket: "M" + r1(xb - 3) + "," + r1(yt) + " L" + r1(xb) + "," + r1(yt) + " L" + r1(xb) + "," + r1(ybt) + " L" + r1(xb - 3) + "," + r1(ybt) });
      var pl = [], q, xx, ea = xb - 1, eb = W + 12;
      for (q = 0; q <= 8; q++) { xx = ea + (eb - ea) * q / 8; pl.push([xx, at(tops[first], xx) + 1.6]); }
      for (q = 8; q >= 0; q--) { xx = ea + (eb - ea) * q / 8; pl.push([xx, at(tops[lastU + 1], xx) - 1.6]); }
      holes.push(pl);
      keepOut.push({ l: ea - 6, r: eb + 6, t: Math.min(at(tops[first], ea), at(tops[first], eb)) - 4, b: Math.max(at(tops[lastU + 1], ea), at(tops[lastU + 1], eb)) + 4 });
      for (var un2 = first; un2 <= lastU; un2++) placeUnitLabel(un2, xb - 7);
    }
    placeUnitLabel(0, RX);
    placeUnitLabel(1, RX);
    placeGroup(GROUPS.rogaland, 2, 5);
    placeGroup(GROUPS.shetland, EK, HOD);
    placeUnitLabel(10, RX);
    placeUnitLabel(11, RX);
    placeUnitLabel(12, RX);
    placeGroup(GROUPS.zechstein, SALT, 14);
    placeUnitLabel(15, RX);

    // "Havbunn" sits in the water just over the seabed
    var sbTxt = tr("geo.seabed", "Havbunn");
    var sbW = textWidth(sbTxt, "geo-label is-seabed");
    var sbX0 = RX - sbW;
    var sbY = Math.min(seabedAt(sbX0), seabedAt(RX)) - 7;
    labels.push({ ax: RX, ay: sbY, angle: 0, anchor: "end", cls: "geo-label is-seabed", text: sbTxt });
    var seabedLabel = { l: sbX0 - 10, r: RX + 10 };

    /* ── the oil and gas in the crest: where they lie, so marks keep clear of
       their labels ── */
    var jc = Math.round((xc - X0) / STEP);
    for (i = Math.round((xc - 0.05 * W - X0) / STEP); i <= Math.round((xc + 0.05 * W - X0) / STEP); i++) if (i > 0 && i < N && tops[EK][i] < tops[EK][jc]) jc = i;
    var xCrest = xs[jc];
    var yCrest = tops[EK][jc];
    var torCrest = tops[TOR][jc], torBase = tops[HOD][jc];
    var gasH = clamp(6 * u, 4, 8);
    var yGOC = yCrest + gasH;
    // the oil-water contact: halfway down the Tor Fm at the crest, but where
    // it can, no deeper than where the dome comes out from behind the text,
    // so the oil ends in a tip of its own
    var yOWC = torCrest + 0.5 * (torBase - torCrest);
    var xLim = Q.r + 26;
    if (xLim < xCrest) yOWC = Math.min(yOWC, Math.max(at(tops[EK], xLim), torCrest + 12 * u));
    yOWC = Math.max(yOWC, torCrest + 6);
    var oilTxt = tr("geo.oil", "Olje"), gasTxt = tr("geo.gas", "Gass"), owcTxt = tr("geo.owc", "Olje–vann-kontakt");
    var oxL = xCrest - 9 * u;                           // the oil's names end here, left of the crest
    var yGasLab = yCrest - 7;
    var yEkLab = (at(tops[EK], oxL) + Math.min(at(tops[TZ], oxL), yOWC)) / 2;
    var yTorLab = (at(tops[TOR], oxL) + Math.min(at(tops[HOD], oxL), yOWC)) / 2;
    [[gasTxt, yGasLab], [oilTxt, yEkLab], [oilTxt, yTorLab]].forEach(function (L) {
      keepOut.push({ l: oxL - textWidth(L[0], "geo-label is-oil") - 6, r: oxL + 4, t: L[1] - 8, b: L[1] + 8 });
    });
    keepOut.push({ l: xCrest + 6, r: xCrest + 18 + textWidth(owcTxt, "geo-label is-owc"), t: yOWC + 1, b: yOWC + 18 });

    /* ── the rock drawing ── */
    var out = [];
    var defs = [];
    // a hole in a mask: hidden over rect, shown again after a fade of f px
    // (or of f.l, f.r, f.t and f.b on each side) outside it
    function softHole(id, rect, f, strength, list) {
      var g = [], sOp = strength;
      var fl = f.l != null ? f.l : f, fr = f.r != null ? f.r : f, ft = f.t != null ? f.t : f, fb = f.b != null ? f.b : f;
      function stops(a, b) { return tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": a }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": b }); }
      list.push(
        tag("linearGradient", { id: id + "-l", x1: 0, x2: 1, y1: 0, y2: 0 }, stops(0, sOp)) +
        tag("linearGradient", { id: id + "-r", x1: 1, x2: 0, y1: 0, y2: 0 }, stops(0, sOp)) +
        tag("linearGradient", { id: id + "-t", x1: 0, x2: 0, y1: 0, y2: 1 }, stops(0, sOp)) +
        tag("linearGradient", { id: id + "-b", x1: 0, x2: 0, y1: 1, y2: 0 }, stops(0, sOp)) +
        ["tl", "tr", "bl", "br"].map(function (c) {
          return tag("radialGradient", { id: id + "-" + c, cx: c.charAt(1) === "l" ? 1 : 0, cy: c.charAt(0) === "t" ? 1 : 0, r: 1 }, stops(sOp, 0));
        }).join("")
      );
      var l = rect.l, r = rect.r, t = rect.t, b = rect.b;
      function rc(x0, y0, w, h, fill) { return tag("rect", { x: r1(x0), y: r1(y0), width: r1(Math.max(0, w)), height: r1(Math.max(0, h)), fill: fill }); }
      g.push(tag("rect", { x: r1(l), y: r1(t), width: r1(r - l), height: r1(b - t), fill: "#000", "fill-opacity": sOp }));
      g.push(rc(l - fl, t, fl, b - t, "url(#" + id + "-l)"));
      g.push(rc(r, t, fr, b - t, "url(#" + id + "-r)"));
      g.push(rc(l, t - ft, r - l, ft, "url(#" + id + "-t)"));
      g.push(rc(l, b, r - l, fb, "url(#" + id + "-b)"));
      g.push(rc(l - fl, t - ft, fl, ft, "url(#" + id + "-tl)"));
      g.push(rc(r, t - ft, fr, ft, "url(#" + id + "-tr)"));
      g.push(rc(l - fl, b, fl, fb, "url(#" + id + "-bl)"));
      g.push(rc(r, b, fr, fb, "url(#" + id + "-br)"));
      return g.join("");
    }
    // nothing of the rocks behind the text and its dates: they stop at its
    // edges with the same short fade as the sea surface. Marks also keep
    // clear of the names.
    var full = { x: 0, y: 0, width: W, height: H, fill: "#fff" };
    var QF = { l: 20, r: 20, t: 20, b: 28 };
    defs.push(tag("mask", { id: "geo-mask-fill", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-mf", Q, QF, 1, defs)));
    defs.push(tag("mask", { id: "geo-mask-line", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-ml", Q, QF, 1, defs) +
      holes.map(function (p) { return tag("path", { d: "M" + poly(p) + "Z", fill: "#000" }); }).join("")));
    // the soft sediment under the seabed fades into the rock below
    defs.push(tag("linearGradient", { id: "geo-soft", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(S - 2), y2: r1(S + 16) },
      tag("stop", { offset: 0, class: "geo-soft-0" }) + tag("stop", { offset: 1, class: "geo-soft-1" })));

    /* fills: each unit in a flat, muted colour, a little lighter at its top
       and darker at its foot, with paler and darker beds that follow the
       layering. Like the painted mountains in Om meg, nothing is outlined. */
    var fills = [];
    for (k = 0; k < 15; k++) {
      var un = UNITS[k];
      fills.push(tag("path", { class: "geo-u geo-u-" + un.id, d: bandPath(tl[k], tl[k + 1]) }));
      if (k !== SALT && k !== TZ) {
        fills.push(tag("path", { class: "geo-hi", d: bandPath(tl[k], cut(frac0(k, 0.2))) }));
        fills.push(tag("path", { class: "geo-lo", d: bandPath(cut(frac0(k, 0.8)), tl[k + 1]) }));
      }
    }
    // beds of a lighter or darker tone: [unit, from, to, light?]
    [[0, 0.3, 0.42, 1], [0, 0.6, 0.7, 0], [1, 0.16, 0.28, 0], [1, 0.46, 0.56, 1], [1, 0.72, 0.8, 0],
      [HOD, 0.12, 0.26, 0], [HOD, 0.42, 0.56, 0], [HOD, 0.72, 0.84, 0], [10, 0.3, 0.5, 1],
      [11, 0.22, 0.4, 0], [11, 0.62, 0.74, 1], [12, 0.25, 0.4, 1], [12, 0.62, 0.7, 0]].forEach(function (t) {
      fills.push(tag("path", { class: "geo-tone " + (t[3] ? "is-light" : "is-dark"), d: fracBand(t[0], t[1], t[2]) }));
    });

    /* the salt, simple and smooth like a vector drawing: soft flow bands
       that follow its shape and sweep up into the dome, each a pale line
       with a shadow under it; lighter in the dome's core and darker
       towards its foot */
    defs.push(tag("clipPath", { id: "geo-salt-clip" }, tag("path", { d: bandPath(tl[SALT], tl[SALT + 1]) })));
    (function () {
      var y0 = Infinity, y1 = -Infinity, q;
      for (q = 0; q < N; q++) { y0 = Math.min(y0, tops[SALT][q]); y1 = Math.max(y1, tops[SALT + 1][q]); }
      defs.push(tag("linearGradient", { id: "geo-salt-depth", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(y0), y2: r1(y1) },
        tag("stop", { offset: 0, class: "geo-salt-g0" }) + tag("stop", { offset: 0.5, class: "geo-salt-g1" }) + tag("stop", { offset: 1, class: "geo-salt-g2" })));
      defs.push(tag("linearGradient", { id: "geo-salt-core", gradientUnits: "userSpaceOnUse", x1: r1(xc - 0.14 * W), x2: r1(xc + 0.11 * W), y1: 0, y2: 0 },
        tag("stop", { offset: 0, class: "geo-salt-c0" }) + tag("stop", { offset: 0.5, class: "geo-salt-c1" }) + tag("stop", { offset: 1, class: "geo-salt-c0" })));
      // a band's line: a share f of the way down through the salt, gently
      // wavy (by a share of the salt's thickness, so no two lines cross),
      // plus d times the band's own swell g, which pinches and swells along
      // it so that the shadows taper like ribbons
      var SB = rng(5151);
      function flowLine(f, d, w) {
        var p = [];
        for (var j2 = 0; j2 < N; j2++) {
          var x2 = xs[j2], t0 = tops[SALT][j2], th = tops[SALT + 1][j2] - t0;
          var g = 0.5 + 0.5 * Math.sin(x2 / (u * w.l) + w.p3);
          p.push([x2, t0 + th * (f + d * (0.3 + 0.7 * g) + w.a1 * Math.sin(x2 / (u * 120) + w.p1) + w.a2 * Math.sin(x2 / (u * 47) + w.p2))]);
        }
        return p;
      }
      var sh = "", sh2 = "", sh3 = "", hi = "", lt = "";
      [0.2, 0.42, 0.63, 0.83].forEach(function (f, k2) {
        var w = { a1: 0.022 + SB() * 0.014, a2: 0.006 + SB() * 0.006, p1: SB() * 6.283, p2: SB() * 6.283, p3: SB() * 6.283, l: 150 + SB() * 120 };
        var top = flowLine(f, 0, w);
        // the shadow under its pale line fades out in three steps
        sh += bandPath(top, flowLine(f, 0.03, w));
        sh2 += bandPath(flowLine(f, 0.03, w), flowLine(f, 0.07, w));
        sh3 += bandPath(flowLine(f, 0.07, w), flowLine(f, 0.12, w));
        hi += "M" + poly(top);
        if (k2 % 2 === 0) lt += bandPath(flowLine(f, -0.1, w), flowLine(f - 0.012, 0, w));
      });
      fills.push(tag("g", { "clip-path": "url(#geo-salt-clip)" },
        tag("path", { class: "geo-salt-depth", d: bandPath(tl[SALT], tl[SALT + 1]) }) +
        tag("path", { class: "geo-salt-core", d: "M" + r1(xc - 0.14 * W) + "," + r1(y0 - 4) + " H" + r1(xc + 0.11 * W) + " V" + r1(y1 + 4) + " H" + r1(xc - 0.14 * W) + "Z" }) +
        tag("path", { class: "geo-salt-lt", d: lt }) +
        tag("path", { class: "geo-salt-sh", d: sh }) +
        tag("path", { class: "geo-salt-sh is-soft", d: sh2 }) +
        tag("path", { class: "geo-salt-sh is-softer", d: sh3 }) +
        tag("path", { class: "geo-salt-hi", d: hi }) +
        tag("path", { class: "geo-salt-rim", d: fracBand(SALT, 0, 0.03) })));
    })();
    // the soft sediment at the top of the Nordland Gp
    fills.push(tag("path", { class: "geo-soft", d: bandPath(tl[0], tl[0].map(function (p) { return [p[0], p[1] + 16]; })) }));

    /* marks: where they are not wanted */
    var R2 = rng(4242);
    var marks = {};
    function addMark(cls, d) { marks[cls] = (marks[cls] || "") + d; }
    function blocked(xx, yy, pad) {
      pad = pad || 0;
      if (inQuiet(xx, yy, 4 + pad)) return true;
      for (var q = 0; q < keepOut.length; q++) { var b = keepOut[q]; if (xx > b.l - pad && xx < b.r + pad && yy > b.t - pad && yy < b.b + pad) return true; }
      return false;
    }
    function wellX(yy) { return yy < S ? xw : xw + (xCrest - xw) * clamp((yy - S - 0.3 * (R - S)) / (0.7 * (R - S)), 0, 1); }
    function nearWell(xx, yy, pad) { return yy > S - 4 && Math.abs(xx - wellX(yy)) < pad; }

    /* lenses: sand in the young mud, limestone in the Hordaland, Cromer
       Knoll and Tyne. Soft patches along the layering, each thinning out to
       nothing at its ends, with no outline. */
    var sandFill = "", carbFill = "";
    function lensShape(kk, cx, f, len, h, flatTop) {
      var tp = [], bt = [], n = Math.max(5, Math.round(len / STEP));
      for (var q = 0; q <= n; q++) {
        var xx = cx - len / 2 + len * q / n, e = 2 * q / n - 1;
        var th = h * Math.pow(1 - e * e, 0.7);
        var yy = lvl(kk, at0(tops0[kk], xx), at0(tops0[kk + 1], xx), f);
        tp.push([xx, yy - th * (flatTop ? 0.1 : 0.45)]);
        bt.push([xx, yy + th * (flatTop ? 0.9 : 0.55)]);
      }
      return { top: cut(tp), bot: cut(bt) };
    }
    function lensOk(kk, cx, f, len, h) {
      for (var q = 0; q <= 6; q++) {
        var xx = cx - len / 2 + len * q / 6, yy = mid(kk, xx, f);
        if (blocked(xx, yy, h + 4) || nearWell(xx, yy, 12) || nearFault(xx, yy, 8)) return false;
      }
      return true;
    }
    function lens(kk, fx0, f, flen, h, carb, channel) {
      var cx = fx0 * W, len = flen * W;
      if (!lensOk(kk, cx, f, len, h)) return;
      var L = lensShape(kk, cx, f, len, h, channel);
      var d = "M" + poly(L.top) + " L" + poly(L.bot.slice().reverse()) + "Z";
      if (carb) carbFill += d; else sandFill += d;
    }
    lens(0, 0.07, 0.2, 0.09, 7);
    lens(0, 0.86, 0.17, 0.12, 8);
    lens(0, 0.66, 0.4, 0.07, 6, false, true);
    lens(0, 0.93, 0.44, 0.06, 5);
    lens(1, 0.1, 0.3, 0.1, 6);
    lens(1, 0.7, 0.3, 0.08, 7, false, true);
    lens(1, 0.91, 0.58, 0.09, 6);
    lens(11, 0.68, 0.52, 0.06, 4);
    lens(1, 0.04, 0.4, 0.12, 3.6, true);
    lens(1, 0.82, 0.44, 0.14, 4, true);
    lens(1, 0.64, 0.8, 0.09, 3, true);
    lens(10, 0.9, 0.24, 0.1, 3, true);
    lens(11, 0.08, 0.84, 0.1, 3.2, true);

    /* a little rock symbology, used sparingly: shale dashes in short rows
       (two over one), ash in the Balder Fm, flint nodules in the chalk, clay
       flakes in the tight zone and a few sand grains */
    function shale(kk, fa, fb, gap) {
      var cls = "geo-p geo-p-" + UNITS[kk].id, dl = 5 * Math.max(0.85, u), sp = 3 * Math.max(0.85, u);
      for (var xx = R2() * gap * u; xx < W - 20; xx += gap * u * (0.7 + R2() * 0.7)) {
        var f = fa + R2() * (fb - fa), yy = mid(kk, xx, f);
        if (blocked(xx - 4, yy, 5) || blocked(xx + 2 * dl + sp + 4, yy, 5) || nearFault(xx, yy, 8) || nearFault(xx + 2 * dl + sp, yy, 8) || nearWell(xx, yy, 12)) continue;
        var thick = at(tops[kk + 1], xx) - at(tops[kk], xx), dy = Math.min(3.2, thick * 0.12);
        [[0, 0], [dl + sp, 0], [(dl + sp) / 2, 1]].forEach(function (d) {
          var x0 = xx + d[0], x1 = x0 + dl;
          addMark(cls, "M" + r1(x0) + "," + r1(mid(kk, x0, f) + d[1] * dy) + "L" + r1(x1) + "," + r1(mid(kk, x1, f) + d[1] * dy));
        });
      }
    }
    function dashes(kk, fa, fb, len, gap, cls) {
      for (var xx = R2() * gap; xx < W; ) {
        var L = len * u * (0.7 + R2() * 0.6), f = fa + R2() * (fb - fa);
        var ya = mid(kk, xx, f), yb = mid(kk, xx + L, f);
        if (!blocked(xx, ya) && !blocked(xx + L, yb) && !nearFault(xx, ya, 4) && !nearWell(xx, ya, 6)) addMark(cls, "M" + r1(xx) + "," + r1(ya) + "L" + r1(xx + L) + "," + r1(yb));
        xx += L + gap * u * (0.6 + R2() * 0.8);
      }
    }
    function grains(kk, density, cls, fa, fb) {
      var n = Math.round(W * (reg[kk + 1] - reg[kk]) * density / 1000);
      for (var q = 0; q < n; q++) {
        var xx = R2() * W, yy = mid(kk, xx, fa + R2() * (fb - fa));
        if (yy < H - 2 && !blocked(xx, yy) && !nearWell(xx, yy, 5)) addMark(cls, "M" + r1(xx) + "," + r1(yy) + "h0.01");
      }
    }
    shale(0, 0.62, 0.86, 260);
    shale(1, 0.3, 0.56, 190);
    shale(4, 0.42, 0.58, 170);
    shale(11, 0.42, 0.6, 200);
    shale(12, 0.42, 0.56, 230);
    grains(0, 0.04, "geo-p geo-p-nordland is-dot", 0.04, 0.26);
    // volcanic ash in the Balder Fm: small v's, here and there
    for (x = 20 * u + R2() * 60 * u; x < W; x += 120 * u + R2() * 70 * u) {
      var fv = 0.35 + R2() * 0.3, yv = mid(2, x, fv);
      if (!blocked(x, yv) && !nearFault(x, yv, 4) && !nearWell(x, yv, 6)) addMark("geo-p geo-p-balder", "M" + r1(x - 2.2) + "," + r1(yv - 1.6) + "L" + r1(x) + "," + r1(yv + 1.6) + "L" + r1(x + 2.2) + "," + r1(yv - 1.6));
    }
    // flint nodules along the chalk's bedding
    [[EK, 0.5], [TOR, 0.3], [TOR, 0.7], [HOD, 0.4]].forEach(function (rw) {
      for (var xx = R2() * 80 * u; xx < W; xx += (50 + R2() * 70) * u) {
        if (R2() < 0.4) continue;
        var yy = mid(rw[0], xx, rw[1]);
        if (blocked(xx, yy, 3) || nearFault(xx, yy, 5) || nearWell(xx, yy, 8)) continue;
        var rx = (1.6 + R2() * 1.4) * Math.min(1.2, u), ry = rx * (0.45 + R2() * 0.2), a = Math.atan2(mid(rw[0], xx + 6, rw[1]) - mid(rw[0], xx - 6, rw[1]), 12) * 180 / Math.PI;
        addMark("geo-flint", tag("ellipse", { cx: r1(xx), cy: r1(yy), rx: r1(rx), ry: r1(ry), transform: "rotate(" + r1(a) + " " + r1(xx) + " " + r1(yy) + ")" }));
      }
    });
    // clay flakes in the tight zone
    dashes(TZ, 0.3, 0.7, 3.5, 34, "geo-p geo-p-tight");
    // a few grains of sand in the Rotliegend, above Ta kontakt's edge
    grains(15, 0.06, "geo-p geo-p-rotliegend is-dot", 0.15, 0.85);

    /* fossils: each layer holds a few of the life of its own age, spread out
       along it, some lying along the bedding and some tipped over. Before
       66 million years ago: ammonites, belemnites, inoceramid clams, sea
       urchins and a mosasaur; after: forams, clams, snails, sea urchins and
       sharks' teeth. The Triassic, Permian and older rocks hold none. */
    var fos = { shell: "", bone: "", boneLine: "", soft: "", shadow: "" };
    // each fossil casts a soft shadow down and to the right, as if it stood
    // a little proud of the rock and the light came from the upper left
    defs.push(tag("filter", { id: "geo-fos-blur", x: "-60%", y: "-60%", width: "220%", height: "220%" },
      tag("feGaussianBlur", { stdDeviation: 0.8 })));
    defs.push(tag("radialGradient", { id: "geo-fos-shade", cx: 0.4, cy: 0.36, r: 0.72, fx: 0.32, fy: 0.27 },
      tag("stop", { offset: 0, class: "geo-fos-0" }) + tag("stop", { offset: 0.55, class: "geo-fos-1" }) + tag("stop", { offset: 1, class: "geo-fos-2" })));
    defs.push(tag("linearGradient", { id: "geo-bone-shade", x1: 0, y1: 0, x2: 0, y2: 1 },
      tag("stop", { offset: 0, class: "geo-fos-0" }) + tag("stop", { offset: 0.6, class: "geo-fos-1" }) + tag("stop", { offset: 1, class: "geo-fos-2" })));
    var placed = [];
    var fsz = clamp(u, 0.72, 1.3);
    function freeAt(xx, yy, rad, gap) {
      if (xx < rad + 6 || xx > W - rad - 6) return false;
      if (inQuiet(xx, yy, rad + 10)) return false;
      if (nearWell(xx, yy, rad + 14) || nearFault(xx, yy, rad + 5)) return false;
      for (var q = 0; q < keepOut.length; q++) { var b = keepOut[q]; if (xx + rad > b.l && xx - rad < b.r && yy + rad > b.t && yy - rad < b.b) return false; }
      for (q = 0; q < placed.length; q++) { var p = placed[q]; var dx = p[0] - xx, dy = p[1] - yy, dd = p[2] + rad + gap; if (dx * dx + dy * dy < dd * dd) return false; }
      return true;
    }
    function dipAt(kk, xx) { return Math.atan2(mid(kk, xx + 6) - mid(kk, xx - 6), 12) * 180 / Math.PI; }
    var FR = rng(66);
    // a layer's fossils, [kind, size, lies flat?] each, each in its own
    // stretch of the page so that they spread out along it
    function scatter(kk, kinds) {
      var n = kinds.length, slots = [], q;
      for (q = 0; q < n; q++) slots.push(q);
      for (q = n - 1; q > 0; q--) { var z = Math.floor(FR() * (q + 1)), tmp = slots[q]; slots[q] = slots[z]; slots[z] = tmp; }
      kinds.forEach(function (kd, q2) {
        var r = kd[1] * fsz, lo = 0.03 + 0.94 * slots[q2] / n, hi = 0.03 + 0.94 * (slots[q2] + 1) / n;
        for (var t = 0; t < 60; t++) {
          // a stretch of its own first; then anywhere in the layer
          var xx = (t < 40 ? lo + FR() * (hi - lo) : 0.03 + FR() * 0.94) * W;
          var t0 = at(tops[kk], xx), t1 = at(tops[kk + 1], xx);
          if (t1 - t0 < r * 2.4 + 6) continue;
          var yy = t0 + r * 1.2 + 3 + FR() * (t1 - t0 - 2.4 * r - 6);
          if (!freeAt(xx, yy, r * 1.3, t < 40 ? 46 : 30)) continue;
          // about half lie along the bedding, the rest tipped over; some
          // are seen from the other side
          var tip = kd[2] ? (FR() - 0.5) * 12 : FR() < 0.5 ? (FR() - 0.5) * 10 : (FR() < 0.5 ? -1 : 1) * (28 + FR() * 70);
          var flip = !kd[2] && FR() < 0.4 ? " scale(-1 1)" : "";
          var fv = FOSSIL[kd[0]](r), rot = ") rotate(" + r1(dipAt(kk, xx) + tip) + ")" + flip;
          fos.shadow += tag("path", { d: fv.b, filter: "url(#geo-fos-blur)", transform: "translate(" + r1(xx + 0.45 * fsz) + " " + r1(yy + 0.85 * fsz) + rot });
          fos.shell += tag("g", { class: "geo-fos", transform: "translate(" + r1(xx) + " " + r1(yy) + rot },
            tag("path", { class: "geo-fos-b", d: fv.b }) + (fv.d ? tag("path", { class: "geo-fos-d", d: fv.d }) : "") +
            (fv.l ? tag("path", { class: "geo-fos-l", d: fv.l }) : "") + (fv.h ? tag("path", { class: "geo-fos-h", d: fv.h }) : ""));
          placed.push([xx, yy, r * 1.3]);
          break;
        }
      });
    }
    // the mosasaur first: it needs the most room. It lies along its layer,
    // under the text where the layer runs below it, or beside it
    function skeleton(kk, draw, scale, prefX) {
      var sk = draw(), best = null, hh = sk.h * scale / 2;
      function line(xx) {
        var yy = mid(kk, xx, 0.5);
        if (xx > Q.l - 20 && xx < Q.r + 20) yy = Math.max(yy, Q.b + 30 + hh);
        return yy;
      }
      for (var t = 0; t < 161; t++) {
        // first the chosen spot, then a little to either side, then anywhere
        var xx = t < 41 ? prefX + Math.ceil(t / 2) * (t % 2 ? 1 : -1) * 0.006 * W : (0.04 + FR() * 0.92) * W;
        var x0 = xx - sk.len * scale / 2, x1 = xx + sk.len * scale / 2;
        var ya = line(x0), yb = line(x1), ok = x0 > 6 && x1 < W - 6;
        for (var q = 0; ok && q <= 8; q++) {
          var x3 = x0 + (x1 - x0) * q / 8, y3 = ya + (yb - ya) * q / 8;
          if (y3 - hh < at(tops[kk], x3) + 2 || y3 + hh > at(tops[kk + 1], x3) - 2) ok = false;
          else if (nearWell(x3, y3, hh + 14) || nearFault(x3, y3, hh)) ok = false;
          else if (inQuiet(x3, y3, hh * 0.6 + 16)) ok = false;
          else for (var g = 0; g < keepOut.length; g++) { var bx = keepOut[g]; if (x3 > bx.l && x3 < bx.r && y3 + hh > bx.t && y3 - hh < bx.b) { ok = false; break; } }
        }
        if (!ok || Math.abs(yb - ya) > 0.16 * (x1 - x0)) continue;
        best = { x: xx, y: (ya + yb) / 2, a: Math.atan2(yb - ya, x1 - x0) * 180 / Math.PI };
        break;
      }
      if (!best) return false;
      var trf = "translate(" + r1(best.x) + " " + r1(best.y) + ") rotate(" + r1(best.a) + ") scale(" + r1(scale * 100) / 100 + ") translate(" + (-sk.cx) + " 0)";
      fos.soft += tag("path", { d: sk.soft, transform: trf });
      fos.bone += tag("path", { d: sk.bone, transform: trf });
      fos.shadow += tag("path", { d: sk.bone, filter: "url(#geo-fos-blur)", transform: "translate(0.5 1) " + trf });
      fos.boneLine += tag("path", { d: sk.line, transform: trf });
      for (var q2 = -3; q2 <= 3; q2++) placed.push([best.x + q2 * sk.len * scale / 7, best.y + Math.tan(best.a * Math.PI / 180) * q2 * sk.len * scale / 7, 16 * scale]);
      return true;
    }
    var sks = clamp(0.95 * u, 0.62, 1.15);
    // (mosasaurs lived in the Late Cretaceous only: the Hod Fm, nowhere deeper)
    [[HOD, 1], [HOD, 0.85], [HOD, 0.7]].some(function (o) { return skeleton(o[0], mosasaur, sks * o[1], 0.42 * W); });
    scatter(0, [["bivalve", 3.6], ["gastropod", 3.4], ["foram", 2.4]]);
    scatter(1, [["tooth", 3.2], ["bivalve", 3.4], ["gastropod", 3.4]]);
    scatter(4, [["foram", 2.2]]);
    scatter(EK, [["echinoid", 3.6], ["foram", 2.4]]);
    scatter(TOR, [["belemnite", 5.4, true], ["ammonite", 5.2], ["echinoid", 3.6]]);
    scatter(HOD, [["inoceramus", 5.6], ["ammonite", 5]]);
    scatter(10, [["ammonite", 5.6], ["belemnite", 5.4, true]]);
    scatter(11, [["ammonite", 5.6], ["belemnite", 5.2, true], ["bivalve", 3.6]]);

    /* small fractures in the chalk and the layers just over the crest, where
       the dome is bent the most */
    var frac = "";
    (function () {
      var FRr = rng(1903), want = Math.round(30 * W / 1600), n = 0, tries = 0;
      while (n < want && tries < want * 30) {
        tries++;
        var t = FRr() * 2 - 1, xx = xCrest + (t < 0 ? t * 0.75 * wl : t * 0.75 * wr);
        var w = dome(xx, xc, wl, wr, 1.15, 1.15, 0);
        if (FRr() > w * w) continue;
        var kk = [4, 5, EK, EK, TZ, TOR, TOR, TOR][Math.floor(FRr() * 8)];
        var yy = mid(kk, xx, 0.15 + FRr() * 0.7);
        if (blocked(xx, yy, 2) || nearWell(xx, yy, 7) || nearFault(xx, yy, 4)) continue;
        var dipN = Math.atan2(mid(kk, xx + 6) - mid(kk, xx - 6), 12) + Math.PI / 2 + (FRr() - 0.5) * 0.5;
        var L = (2.5 + FRr() * 4.5) * fsz;
        frac += "M" + r1(xx - Math.cos(dipN) * L / 2) + "," + r1(yy - Math.sin(dipN) * L / 2) + "L" + r1(xx + Math.cos(dipN) * L / 2) + "," + r1(yy + Math.sin(dipN) * L / 2);
        n++;
      }
    })();

    /* the faults as drawn: a fine dark line tapering to nothing at both ends */
    var faultD = "";
    FAULTS.forEach(function (f) {
      var a = [], b = [], n = 40;
      for (var q = 0; q <= n; q++) {
        var t = q / n, yy = f.yT + (f.yB - f.yT) * t, xx = fx(f, yy);
        var wd = 0.55 * Math.pow(Math.sin(Math.PI * t), 0.5) + 0.04;
        var nx = 1 / Math.sqrt(1 + fdx(f, yy) * fdx(f, yy)), ny = -fdx(f, yy) * nx;
        a.push([xx + nx * wd, yy + ny * wd]); b.unshift([xx - nx * wd, yy - ny * wd]);
      }
      faultD += "M" + poly(a) + " L" + poly(b) + "Z";
    });
    var seabedLine = tag("path", { class: "geo-seabed", d: "M" + poly(tl[0]) });

    /* ── the deep part: the Rotliegend Gp in its half-grabens, and the
       basement under it: blocks of gneiss, tilted on the faults between
       them. Drawn here down to Ta kontakt's edge, and on down behind Ta
       kontakt in its own drawing. ── */
    var YBOT = B + Math.max(0, m.kH) + 24;
    // the Rotliegend's beds thicken towards each fault: they were laid down
    // while the blocks were tilting
    function wedge(f) {
      var p = [];
      for (var q = 0; q < N; q++) p.push([xs[q], tops0[15][q] + f * Math.max(0, hangTop(xs[q]) - tops0[15][q])]);
      return p;
    }
    var rotBands = [[0.16, 0.3, "is-dark"], [0.46, 0.6, "is-light"], [0.74, 0.86, "is-dark"]].map(function (t) {
      return tag("path", { class: "geo-tone " + t[2], d: bandPath(wedge(t[0]), wedge(t[1])) });
    }).join("");
    // each block, between the fault on its west side and the one on its
    // east side, and the banding of its gneiss: thin lenses of dark and of
    // pale rock and pink veins, each pinching out at its ends, wavy and
    // gently folded; leaning with its block, and broken off at each fault
    var dX = 1, dY = 0, nX = 0, nY = 1;
    var gn = [];
    // where a fault that dips west meets the one before it, which dips east,
    // it ends against it: the graben between them closes at depth
    var fEnd = rf.map(function (f, q) {
      if (f.dir < 0 && q > 0 && rf[q - 1].dir > 0) {
        var g = rf[q - 1];
        return Math.min(YBOT, (f.cx - g.cx + (g.cy + f.cy) * RIFT_COT) / (2 * RIFT_COT));
      }
      return YBOT;
    });
    function blockPoly(j) {
      var bk = blocks[j], xa = j ? bk.x0 : -14, xb = j < rf.length ? bk.x1 : W + 14;
      var pg = [[xa, at0(tops0[NU], xa)]];
      for (var q = 0; q < N; q++) if (xs[q] > xa && xs[q] < xb) pg.push([xs[q], tops0[NU][q]]);
      pg.push([xb, at0(tops0[NU], xb)]);
      // down its east side
      if (j === rf.length) pg.push([W + 14, YBOT]);
      else pg.push([faultX(j, fEnd[j]), fEnd[j]]);
      // and back up its west side
      if (j === 0) pg.push([-14, YBOT]);
      else if (rf[j - 1].dir > 0) {
        // (a graben that closes at depth is a wedge, already closed)
        if (!(j < rf.length && fEnd[j] < YBOT)) pg.push([faultX(j - 1, YBOT), YBOT]);
      } else if (fEnd[j - 1] < YBOT) {
        // east of a fault that ends against another: down that other one
        pg.push([faultX(j - 2, YBOT), YBOT]);
        pg.push([faultX(j - 1, fEnd[j - 1]), fEnd[j - 1]]);
      } else pg.push([faultX(j - 1, YBOT), YBOT]);
      return pg;
    }
    function lensBand(wv, v3, s3, L3, th3, key) {
      var n = Math.max(3, Math.ceil(L3 / 12)), tp = [], bt = [], y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
      for (var q = 0; q <= n; q++) {
        // thickest in the middle, pinching out at the ends, and swelling and
        // thinning a little along the way
        var sq = s3 + L3 * q / n, e = 2 * q / n - 1, vq = wv(v3, sq);
        var t = th3 / 2 * Math.pow(1 - e * e, 0.6) * (0.78 + 0.22 * Math.sin(sq / (23 * u) + v3));
        var pa = [sq * dX + (vq - t) * nX, sq * dY + (vq - t) * nY], pb = [sq * dX + (vq + t) * nX, sq * dY + (vq + t) * nY];
        tp.push(pa); bt.push(pb);
        y0 = Math.min(y0, pa[1], pb[1]); y1 = Math.max(y1, pa[1], pb[1]); x0 = Math.min(x0, pa[0], pb[0]); x1 = Math.max(x1, pa[0], pb[0]);
      }
      return { k: key, y0: y0, y1: y1, x0: x0, x1: x1, d: "M" + simplify(tp, 0.4).map(xy).join("L") + "L" + simplify(bt.reverse(), 0.4).map(xy).join("L") + "Z" };
    }
    for (j = 0; j <= rf.length; j++) {
      var pg = blockPoly(j);
      var TH = RIFT_TILT[j] * Math.PI / 180;
      dX = Math.cos(TH); dY = -Math.sin(TH); nX = Math.sin(TH); nY = Math.cos(TH);
      var smin = Infinity, smax = -Infinity, vmin = Infinity, vmax = -Infinity;
      pg.forEach(function (p) {
        var s2 = p[0] * dX + p[1] * dY, v2 = p[0] * nX + p[1] * nY;
        smin = Math.min(smin, s2); smax = Math.max(smax, s2); vmin = Math.min(vmin, v2); vmax = Math.max(vmax, v2);
      });
      var GR = rng(7100 + j * 131), bands = [];
      var wv = (function (ph0, ph1) {
        // the foliation's wavy line at height v, at s along it
        return function (v3, s3) { return v3 + 7 * u * Math.sin(s3 / (60 * u) + ph0 + v3 / (55 * u)) + 2 * u * Math.sin(s3 / (19 * u) + ph1 + v3 / (27 * u)); };
      })(GR() * 6.283, GR() * 6.283);
      for (var v3 = vmin - 8 * u; v3 < vmax + 8 * u; v3 += (6 + GR() * 7) * u) {
        for (var s3 = smin - GR() * 200 * u; s3 < smax; ) {
          var L3 = (110 + GR() * 260) * u, r0 = GR(), key = r0 < 0.38 ? "a" : r0 < 0.82 ? "b" : "c";
          var th3 = (key === "a" ? 1.6 + GR() * 2.2 : key === "b" ? 2 + GR() * 3 : 0.9 + GR() * 0.9) * u;
          if (GR() < 0.6) bands.push(lensBand(wv, v3, s3, L3, th3, key));
          s3 += L3 + (20 + GR() * 80) * u;
        }
      }
      gn.push({ poly: pg, bands: bands });
    }
    // the faults go on down through the basement, below the feet of their
    // scarps
    var riftD = rf.map(function (f, q) { return "M" + r1(f.fx) + "," + r1(f.fy) + " L" + r1(faultX(q, fEnd[q])) + "," + r1(fEnd[q]); }).join(" ");
    function deepDefs(sfx) {
      return tag("clipPath", { id: "geo-rot" + sfx }, tag("path", { d: bandPath(tl[15], tl[NU]) })) +
        gn.map(function (g, q) { return tag("clipPath", { id: "geo-blk" + q + sfx }, tag("path", { d: "M" + poly(g.poly) + "Z" })); }).join("");
    }
    // the deep part's drawing, with only the bands between yLo and yHi, and
    // none that would lie wholly behind Ta kontakt's words
    var kHide = m.kText ? { l: m.kText.l - 4 , r: m.kText.r + 4, t: B + m.kText.t - 4, b: B + m.kText.b + 4 } : null;
    function hidden(bd) { return kHide && bd.x0 > kHide.l && bd.x1 < kHide.r && bd.y0 > kHide.t && bd.y1 < kHide.b; }
    function deepSvg(sfx, yLo, yHi) {
      var o = tag("path", { class: "geo-u geo-u-rotliegend", d: bandPath(tl[15], tl[NU]) }) +
        tag("g", { "clip-path": "url(#geo-rot" + sfx + ")" }, rotBands) +
        tag("path", { class: "geo-gn", d: "M" + poly(tl[NU]) + " L" + r1(W + 14) + "," + r1(YBOT) + " L-14," + r1(YBOT) + "Z" });
      gn.forEach(function (g, q) {
        var inner = "";
        ["a", "b", "c"].forEach(function (key) {
          var d = g.bands.filter(function (bd) { return bd.k === key && bd.y1 > yLo && bd.y0 < yHi && !hidden(bd); }).map(function (bd) { return bd.d; }).join("");
          if (d) inner += tag("path", { class: "geo-gn-" + key, d: d });
        });
        o += tag("g", { "clip-path": "url(#geo-blk" + q + sfx + ")" }, inner);
      });
      return o + tag("path", { class: "geo-rift", d: riftD }) + tag("path", { class: "geo-line is-base", d: "M" + poly(tl[NU]) });
    }

    /* labels */
    var lab = labels.map(function (L) {
      if (L.bracket) return tag("path", { class: "geo-bracket", d: L.bracket });
      return tag("text", { class: L.cls, x: 0, y: 0, "text-anchor": L.anchor, "dominant-baseline": "central", transform: "translate(" + r1(L.ax) + " " + r1(L.ay) + ") rotate(" + r1(L.angle) + ")" }, esc(L.text));
    }).join("");

    out.push(tag("defs", {}, defs.join("") + deepDefs("")));
    out.push(tag("g", { class: "geo-fills", mask: "url(#geo-mask-fill)" },
      // under the deep part, Ta kontakt's own colour, so the drawing runs on
      // without a seam behind it
      tag("path", { class: "geo-under", d: "M" + poly(tl[15]) + " L" + r1(W + 14) + "," + r1(H + 4) + " L-14," + r1(H + 4) + "Z" }) +
      fills.join("") +
      tag("path", { class: "geo-lens", d: sandFill }) +
      tag("path", { class: "geo-carb", d: carbFill }) +
      tag("g", { class: "geo-deep" }, deepSvg("", -Infinity, H + 4))));
    var markOut = "";
    for (var mk in marks) markOut += mk === "geo-flint" ? tag("g", { class: mk }, marks[mk]) : tag("path", { class: mk, d: marks[mk] });
    out.push(tag("g", { class: "geo-marks", mask: "url(#geo-mask-line)" },
      markOut +
      tag("g", { class: "geo-fos-sh" }, fos.shadow) +
      tag("g", { class: "geo-fossils" }, fos.shell) +
      tag("g", { class: "geo-fin" }, fos.soft) +
      tag("g", { class: "geo-bones" }, fos.bone) +
      tag("g", { class: "geo-bone-lines" }, fos.boneLine) +
      seabedLine));
    out.push(tag("g", { class: "geo-labels" }, lab));
    rockSvg.innerHTML = out.join("");

    /* the deep part on down behind Ta kontakt; nothing of it behind its words */
    if (kSvg && m.kH > 0) {
      var kd = [];
      var kq = m.kText ? { l: m.kText.l - 24, r: m.kText.r + 24, t: m.kText.t - 18, b: m.kText.b + 18 } : null;
      if (kq) kd.push(tag("mask", { id: "geo-mask-k", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: m.kH },
        tag("rect", { x: 0, y: 0, width: W, height: m.kH, fill: "#fff" }) + softHole("geo-mk", kq, 40, 1, kd)));
      kd.push(deepDefs("-k"));
      var bt = upper(tr("geo.basement", "Grunnfjell: gneis"));
      // its name sits in the gneiss itself, a little under the top of the
      // block at the right-hand edge, clear of the line along that top
      var bw = bt.length * 7 + 6, bTop = -Infinity;
      for (var bx = RX - bw; bx <= RX; bx += 4) bTop = Math.max(bTop, at(tops0[NU], bx));
      var bY = clamp(bTop - B + 14, 16, Math.max(16, m.kH - 24));
      kSvg.setAttribute("viewBox", "0 0 " + W + " " + m.kH);
      kSvg.setAttribute("width", W);
      kSvg.setAttribute("height", m.kH);
      kSvg.innerHTML = tag("defs", {}, kd.join("")) +
        tag("g", { class: "geo-deep", mask: kq ? "url(#geo-mask-k)" : null },
          tag("g", { transform: "translate(0 " + r1(-B) + ")" }, deepSvg("-k", B - 2, YBOT))) +
        tag("text", { class: "geo-label is-group is-basement", x: r1(RX), y: r1(bY), "text-anchor": "end", "dominant-baseline": "central" }, esc(bt));
      kSvg.removeAttribute("hidden");
      root.classList.add("geo-on");
    }

    /* ── the platform, the well, the oil, fish and crabs ── */
    var front = [];
    var fdefs = [];

    // the well: down the conductor, straight on below the seabed, then
    // bending gently to the crest of the dome, into the Hod Fm under the oil
    var ySea = seabedAt(xw);
    var yTD = at(tops[HOD], xCrest) + 14;
    var kop = ySea + 0.32 * (yTD - ySea);
    var L = yTD - kop;
    var c1 = [xw, kop + 0.45 * L], c2 = [xCrest, yTD - 0.42 * L];
    var pts = [];
    for (y = ySea; y < kop; y += 4) pts.push([xw, y]);
    for (var tt = 0; tt <= 1.0001; tt += 1 / 120) {
      var a1 = 1 - tt;
      pts.push([a1 * a1 * a1 * xw + 3 * a1 * a1 * tt * c1[0] + 3 * a1 * tt * tt * c2[0] + tt * tt * tt * xCrest,
        a1 * a1 * a1 * kop + 3 * a1 * a1 * tt * c1[1] + 3 * a1 * tt * tt * c2[1] + tt * tt * tt * yTD]);
    }
    var cum = [0];
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    function lengthAtY(yy) { for (var q = 0; q < pts.length; q++) if (pts[q][1] >= yy) return cum[q]; return cum[cum.length - 1]; }
    var total = cum[cum.length - 1];
    function pointAt(len) {
      var q = 1;
      while (q < cum.length - 1 && cum[q] < len) q++;
      var f = clamp((len - cum[q - 1]) / ((cum[q] - cum[q - 1]) || 1), 0, 1);
      return [pts[q - 1][0] + (pts[q][0] - pts[q - 1][0]) * f, pts[q - 1][1] + (pts[q][1] - pts[q - 1][1]) * f,
        Math.atan2(pts[q][1] - pts[q - 1][1], pts[q][0] - pts[q - 1][0]) * 180 / Math.PI - 90];
    }
    function sub(a, b) {
      var o2 = [xy(pointAt(a))];
      for (var q = 0; q < pts.length; q++) if (cum[q] > a + 0.01 && cum[q] < b - 0.01) o2.push(xy(pts[q]));
      o2.push(xy(pointAt(b)));
      return "M" + o2.join(" L");
    }
    // casing points: the conductor (in place from the start), the surface
    // casing to the middle of the Hordaland Gp, the intermediate casing to
    // just above the chalk, and a liner hung from it down to the bottom
    var shoes = [Math.min(46, total * 0.08), lengthAtY(mid(1, xw, 0.55)), lengthAtY(at(tops[2], xCrest + 30 * u) - 6), total];
    var lap = Math.min(22 * u, (shoes[2] - shoes[1]) * 0.3);
    // the pipes get a little narrower each time, and each open hole is a
    // little wider than the casing run into it: as wide as the bit that
    // drilled it
    var pw = [6 * u, 5 * u, 4.1 * u, 3.3 * u], PWMIN = [4.6, 3.9, 3.2, 2.6];
    for (i = 0; i < 4; i++) pw[i] = Math.max(pw[i], PWMIN[i]);
    var hw2 = pw.map(function (w) { return w * 1.3 + 0.6; });
    var well = "";
    // open hole, drilled section by section behind the bit
    // (each path is as long as its stretch of the well, so the dashes that
    // draw it in are written into the markup and nothing flashes)
    function dash(len) { var d0 = r1(len + 2); return "stroke-dasharray:" + d0 + " " + d0 + ";--len:" + d0 + "px"; }
    for (k = 1; k < 4; k++) {
      well += tag("path", { class: "geo-hole h" + k, d: sub(shoes[k - 1], shoes[k]), "stroke-width": r1(hw2[k]), "data-from": r1(shoes[k - 1]), "data-to": r1(shoes[k]),
        style: dash(shoes[k] - shoes[k - 1]) + ";stroke-dashoffset:" + r1(shoes[k] - shoes[k - 1] + 2) });
    }
    // casing strings, each from the seabed to its shoe, the liner from just
    // above the last shoe; drawn as a pipe (its wall, then its bore)
    var strings = [[0, shoes[0]], [0, shoes[1]], [0, shoes[2]], [shoes[2] - lap, shoes[3]]];
    for (k = 0; k < 4; k++) {
      var dS = sub(strings[k][0], strings[k][1]);
      well += tag("g", { class: "geo-pipe p" + k + (k === 0 ? " is-set" : ""), "data-at": r1(shoes[k]) },
        tag("path", { class: "geo-pipe-wall", d: dS, "stroke-width": r1(pw[k]), style: dash(strings[k][1] - strings[k][0]) }) +
        tag("path", { class: "geo-pipe-bore", d: dS, "stroke-width": r1(Math.max(0.8, pw[k] - 1.8)), style: dash(strings[k][1] - strings[k][0]) }) +
        tag("path", { class: "geo-shoe", d: (function () {
          var sp = pointAt(strings[k][1]), a = (sp[2] + 90) * Math.PI / 180, nx = -Math.sin(a), ny = Math.cos(a), hw = pw[k] / 2;
          var tx = Math.cos(a) * 3, ty = Math.sin(a) * 3;
          return "M" + r1(sp[0] + nx * hw) + "," + r1(sp[1] + ny * hw) + "l" + r1(nx * 2.2) + "," + r1(ny * 2.2) + "l" + r1(-tx - nx * 2.2) + "," + r1(-ty - ny * 2.2) + "Z" +
            "M" + r1(sp[0] - nx * hw) + "," + r1(sp[1] - ny * hw) + "l" + r1(-nx * 2.2) + "," + r1(-ny * 2.2) + "l" + r1(-tx + nx * 2.2) + "," + r1(-ty + ny * 2.2) + "Z";
        })() }));
    }

    // the oil and gas: a small cap of gas at the very top; oil in the
    // Ekofisk Fm, less of it towards the tight zone; little in the tight
    // zone; rich oil in the porous Tor Fm, down to the oil-water contact
    function zone(ka, fa, fb, yMin, yMax) {
      function tp(q) { var a = tops[ka][q], b = tops[ka + 1][q]; return Math.max(a + fa * (b - a), yMin); }
      function bt2(q) { var a = tops[ka][q], b = tops[ka + 1][q]; return Math.min(a + fb * (b - a), yMax); }
      var j0 = jc;
      if (tp(j0) >= bt2(j0)) {
        // the crest of this unit may lie a little to the side
        for (var q0 = 1; q0 < 40 && tp(j0) >= bt2(j0); q0++) { if (jc - q0 > 0 && tp(jc - q0) < bt2(jc - q0)) j0 = jc - q0; else if (jc + q0 < N && tp(jc + q0) < bt2(jc + q0)) j0 = jc + q0; }
        if (tp(j0) >= bt2(j0)) return null;
      }
      var jl = j0, jr = j0;
      while (jl > 0 && tp(jl - 1) < bt2(jl - 1)) jl--;
      while (jr < N - 1 && tp(jr + 1) < bt2(jr + 1)) jr++;
      function meet(qa, qb) {
        var da = bt2(qa) - tp(qa), db = bt2(qb) - tp(qb), t = da / ((da - db) || 1);
        return [xs[qa] + (xs[qb] - xs[qa]) * t, tp(qa) + (tp(qb) - tp(qa)) * t];
      }
      var up = [], dn = [];
      if (jl > 0) up.push(meet(jl, jl - 1));
      for (var q = jl; q <= jr; q++) { up.push([xs[q], tp(q)]); dn.unshift([xs[q], bt2(q)]); }
      if (jr < N - 1) up.push(meet(jr, jr + 1));
      return { d: "M" + poly(up) + " L" + poly(dn) + "Z", x0: up[0][0], x1: up[up.length - 1][0] };
    }
    var gas = zone(EK, 0, 1, -1e4, yGOC);
    var ek1 = zone(EK, 0, 0.36, yGOC, yOWC), ek2 = zone(EK, 0.36, 0.7, yGOC, yOWC), ek3 = zone(EK, 0.7, 1, yGOC, yOWC);
    var tz = zone(TZ, 0, 1, yGOC, yOWC);
    var torOil = zone(TOR, 0, 1, -1e4, yOWC);
    var ekAll = zone(EK, 0, 1, -1e4, yOWC);
    var owcX0 = ekAll ? ekAll.x0 : xCrest - 20, owcX1 = ekAll ? ekAll.x1 : xCrest + 20;
    fdefs.push(tag("clipPath", { id: "geo-res" }, tag("path", { d: bandPath(tl[EK], tl[HOD]) })));
    fdefs.push(tag("pattern", { id: "geo-oil-dots", patternUnits: "userSpaceOnUse", width: 4.5, height: 4.5 },
      tag("path", { class: "geo-oil-dot", d: "M1.1,1.1h0.01M3.35,3.35h0.01" })));
    function zp(z, cls) { return z ? tag("path", { class: cls, d: z.d }) : ""; }
    // like the lines, the oil stops short of the text
    var oil = tag("g", { class: "geo-oil", "clip-path": "url(#geo-res)" },
      tag("g", { mask: "url(#geo-mask-line)" },
        zp(ek1, "geo-oil-fill is-1") + zp(ek2, "geo-oil-fill is-2") + zp(ek3, "geo-oil-fill is-3") + zp(tz, "geo-oil-fill is-tz") +
        zp(torOil, "geo-oil-fill is-tor") + (torOil ? tag("path", { d: torOil.d, fill: "url(#geo-oil-dots)" }) : "") +
        zp(gas, "geo-gas")) +
      tag("path", { class: "geo-owc", mask: "url(#geo-mask-line)", d: "M" + r1(owcX0) + "," + r1(yOWC) + " L" + r1(owcX1) + "," + r1(yOWC) }));
    var oilLabels = tag("text", { class: "geo-label is-gas", x: r1(oxL), y: r1(yGasLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(gasTxt)) +
      tag("text", { class: "geo-label is-oil", x: r1(oxL), y: r1(yEkLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(oilTxt)) +
      tag("text", { class: "geo-label is-oil", x: r1(oxL), y: r1(yTorLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(oilTxt)) +
      tag("text", { class: "geo-label is-owc", x: r1(xCrest + 10), y: r1(yOWC + 9), "text-anchor": "start", "dominant-baseline": "central" }, esc(owcTxt));

    // the platform, and the supply boat off its crane side
    var rig = platform(xp, SURFY, seabedAt, s);
    var boat = supplyBoat(s), xb = xp + 122 * s;

    /* the sea surface. Its calm line is the .ocean drawing's own, sampled
       from it wherever that lies at this width and zoom. Right of the text
       this drawing takes the line over (the .ocean drawing leaves that part
       out), so that round the platform and the boat waves can come in now
       and then and lift the boat. It begins where the .ocean line begins
       again after the text, with the same short fade, so there is no seam */
    var tile = seaProfile(), ocTop = SURFY - SURF;
    function calmY(xx) {
      if (!tile) return SURFY;
      var t = (((xx - m.oceanL) % SEA_TILE) + SEA_TILE) % SEA_TILE, i0 = Math.floor(t), f = t - i0;
      return ocTop + tile[i0] + (tile[(i0 + 1) % SEA_TILE] - tile[i0]) * f;
    }
    var seaA = m.oceanR + m.oceanGap, seaA2 = seaA + m.oceanFade;     // where the line fades in
    var wA = m.oceanR, wA2 = m.oceanR + m.oceanGap + 60;               // and its water
    var seaOn = !!tile && seaA2 + 80 < W;
    // the stretch where the waves run: from just left of the platform's
    // legs to a little beyond the boat's bow
    var seaL = Math.max(seaA2 + 40, xp - (27 + LEG_R) * s - 46), seaR = Math.min(W + 20, xb + BOAT.u1 * s + 70);
    var SEA_STEP = 2, sxs = [], sbase = [], senv = [], k0 = -1, k1 = -1;
    for (x = Math.floor(Math.min(seaA, wA)) - 4; x <= W + 14; x += SEA_STEP) {
      if (k0 < 0 && x >= seaL - 2) k0 = sxs.length;
      if (x <= seaR + 2) k1 = sxs.length;
      sxs.push(x); sbase.push(calmY(x));
      senv.push(x < seaL || x > seaR ? 0 : smooth((x - seaL) / 36) * smooth((seaR - x) / 36));
    }
    if (k0 < 0 || k1 <= k0) seaOn = false;
    function calmLine(x0, x1, step) { var o2 = []; for (var xx = x0; xx < x1; xx += step) o2.push(xy([xx, calmY(xx)])); return o2; }
    // the boat lies where the calm water lies along it, tilted with it
    var hullU = [-42, -28, -14, 0, 14, 28, 42], hx = 0, hy = 0, hxx = 0, hxy = 0;
    hullU.forEach(function (hu) { var x3 = xb + hu * s, y3 = calmY(x3); hx += x3; hy += y3; hxx += x3 * x3; hxy += x3 * y3; });
    // (a boat this long rides across the small ripples of the line: it
    // takes on only part of their slope)
    var nH = hullU.length, by = hy / nH, bp = 0.55 * Math.atan((hxy - hx * hy / nH) / (hxx - hx * hx / nH)) * 180 / Math.PI;
    fdefs.push(tag("clipPath", { id: "geo-above" }, tag("path", { class: "geo-cut-above" })));
    fdefs.push(tag("clipPath", { id: "geo-below" }, tag("path", { class: "geo-cut-below" })));
    function fadeIn(id, xa, xb2) {
      fdefs.push(tag("linearGradient", { id: id + "-g", gradientUnits: "userSpaceOnUse", x1: r1(xa), y1: 0, x2: r1(xb2), y2: 0 },
        tag("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 1 })));
      fdefs.push(tag("mask", { id: id, maskUnits: "userSpaceOnUse", x: -20, y: -20, width: W + 60, height: H + 40, style: "mask-type:alpha" },
        tag("rect", { x: -20, y: -20, width: W + 60, height: H + 40, fill: "url(#" + id + "-g)" })));
    }
    fadeIn("geo-sea-fade", seaA, seaA2);
    fadeIn("geo-water-fade", wA, wA2);
    fdefs.push(tag("path", { id: "geo-sea-line" }));
    fdefs.push(tag("filter", { id: "geo-sea-blur", filterUnits: "userSpaceOnUse", x: r1(seaA - 40), y: r1(ocTop - 40), width: r1(W - seaA + 80), height: 140 },
      tag("feGaussianBlur", { stdDeviation: 3.5 })));
    fdefs.push(tag("linearGradient", { id: "geo-sea-depth", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(ocTop + 30), x2: 0, y2: r1(ocTop + 180) },
      tag("stop", { offset: 0, class: "geo-sea-d0" }) + tag("stop", { offset: 0.16, class: "geo-sea-d1" }) + tag("stop", { offset: 1, class: "geo-sea-d2" })));
    // the .ocean line's glints, the short strokes under it, tile by tile
    var glintD = "";
    if (seaOn && m.glints) {
      for (var gx = m.oceanL + Math.floor((seaA - m.oceanL) / SEA_TILE) * SEA_TILE; gx < W + 10; gx += SEA_TILE) {
        glintD += m.glints.replace(/(-?\d*\.?\d+),(-?\d*\.?\d+)/g, function (all, a1, b1) { return r1(+a1 + gx) + "," + r1(+b1 + ocTop); });
      }
    }
    // the shading of round things, and the lights
    fdefs.push(tag("linearGradient", { id: "geo-cyl" },
      tag("stop", { offset: 0, class: "geo-cyl-0" }) + tag("stop", { offset: 0.3, class: "geo-cyl-1" }) + tag("stop", { offset: 0.58, class: "geo-cyl-2" }) + tag("stop", { offset: 1, class: "geo-cyl-3" })));
    fdefs.push(tag("linearGradient", { id: "geo-inner", x1: 0, y1: 0, x2: 0, y2: 1 },
      tag("stop", { offset: 0, class: "geo-inner-0" }) + tag("stop", { offset: 1, class: "geo-inner-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-flare-glow" }, tag("stop", { offset: 0, class: "geo-glow-0" }) + tag("stop", { offset: 1, class: "geo-glow-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-halo" },
      tag("stop", { offset: 0, class: "geo-halo-0" }) + tag("stop", { offset: 0.45, class: "geo-halo-1" }) + tag("stop", { offset: 1, class: "geo-halo-2" })));
    fdefs.push(tag("radialGradient", { id: "geo-lampglow" }, tag("stop", { offset: 0, class: "geo-lg-0" }) + tag("stop", { offset: 0.35, class: "geo-lg-1" }) + tag("stop", { offset: 1, class: "geo-lg-2" })));
    fdefs.push(tag("radialGradient", { id: "geo-lampglow-red" }, tag("stop", { offset: 0, class: "geo-lr-0" }) + tag("stop", { offset: 1, class: "geo-lr-1" })));
    fdefs.push(tag("linearGradient", { id: "geo-beam", x1: 0, y1: 0, x2: 0, y2: 1 }, tag("stop", { offset: 0, class: "geo-beam-0" }) + tag("stop", { offset: 1, class: "geo-beam-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-ray", cx: 0.5, cy: 0.5, r: 0.5, fx: 0.5, fy: 0.1 }, tag("stop", { offset: 0, class: "geo-ray-0" }) + tag("stop", { offset: 1, class: "geo-ray-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-spot" }, tag("stop", { offset: 0, class: "geo-spot-0" }) + tag("stop", { offset: 1, class: "geo-spot-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-flare-light" }, tag("stop", { offset: 0, class: "geo-fl-0" }) + tag("stop", { offset: 0.4, class: "geo-fl-1" }) + tag("stop", { offset: 1, class: "geo-fl-2" })));

    /* the platform's light: a warm glow round it, floodlights from under its
       deck down onto the water, where they make bright patches, and on down
       into it as faint rays; small lamps here and there; and the flare's
       flickering light, with its reflection under it in the water */
    var floods = rig.lamps.filter(function (lp) { return lp.kind === "flood"; });
    var rays = "", beams = "", spotsSvg = "", glows = "";
    floods.forEach(function (lp, q) {
      var yw = calmY(lp.x), lean = (q - 1.5) * 4 * s;
      beams += "M" + r1(lp.x - 1.4 * s) + "," + r1(lp.y) + " L" + r1(lp.x + 1.4 * s) + "," + r1(lp.y) + " L" + r1(lp.x + 9 * s) + "," + r1(yw + 1) + " L" + r1(lp.x - 9 * s) + "," + r1(yw + 1) + "Z";
      rays += tag("ellipse", { class: "geo-ray", cx: r1(lp.x + lean * 0.3), cy: r1(yw + 22 * s), rx: r1(10 * s), ry: r1(34 * s) });
      spotsSvg += tag("ellipse", { class: "geo-spot", cx: r1(lp.x), cy: r1(yw), rx: r1(13 * s), ry: r1(3.2 * s) });
    });
    rig.lamps.forEach(function (lp) {
      if (lp.kind === "flood" || lp.kind === "inner") return;
      var red = lp.kind === "red", gr = (red ? 5 : 4.2) * s;
      glows += tag("circle", { class: "geo-lampglow" + (red ? " is-red" : ""), cx: r1(lp.x), cy: r1(lp.y), r: r1(gr) }) +
        tag("circle", { class: "geo-bulb" + (red ? " is-red" : ""), cx: r1(lp.x), cy: r1(lp.y), r: r1(Math.max(0.6, 0.75 * s)) });
    });
    rig.lamps.forEach(function (lp) {
      if (lp.kind === "inner") glows += tag("ellipse", { class: "geo-lampglow is-inner", cx: r1(lp.x), cy: r1(lp.y), rx: r1(14 * s), ry: r1(5 * s) });
      if (lp.kind === "flood") glows += tag("circle", { class: "geo-lampglow", cx: r1(lp.x), cy: r1(lp.y + 0.6 * s), r: r1(4.4 * s) }) +
        tag("rect", { class: "geo-bulb", x: r1(lp.x - 1.3 * s), y: r1(lp.y), width: r1(2.6 * s), height: r1(Math.max(0.8, 0.9 * s)) });
    });
    // (the flare's reflection: a soft glow on the water under it, and a few
    // short streaks of light below that)
    var fx0 = rig.flare.x, fyW = calmY(fx0), refl = "";
    for (k = 0; k < 3; k++) {
      var hw = (5.5 - k * 1.6) * s, ry0 = fyW + (4 + k * 5) * s;
      refl += "M" + r1(fx0 - hw) + "," + r1(ry0) + " h" + r1(2 * hw);
    }
    var halo = tag("ellipse", { class: "geo-halo", cx: r1(xp + 6 * s), cy: r1(SURFY - 46 * s), rx: r1(138 * s), ry: r1(104 * s) });
    var flareLight = tag("g", { class: "geo-flare-light" },
      tag("circle", { cx: r1(fx0), cy: r1(rig.flare.y), r: r1(46 * s), fill: "url(#geo-flare-light)" }) +
      tag("ellipse", { class: "geo-spot", cx: r1(fx0), cy: r1(fyW + 1), rx: r1(11 * s), ry: r1(2.6 * s) }) +
      tag("path", { class: "geo-reflect", d: refl, "stroke-width": r1(Math.max(0.9, 1.2 * s)) }));
    var bl2 = boat.lamps.map(function (lp) { return tag("circle", { class: "geo-lampglow", cx: r1((lp[0] + DEP[0] * lp[2]) * s), cy: r1((lp[1] + DEP[1] * lp[2]) * s), r: r1(3.6 * s) }); }).join("");

    // the sea's own stretch of line, its water, and the drops of spray
    var seaSvg = tag("g", { class: "geo-sea", mask: "url(#geo-sea-fade)" },
      tag("path", { class: "geo-sea-glint", d: glintD || null }) +
      tag("use", { href: "#geo-sea-line", class: "geo-sea-glow", filter: "url(#geo-sea-blur)" }) +
      tag("use", { href: "#geo-sea-line", class: "geo-sea-ln" }));
    var waterSvg = tag("path", { class: "geo-sea-water", mask: "url(#geo-water-fade)" });
    var poseT = "translate(" + r1(xb) + " " + r1(by) + ") rotate(" + r1(bp) + ")";
    var shipWet = tag("g", { class: "geo-ship is-wet", "clip-path": "url(#geo-below)" }, tag("g", { class: "geo-ship-pose", transform: poseT }, boat.svg));
    var shipDry = tag("g", { class: "geo-ship", "clip-path": "url(#geo-above)" }, tag("g", { class: "geo-ship-pose", transform: poseT }, boat.svg + tag("g", { class: "geo-lights" }, bl2)));

    // fish swim in the water beside the text, and crabs walk on the seabed
    var water = { top: SURFY + 16, bottom: function (xx) { return seabedAt(xx) - 8; } };
    var regions = [];
    if (leftRoom > 150) regions.push({ l: 14, r: leftRoom - 26, side: "left" });
    regions.push({ l: Q.r + 26, r: W - 12, side: "right" });

    // the bit is as wide as the hole it cuts (BIT_W across its cones), a
    // touch more so that it can still be made out
    var bitSz = hw2.map(function (w) { return w * 1.12 / BIT_W; });
    front.push(tag("defs", {}, fdefs.join("")));
    front.push(oil);
    front.push(tag("g", { class: "geo-breaks", mask: "url(#geo-mask-line)" },
      tag("path", { class: "geo-fault", d: faultD }) + tag("path", { class: "geo-frac", d: frac })));
    front.push(tag("g", { class: "geo-well" }, well + tag("g", { class: "geo-bit" }, tag("g", { class: "geo-bit-size" }, bitSvg()))));
    front.push(tag("g", { class: "geo-fish-back" }));
    front.push(tag("g", { class: "geo-glow-back" }, halo + tag("g", { class: "geo-rays" }, rays)));
    front.push(waterSvg);
    front.push(tag("g", { class: "geo-legs is-wet", "clip-path": "url(#geo-below)" }, rig.legs));
    front.push(shipWet);
    front.push(rig.berm);
    front.push(seaSvg);
    front.push(tag("g", { class: "geo-legs", "clip-path": "url(#geo-above)" }, rig.legs));
    front.push(rig.top);
    front.push(shipDry);
    front.push(tag("g", { class: "geo-lights" },
      tag("path", { class: "geo-beam", d: beams }) + spotsSvg + glows + flareLight));
    front.push(tag("g", { class: "geo-spray" }));
    front.push(tag("g", { class: "geo-fish-front" }));
    front.push(tag("g", { class: "geo-crabs" }));
    front.push(tag("g", { class: "geo-oil-labels" }, oilLabels));
    frontSvg.innerHTML = front.join("");

    // the .ocean drawing leaves out its line and water right of the text
    if (m.oceanEl) {
      if (seaOn) m.oceanEl.style.setProperty("--ocean-r", "transparent");
      else m.oceanEl.style.removeProperty("--ocean-r");
    }
    var seaState = !seaOn ? null : {
      l: seaL, r: seaR, xs: sxs, base: sbase, env: senv, ys: new Float64Array(sxs.length), x0: sxs[0], k0: k0, k1: k1,
      // the calm line outside the stretch where the waves run
      lineA: sbase.slice(0, k0).map(function (yy, q) { return xy([sxs[q], yy]); }).join(" L"),
      lineB: sbase.slice(k1 + 1).map(function (yy, q) { return xy([sxs[k1 + 1 + q], yy]); }).join(" L"),
      // and left of the drawn line, for the cuts above and below it
      left: calmLine(-20, sxs[0] - 4, 8),
      lineEl: frontSvg.querySelector("#geo-sea-line"), waterEl: frontSvg.querySelector(".geo-sea-water"),
      aboveEl: frontSvg.querySelector(".geo-cut-above"), belowEl: frontSvg.querySelector(".geo-cut-below"),
      poses: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-ship-pose")),
      spots: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-spot")).map(function (el) { return { el: el, x: parseFloat(el.getAttribute("cx")) }; }),
      rays: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-ray")),
      halo: frontSvg.querySelector(".geo-halo"), flare: frontSvg.querySelector(".geo-flare-light"),
      sprayG: frontSvg.querySelector(".geo-spray"),
      bx: xb, by: by, bp: bp, hullX: hullU.map(function (hu) { return xb + hu * s; }), bowX: xb + 45 * s,
      legX: LEGS.filter(function (lg) { return !lg[1]; }).map(function (lg) { return xp + (lg[0] + LEG_R) * s; }),
      bottom: ocTop + 186, H: H, W: W, u: u, s: s,
      t: 0, waves: [], next: 1.5 + Math.random() * 1.5, heave: 0, hv: 0, pitch: 0, pv: 0, drops: []
    };

    built = {
      W: W, H: H, s: s, u: u, xp: xp, xw: xw, xc: xCrest, S: S, SURFY: SURFY,
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt, lengthAtY: lengthAtY, ySea: ySea,
      docTop: docOffset(scene).y,
      yEkLen: lengthAtY(at(tops[EK], xCrest + 4) - 2), bitSz: bitSz,
      tops: tops, at: at, unitAt: function (yy, xx) { for (var q = NU - 1; q >= 0; q--) if (yy >= at(tops[q], xx)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rig.feet, crabSkip: seabedLabel, sea: seaState,
      holes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-hole")),
      pipes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-pipe")),
      bit: frontSvg.querySelector(".geo-bit"),
      bitSize: frontSvg.querySelector(".geo-bit-size"),
      bitShake: frontSvg.querySelector(".geo-bit-shake"),
      wheels: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-bit-wheel"))
    };

    // the well stays drilled as far as it was; from there on it follows the
    // reader down the page
    drillLen = drillShare * total;
    drillGoalLen = drillLen;
    if (drillState === 2 || calm.matches) finishDrill();
    else showDrill(drillLen, 0);

    makeLife();
    seaFrame(0);
    watchScene();
  }

  /* ── the platform and the supply boat, drawn a little in 3D: each module
       is a box seen from the front, with its top and its right-hand side in
       view, and the round legs and tanks are shaded as cylinders. In their
       own units (s px each): x from the middle, y from the sea surface,
       upwards negative; z is how far into the picture a thing stands ── */
  var DEP = [0.46, -0.3];   // the way into the picture, per unit of depth
  function drafter(x0, y0, s) {
    var o = {};
    o.X = function (a) { return r1(x0 + a * s); };
    o.Y = function (b) { return r1(y0 + b * s); };
    o.P = function (a, b, z) { z = z || 0; return o.X(a + DEP[0] * z) + "," + o.Y(b + DEP[1] * z); };
    // a box from (u0, v0) to (u1, v1) on its front face, dep deep, its
    // front face z0 into the picture
    o.box = function (cls, u0, v0, u1, v1, dep, z0) {
      var z1 = (z0 || 0) + dep, P = o.P;
      return tag("g", { class: "geo-box " + cls },
        tag("path", { class: "t", d: "M" + P(u0, v0, z0) + " L" + P(u0, v0, z1) + " L" + P(u1, v0, z1) + " L" + P(u1, v0, z0) + "Z" }) +
        tag("path", { class: "sd", d: "M" + P(u1, v0, z0) + " L" + P(u1, v0, z1) + " L" + P(u1, v1, z1) + " L" + P(u1, v1, z0) + "Z" }) +
        tag("path", { class: "f", d: "M" + P(u0, v0, z0) + " L" + P(u1, v0, z0) + " L" + P(u1, v1, z0) + " L" + P(u0, v1, z0) + "Z" }));
    };
    // an upright cylinder at u, z: from v0 (its top, with a lid) down to v1
    o.cyl = function (cls, uu, v0, v1, rr, z) {
      var c = uu + DEP[0] * (z || 0), vt = v0 + DEP[1] * (z || 0), vb = v1 + DEP[1] * (z || 0);
      var xa = o.X(c - rr), w = r1(2 * rr * s), yt = o.Y(vt), h = r1((vb - vt) * s);
      return tag("g", { class: "geo-cyl " + cls },
        tag("rect", { class: "f", x: xa, y: yt, width: w, height: h }) +
        tag("rect", { class: "geo-cyl-shade", x: xa, y: yt, width: w, height: h }) +
        tag("ellipse", { class: "t", cx: o.X(c), cy: yt, rx: r1(rr * s), ry: r1(rr * 0.34 * s) }));
    };
    return o;
  }

  // the platform: four round legs standing on the seabed (two in front, two
  // further back), a cellar deck and a main deck with the space between
  // them lit from inside, and on the main deck a process module, tanks and
  // exhaust stacks, the drill floor and its derrick over the well, the
  // living quarters with a helideck on the roof, a crane over the supply
  // boat, lifeboats, and a flare boom whose flame always burns. Its legs are
  // returned apart from the rest (they are drawn twice: dimmed under the
  // water, plain above it), and so are its lamps.
  var LEGS = [[-28, 24], [28, 24], [-28, 0], [28, 0]], LEG_R = 7.4;
  function platform(xp, sy, seabedAt, s) {
    var dr = drafter(xp, sy, s), X = dr.X, Yv = dr.Y, P = dr.P, box = dr.box, cyl = dr.cyl, q;
    var lamps = [];
    function lamp(uu, vv, z, kind) { lamps.push({ x: xp + (uu + DEP[0] * z) * s, y: sy + (vv + DEP[1] * z) * s, kind: kind }); }

    // the legs, the far pair first; each down into the seabed, with two
    // orange bands round it in the splash zone
    var legs = "", feet = [];
    LEGS.forEach(function (lg) {
      var c = lg[0] + DEP[0] * lg[1], dv = DEP[1] * lg[1];
      var xl = xp + (c - LEG_R) * s, xr = xp + (c + LEG_R) * s;
      var yT = sy + (-24 + dv) * s, yB = Math.max(seabedAt(xl), seabedAt(xr)) + 3;
      var w = r1(2 * LEG_R * s), xa = r1(xl);
      var band = "";
      [[-19, -16], [-10, -7]].forEach(function (bd) { band += "M" + xa + "," + Yv(bd[0] + dv) + " h" + w + " V" + Yv(bd[1] + dv) + " h" + r1(-2 * LEG_R * s) + "Z"; });
      legs += tag("g", { class: "geo-leg" + (lg[1] ? " is-far" : "") },
        tag("rect", { class: "geo-leg-body", x: xa, y: r1(yT), width: w, height: r1(yB - yT) }) +
        tag("path", { class: "geo-leg-band", d: band }) +
        tag("rect", { class: "geo-cyl-shade", x: xa, y: r1(yT), width: w, height: r1(yB - yT) }));
      feet.push({ x: (xl + xr) / 2, y: yB - 3, far: !!lg[1] });
    });
    // the conductors down the middle, the well's own in front
    var cond = "";
    [-2, 4, 10].forEach(function (cu) { cond += " M" + P(cu, -30, 12) + " L" + X(cu + DEP[0] * 12) + "," + r1(seabedAt(xp + cu * s) + 2); });
    legs = tag("path", { class: "geo-conductor", d: cond }) + legs;

    // rock dumped round the feet of the legs against scour
    var RS = rng(31), stones = "", hi = "";
    feet.forEach(function (ft) {
      if (ft.far) return;
      for (q = 0; q < 7; q++) {
        var sx = ft.x + (q - 3) * 2.6 * s + (RS() - 0.5) * 1.4 * s, rx = (2.1 + RS() * 1.5) * s, ry = rx * (0.55 + RS() * 0.2);
        var sy0 = seabedAt(sx) + 1.2 - ry * (0.5 + 0.35 * (1 - Math.abs(q - 3) / 3));
        stones += "M" + r1(sx - rx) + "," + r1(sy0) + "a" + r1(rx) + "," + r1(ry) + " 0 1 0 " + r1(2 * rx) + ",0a" + r1(rx) + "," + r1(ry) + " 0 1 0 " + r1(-2 * rx) + ",0Z";
        hi += "M" + r1(sx - rx * 0.6) + "," + r1(sy0 - ry * 0.35) + "q" + r1(rx * 0.5) + "," + r1(-ry * 0.55) + " " + r1(rx * 1.1) + "," + r1(-ry * 0.1);
      }
    });
    var berm = tag("g", { class: "geo-berm" }, tag("path", { class: "geo-stone", d: stones }) + tag("path", { class: "geo-stone-hi", d: hi }));

    var top = "";
    // the flare boom, out to the left, a lattice of two chords
    var fu0 = -48, fv0 = -41, fa = 32 * Math.PI / 180, fl = 54;
    var ftu = fu0 - Math.cos(fa) * fl, ftv = fv0 - Math.sin(fa) * fl;
    var boomF = "M" + P(fu0, fv0) + " L" + P(ftu, ftv) + " M" + P(fu0 + 2, fv0 - 5) + " L" + P(ftu, ftv - 1.2);
    for (q = 1; q < 9; q++) {
      var fz = q / 9, fz2 = (q - 0.5) / 9;
      boomF += " M" + P(fu0 + (ftu - fu0) * fz, fv0 + (ftv - fv0) * fz) + " L" + P(fu0 + 2 * (1 - fz2) + (ftu - fu0) * fz2, fv0 - 5 * (1 - fz2) + (ftv - 1.2 - fv0) * fz2);
    }
    top += tag("path", { class: "geo-flare-boom", d: boomF });
    // the cellar deck; between it and the main deck the plant, lit from
    // inside, behind posts and cross-braces
    top += box("is-deck2", -44, -30, 44, -24, 30);
    top += tag("path", { class: "geo-inner", d: "M" + P(-42, -39) + " L" + P(42, -39) + " L" + P(42, -30) + " L" + P(-42, -30) + "Z" });
    var inner = "";
    [[-34, -36, 8, 4], [-20, -37, 6, 5.5], [-4, -35.5, 10, 3], [12, -37, 7, 5], [30, -36.5, 6, 4.5]].forEach(function (k2) {
      inner += "M" + P(k2[0], k2[1]) + " h" + r1(k2[2] * s) + " v" + r1(k2[3] * s) + " h" + r1(-k2[2] * s) + "Z";
    });
    top += tag("path", { class: "geo-inner-kit", d: inner });
    var truss = "";
    for (q = 0; q <= 6; q++) truss += " M" + P(-42 + 14 * q, -30) + " L" + P(-42 + 14 * q, -39);
    for (q = 0; q < 6; q++) truss += " M" + P(-42 + 14 * q, -30) + " L" + P(-28 + 14 * q, -39) + " M" + P(-28 + 14 * q, -30) + " L" + P(-42 + 14 * q, -39);
    top += tag("path", { class: "geo-truss", d: truss });
    [-30, -6, 18].forEach(function (lu) { lamp(lu, -33.5, 0, "inner"); });
    // lifeboats, orange, under the main deck below the living quarters
    function capsule(cu, cv) {
      var w = 6.4 * s, rr = 1.7 * s;
      return "M" + P(cu, cv) + " h" + r1(w) + " a" + r1(rr) + "," + r1(rr) + " 0 0 1 0," + r1(2 * rr) + " h" + r1(-w) + " a" + r1(rr) + "," + r1(rr) + " 0 0 1 0," + r1(-2 * rr) + "Z";
    }
    top += tag("path", { class: "geo-lifeboat", d: capsule(24, -38.6) + capsule(34, -38.6) });
    top += box("is-deck", -48, -42, 48, -39, 30);
    // floodlights under the cellar deck, and at the main deck's corners
    [-36, -12, 12, 36].forEach(function (lu) { lamp(lu, -24, 0, "flood"); });
    lamp(-47, -42.5, 0, "dot"); lamp(47, -42.5, 0, "dot");

    // the plant on the left: tanks and exhaust stacks behind, the process
    // module in front, with pipes along it, and a grey module beside it
    top += cyl("is-tank", -40, -66, -42, 3.4, 16) + cyl("is-tank", -31, -63, -42, 3, 18);
    top += cyl("is-stack", -16, -77, -42, 1.9, 22) + cyl("is-stack", -10.5, -73, -42, 1.9, 22);
    top += box("is-proc", -46, -58, -24, -42, 18, 3);
    top += tag("path", { class: "geo-pipes", d: "M" + P(-45, -53, 3) + " L" + P(-25, -53, 3) + " M" + P(-45, -50, 3) + " L" + P(-25, -50, 3) + " M" + P(-38, -58, 3) + " L" + P(-38, -42, 3) + " M" + P(-31, -58, 3) + " L" + P(-31, -42, 3) });
    top += box("is-mod", -24, -51, -11, -42, 15, 6);
    // the drill floor on its substructure, and the derrick over the well:
    // a tapering lattice, its far side faint behind
    top += box("is-floor", -9, -55, 17, -42, 18, 5);
    top += box("is-dfloor", -6, -61, 14, -55, 13, 7);
    var dz = 9, b0 = -61, b1 = -121, h0 = 8.4, h1 = 2.5, cu = 4, stp = (b1 - b0) / 9;
    var der = "M" + P(cu - h0, b0, dz) + " L" + P(cu - h1, b1, dz) + " M" + P(cu + h0, b0, dz) + " L" + P(cu + h1, b1, dz);
    for (q = 0; q < 9; q++) {
      var d0 = b0 + stp * q, d1 = d0 + stp, f0 = q / 9, f1 = (q + 1) / 9;
      var la = cu - h0 + (h0 - h1) * f0, ra = cu + h0 - (h0 - h1) * f0, lb = cu - h0 + (h0 - h1) * f1, rb = cu + h0 - (h0 - h1) * f1;
      der += " M" + P(la, d0, dz) + " L" + P(ra, d0, dz) + (q % 2 ? " M" + P(la, d0, dz) + " L" + P(rb, d1, dz) : " M" + P(ra, d0, dz) + " L" + P(lb, d1, dz));
    }
    top += tag("path", { class: "geo-derrick is-far", d: "M" + P(cu - h0, b0, dz + 9) + " L" + P(cu - h1, b1, dz + 5) + " M" + P(cu + h0, b0, dz + 9) + " L" + P(cu + h1, b1, dz + 5) });
    top += tag("path", { class: "geo-derrick", d: der });
    top += box("is-floor", cu - 4.6, -99, cu + 4.6, -97.6, 5, dz);
    top += box("is-floor", cu - 3.4, b1 - 4.5, cu + 3.4, b1, 6, dz);
    lamp(cu, -80, dz, "dot"); lamp(cu, -104, dz, "dot"); lamp(cu, b1 - 6.2, dz, "red");

    // the living quarters, their windows lit, and the helideck on the roof
    top += box("is-lq", 18, -72, 44, -42, 20, 3);
    top += tag("path", { class: "geo-lq-band", d: "M" + P(18, -72, 3) + " L" + P(44, -72, 3) + " L" + P(44, -69.6, 3) + " L" + P(18, -69.6, 3) + "Z" });
    var win = "";
    [-66, -61, -56, -51, -46.5].forEach(function (wy) { for (var wx = 20.4; wx < 42; wx += 3.3) win += "M" + P(wx, wy, 3) + " h" + r1(1.9 * s) + " v" + r1(1.7 * s) + " h" + r1(-1.9 * s) + "Z"; });
    top += tag("path", { class: "geo-windows", d: win });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(19, -72, 3) + " L" + P(16, -76) + " M" + P(43, -72, 3) + " L" + P(48, -76) });
    top += box("is-heli", 13, -77.4, 49, -75.8, 26);
    var hc = [31, -77.4], ring = [];
    for (q = 0; q <= 24; q++) {
      var an = q / 24 * 2 * Math.PI;
      ring.push(P(hc[0] + 7.4 * Math.cos(an), hc[1], 13 + 7.4 * Math.sin(an) * 1.55));
    }
    top += tag("path", { class: "geo-heli-ring", d: "M" + ring.join(" L") + "Z", "stroke-width": r1(1.1 * s) });
    lamp(13.5, -77.6, 0, "dot"); lamp(48.5, -77.6, 0, "dot");

    // the crane at the near corner, on its pedestal, its boom up and out
    // over the supply boat
    top += cyl("is-crane", 47, -53, -42, 2.1, 2);
    top += box("is-crane", 42.6, -59.5, 51.4, -53, 6);
    var c0u = 48, c0v = -57, ang = 47 * Math.PI / 180, bl = 50;
    var btu = c0u + Math.cos(ang) * bl, btv = c0v - Math.sin(ang) * bl;
    var nx = Math.sin(ang) * 1.6, ny = Math.cos(ang) * 1.6;
    var boom = "M" + P(c0u - nx, c0v - ny) + " L" + P(btu, btv) + " M" + P(c0u + nx, c0v + ny) + " L" + P(btu, btv);
    for (q = 1; q < 9; q++) {
      var fq = q / 9, fq2 = (q + 0.5) / 9;
      boom += " M" + P(c0u - nx * (1 - fq) + (btu - c0u) * fq, c0v - ny * (1 - fq) + (btv - c0v) * fq) + " L" + P(c0u + nx * (1 - fq2) + (btu - c0u) * fq2, c0v + ny * (1 - fq2) + (btv - c0v) * fq2);
    }
    top += tag("path", { class: "geo-crane", d: boom });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(btu, btv) + " L" + P(btu, btv + 30) + " M" + P(btu - 1, btv + 30) + " q" + r1(s) + "," + r1(2 * s) + " " + r1(2 * s) + ",0" });
    lamp(btu, btv - 1, 0, "red");

    // the flame at the flare's tip: an outer flame, its bright core, and a
    // soft glow round it
    var flame = tag("g", { class: "geo-flare", transform: "translate(" + X(ftu) + " " + Yv(ftv) + ") scale(" + r1(s * 100) / 100 + ")" },
      tag("circle", { class: "geo-flare-glow", cx: -0.5, cy: -8, r: 13, fill: "url(#geo-flare-glow)" }) +
      tag("path", { class: "geo-flame", d: "M0,0 C-4.6,-2.6 -5.4,-9.6 -1.8,-16.6 C-1.2,-12 2.2,-10.6 1.6,-6.8 C3.4,-8.2 4.2,-10.4 3.8,-12.6 C6.8,-7.4 5.2,-1.6 0,0 Z" }) +
      tag("path", { class: "geo-flame-core", d: "M0.2,-0.4 C-2.4,-2.2 -2.6,-5.8 -0.8,-9.4 C0,-6.6 1.8,-5.8 1.4,-3.4 C2.4,-4.2 2.8,-5.6 2.6,-6.8 C3.8,-3.8 2.8,-1 0.2,-0.4 Z" }));

    return {
      legs: legs, berm: berm, top: tag("g", { class: "geo-rig" }, top + flame), lamps: lamps,
      flare: { x: xp + ftu * s, y: sy + (ftv - 8) * s },
      feet: feet.map(function (ft) { return ft.x; }),
      l: xp + (ftu - 8) * s, r: xp + (btu + 2) * s, deckY: sy - 30 * s
    };
  }

  // the supply boat, after a platform supply vessel: a red hull with a white
  // stripe, its bow to the right with a high forecastle, the yellow
  // superstructure forward with the bridge and its wide windows, a mast,
  // and a long, low cargo deck aft (towards the platform) with containers
  // on it. Drawn round 0,0, where its waterline meets its middle; it is
  // placed, and rides the waves, by a transform.
  var BOAT = { u0: -46, u1: 48, keel: 5.4, beam: 11 };
  function supplyBoat(s) {
    var dr = drafter(0, 0, s), X = dr.X, Yv = dr.Y, P = dr.P, box = dr.box, Bm = BOAT.beam;
    // its outline: the sheer (the top edge of its side) from the stern to
    // the bow, then the stem, the keel and the transom
    var sheer = [[-46, -6.3], [0, -6.3], [3.2, -6.5], [5.4, -11.2], [9, -11.6], [40, -12], [48.4, -14]];
    var hull = "M" + P(-46, -6.3) + " L" + P(0, -6.3) + " C" + P(2.6, -6.3) + " " + P(3.2, -11.2) + " " + P(6.2, -11.4) +
      " L" + P(40, -12) + " L" + P(48.4, -14) + " C" + P(46.6, -6) + " " + P(45.6, -1.2) + " " + P(44, 1.4) +
      " C" + P(41.6, 4.6) + " " + P(36, 5.4) + " " + P(30, 5.4) + " L" + P(-40, 5.4) +
      " C" + P(-43.6, 5.4) + " " + P(-45.6, 3) + " " + P(-46, 0.4) + "Z";
    // the deck seen from a little above: the aft deck inside its bulwark,
    // and the forecastle's deck
    var deckAft = "M" + P(-46, -6.3) + " L" + P(-46, -6.3, Bm) + " L" + P(1.4, -6.3, Bm) + " L" + P(1.4, -6.3) + "Z";
    var deckFwd = "M" + P(5.6, -11.3) + " L" + P(5.6, -11.3, Bm) + " L" + P(40, -12, Bm) + " L" + P(47.2, -13.7, Bm * 0.3) + " L" + P(48.4, -14) + " L" + P(40, -12) + "Z";
    var farWall = "M" + P(-46, -6.3, Bm) + " L" + P(-46, -8.2, Bm) + " L" + P(1.4, -8.2, Bm) + " L" + P(4.6, -11.3, Bm) + " L" + P(5.6, -11.3, Bm) + " L" + P(1.4, -6.3, Bm) + "Z";
    var stripe = "M" + P(-43.5, -3.4) + " L" + P(43.2, -3.4) + " L" + P(43.8, -2.2) + " L" + P(-43.5, -2.2) + "Z" +
      "M" + P(9, -9.4) + " L" + P(44.6, -9.6) + " L" + P(45, -8.6) + " L" + P(9, -8.5) + "Z";
    var boot = "M" + P(-46, 1.6) + " L" + P(44.2, 1.6) + " C" + P(42.6, 4.6) + " " + P(36, 5.4) + " " + P(30, 5.4) + " L" + P(-40, 5.4) + " C" + P(-43.6, 5.4) + " " + P(-45.6, 3.6) + " " + P(-46, 1.6) + "Z";
    var rail = "M" + P(-46, -8.4) + " L" + P(1.2, -8.4);
    for (var q = -45; q <= 0; q += 3.5) rail += " M" + P(q, -8.4) + " L" + P(q, -6.3);
    var ship =
      tag("path", { class: "geo-hull-deck", d: deckAft }) +
      tag("path", { class: "geo-hull-wall", d: farWall }) +
      box("is-cargo-a", -42, -11.6, -33, -6.3, 7, 2) +
      box("is-cargo-b", -31, -10.6, -22.5, -6.3, 6, 3) +
      box("is-cargo-c", -20, -11, -12, -6.3, 7, 2) +
      box("is-cargo-a", -10, -9.8, -4, -6.3, 5, 4) +
      tag("path", { class: "geo-hull", d: hull }) +
      tag("path", { class: "geo-hull-boot", d: boot }) +
      tag("path", { class: "geo-hull-top", d: deckFwd }) +
      tag("path", { class: "geo-hull-stripe", d: stripe }) +
      tag("path", { class: "geo-steel is-thin geo-ship-rail", d: rail }) +
      // the superstructure: the deckhouse, the bridge over it, its roof,
      // a funnel behind, and the mast with its radar
      box("is-ship", 9, -18.6, 30, -11.6, 9, 1) +
      box("is-funnel", 4.6, -22, 8.6, -12, 4, 4) +
      box("is-ship", 11, -25, 33.4, -18.6, 8.5, 1.5) +
      box("is-ship-roof", 10.6, -26.2, 33.8, -25, 9.2, 1.2) +
      tag("path", { class: "geo-ship-windows", d: "M" + P(11.6, -23.4, 1.5) + " L" + P(33, -23.4, 1.5) + " L" + P(33, -20.8, 1.5) + " L" + P(11.6, -20.8, 1.5) + "Z" +
        (function () { var o2 = ""; for (var wx = 11; wx < 28; wx += 3) o2 += "M" + P(wx, -16.4, 1) + " h" + r1(1.6 * s) + " v" + r1(1.5 * s) + " h" + r1(-1.6 * s) + "Z"; return o2; })() }) +
      tag("path", { class: "geo-mast", d: "M" + P(20, -26.2, 5) + " L" + P(20, -37, 5) + " M" + P(16.4, -32.2, 5) + " L" + P(23.6, -32.2, 5) + " M" + P(18, -35, 5) + " L" + P(22, -35, 5) });
    return {
      svg: ship,
      // where its lights are, in its own units
      lamps: [[20, -37.6, 5, "dot"], [34, -24, 1.5, "dot"]]
    };
  }

  /* ── the sea surface: the .ocean drawing's line (its #ocean-surface path,
       one cubic curve every 20 px), as its height at each px of its 2400 px
       tile ── */
  var SEA_TILE = 2400;
  var seaTile = null;
  function seaProfile() {
    if (seaTile !== null) return seaTile;
    seaTile = false;
    var el = document.getElementById("ocean-surface");
    var nums = el && (el.getAttribute("d") || "").match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi);
    if (!nums || nums.length < 8) return seaTile;
    var px = [], py = [], x0 = +nums[0], y0 = +nums[1], i, k;
    px.push(x0); py.push(y0);
    for (i = 2; i + 5 < nums.length; i += 6) {
      var c1x = x0 + +nums[i], c1y = y0 + +nums[i + 1], c2x = x0 + +nums[i + 2], c2y = y0 + +nums[i + 3], ex = x0 + +nums[i + 4], ey = y0 + +nums[i + 5];
      for (k = 1; k <= 24; k++) {
        var t = k / 24, a = 1 - t;
        px.push(a * a * a * x0 + 3 * a * a * t * c1x + 3 * a * t * t * c2x + t * t * t * ex);
        py.push(a * a * a * y0 + 3 * a * a * t * c1y + 3 * a * t * t * c2y + t * t * t * ey);
      }
      x0 = ex; y0 = ey;
    }
    if (px[0] > 0 || px[px.length - 1] < SEA_TILE) return seaTile;
    var tl = new Float32Array(SEA_TILE), j = 0;
    for (i = 0; i < SEA_TILE; i++) {
      while (j < px.length - 2 && px[j + 1] < i) j++;
      var f = (i - px[j]) / ((px[j + 1] - px[j]) || 1);
      tl[i] = py[j] + (py[j + 1] - py[j]) * clamp(f, 0, 1);
    }
    seaTile = tl;
    return seaTile;
  }

  /* ── the sea round the platform and the boat: now and then a wave comes in
       from the open sea on the right, runs under the boat (it rises and
       falls, and pitches, and settles again; spray flies off its bow) and on
       past the platform's legs; in between, a gentle swell rocks the boat a
       little. The platform's lights flicker with the flare and breathe a
       little. With less motion asked for, it all holds still ── */
  function seaHeight(sea, x) {
    var d = 0, w, xi, q;
    for (q = 0; q < sea.waves.length; q++) {
      w = sea.waves[q];
      xi = (x - w.x) / w.sig;
      if (xi > -3.2 && xi < 3.2) d -= w.a * Math.exp(-w.age / 9) * Math.exp(-xi * xi) * Math.cos(1.5 * xi);
    }
    var uu = Math.max(0.75, sea.u);
    // the swell: long and low, so that the boat rises and falls on it more
    // than it rocks
    d += 0.9 * uu * Math.sin(x / (46 * uu) + sea.t * 1.25) + 0.22 * uu * Math.sin(x / (17 * uu) + sea.t * 2.3 + 1.1);
    return d;
  }
  function surfaceAt(sea, x) {
    var f = (x - sea.x0) / 2, q = Math.floor(f);
    if (q < 0 || q >= sea.xs.length - 1) return null;
    return sea.ys[q] + (sea.ys[q + 1] - sea.ys[q]) * (f - q);
  }
  function splash(sea, x, y, n, pow) {
    for (var q = 0; q < n; q++) {
      var uu = Math.max(0.75, sea.u);
      var el = document.createElementNS(NS, "circle");
      el.setAttribute("class", "geo-drop");
      sea.sprayG.appendChild(el);
      sea.drops.push({
        el: el, x: x + (Math.random() - 0.5) * 3 * uu, y: y - 0.5, age: 0, life: 0.7 + Math.random() * 0.5,
        vx: (Math.random() * 1.3 - 0.85) * 26 * uu, vy: -(34 + Math.random() * 34) * uu * pow, r: (0.5 + Math.random() * 0.55) * uu
      });
    }
  }
  function seaFrame(dt) {
    var b = built, sea = b && b.sea;
    if (!sea) return;
    var still = calm.matches, q, k, n = sea.xs.length;
    sea.t += dt;
    var t = sea.t;
    if (!still && dt > 0) {
      // a wave now and then, rising in from the right-hand end of the stretch
      sea.next -= dt;
      if (sea.next <= 0) {
        var uu = Math.max(0.8, sea.u);
        sea.waves.push({ x: sea.r - 4, px: sea.r - 4, a: (3 + Math.random() * 1.6) * uu, sig: 20 * uu, age: 0 });
        sea.next = 6.5 + Math.random() * 5;
      }
      for (q = sea.waves.length - 1; q >= 0; q--) {
        var w = sea.waves[q];
        w.px = w.x; w.x -= 44 * Math.max(0.8, sea.u) * dt; w.age += dt;
        if (w.x < sea.l - 4 * w.sig) { sea.waves.splice(q, 1); continue; }
        // spray where its crest meets the bow, and a little at each leg
        var amp = w.a * Math.exp(-w.age / 9);
        if (w.px > sea.bowX && w.x <= sea.bowX && amp > 1.2) {
          var bowY = surfaceAt(sea, sea.bowX);
          if (bowY != null) splash(sea, sea.bowX, bowY, 7, 1);
        }
        sea.legX.forEach(function (lx, i2) {
          if (w.px > lx && w.x <= lx && amp > 1.2) { var ly = surfaceAt(sea, lx); if (ly != null) splash(sea, lx, ly, 3, 0.6); }
        });
      }
    }
    // the line (calm but where the waves run), its water, and the cuts
    // above and below it
    var pts = [];
    if (!sea.ys[0]) for (k = 0; k < n; k++) sea.ys[k] = sea.base[k];
    for (k = sea.k0; k <= sea.k1; k++) {
      sea.ys[k] = sea.base[k] + (still ? 0 : sea.env[k] * seaHeight(sea, sea.xs[k]));
      pts.push(r1(sea.xs[k]) + "," + r1(sea.ys[k]));
    }
    var line = (sea.lineA ? sea.lineA + " L" : "") + pts.join(" L") + (sea.lineB ? " L" + sea.lineB : "");
    sea.lineEl.setAttribute("d", "M" + line);
    sea.waterEl.setAttribute("d", "M" + line + " L" + r1(sea.xs[n - 1]) + "," + r1(sea.bottom) + " L" + r1(sea.xs[0]) + "," + r1(sea.bottom) + "Z");
    var all = (sea.left.length ? sea.left.join(" L") + " L" : "") + line;
    sea.aboveEl.setAttribute("d", "M-20,-20 L" + all + " L" + (sea.W + 28) + ",-20Z");
    sea.belowEl.setAttribute("d", "M-20," + (sea.H + 20) + " L" + all + " L" + (sea.W + 28) + "," + (sea.H + 20) + "Z");

    // the boat: it follows the water under its hull, on a spring, so that it
    // lags a little behind, overshoots and settles
    var mx = 0, my = 0, mxx = 0, mxy = 0, nh = sea.hullX.length;
    for (q = 0; q < nh; q++) {
      var hx = sea.hullX[q], hy = (surfaceAt(sea, hx) || 0) - (sea.base[Math.round((hx - sea.x0) / 2)] || 0);
      mx += hx; my += hy; mxx += hx * hx; mxy += hx * hy;
    }
    var hT = my / nh, pT = Math.atan((mxy - mx * my / nh) / (mxx - mx * mx / nh)) * 180 / Math.PI * 0.4;
    if (still || dt <= 0) { if (still) { sea.heave = 0; sea.pitch = 0; sea.hv = 0; sea.pv = 0; } }
    else {
      var steps = Math.ceil(dt / 0.01), h = dt / steps, wh = 2 * Math.PI / 1.5, wp = 2 * Math.PI / 1.9;
      for (q = 0; q < steps; q++) {
        sea.hv += (wh * wh * (hT - sea.heave) - 2 * 0.32 * wh * sea.hv) * h; sea.heave += sea.hv * h;
        sea.pv += (wp * wp * (pT - sea.pitch) - 2 * 0.3 * wp * sea.pv) * h; sea.pitch += sea.pv * h;
      }
    }
    var pose = "translate(" + r1(sea.bx) + " " + (Math.round((sea.by + sea.heave) * 100) / 100) + ") rotate(" + (Math.round((sea.bp + sea.pitch) * 100) / 100) + ")";
    sea.poses.forEach(function (el) { el.setAttribute("transform", pose); });

    // the bright patches under the floodlights ride the water
    sea.spots.forEach(function (sp) { var yy = surfaceAt(sea, sp.x); if (yy != null) sp.el.setAttribute("cy", r1(yy)); });
    // the light: the flare's flickers, the rest breathes slowly
    var fl = still ? 0.9 : 0.84 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 15.3 + 2);
    var br = still ? 1 : 0.93 + 0.07 * Math.sin(t * 0.7);
    if (sea.flare) sea.flare.style.opacity = r1(fl * 100) / 100;
    if (sea.halo) sea.halo.style.opacity = r1(br * 100) / 100;
    sea.rays.forEach(function (el, i2) { el.style.opacity = still ? 0.85 : r1((0.75 + 0.25 * Math.sin(t * 0.45 + i2 * 1.7)) * 100) / 100; });

    // the spray: it flies up, falls back, and is gone when it meets the water
    for (q = sea.drops.length - 1; q >= 0; q--) {
      var dp = sea.drops[q];
      dp.age += dt; dp.vy += 190 * Math.max(0.75, sea.u) * dt; dp.x += dp.vx * dt; dp.y += dp.vy * dt;
      var sy2 = surfaceAt(sea, dp.x);
      if (still || dp.age > dp.life || (dp.vy > 0 && sy2 != null && dp.y > sy2)) { dp.el.parentNode.removeChild(dp.el); sea.drops.splice(q, 1); continue; }
      dp.el.setAttribute("cx", r1(dp.x)); dp.el.setAttribute("cy", r1(dp.y)); dp.el.setAttribute("r", r1(dp.r));
      dp.el.style.opacity = r1(Math.min(1, (dp.life - dp.age) / 0.3) * 100) / 100;
    }
  }

  /* ── the drilling: it follows the reader down the page ── */
  var drillLen = 0;          // how far the well is drilled (px along it)
  var drillGoalLen = 0;      // how far the reader has brought it (never less)
  var drillWait = 0;         // seconds the bit waits while casing goes in
  var drillMoving = false, oilShown = false, coneTurn = 0;
  var LOOK = 0.62;           // the bit drills down to this far down the window
  // how fast the bit cuts each unit (px a second): soft clay fast, chalk slowly
  var CUT = [320, 250, 170, 170, 170, 170, 110, 90, 110, 100, 100, 100, 100, 100, 100, 100];

  // the well drilled down to len: the open hole behind the bit, each casing
  // string run in once the bit has reached its shoe, and the bit itself
  function showDrill(len, dt) {
    var b = built;
    if (!b) return;
    b.holes.forEach(function (h) {
      var from = parseFloat(h.getAttribute("data-from")), to = parseFloat(h.getAttribute("data-to"));
      h.style.strokeDashoffset = r1(to - from + 2 - clamp(len - from, 0, to - from));
    });
    var sec = 1;
    b.pipes.forEach(function (p, k) {
      var at = parseFloat(p.getAttribute("data-at"));
      if (k === 0 || len >= at - 0.5) p.classList.add("is-set");
      if (len > at + 0.5 && k < 3) sec = k + 1;
    });
    var pnt = b.pointAt(Math.max(len, 0.01));
    var sz = b.bitSz[Math.min(3, sec)];
    b.bit.setAttribute("transform", "translate(" + r1(pnt[0]) + " " + r1(pnt[1]) + ") rotate(" + r1(pnt[2]) + ")");
    b.bitSize.setAttribute("transform", "scale(" + r1(sz * 100) / 100 + ")");
    // the cones turn, and the bit shakes a little, while it cuts
    if (dt > 0) {
      coneTurn = (coneTurn + dt * 420) % 360;
      b.wheels.forEach(function (w, q) { w.setAttribute("transform", "rotate(" + r1(coneTurn * CONES[q].dir) + ")"); });
      var t = performance.now() / 1000;
      b.bitShake.setAttribute("transform", "translate(" + r1(Math.sin(t * 41) * 0.25) + " " + r1(Math.sin(t * 53) * 0.2) + ") rotate(" + r1(Math.sin(t * 23) * 1.2) + ")");
    } else if (b.bitShake.hasAttribute("transform")) b.bitShake.removeAttribute("transform");
    if (len >= b.yEkLen && !oilShown) { oilShown = true; scene.classList.add("is-oil"); }
  }

  // how far down the reader has brought the well: to the depth that lies
  // LOOK of the way down the window, and never back up again
  function drillGoal() {
    var b = built;
    var sy = window.pageYOffset || root.scrollTop || 0, wh = window.innerHeight || root.clientHeight;
    var look = sy + LOOK * wh - b.docTop;
    // at the foot of the page the well goes all the way down, even when the
    // look line cannot reach the bottom of the hole
    if (sy + wh >= root.scrollHeight - 2 && look > b.ySea) drillGoalLen = b.total;
    else if (look > b.ySea) drillGoalLen = Math.max(drillGoalLen, b.lengthAtY(look));
    return drillGoalLen;
  }

  // one step of drilling: the bit cuts on towards the goal, easing off as
  // it gets there, and waits at each casing point while the casing goes in.
  // It says whether there is more to do.
  function stepDrill(dt) {
    var b = built;
    if (!b || drillState === 2) return false;
    var goal = drillGoal();
    if (drillLen >= b.total - 0.5 && drillWait <= 0) { finishDrill(); return false; }
    if (goal <= drillLen + 0.05 && drillWait <= 0) {
      if (drillMoving) { drillMoving = false; showDrill(drillLen, 0); }
      return false;
    }
    if (drillState === 0) { drillState = 1; scene.classList.add("is-drilling"); }
    var moved = 0;
    if (drillWait > 0) drillWait -= dt;
    else {
      var pnt = b.pointAt(drillLen);
      var v = CUT[clamp(b.unitAt(pnt[1], pnt[0]), 0, CUT.length - 1)] * (0.3 + 0.7 * smooth((goal - drillLen) / 90));
      var next = Math.min(goal, drillLen + v * dt);
      for (var k = 1; k < 3; k++) if (drillLen < b.shoes[k] && next >= b.shoes[k]) { next = b.shoes[k]; drillWait = 0.8; }
      moved = next - drillLen;
      drillLen = next;
    }
    drillMoving = moved > 0;
    showDrill(drillLen, drillMoving ? dt : 0);
    if (drillLen >= b.total - 0.5 && drillWait <= 0) finishDrill();
    return true;
  }

  function finishDrill() {
    drillState = 2;
    oilShown = true;
    drillMoving = false;
    scene.classList.remove("is-drilling");
    scene.classList.add("is-oil", "is-done");
    if (built) { drillLen = built.total; showDrill(built.total, 0); }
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
    var busy = stepDrill(dt);
    if (visible) { drawLife(dt); seaFrame(dt); }
    if (visible || busy) requestAnimationFrame(frame);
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
    if (!("IntersectionObserver" in window)) { visible = true; scene.classList.add("is-visible"); ensureRunning(); return; }
    sceneIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        // (the flame and the boat move only while they can be seen)
        scene.classList.toggle("is-visible", visible);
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
    root.classList.remove("geo-on");
    if (kSvg) { kSvg.setAttribute("hidden", ""); kSvg.innerHTML = ""; }
    var oc2 = we.querySelector(".ocean");
    if (oc2) oc2.style.removeProperty("--ocean-r");
    if (sceneIO) sceneIO.disconnect();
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
  // back on this page from another one, which the browser kept just as it
  // was: the well is drilled anew as the reader scrolls down
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    drillState = 0; drillLen = 0; drillGoalLen = 0; drillWait = 0; drillMoving = false; oilShown = false;
    scene.classList.remove("is-drilling", "is-oil", "is-done");
    built = null;
    lastSig = "";
    build();
  });
  if (phone.addEventListener) { phone.addEventListener("change", onMedia); calm.addEventListener("change", onMedia); }
  else if (phone.addListener) { phone.addListener(onMedia); calm.addListener(onMedia); }
})();
