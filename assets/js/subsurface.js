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
  // the basement: blocks of gneiss tilted on faults that dip east (about
  // 63 degrees), like a row of fallen dominoes. For each fault, where its
  // footwall's crest is (share of the width), the crest's depth under the
  // Zechstein's foot and the depth of the fault's foot, where it meets the
  // next block (both in 1/1600 of the width); each block's top rises
  // eastwards to the next crest. The deepest half-grabens reach down behind
  // Ta kontakt. RIFT_L and RIFT_R are the depths at the page's edges.
  var RIFT = [{ x: 0.245, d: 3, foot: 140 }, { x: 0.505, d: 40, foot: 135 }, { x: 0.665, d: 95, foot: 168 }];
  var RIFT_L = 52, RIFT_R = 22, RIFT_COT = 0.5;

  /* ── fossils: small line drawings centred on 0,0, r about their radius ── */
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
    var xp = xc + 36 * s, xw = xp + 4 * s;              // the platform, and its drilling slot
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

    /* the basement: tilted blocks and the faults between them (see RIFT),
       under the Zechstein's foot ZB. Each fault is a straight plane down
       from its crest; each block's top runs from the foot of the fault
       before it up to its crest, a little rounded and rough. */
    var ZB = reg[15];
    var rf = RIFT.map(function (f) {
      var cy = ZB + f.d * u, fy = ZB + f.foot * u;
      return { cx: f.x * W, cy: cy, fy: fy, fx: f.x * W + (fy - cy) * RIFT_COT };
    });
    // the blocks' tops as straight lines from (x0, y0) to (x1, y1)
    var blocks = [];
    for (i = 0; i <= rf.length; i++) {
      blocks.push({
        x0: i ? rf[i - 1].fx : -0.03 * W, y0: i ? rf[i - 1].fy : ZB + RIFT_L * u,
        x1: i < rf.length ? rf[i].cx : 1.03 * W, y1: i < rf.length ? rf[i].cy : ZB + RIFT_R * u
      });
    }
    function blockLine(bk, xx) { return bk.y0 + (bk.y1 - bk.y0) * (xx - bk.x0) / (bk.x1 - bk.x0); }
    function faultX(q, yy) { return rf[q].cx + (yy - rf[q].cy) * RIFT_COT; }
    var RR = rng(4747), rough = [RR() * 6.283, RR() * 6.283];
    function riftAt(xx) {
      for (var q = 0; q < rf.length; q++) {
        if (xx <= rf[q].cx) break;
        if (xx <= rf[q].fx) return rf[q].cy + (xx - rf[q].cx) / RIFT_COT;
      }
      var bk = blocks[q], t = clamp((xx - bk.x0) / (bk.x1 - bk.x0), 0, 1);
      // a block's top bulges a little, and its surface is worn and uneven
      return blockLine(bk, xx) - u * (6 * Math.sin(Math.PI * t) + 1.3 * Math.sin(xx / u / 11 + rough[0]) * Math.sin(xx / u / 37 + rough[1]));
    }
    // the hanging wall's top carried on under the footwall, which the
    // half-grabens' layers lean against
    function hangTop(xx) {
      for (var q = 0; q < rf.length; q++) if (xx <= rf[q].cx) break;
      return blockLine(blocks[q], xx);
    }
    var bsm = new Float64Array(N);
    for (i = 0; i < N; i++) bsm[i] = riftAt(xs[i]);
    // worn edges: the crests rounded off a little
    var bsm2 = new Float64Array(N);
    for (i = 0; i < N; i++) bsm2[i] = (bsm[Math.max(0, i - 1)] + 2 * bsm[i] + bsm[Math.min(N - 1, i + 1)]) / 4;

    var tops0 = [];
    for (k = 0; k <= NU; k++) {
      var arr = new Float64Array(N);
      for (i = 0; i < N; i++) {
        x = xs[i]; y = reg[k];
        if (k === 0) {
          // roughly straight, with patches of small sand ripples
          var patch = Math.max(0, Math.sin(x / u / 58 + ph[3]));
          y += wav(x, 0) + 0.55 * Math.sin(x / u * 0.62) * patch * patch;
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
      var p = [];
      for (var q = 0; q < N; q++) p.push([xs[q], lvl(kk, tops0[kk][q], tops0[kk + 1][q], f)]);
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

    /* the salt, flat and cartoonish: big facets in a few greys, lit from the
       upper left (its east flank in shade), and pale flow bands that follow
       its shape */
    defs.push(tag("clipPath", { id: "geo-salt-clip" }, tag("path", { d: bandPath(tl[SALT], tl[SALT + 1]) })));
    var saltF = { a: "", b: "", c: "", d: "" };
    (function () {
      var y0 = Infinity, y1 = -Infinity, q;
      for (q = 0; q < N; q++) { y0 = Math.min(y0, tops[SALT][q]); y1 = Math.max(y1, tops[SALT + 1][q]); }
      y0 -= 6; y1 += 6;
      var cw = 66 * u, ch = 32 * u;
      var cols = Math.ceil((W + 2 * cw) / cw) + 1, rows = Math.ceil((y1 - y0) / ch) + 1;
      var P = [];
      for (var rI = 0; rI <= rows; rI++) {
        var row = [];
        for (var cI = 0; cI <= cols; cI++) row.push([-cw + cI * cw + (hash2(rI + 300, cI) - 0.5) * 0.62 * cw, y0 + rI * ch + (hash2(cI + 500, rI) - 0.5) * 0.62 * ch]);
        P.push(row);
      }
      function tri(p, p2, p3, seed) {
        var cx = (p[0] + p2[0] + p3[0]) / 3;
        // how the salt's top slopes above it: > 0 where it falls to the east
        var sl = (at(tops[SALT], cx + 10) - at(tops[SALT], cx - 10)) / 20, h = hash2(seed, 11), key;
        if (sl > 0.16) key = h < 0.45 ? "c" : h < 0.8 ? "d" : "b";
        else if (sl < -0.16) key = h < 0.5 ? "a" : h < 0.7 ? "b" : null;
        else key = h < 0.24 ? "a" : h < 0.46 ? "b" : h < 0.6 ? "c" : null;
        if (key) saltF[key] += "M" + xy(p) + "L" + xy(p2) + "L" + xy(p3) + "Z";
      }
      for (rI = 0; rI < rows; rI++) for (cI = 0; cI < cols; cI++) {
        var p00 = P[rI][cI], p01 = P[rI][cI + 1], p10 = P[rI + 1][cI], p11 = P[rI + 1][cI + 1], sd = rI * 977 + cI + 41;
        if (hash2(sd, 3) < 0.5) { tri(p00, p10, p11, sd * 2); tri(p00, p11, p01, sd * 2 + 1); }
        else { tri(p00, p10, p01, sd * 2); tri(p10, p11, p01, sd * 2 + 1); }
      }
    })();
    fills.push(tag("g", { "clip-path": "url(#geo-salt-clip)" },
      ["a", "b", "c", "d"].map(function (key) { return tag("path", { class: "geo-salt-" + key, d: saltF[key] }); }).join("")));
    [[0, 0.035, "is-rim"], [0.12, 0.17, "is-light"], [0.36, 0.43, "is-dark"], [0.6, 0.65, "is-light"], [0.82, 0.88, "is-dark"]].forEach(function (t) {
      fills.push(tag("path", { class: "geo-salt-band " + t[2], d: fracBand(SALT, t[0], t[1]) }));
    });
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
    var fos = { shell: "", bone: "", boneLine: "", soft: "" };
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
          fos.shell += tag("path", { d: FOSSIL[kd[0]](r), transform: "translate(" + r1(xx) + " " + r1(yy) + ") rotate(" + r1(dipAt(kk, xx) + tip) + ")" + flip });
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
    // gently folded; at the same tilt in every block, but broken off at
    // each fault
    var TH = 24 * Math.PI / 180, dX = Math.cos(TH), dY = -Math.sin(TH), nX = Math.sin(TH), nY = Math.cos(TH);
    var gn = [];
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
      var xa = j ? rf[j - 1].fx : -14, xb = j < rf.length ? rf[j].cx : W + 14;
      var pg = [[xa, at0(tops0[NU], xa)]];
      for (i = 0; i < N; i++) if (xs[i] > xa && xs[i] < xb) pg.push([xs[i], tops0[NU][i]]);
      pg.push([xb, at0(tops0[NU], xb)]);
      pg.push(j < rf.length ? [faultX(j, YBOT), YBOT] : [W + 14, YBOT]);
      pg.push(j ? [faultX(j - 1, YBOT), YBOT] : [-14, YBOT]);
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
    var riftD = rf.map(function (f, q) { return "M" + r1(f.fx) + "," + r1(f.fy) + " L" + r1(faultX(q, YBOT)) + "," + r1(YBOT); }).join(" ");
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
    // the pipes get a little narrower each time
    var pw = [5.6 * u, 4.7 * u, 3.8 * u, 3]; for (i = 0; i < 4; i++) pw[i] = Math.max(pw[i], 2.4 + (3 - i) * 0.8);
    var hw2 = [pw[0] + 0.8, pw[1] + 0.7, pw[2] + 0.6, pw[3] + 0.5];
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

    // the platform: a steel jacket on the seabed, the deck and its modules;
    // the supply boat lies off its crane side
    var rigParts = platform(xp, SURFY, seabedAt, s);
    fdefs.push(tag("clipPath", { id: "geo-dry" }, tag("rect", { x: 0, y: 0, width: W, height: r1(SURFY) })));
    fdefs.push(tag("clipPath", { id: "geo-wet" }, tag("rect", { x: 0, y: r1(SURFY), width: W, height: r1(H - SURFY) })));
    fdefs.push(tag("radialGradient", { id: "geo-flare-glow" }, tag("stop", { offset: 0, class: "geo-glow-0" }) + tag("stop", { offset: 1, class: "geo-glow-1" })));

    // fish swim in the water beside the text, and crabs walk on the seabed
    var water = { top: SURFY + 16, bottom: function (xx) { return seabedAt(xx) - 8; } };
    var regions = [];
    if (leftRoom > 150) regions.push({ l: 14, r: leftRoom - 26, side: "left" });
    regions.push({ l: Q.r + 26, r: W - 12, side: "right" });

    var bitScale = clamp(0.9 * u, 0.66, 1.15);
    front.push(tag("defs", {}, fdefs.join("")));
    front.push(oil);
    front.push(tag("g", { class: "geo-breaks", mask: "url(#geo-mask-line)" },
      tag("path", { class: "geo-fault", d: faultD }) + tag("path", { class: "geo-frac", d: frac })));
    front.push(tag("g", { class: "geo-well" }, well + tag("g", { class: "geo-bit" }, tag("g", { class: "geo-bit-size" }, bitSvg()))));
    front.push(tag("g", { class: "geo-fish-back" }));
    front.push(rigParts.svg);
    front.push(supplyBoat(xp + 104 * s, SURFY, s));
    front.push(tag("g", { class: "geo-fish-front" }));
    front.push(tag("g", { class: "geo-crabs" }));
    front.push(tag("g", { class: "geo-oil-labels" }, oilLabels));
    frontSvg.innerHTML = front.join("");

    built = {
      W: W, H: H, s: s, u: u, xp: xp, xw: xw, xc: xCrest, S: S, SURFY: SURFY,
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt, lengthAtY: lengthAtY, ySea: ySea,
      docTop: docOffset(scene).y,
      yEkLen: lengthAtY(at(tops[EK], xCrest + 4) - 2), bitScale: bitScale,
      tops: tops, at: at, unitAt: function (yy, xx) { for (var q = NU - 1; q >= 0; q--) if (yy >= at(tops[q], xx)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rigParts.legs, crabSkip: seabedLabel,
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
    watchScene();
  }

  /* ── the platform and the supply boat, drawn a little in 3D: each module
       is a box seen from the front, with its top and its right-hand side in
       view. In their own units (s px each): x from the middle, y from the
       sea surface, upwards negative ── */
  var DEP = [0.46, -0.3];   // the way into the picture, per unit of depth
  function drafter(x0, y0, s) {
    var o = {};
    o.X = function (a) { return r1(x0 + a * s); };
    o.Y = function (b) { return r1(y0 + b * s); };
    o.P = function (a, b) { return o.X(a) + "," + o.Y(b); };
    o.box = function (cls, u0, v0, u1, v1, dep) {
      var du = DEP[0] * dep, dv = DEP[1] * dep, P = o.P;
      return tag("g", { class: "geo-box " + cls },
        tag("path", { class: "t", d: "M" + P(u0, v0) + " L" + P(u0 + du, v0 + dv) + " L" + P(u1 + du, v0 + dv) + " L" + P(u1, v0) + "Z" }) +
        tag("path", { class: "sd", d: "M" + P(u1, v0) + " L" + P(u1 + du, v0 + dv) + " L" + P(u1 + du, v1 + dv) + " L" + P(u1, v1) + "Z" }) +
        tag("path", { class: "f", d: "M" + P(u0, v0) + " L" + P(u1, v0) + " L" + P(u1, v1) + " L" + P(u0, v1) + "Z" }));
    };
    return o;
  }

  // the platform: a jacket of steel on the seabed, a cellar deck and a main
  // deck, a process module, the drill floor and its derrick over the well,
  // the living quarters with a helideck on the roof, a crane, lifeboats, and
  // a flare boom whose flame always burns
  function platform(xp, sy, seabedAt, s) {
    var dr = drafter(xp, sy, s), X = dr.X, Yv = dr.Y, P = dr.P, box = dr.box, q;
    var dTop = -20, tw = 26, bat = 0.1, JD = 20;
    var depth = (seabedAt(xp) - sy) / s;
    function legU(v, side) { return side * (tw + (v - dTop) * bat); }
    var bw = legU(depth, 1), du = DEP[0] * JD, dv = DEP[1] * JD;
    // levels of braces, the bays taller with depth
    var levels = [dTop + 5, 6], rest = depth - 3 - 6, nb = Math.max(2, Math.round(rest / 44)), sum = 0, gr = 1.14, lv0 = 6;
    for (q = 0; q < nb; q++) sum += Math.pow(gr, q);
    for (q = 0; q < nb; q++) { lv0 += rest * Math.pow(gr, q) / sum; levels.push(lv0); }
    // the jacket's far side, faint (its legs and level braces, and the
    // braces back to it from the near side), then its near side: legs,
    // piles, level braces and X-braces
    var far = "M" + P(-tw + du, dTop + dv) + " L" + P(-bw + du, depth) + " M" + P(tw + du, dTop + dv) + " L" + P(bw + du, depth);
    var near = "M" + P(-tw, dTop) + " L" + P(-bw, depth) + " M" + P(tw, dTop) + " L" + P(bw, depth) +
      " M" + P(-bw, depth) + " L" + P(-bw - 1.4, depth + 12) + " M" + P(bw, depth) + " L" + P(bw + 1.4, depth + 12);
    levels.forEach(function (lv) {
      far += " M" + P(legU(lv, -1) + du, lv + dv) + " L" + P(legU(lv, 1) + du, lv + dv) + " M" + P(legU(lv, 1), lv) + " L" + P(legU(lv, 1) + du, lv + dv);
      near += " M" + P(legU(lv, -1), lv) + " L" + P(legU(lv, 1), lv);
    });
    for (q = 0; q < levels.length - 1; q++) {
      var va = levels[q], vb = levels[q + 1];
      near += " M" + P(legU(va, -1), va) + " L" + P(legU(vb, 1), vb) + " M" + P(legU(va, 1), va) + " L" + P(legU(vb, -1), vb);
    }
    // the conductors the wells go down (the middle one is being drilled)
    var cond = "";
    [-4, 4, 12].forEach(function (cu) { cond += " M" + P(cu, -36) + " L" + P(cu, depth + 6); });
    var jacket = tag("path", { class: "is-far", d: far }) + tag("path", { d: near }) + tag("path", { class: "is-cond", d: cond });

    var top = "";
    // the flare boom, out to the left
    var fu0 = -44, fv0 = -35, fa = 54 * Math.PI / 180, fl = 44;
    var ftu = fu0 - Math.cos(fa) * fl, ftv = fv0 - Math.sin(fa) * fl;
    var boomF = "M" + P(fu0, fv0) + " L" + P(ftu, ftv) + " M" + P(fu0 + 5, fv0 - 3) + " L" + P(ftu, ftv);
    for (q = 1; q < 8; q++) {
      var fz = q / 8, fz2 = (q - 0.5) / 8;
      boomF += " M" + P(fu0 + (ftu - fu0) * fz, fv0 + (ftv - fv0) * fz) + " L" + P(fu0 + 5 * (1 - fz2) + (ftu - fu0) * fz2, fv0 - 3 * (1 - fz2) + (ftv - fv0) * fz2);
    }
    top += tag("path", { class: "geo-flare-boom", d: boomF });
    // the cellar deck, a truss, and the main deck over it
    top += box("is-deck", -34, -26, 34, -20, 18);
    var truss = "";
    [-26, -9, 9, 26].forEach(function (tu) { truss += " M" + P(tu, -26) + " L" + P(tu, -33); });
    truss += " M" + P(-26, -26) + " L" + P(-9, -33) + " M" + P(-9, -26) + " L" + P(9, -33) + " M" + P(9, -26) + " L" + P(26, -33);
    top += tag("path", { class: "geo-steel", d: truss });
    // lifeboats, under the living quarters
    function capsule(cu, cv) {
      var w = 6 * s, rr = 1.6 * s;
      return "M" + P(cu, cv) + " h" + r1(w) + " a" + r1(rr) + "," + r1(rr) + " 0 0 1 0," + r1(2 * rr) + " h" + r1(-w) + " a" + r1(rr) + "," + r1(rr) + " 0 0 1 0," + r1(-2 * rr) + "Z";
    }
    top += tag("path", { class: "geo-lifeboat", d: capsule(19, -32.4) + capsule(29, -32.4) });
    top += box("is-deck", -44, -37, 44, -33, 22);
    // the process module with its pipes, and a vessel on its roof
    top += box("is-proc", -42, -54, -14, -37, 18);
    top += tag("path", { class: "geo-pipes", d: "M" + P(-40, -46) + " H" + X(-16) + " M" + P(-40, -43) + " H" + X(-16) + " M" + P(-34, -54) + " V" + Yv(-37) + " M" + P(-24, -54) + " V" + Yv(-37) });
    top += box("is-tank", -38, -58.5, -27, -54, 9);
    // the drill floor, and the derrick over the well: a tapering lattice
    top += box("is-floor", -6, -46, 14, -37, 16);
    var b0 = -46, b1 = -102, h0 = 8.5, h1 = 2.4, cu = 4, stp = (b1 - b0) / 8;
    var der = "M" + P(cu - h0, b0) + " L" + P(cu - h1, b1) + " M" + P(cu + h0, b0) + " L" + P(cu + h1, b1);
    for (q = 0; q < 8; q++) {
      var d0 = b0 + stp * q, d1 = d0 + stp, f0 = q / 8, f1 = (q + 1) / 8;
      var la = cu - h0 + (h0 - h1) * f0, ra = cu + h0 - (h0 - h1) * f0, lb = cu - h0 + (h0 - h1) * f1, rb = cu + h0 - (h0 - h1) * f1;
      der += " M" + P(la, d0) + " L" + P(ra, d0) + (q % 2 ? " M" + P(la, d0) + " L" + P(rb, d1) : " M" + P(ra, d0) + " L" + P(lb, d1));
    }
    top += tag("path", { class: "geo-derrick is-far", d: "M" + P(cu - h0 + 3.7, b0 - 2.4) + " L" + P(cu - h1 + 3.7, b1 - 2.4) + " M" + P(cu + h0 + 3.7, b0 - 2.4) + " L" + P(cu + h1 + 3.7, b1 - 2.4) });
    top += tag("path", { class: "geo-derrick", d: der });
    top += box("is-floor", cu - 3.4, b1 - 4, cu + 3.4, b1, 6);
    // the living quarters, their windows lit, and the helideck on the roof
    top += box("is-lq", 16, -62, 40, -37, 16);
    top += tag("path", { class: "geo-lq-band", d: "M" + P(16, -62) + " L" + P(40, -62) + " L" + P(40, -59.6) + " L" + P(16, -59.6) + "Z" });
    var win = "";
    [-55.5, -50.5, -45.5, -40.5].forEach(function (wy) { for (var wx = 18.6; wx < 38; wx += 3.9) win += "M" + P(wx, wy) + " h" + r1(1.9 * s); });
    top += tag("path", { class: "geo-windows", d: win, "stroke-width": r1(1.7 * s) });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(14, -60) + " L" + P(18, -64.5) + " M" + P(42, -60) + " L" + P(38, -64.5) });
    top += box("is-heli", 12, -66, 46, -64.4, 22);
    var hc = [29 + DEP[0] * 11, -66 + DEP[1] * 11], ring = [];
    for (q = 0; q <= 24; q++) {
      var an = q / 24 * 2 * Math.PI;
      ring.push(P(hc[0] + 7.5 * Math.cos(an) + DEP[0] * 7.5 * Math.sin(an), hc[1] + DEP[1] * 7.5 * Math.sin(an)));
    }
    top += tag("path", { class: "geo-heli-ring", d: "M" + ring.join(" L") + "Z", "stroke-width": r1(1.1 * s) });
    // the crane at the near corner, its boom up and out over the supply boat
    top += box("is-crane", 41.6, -45, 45.4, -37, 4);
    top += box("is-crane", 40.4, -49.5, 47, -45, 5);
    var c0u = 44, c0v = -48, ang = 50 * Math.PI / 180, bl = 42;
    var btu = c0u + Math.cos(ang) * bl, btv = c0v - Math.sin(ang) * bl;
    var nx = Math.sin(ang) * 1.5, ny = Math.cos(ang) * 1.5;
    var boom = "M" + P(c0u - nx, c0v - ny) + " L" + P(btu, btv) + " M" + P(c0u + nx, c0v + ny) + " L" + P(btu, btv);
    for (q = 1; q < 8; q++) {
      var fq = q / 8, fq2 = (q + 0.5) / 8;
      boom += " M" + P(c0u - nx * (1 - fq) + (btu - c0u) * fq, c0v - ny * (1 - fq) + (btv - c0v) * fq) + " L" + P(c0u + nx * (1 - fq2) + (btu - c0u) * fq2, c0v + ny * (1 - fq2) + (btv - c0v) * fq2);
    }
    top += tag("path", { class: "geo-crane", d: boom });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(btu, btv) + " L" + P(btu, btv + 20) + " M" + P(btu - 1, btv + 20) + " q" + r1(s) + "," + r1(2 * s) + " " + r1(2 * s) + ",0" });
    // the flame at the flare's tip: an outer flame, its bright core, and a
    // soft glow round it
    var flame = tag("g", { class: "geo-flare", transform: "translate(" + X(ftu) + " " + Yv(ftv) + ") scale(" + r1(s * 100) / 100 + ")" },
      tag("circle", { class: "geo-flare-glow", cx: -0.5, cy: -8, r: 13, fill: "url(#geo-flare-glow)" }) +
      tag("path", { class: "geo-flame", d: "M0,0 C-4.6,-2.6 -5.4,-9.6 -1.8,-16.6 C-1.2,-12 2.2,-10.6 1.6,-6.8 C3.4,-8.2 4.2,-10.4 3.8,-12.6 C6.8,-7.4 5.2,-1.6 0,0 Z" }) +
      tag("path", { class: "geo-flame-core", d: "M0.2,-0.4 C-2.4,-2.2 -2.6,-5.8 -0.8,-9.4 C0,-6.6 1.8,-5.8 1.4,-3.4 C2.4,-4.2 2.8,-5.6 2.6,-6.8 C3.8,-3.8 2.8,-1 0.2,-0.4 Z" }));

    var svg = tag("g", { class: "geo-rig" },
      tag("g", { class: "geo-jacket is-wet", "clip-path": "url(#geo-wet)" }, jacket) +
      tag("g", { class: "geo-jacket", "clip-path": "url(#geo-dry)" }, jacket) +
      top + flame);
    return { svg: svg, legs: [xp - bw * s, xp + bw * s] };
  }

  // the supply boat: a red hull, its yellow superstructure forward, and an
  // open cargo deck aft, towards the platform, with a few containers on it.
  // It rides the swell, gently.
  function supplyBoat(xb, sy, s) {
    var dr = drafter(xb, sy, s), X = dr.X, Yv = dr.Y, P = dr.P, box = dr.box;
    var hull = "M" + P(-37, -4.5) + " L" + P(19, -4.5) + " L" + P(21.5, -9.5) + " L" + P(31, -9.5) +
      " C" + P(35.5, -9.5) + " " + P(38.5, -6.5) + " " + P(37.6, -3) + " L" + P(33, 4.5) + " L" + P(-33.5, 4.5) +
      " C" + P(-35.5, 4.5) + " " + P(-37, 2.5) + " " + P(-37, 0.5) + "Z";
    var rail = "M" + P(-37, -6.6) + " H" + X(5);
    for (var q = -36; q <= 4; q += 4) rail += " M" + P(q, -6.6) + " V" + Yv(-4.5);
    var ship = tag("path", { class: "geo-hull", d: hull }) +
      tag("path", { class: "geo-hull-deck", d: "M" + P(-37, -4.5) + " L" + P(19, -4.5) + " L" + P(19, -3.2) + " L" + P(-37, -3.2) + "Z" }) +
      tag("path", { class: "geo-steel is-thin", d: rail }) +
      box("is-cargo-a", -33, -9.5, -25, -4.5, 7) +
      box("is-cargo-b", -23, -8.5, -14, -4.5, 7) +
      box("is-cargo-a", -11, -9, -4, -4.5, 6) +
      box("is-ship", 5, -18, 21.5, -4.5, 9) +
      box("is-ship", 8, -24.5, 21.5, -18, 8) +
      tag("path", { class: "geo-ship-windows", d: "M" + P(9, -23) + " L" + P(21, -23) + " L" + P(21, -20.6) + " L" + P(9, -20.6) + "Z" }) +
      tag("path", { class: "geo-steel is-thin", d: "M" + P(15, -24.5) + " V" + Yv(-33) + " M" + P(12.4, -30) + " H" + X(17.6) });
    var body = tag("g", { class: "geo-ship-bob" }, ship);
    return tag("g", { class: "geo-ship" },
      tag("g", { class: "is-wet", "clip-path": "url(#geo-wet)" }, body) +
      tag("g", { "clip-path": "url(#geo-dry)" }, body));
  }

  /* ── the drilling: it follows the reader down the page ── */
  var drillLen = 0;          // how far the well is drilled (px along it)
  var drillGoalLen = 0;      // how far the reader has brought it (never less)
  var drillWait = 0;         // seconds the bit waits while casing goes in
  var drillMoving = false, oilShown = false, coneTurn = 0;
  var LOOK = 0.62;           // the bit drills down to this far down the window
  var SECTION_SIZE = [1, 1, 0.9, 0.8];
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
    var sz = b.bitScale * SECTION_SIZE[Math.min(3, sec)];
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
    if (visible) drawLife(dt);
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
