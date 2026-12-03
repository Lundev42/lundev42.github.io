/*
 * Jobberfaring (index page): a drawn cross-section of the North Sea under the
 * sea surface (the surface line itself is the .ocean drawing in the first job).
 *
 * - The seabed runs through the middle of the first "Les mer" button, under a
 *   thin cover of soft sediment that passes into the rocks below it.
 * - The rocks, top down: Nordland and Hordaland Gp, the Rogaland Gp (Balder,
 *   Sele, Lista and Våle Fm), the Shetland Gp chalk: the Ekofisk Fm (red),
 *   the tight zone at its foot (clay-rich, laid down just after the asteroid
 *   impact 66 million years ago), the Tor Fm (blue) and the Hod Fm; then the
 *   Cromer Knoll Gp, the Tyne Gp (Jurassic), the Smith Bank Fm (Triassic), the
 *   Zechstein salt (white) on its limestone, and the Rotliegend Gp, which
 *   fills the hollows of a bumpy, crystalline granite basement. The basement
 *   runs on down behind Ta kontakt (its own .geo-basement drawing there).
 * - Right of the text a low pillow of salt lifts the layers above it into a
 *   dome. A few faults cut it, and small fractures crack the chalk over its
 *   crest. A jacket platform drills a well into the crest with a tricone bit
 *   (once, when the platform comes into view), setting casing and a liner on
 *   the way down, and finds a small cap of gas, oil in the Ekofisk Fm that
 *   thins out towards the tight zone, and richer oil in the Tor Fm above the
 *   oil-water contact.
 * - Each layer holds fossils of its own age; fish swim in the water and crabs
 *   walk on the seabed.
 *
 * Across the page everything is placed as a share of the page's width, so the
 * drawing holds still when the page is zoomed (like the mountains in Om meg).
 * Up and down it is tied to the text: the seabed to the first "Les mer", the
 * basement to Ta kontakt. All names stand at the right-hand edge. Rock colours
 * are muted behind the text and lines stop short of it. Phones (768 px and
 * less) get none of it, and nothing moves for visitors who ask for less motion.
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

  // a raised cosine: 1 at the crest, 0 from the half-widths out; the power
  // broadens the crest
  function dome(x, xc, wl, wr, p) {
    var u = x < xc ? (xc - x) / wl : (x - xc) / wr;
    return u >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * Math.pow(u, p || 1.2)));
  }
  // the hollows beside a salt pillow, where the salt flowed away from
  function rim(x, xc, wl, wr) {
    var u = x < xc ? (xc - x) / wl : (x - xc) / wr;
    var d = (u - 1.15) / 0.3;
    return Math.exp(-d * d);
  }
  // a soft, uneven blob: the bit of rock a fossil sits in
  function blob(rx, ry, seed) {
    var R = rng(seed), n = 7, p = [], i;
    for (i = 0; i < n; i++) {
      var a = i / n * 2 * Math.PI + R() * 0.5, k = 0.84 + R() * 0.3;
      p.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]);
    }
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    var s = "M" + xy(mid(p[n - 1], p[0]));
    for (i = 0; i < n; i++) s += "Q" + xy(p[i]) + " " + xy(mid(p[i], p[(i + 1) % n]));
    return s + "Z";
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
  // than the layers on it: it pushes them up rather than through them.
  var AMP = [0, 12, 69, 69.4, 69.8, 70.3, 72, 72.6, 73, 77, 82, 88, 96, 108, 0, 0, 0];
  var WID = [0, 1.75, 1.03, 1.03, 1.02, 1.02, 1, 1, 1, 0.97, 0.94, 0.91, 0.88, 0.85, 0, 0, 0];
  // a low second swell of salt further left, under the text
  var SW2 = [0, 0.3, 1, 1, 1, 1.1, 1.3, 1.4, 1.5, 2, 2.8, 4, 6, 11, 0, 0, 0];
  // gentle waviness of each top (px), much the same in neighbouring tops
  var NAMP = [0.8, 2.4, 1.8, 1.8, 1.8, 1.8, 1.8, 1.8, 2, 2.2, 2.4, 2.4, 2.6, 2, 1, 1, 0];
  var NK = [0, 1, 2.6, 2.6, 2.6, 2.6, 2.6, 2.8, 3, 3.4, 4, 4.6, 5.2, 6, 7, 7.4, 0];
  // the deep units' shares of what is left between the chalk and the basement:
  // Cromer Knoll, Tyne, Smith Bank, salt, Zechstein limestone, Rotliegend
  var DEEP = [0.11, 0.17, 0.17, 0.35, 0.07, 0.13];

  /* ── fossils, drawn like the icons in a fossil guide: a line drawing on a
       small blob of its rock, centred on 0,0, r about its radius ── */
  var FOSSIL = {
    ammonite: function (r) {
      var s = "", n = 64, turns = 2.4, i, a, rr;
      function rad(f) { return r * (0.13 + 0.87 * Math.pow(clamp(f, 0, 1), 1.15)); }
      for (i = 0; i <= n; i++) {
        a = i / n * turns * 2 * Math.PI; rr = rad(i / n);
        s += (i ? "L" : "M") + r1(Math.cos(a) * rr) + "," + r1(Math.sin(a) * rr);
      }
      // ribs across the outer whorl
      for (i = 0; i < 15; i++) {
        var f = 1 - (i + 0.5) / 15 / turns;
        a = f * turns * 2 * Math.PI;
        var ro = rad(f), ri = rad(f - 1 / turns) + 0.25;
        s += "M" + r1(Math.cos(a) * ri) + "," + r1(Math.sin(a) * ri) + "L" + r1(Math.cos(a + 0.1) * ro) + "," + r1(Math.sin(a + 0.1) * ro);
      }
      return s;
    },
    belemnite: function (r) {
      // the guard, like a bullet, and the cone at its open end
      return "M" + r1(-r * 1.1) + "," + r1(-r * 0.22) + " L" + r1(r * 0.62) + "," + r1(-r * 0.2) + " Q" + r1(r * 1.18) + ",0 " + r1(r * 0.62) + "," + r1(r * 0.2) +
        " L" + r1(-r * 1.1) + "," + r1(r * 0.22) + " Z M" + r1(-r * 1.1) + ",0 L" + r1(-r * 0.35) + ",0";
    },
    echinoid: function (r) {
      // a sea urchin's test with its five petals
      var s = "M" + r1(r) + ",0A" + r1(r) + "," + r1(r * 0.9) + " 0 1 0 " + r1(-r) + ",0A" + r1(r) + "," + r1(r * 0.9) + " 0 1 0 " + r1(r) + ",0";
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / 5, L = r * 0.68, b = 0.3;
        s += "M0,0Q" + r1(Math.cos(a - b) * L * 0.6) + "," + r1(Math.sin(a - b) * L * 0.6) + " " + r1(Math.cos(a) * L) + "," + r1(Math.sin(a) * L) +
          "Q" + r1(Math.cos(a + b) * L * 0.6) + "," + r1(Math.sin(a + b) * L * 0.6) + " 0,0";
      }
      return s;
    },
    bivalve: function (r) {
      // a ribbed shell, its hinge up
      var s = "M0," + r1(-r * 0.8) + " C" + r1(-r * 0.62) + "," + r1(-r * 0.62) + " " + r1(-r * 1.02) + "," + r1(r * 0.1) + " " + r1(-r * 0.78) + "," + r1(r * 0.55) +
        " Q0," + r1(r * 0.98) + " " + r1(r * 0.78) + "," + r1(r * 0.55) + " C" + r1(r * 1.02) + "," + r1(r * 0.1) + " " + r1(r * 0.62) + "," + r1(-r * 0.62) + " 0," + r1(-r * 0.8) + "Z";
      s += "M" + r1(-r * 0.42) + "," + r1(-r * 0.7) + " L" + r1(r * 0.42) + "," + r1(-r * 0.7);
      for (var i = -2; i <= 2; i++) {
        var a = Math.PI / 2 + i * 0.42;
        s += "M0," + r1(-r * 0.62) + " L" + r1(Math.cos(a) * r * 0.82) + "," + r1(-r * 0.62 + Math.sin(a) * r * 1.35);
      }
      return s;
    },
    gastropod: function (r) {
      // a tall coiled snail shell, its whorls and opening
      return "M0," + r1(-r * 1.15) + " L" + r1(-r * 0.56) + "," + r1(r * 0.42) + " Q" + r1(-r * 0.62) + "," + r1(r * 0.98) + " 0," + r1(r * 0.98) +
        " Q" + r1(r * 0.6) + "," + r1(r * 0.95) + " " + r1(r * 0.54) + "," + r1(r * 0.4) + " Z" +
        "M" + r1(-r * 0.22) + "," + r1(-r * 0.52) + " Q0," + r1(-r * 0.38) + " " + r1(r * 0.24) + "," + r1(-r * 0.56) +
        "M" + r1(-r * 0.38) + "," + r1(-r * 0.05) + " Q0," + r1(r * 0.14) + " " + r1(r * 0.39) + "," + r1(-r * 0.08) +
        "M" + r1(-r * 0.1) + "," + r1(r * 0.46) + " Q" + r1(r * 0.12) + "," + r1(r * 0.82) + " " + r1(r * 0.36) + "," + r1(r * 0.5);
    },
    tooth: function (r) {
      // a shark's tooth: the crown and its two-lobed root
      return "M" + r1(-r * 0.52) + "," + r1(r * 0.38) + " L" + r1(-r * 0.08) + "," + r1(-r * 0.98) + " Q0," + r1(-r * 1.06) + " " + r1(r * 0.08) + "," + r1(-r * 0.98) +
        " L" + r1(r * 0.52) + "," + r1(r * 0.38) + "Z M" + r1(-r * 0.74) + "," + r1(r * 0.38) + " Q" + r1(-r * 0.7) + "," + r1(r * 0.86) + " " + r1(-r * 0.24) + "," + r1(r * 0.7) +
        " Q0," + r1(r * 0.56) + " " + r1(r * 0.24) + "," + r1(r * 0.7) + " Q" + r1(r * 0.7) + "," + r1(r * 0.86) + " " + r1(r * 0.74) + "," + r1(r * 0.38) + "Z";
    },
    sponge: function (r) {
      // a vase-shaped glass sponge, as in the chalk, with its pores
      var s = "M" + r1(-r * 0.3) + "," + r1(r) + " L" + r1(-r * 0.42) + "," + r1(r * 0.35) + " Q" + r1(-r * 0.86) + "," + r1(-r * 0.5) + " " + r1(-r * 0.74) + "," + r1(-r) +
        " L" + r1(r * 0.74) + "," + r1(-r) + " Q" + r1(r * 0.86) + "," + r1(-r * 0.5) + " " + r1(r * 0.42) + "," + r1(r * 0.35) + " L" + r1(r * 0.3) + "," + r1(r) + "Z" +
        "M" + r1(-r * 0.46) + "," + r1(-r) + " Q0," + r1(r * 0.4) + " " + r1(r * 0.46) + "," + r1(-r);
      [[-0.5, -0.55], [-0.32, -0.15], [0.5, -0.55], [0.32, -0.15], [-0.18, 0.5], [0.18, 0.5]].forEach(function (p) { s += "M" + r1(p[0] * r) + "," + r1(p[1] * r) + "h0.01"; });
      return s;
    },
    rudist: function (r) {
      // a rudist: a horn-shaped bivalve with a lid, and its growth lines
      var s = "M" + r1(-r * 0.55) + "," + r1(-r * 0.85) + " Q0," + r1(-r * 1.08) + " " + r1(r * 0.55) + "," + r1(-r * 0.85) +
        " L" + r1(r * 0.14) + "," + r1(r * 0.9) + " Q0," + r1(r * 1.02) + " " + r1(-r * 0.14) + "," + r1(r * 0.9) + "Z";
      for (var i = 1; i <= 3; i++) {
        var q = i / 4, hw = 0.55 - 0.41 * q, y = -0.85 + 1.75 * q;
        s += "M" + r1(-hw * r) + "," + r1(y * r) + " Q0," + r1((y + 0.08) * r) + " " + r1(hw * r) + "," + r1(y * r);
      }
      return s;
    },
    inoceramus: function (r) {
      // a flat clam with coarse, concentric folds
      var s = "";
      for (var i = 1; i <= 4; i++) {
        var q = i / 4;
        s += "M" + r1(-r * q) + "," + r1(r * 0.3) + " Q" + r1(-r * q * 0.9) + "," + r1(-r * q * 0.9) + " " + r1(r * q * 0.25) + "," + r1(-r * q * 0.75) + " Q" + r1(r * q) + "," + r1(-r * q * 0.4) + " " + r1(r * q * 0.8) + "," + r1(r * 0.3);
      }
      return s + "M" + r1(-r) + "," + r1(r * 0.3) + " L" + r1(r * 0.8) + "," + r1(r * 0.3);
    }
  };

  /* ── the two sea reptiles, as fossil skeletons on a slab of their rock.
       Each returns { slab, bone (filled), line (stroked), soft (the faint
       outline of a fin) }, head to the right, centred on 0,0 ── */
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
    var slab = blob(102, 21, 9) ;
    return { slab: slab, bone: bone, line: line, soft: soft, len: 172, h: 34, cx: -8 };
  }

  // Plesiosaur (Jurassic): a small head on a long neck, a broad body with
  // ribs and belly ribs, four long flippers and a short tail. About 150 x 36.
  function plesiosaur() {
    var bone = "", line = "", soft = "", i;
    // head: a small skull with long teeth
    bone += "M58,-14.4 C61,-17.4 68,-17.2 74,-14.2 L74.2,-13.2 C68,-12.6 63,-11.8 59,-11.2 C57.4,-12 57.2,-13.4 58,-14.4 Z";
    bone += "M60.6,-14.6 a1.5,1.3 0 1 0 3,0 a1.5,1.3 0 1 0 -3,0 Z";
    for (i = 0; i < 6; i++) line += "M" + r1(64 + i * 1.7) + "," + r1(-13.6 + i * 0.12) + " l0.3,1.4";
    // backbone: the long neck curving up to the head, the body, the tail
    var sp = [[57, -12.4], [50, -10.2], [42, -7.4], [34, -4.6], [26, -2.4], [18, -0.8], [10, 0.2], [0, 0.8], [-12, 1], [-24, 0.8], [-34, 1.4], [-44, 2.6], [-54, 4], [-64, 5.6]];
    var vs = spineAlong(sp, 46);
    for (i = 0; i < vs.length; i++) {
      var q = i / (vs.length - 1);
      var neck = i < 21, h = neck ? 1.8 + 1.4 * i / 21 : (i < 34 ? 3.3 : 3.3 - (i - 34) * 0.16);
      bone += bead(vs[i], 2.2, h);
      if (!neck && i < 40) line += "M" + r1(vs[i].x) + "," + r1(vs[i].y - 1.7) + " l-0.6," + r1(-(2 - q));
    }
    // ribs over the body, and the belly ribs under it
    for (i = 22; i < 33; i++) {
      var v = vs[i], L = 5 + 7 * Math.pow(Math.sin(Math.PI * (i - 21) / 12), 0.7);
      line += "M" + r1(v.x) + "," + r1(v.y + 1.4) + " q-1.2," + r1(L * 0.55) + " -3," + r1(L);
    }
    for (i = 0; i < 8; i++) line += "M" + r1(-2 - i * 3.2) + "," + r1(12.6 - Math.abs(i - 3.5) * 0.5) + " q1.4,0.8 2.8,0";
    // four flippers, the far ones fainter behind
    line += "M8,2.6 L4,9" + fan(4, 9, 1.95, 2.55, 5, 15, 0.45);
    soft += "M8.6,2 C10,12 0,25 -12,27 C-8,20 -2,13 3.4,7 Z";
    line += "M-27,2.8 L-31,8.4" + fan(-31, 8.4, 1.95, 2.5, 5, 12.4, 0.45);
    soft += "M-26.4,2.4 C-25,11 -34,22 -44,23.6 C-40,17 -36,12 -31.6,6.8 Z";
    var slab = blob(92, 24, 23);
    return { slab: slab, bone: bone, line: line, soft: soft, len: 150, h: 40, cx: 4 };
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

  /* ── the drill bit: a tricone bit seen from the side, its tip at 0,0 and
       its shank up (towards negative y), about 19 units tall ── */
  var CONES = [
    // centre x, y, radii, tilt, the arc of teeth seen from here (radians)
    { x: -3.5, y: -3.4, rx: 3.1, ry: 2.6, rot: -0.55, a0: 1.2, a1: 3.9, n: 9 },
    { x: 3.5, y: -3.4, rx: 3.1, ry: 2.6, rot: 0.55, a0: -0.75, a1: 1.95, n: 9 },
    { x: 0, y: -2.2, rx: 2.8, ry: 2.3, rot: 0, a0: 0.15, a1: 3.0, n: 8 }
  ];
  function conePath(c) {
    var s = "", n = 18;
    for (var i = 0; i <= n; i++) {
      var a = i / n * 2 * Math.PI, ex = Math.cos(a) * c.rx, ey = Math.sin(a) * c.ry;
      s += (i ? "L" : "M") + r1(c.x + ex * Math.cos(c.rot) - ey * Math.sin(c.rot)) + "," + r1(c.y + ex * Math.sin(c.rot) + ey * Math.cos(c.rot));
    }
    return s + "Z";
  }
  function teethPath(phase) {
    // the teeth on each cone's rim; the phase turns the cones
    var s = "";
    CONES.forEach(function (c, k) {
      var step = 2 * Math.PI / c.n * 0.5, ph = (k === 1 ? -phase : phase) * step;
      for (var a = c.a0 + ((ph % step) + step) % step; a < c.a1; a += step) {
        var ex = Math.cos(a) * (c.rx + 0.45), ey = Math.sin(a) * (c.ry + 0.45);
        var px = c.x + ex * Math.cos(c.rot) - ey * Math.sin(c.rot), py = c.y + ex * Math.sin(c.rot) + ey * Math.cos(c.rot);
        s += "M" + r1(px - 0.5) + "," + r1(py) + "a0.5,0.5 0 1 0 1,0a0.5,0.5 0 1 0 -1,0";
      }
    });
    return s;
  }
  function bitSvg() {
    return tag("g", { class: "geo-bit-shake" },
      tag("path", { class: "geo-bit-steel", d: "M-1.9,-19.4 h3.8 l0.4,3 h-4.6 Z M-3.4,-16.4 h6.8 v4.4 h-6.8 Z" }) +
      tag("path", { class: "geo-bit-steel", d: "M-6,-12 h12 l0.7,3.6 l-2.4,4.6 l-3.4,-2.6 h-1.8 l-3.4,2.6 l-2.4,-4.6 Z" }) +
      tag("path", { class: "geo-bit-cone", d: conePath(CONES[0]) + conePath(CONES[1]) }) +
      tag("path", { class: "geo-bit-cone is-front", d: conePath(CONES[2]) }) +
      tag("path", { class: "geo-bit-teeth", d: teethPath(0) }) +
      tag("path", { class: "geo-bit-nozzle", d: "M-0.9,-10.2 h1.8" }));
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
    if (drillState === 1) { drillState = 0; oilShown = false; scene.classList.remove("is-drilling", "is-oil"); }

    var W = m.W;
    var u = W / 1600;                                   // the drawing's unit: it grows with the page
    var s = clamp(0.75 * u, 0.46, 1.05);                // the platform's scale
    var top = Math.floor(m.surface - 124 * s - 14);     // room above the sea for the derrick
    var B = m.kTop - top;                               // Ta kontakt's top edge
    var H = Math.ceil(B) + 3;                           // (Ta kontakt covers the last pixels)
    var S = m.seabed - top, R = m.res - top, SURFY = m.surface - top;
    var O = R - S, D = B - R;
    if (O < 120 || D < 220) { clear(); return; }
    var i, j, k, x, y;

    // the text and its dates are a quiet zone: rock colours are muted there,
    // lines and patterns stop short of it
    var Q = { l: m.dl - 14, r: m.cr + 14, t: m.textTop - top - 10, b: m.textBottom - top + 14 };
    var leftRoom = Q.l;
    // across the page, everything is a share of its width
    var xc = 0.73 * W;                                  // the crest of the dome
    var wl = 0.16 * W, wr = 0.14 * W;                   // its half-widths
    var xp = xc + 36 * s, xw = xp + 4 * s;              // the platform, and its drilling slot
    var x2 = 0.33 * W;                                  // the second, low swell of salt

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

    // the basement's top: an uneven, knobbly surface of granite, never
    // below Ta kontakt's edge
    var bv = [], BSTEP = 0.008;
    (function () {
      var RB = rng(1717), p1 = RB() * 6.283, p2 = RB() * 6.283, p3 = RB() * 6.283;
      for (var q = 0; q <= Math.ceil(1.06 / BSTEP); q++) {
        var f = -0.03 + q * BSTEP, a = f * 2 * Math.PI;
        var h = 19 + 11 * Math.sin(a * 2.6 + p1) + 6 * Math.sin(a * 6.4 + p2) + 2.6 * Math.sin(a * 15 + p3) + (RB() - 0.5) * 2.6;
        bv.push([f * W, B - clamp(h, 0, 40) * u]);
      }
    })();
    function basementAt(xx) {
      var f = (xx / W + 0.03) / BSTEP, q = clamp(Math.floor(f), 0, bv.length - 2);
      return bv[q][1] + (bv[q + 1][1] - bv[q][1]) * clamp(f - q, 0, 1);
    }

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
          y = basementAt(x);
        } else {
          y += wav(x, k);
          if (AMP[k]) y -= AMP[k] * u * dome(x, xc, wl * WID[k], wr * WID[k], k === SALT ? 1.3 : 1.15);
          if (SW2[k]) y -= SW2[k] * u * dome(x, x2, 0.085 * W, 0.11 * W, 1.4);
          if (k === SALT) y += 7 * u * rim(x, xc, wl * WID[k], wr * WID[k]);
        }
        arr[i] = y;
      }
      tops0.push(arr);
    }
    // the salt lifts the layers above it, and nothing gets thinner than its
    // minimum; the Rotliegend fills the basement's hollows and thins out to
    // nothing over its highest blocks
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
    // ... and as lines, cut at the faults (for drawing)
    function frac0(kk, f) { // a line at a share of unit kk, before the faults moved it
      var p = [];
      for (var q = 0; q < N; q++) p.push([xs[q], tops0[kk][q] + f * (tops0[kk + 1][q] - tops0[kk][q])]);
      return p;
    }
    var tl = [];
    for (k = 0; k <= NU; k++) tl.push(cut(frac0(Math.min(k, NU - 1), k === NU ? 1 : 0)));

    function at(arr2, xx) { return at0(arr2, xx); }
    function mid(ui, xx, f) { return at(tops[ui], xx) + (f == null ? 0.5 : f) * (at(tops[ui + 1], xx) - at(tops[ui], xx)); }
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
    // masks: rock colours muted behind the text; lines and patterns faded out
    // before it and kept clear of the labels
    function softHole(id, rect, f, strength, list) {
      var g = [];
      var sOp = strength;
      list.push(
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
      tag("rect", full) + softHole("geo-mf", { l: Q.l + 16, r: Q.r - 16, t: Q.t + 10, b: Q.b - 14 }, 72, 0.72, defs)));
    defs.push(tag("mask", { id: "geo-mask-line", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-ml", Q, 20, 1, defs) +
      holes.map(function (p) { return tag("path", { d: "M" + poly(p) + "Z", fill: "#000" }); }).join("")));
    // the soft sediment under the seabed fades into the rock below
    defs.push(tag("linearGradient", { id: "geo-soft", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(S - 2), y2: r1(S + 16) },
      tag("stop", { offset: 0, class: "geo-soft-0" }) + tag("stop", { offset: 1, class: "geo-soft-1" })));

    /* fills: each unit, a lighter top and a darker foot, and paler or darker
       beds inside it, so the layers read as drawn rock, not flat stripes */
    var fills = [];
    for (k = 0; k < NU; k++) {
      var un = UNITS[k];
      fills.push(tag("path", { class: "geo-u geo-u-" + un.id, d: bandPath(tl[k], tl[k + 1]) }));
      if (un.id !== "salt" && un.id !== "tight") {
        fills.push(tag("path", { class: "geo-hi", d: bandPath(tl[k], cut(frac0(k, 0.22))) }));
        fills.push(tag("path", { class: "geo-lo", d: bandPath(cut(frac0(k, 0.8)), tl[k + 1]) }));
      }
    }
    // beds of a lighter or darker tone: [unit, from, to, light?]
    [[0, 0.3, 0.42, 1], [0, 0.6, 0.7, 0], [1, 0.18, 0.3, 0], [1, 0.55, 0.66, 1], [1, 0.8, 0.88, 0],
      [HOD, 0.12, 0.26, 0], [HOD, 0.42, 0.56, 0], [HOD, 0.72, 0.84, 0], [10, 0.3, 0.5, 1],
      [11, 0.22, 0.4, 0], [11, 0.62, 0.74, 1], [12, 0.25, 0.4, 1], [12, 0.62, 0.7, 0], [15, 0.45, 0.7, 1]].forEach(function (t) {
      fills.push(tag("path", { class: "geo-tone " + (t[3] ? "is-light" : "is-dark"), d: fracBand(t[0], t[1], t[2]) }));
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

    /* beds inside the units: thin lines, some running right through, some
       thinning out against the unit's top or foot, some dipping across it */
    var beds = "";
    // a bed at a share of unit kk; with "above", it keeps a fixed height over
    // the unit's foot and stops where the unit's top comes down to it
    function bed(kk, spec) {
      var segs = [], cur = [];
      var xa = (spec.from == null ? -0.02 : spec.from) * W, xb = (spec.to == null ? 1.02 : spec.to) * W;
      for (var q = 0; q < N; q++) {
        var xx = xs[q], t0 = tops0[kk][q], t1 = tops0[kk + 1][q], yy;
        var wv = spec.wave ? spec.wave * Math.sin(xx / u / (spec.wl || 60) + (spec.ph || 0)) : 0;
        if (spec.above != null) yy = t1 - spec.above * (reg[kk + 1] - reg[kk]) + wv;
        else yy = t0 + (spec.f + (spec.df || 0) * (xx / W - 0.5) + wv / Math.max(1, t1 - t0)) * (t1 - t0);
        var inside = xx >= xa && xx <= xb && yy > t0 + 1.2 && yy < t1 - 1.2;
        if (inside) cur.push([xx, yy]);
        else if (cur.length) { if (cur.length > 2) segs.push(cur); cur = []; }
      }
      if (cur.length > 2) segs.push(cur);
      segs.forEach(function (sg) { beds += "M" + poly(cut(sg)); });
    }
    // Nordland Gp: two beds near the top, and a set of beds dipping west
    // (built out from Norway, to the east) that thin out onto the unit's foot
    bed(0, { f: 0.3, wave: 2.2, wl: 80 });
    bed(0, { f: 0.5, df: 0.05, wave: 1.6, wl: 55, ph: 1 });
    // (they are never steeper than a gentle slope, however thick the unit)
    function clino(xi, L, share) {
      var pts = [];
      for (var xx = xi - L / 2; xx <= xi + L / 2; xx += STEP) {
        var t0 = at0(tops0[0], xx), t1 = at0(tops0[1], xx);
        var hgt = Math.min(share * (t1 - t0), 0.3 * L);
        var yy = t1 - 1.5 - hgt * (1 - smooth((xi + L / 2 - xx) / L));
        if (yy > t0 + 2 && yy < t1 - 1.2) pts.push([xx, yy]);
      }
      if (pts.length > 2) beds += "M" + poly(cut(pts));
    }
    for (i = 0; i < 7; i++) clino((0.7 + i * 0.05) * W, 0.2 * W, 0.44);
    // and an older, smaller set on the left
    for (i = 0; i < 3; i++) clino((0.05 + i * 0.045) * W, 0.13 * W, 0.29);
    // Hordaland Gp: beds laid down flat before the dome grew; the younger
    // layers above cut across them where the dome lifted them
    bed(1, { above: 0.24, wave: 1.4, wl: 70 });
    bed(1, { above: 0.5, wave: 1.8, wl: 50, ph: 2 });
    bed(1, { above: 0.74, wave: 1.2, wl: 90, ph: 4 });
    bed(1, { f: 0.38, df: 0.22, from: 0, to: 0.62 });
    // the Rogaland Gp's fine laminae
    bed(3, { f: 0.5, wave: 0.6, wl: 40 });
    bed(5, { f: 0.45, wave: 0.5, wl: 50, ph: 3 });
    // the chalk's bedding, here and there
    bed(EK, { f: 0.48, from: 0.0, to: 0.3 });
    bed(EK, { f: 0.48, from: 0.62, to: 1.02 });
    bed(TOR, { f: 0.36, from: 0.0, to: 0.24 });
    bed(TOR, { f: 0.62, from: 0.6, to: 0.9 });
    // the Cromer Knoll and Tyne: a few long beds, one thinning out
    bed(10, { f: 0.52, wave: 1.2, wl: 64 });
    bed(11, { f: 0.4, df: 0.5, from: 0.0, to: 0.55 });
    bed(11, { f: 0.7, wave: 1, wl: 70, ph: 1 });
    // the Smith Bank Fm's silty laminae, one thinning out
    bed(12, { f: 0.3, wave: 1.2, wl: 46 });
    bed(12, { f: 0.62, df: -0.6, from: 0.4, to: 1.02 });
    // the salt's flow banding, bent with the pillow
    [0.25, 0.5, 0.75].forEach(function (f, q) { bed(SALT, { f: f, wave: 1.4, wl: 24, ph: q * 1.7 }); });
    bed(14, { f: 0.5 });

    /* lenses: sand in the young mud, limestone or dolomite in the
       Hordaland, Tyne and Cromer Knoll; each thins out to nothing at its ends */
    var sandFill = "", sandDots = "", carbFill = "", carbMarks = "";
    function lensShape(kk, cx, f, len, h, flatTop) {
      var tp = [], bt = [], n = Math.max(5, Math.round(len / STEP));
      for (var q = 0; q <= n; q++) {
        var xx = cx - len / 2 + len * q / n, e = 2 * q / n - 1;
        var th = h * Math.pow(1 - e * e, 0.7);
        var yy = at0(tops0[kk], xx) + f * (at0(tops0[kk + 1], xx) - at0(tops0[kk], xx));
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
    function sandLens(kk, fx0, f, flen, h, channel) {
      var cx = fx0 * W, len = flen * W;
      if (!lensOk(kk, cx, f, len, h)) return;
      var L = lensShape(kk, cx, f, len, h, channel);
      sandFill += "M" + poly(L.top) + " L" + poly(L.bot.slice().reverse()) + "Z";
      var n = Math.round(len * h / 26);
      for (var q = 0; q < n; q++) {
        var t = R2(), xx = cx - len / 2 + len * (0.08 + 0.84 * t), e = 2 * (0.08 + 0.84 * t) - 1;
        var th = h * Math.pow(1 - e * e, 0.7), yy = mid(kk, xx, f) + th * ((channel ? 0.1 : -0.35) + R2() * 0.7);
        sandDots += "M" + r1(xx) + "," + r1(yy) + "h0.01";
      }
    }
    function carbLens(kk, fx0, f, flen, h) {
      var cx = fx0 * W, len = flen * W;
      if (!lensOk(kk, cx, f, len, h)) return;
      var L = lensShape(kk, cx, f, len, h, false);
      carbFill += "M" + poly(L.top) + " L" + poly(L.bot.slice().reverse()) + "Z";
      // a few joints across it, as in a limestone bed
      for (var xx = cx - len * 0.3 + R2() * 10 * u; xx < cx + len * 0.32; xx += (20 + R2() * 30) * u) {
        var e = 2 * (xx - (cx - len / 2)) / len - 1, th = h * Math.pow(1 - e * e, 0.7) * 0.8, yy = mid(kk, xx, f);
        if (th > 1.4 && R2() < 0.7) carbMarks += "M" + r1(xx) + "," + r1(yy - th * 0.4) + "L" + r1(xx + 0.4) + "," + r1(yy + th * 0.45);
      }
    }
    sandLens(0, 0.07, 0.2, 0.09, 7);
    sandLens(0, 0.86, 0.17, 0.12, 8);
    sandLens(0, 0.66, 0.4, 0.07, 6, true);
    sandLens(0, 0.93, 0.44, 0.06, 5);
    sandLens(1, 0.1, 0.62, 0.1, 6);
    sandLens(1, 0.7, 0.3, 0.08, 7, true);
    sandLens(1, 0.91, 0.58, 0.09, 6);
    sandLens(11, 0.68, 0.52, 0.06, 4);
    carbLens(1, 0.04, 0.36, 0.12, 3.6);
    carbLens(1, 0.82, 0.44, 0.14, 4);
    carbLens(1, 0.66, 0.78, 0.09, 3);
    carbLens(10, 0.9, 0.24, 0.1, 3);
    carbLens(11, 0.08, 0.84, 0.1, 3.2);

    /* sparse rock marks: shale dashes in a few beds only, ash in the Balder
       Fm, flint nodules in the chalk, clay in the tight zone, sand grains */
    function dashes(kk, fa, fb, len, gap, cls, x0f, x1f) {
      var xx = (x0f || 0) * W + R2() * gap;
      var xe = (x1f == null ? 1 : x1f) * W;
      while (xx < xe) {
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
        if (!blocked(xx, yy) && !nearWell(xx, yy, 5)) addMark(cls, "M" + r1(xx) + "," + r1(yy) + "h0.01");
      }
    }
    dashes(1, 0.32, 0.5, 6, 30, "geo-p geo-p-hordaland");
    dashes(0, 0.74, 0.9, 6, 42, "geo-p geo-p-nordland");
    grains(0, 0.12, "geo-p geo-p-nordland is-dot", 0.02, 0.28);
    dashes(4, 0.3, 0.7, 5, 34, "geo-p geo-p-lista");
    dashes(11, 0.45, 0.6, 6, 28, "geo-p geo-p-tyne");
    dashes(12, 0.42, 0.56, 7, 34, "geo-p geo-p-smith");
    // volcanic ash in the Balder Fm: small v's
    for (x = 8 * u + R2() * 30 * u; x < W; x += 46 * u + R2() * 40 * u) {
      var fv = 0.35 + R2() * 0.3, yv = mid(2, x, fv);
      if (!blocked(x, yv) && !nearFault(x, yv, 4) && !nearWell(x, yv, 6)) addMark("geo-p geo-p-balder", "M" + r1(x - 2.2) + "," + r1(yv - 1.6) + "L" + r1(x) + "," + r1(yv + 1.6) + "L" + r1(x + 2.2) + "," + r1(yv - 1.6));
    }
    // flint nodules in rows along the chalk's bedding
    [[EK, 0.28], [EK, 0.72], [TOR, 0.2], [TOR, 0.5], [TOR, 0.8], [HOD, 0.34]].forEach(function (rw, q) {
      for (var xx = R2() * 60 * u; xx < W; xx += (26 + R2() * 50) * u) {
        if (R2() < 0.35) continue;
        var yy = mid(rw[0], xx, rw[1]);
        if (blocked(xx, yy, 3) || nearFault(xx, yy, 5) || nearWell(xx, yy, 8)) continue;
        var rx = (1.6 + R2() * 1.6) * Math.min(1.2, u), ry = rx * (0.45 + R2() * 0.2), a = Math.atan2(mid(rw[0], xx + 6, rw[1]) - mid(rw[0], xx - 6, rw[1]), 12) * 180 / Math.PI;
        addMark("geo-flint", tag("ellipse", { cx: r1(xx), cy: r1(yy), rx: r1(rx), ry: r1(ry), transform: "rotate(" + r1(a) + " " + r1(xx) + " " + r1(yy) + ")" }));
      }
    });
    // clay flakes in the tight zone
    dashes(TZ, 0.3, 0.7, 3.5, 20, "geo-p geo-p-tight");
    // sand grains in the Rotliegend and its dune bedding
    grains(15, 0.22, "geo-p geo-p-rotliegend is-dot", 0.08, 0.92);
    for (x = 20 * u + R2() * 60 * u; x < W; x += (110 + R2() * 90) * u) {
      var fq = 0.3 + R2() * 0.3, yq = mid(15, x, fq), th = (at(tops[NU], x) - at(tops[15], x)) * 0.26;
      if (th < 4 || blocked(x, yq) || blocked(x + 30 * u, yq)) continue;
      for (j = 0; j < 3; j++) {
        var xo = x + j * 6 * u;
        addMark("geo-p geo-p-rotliegend", "M" + r1(xo) + "," + r1(yq - th / 2) + "Q" + r1(xo + 7 * u) + "," + r1(yq - th / 2 + 1) + " " + r1(xo + 12 * u) + "," + r1(yq + th / 2));
      }
    }

    /* fossils: each layer with the life of its age. Before 66 million years
       ago: ammonites, belemnites, rudists, sea urchins and sponges, with sea
       reptiles and the first modern sharks. After: mainly shells. */
    var fos = { slab: "", shell: "", bone: "", boneLine: "", soft: "", strom: "" };
    var placed = [];
    var fsz = clamp(u, 0.72, 1.3);
    function freeAt(xx, yy, rad) {
      if (xx < rad + 4 || xx > W - rad - 4) return false;
      if (inQuiet(xx, yy, rad + 8)) return false;
      if (nearWell(xx, yy, rad + 14) || nearFault(xx, yy, rad + 5)) return false;
      for (var q = 0; q < keepOut.length; q++) { var b = keepOut[q]; if (xx + rad > b.l && xx - rad < b.r && yy + rad > b.t && yy - rad < b.b) return false; }
      for (q = 0; q < placed.length; q++) { var p = placed[q]; var dx = p[0] - xx, dy = p[1] - yy; if (dx * dx + dy * dy < (p[2] + rad + 10) * (p[2] + rad + 10)) return false; }
      return true;
    }
    function dipAt(kk, xx) { return Math.atan2(mid(kk, xx + 6) - mid(kk, xx - 6), 12) * 180 / Math.PI; }
    var FR = rng(66);
    function scatter(kk, kind, count, size, lying) {
      var tries = 0, done = 0, want = Math.round(count * W / 1600);
      var r = size * fsz;
      while (done < want && tries < want * 40 + 20) {
        tries++;
        var xx = (0.02 + FR() * 0.96) * W;
        var t0 = at(tops[kk], xx), t1 = at(tops[kk + 1], xx);
        if (t1 - t0 < r * 2.6 + 6) continue;
        var yy = t0 + r * 1.3 + 3 + FR() * (t1 - t0 - 2.6 * r - 6);
        var rot = lying ? dipAt(kk, xx) + (FR() - 0.5) * 16 : dipAt(kk, xx) + (FR() - 0.5) * 70;
        if (!freeAt(xx, yy, r * 1.35)) continue;
        var tr0 = "translate(" + r1(xx) + " " + r1(yy) + ") rotate(" + r1(rot) + ")";
        fos.slab += tag("path", { d: blob(r * 1.4, r * (lying ? 0.95 : 1.3), Math.floor(FR() * 1e6)), transform: tr0 });
        fos.shell += tag("path", { d: FOSSIL[kind](r), transform: tr0 });
        placed.push([xx, yy, r * 1.35]);
        done++;
      }
    }
    // the sea reptiles first: they need the most room. Each lies along its
    // layer, under the text where the layer runs below it, or beside it
    function skeleton(kk, draw, scale, prefX) {
      var sk = draw(), best = null, hh = sk.h * scale / 2;
      function line(xx) {
        var yy = mid(kk, xx, 0.5);
        if (xx > Q.l - 20 && xx < Q.r + 20) yy = Math.max(yy, Q.b + 14 + hh);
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
          else if (inQuiet(x3, y3, hh * 0.6)) ok = false;
          else for (var g = 0; g < keepOut.length; g++) { var bx = keepOut[g]; if (x3 > bx.l && x3 < bx.r && y3 + hh > bx.t && y3 - hh < bx.b) { ok = false; break; } }
        }
        if (!ok || Math.abs(yb - ya) > 0.16 * (x1 - x0)) continue;
        best = { x: xx, y: (ya + yb) / 2, a: Math.atan2(yb - ya, x1 - x0) * 180 / Math.PI };
        break;
      }
      if (!best) return false;
      var trf = "translate(" + r1(best.x) + " " + r1(best.y) + ") rotate(" + r1(best.a) + ") scale(" + r1(scale * 100) / 100 + ") translate(" + (-sk.cx) + " 0)";
      fos.slab += tag("path", { class: "is-slab", d: sk.slab, transform: "translate(" + r1(best.x) + " " + r1(best.y) + ") rotate(" + r1(best.a) + ") scale(" + r1(scale * 100) / 100 + ")" });
      fos.soft += tag("path", { d: sk.soft, transform: trf });
      fos.bone += tag("path", { d: sk.bone, transform: trf });
      fos.boneLine += tag("path", { d: sk.line, transform: trf });
      for (var q2 = -3; q2 <= 3; q2++) placed.push([best.x + q2 * sk.len * scale / 7, best.y + Math.tan(best.a * Math.PI / 180) * q2 * sk.len * scale / 7, 16 * scale]);
      return true;
    }
    var sks = clamp(0.95 * u, 0.62, 1.15);
    // the mosasaur in the Hod Fm, under the Tor Fm (mosasaurs lived in the
    // Late Cretaceous only, so nowhere deeper)
    [[HOD, 1], [HOD, 0.85], [HOD, 0.7]].some(function (o) { return skeleton(o[0], mosasaur, sks * o[1], 0.42 * W); });
    // the plesiosaur in the Jurassic
    [[11, 0.95], [11, 0.8], [11, 0.66]].some(function (o) { return skeleton(o[0], plesiosaur, sks * o[1], 0.3 * W); });
    scatter(0, "bivalve", 3, 3.6);
    scatter(0, "gastropod", 2, 3.6);
    scatter(1, "bivalve", 2, 3.6);
    scatter(1, "tooth", 2, 3.4);
    scatter(1, "gastropod", 1, 3.4);
    scatter(EK, "echinoid", 1.5, 3.8);
    scatter(EK, "bivalve", 1.5, 3.4);
    scatter(TOR, "belemnite", 2, 5, true);
    scatter(TOR, "echinoid", 1, 3.8);
    scatter(TOR, "ammonite", 1, 5);
    scatter(TOR, "sponge", 1, 3.8);
    scatter(HOD, "inoceramus", 1, 5.4, true);
    scatter(HOD, "ammonite", 1, 5);
    scatter(HOD, "sponge", 1, 3.8);
    scatter(10, "ammonite", 2, 5.2);
    scatter(10, "belemnite", 2, 5, true);
    scatter(10, "rudist", 1, 4.2);
    scatter(10, "tooth", 1, 3.4);
    scatter(11, "ammonite", 2, 5.6);
    scatter(11, "belemnite", 1, 5, true);
    // stromatolites grow up from the foot of the Zechstein limestone
    for (var sx = (0.02 + FR() * 0.04) * W; sx < W - 14; sx += (0.05 + FR() * 0.07) * W) {
      if (FR() < 0.3) continue;
      var sb = at(tops[15], sx) - 1.5, st = at(tops[14], sx);
      var sh = Math.min(12, (sb - st) * 0.7);
      var swd = (9 + FR() * 9) * fsz;
      if (sh < 5 || blocked(sx, sb - sh / 2) || blocked(sx - swd / 2, sb) || blocked(sx + swd / 2, sb)) continue;
      fos.strom += tag("path", { d: stromatolite(swd, sh * (0.75 + FR() * 0.25)), transform: "translate(" + r1(sx) + " " + r1(sb) + ")" });
    }

    /* small fractures in the chalk and the layers just over the crest, where
       the dome is bent the most */
    var frac = "";
    (function () {
      var FRr = rng(1903), want = Math.round(34 * W / 1600), n = 0, tries = 0;
      while (n < want && tries < want * 30) {
        tries++;
        var t = FRr() * 2 - 1, xx = xCrest + (t < 0 ? t * 0.75 * wl : t * 0.75 * wr);
        var w = dome(xx, xc, wl, wr, 1.15);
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

    /* the faults as drawn: a fine line tapering to nothing at both ends */
    var faultD = "";
    FAULTS.forEach(function (f) {
      var a = [], b = [], n = 40;
      for (var q = 0; q <= n; q++) {
        var t = q / n, yy = f.yT + (f.yB - f.yT) * t, xx = fx(f, yy);
        var wd = 0.5 * Math.pow(Math.sin(Math.PI * t), 0.5) + 0.04;
        var nx = 1 / Math.sqrt(1 + fdx(f, yy) * fdx(f, yy)), ny = -fdx(f, yy) * nx;
        a.push([xx + nx * wd, yy + ny * wd]); b.unshift([xx - nx * wd, yy - ny * wd]);
      }
      faultD += "M" + poly(a) + " L" + poly(b) + "Z";
    });

    /* boundary lines */
    var lines = [];
    var LINE = ["", "is-group", "is-group", "", "", "", "is-ekofisk", "is-tight", "is-tor", "", "is-group", "is-group", "is-group", "is-salt", "", "is-group"];
    for (k = 1; k < NU; k++) lines.push(tag("path", { class: "geo-line " + LINE[k], d: "M" + poly(tl[k]) }));
    lines.push(tag("path", { class: "geo-line is-base", d: "M" + poly(tl[NU]) }));
    var seabedLine = tag("path", { class: "geo-seabed", d: "M" + poly(tl[0]) });

    /* the basement: crystalline granite, as facets of pink feldspar, grey
       quartz and dark mica. Drawn here above Ta kontakt's edge, and on down
       behind Ta kontakt in its own drawing. */
    var kBot = B + m.kH;
    var facets = { a: "", b: "", c: "", d: "" }, crystals = { fsp: "", qtz: "", mica: "", plus: "" };
    var facetsUp = { a: "", b: "", c: "", d: "" }, crystalsUp = { fsp: "", qtz: "", mica: "", plus: "" };
    (function () {
      var cw = 22 * u, chh = 17 * u, y0 = B - 46 * u;
      var cols = Math.ceil((W + 40) / cw) + 1, rows = Math.ceil((kBot - y0) / chh) + 1;
      var P = [];
      for (var rI = 0; rI <= rows; rI++) {
        var row = [];
        for (var cI = 0; cI <= cols; cI++) {
          var jx = (hash2(rI, cI) - 0.5) * 0.7 * cw, jy = (hash2(cI + 91, rI + 7) - 0.5) * 0.7 * chh;
          row.push([-0.0125 * W + cI * cw + jx, y0 + rI * chh + jy]);
        }
        P.push(row);
      }
      var KEYS = ["a", "a", "a", "b", "b", "c", "d", "d", null, null];
      function tri(p, q, r2, seed) {
        var key = KEYS[Math.floor(hash2(seed, 5) * KEYS.length)];
        if (!key) return;
        var d = "M" + xy(p) + "L" + xy(q) + "L" + xy(r2) + "Z";
        var lo = Math.min(p[1], q[1], r2[1]), hi = Math.max(p[1], q[1], r2[1]);
        if (lo < B + 2) facetsUp[key] += d;
        if (hi > B - 2) facets[key] += d;
      }
      for (rI = 0; rI < rows; rI++) for (cI = 0; cI < cols; cI++) {
        var p00 = P[rI][cI], p01 = P[rI][cI + 1], p10 = P[rI + 1][cI], p11 = P[rI + 1][cI + 1], sd = rI * 977 + cI;
        if (hash2(sd, 3) < 0.5) { tri(p00, p10, p11, sd * 2); tri(p00, p11, p01, sd * 2 + 1); }
        else { tri(p00, p10, p01, sd * 2); tri(p10, p11, p01, sd * 2 + 1); }
      }
      // crystals: feldspar laths, quartz grains, mica flakes and the granite +
      var CR = rng(5150), n = Math.round(W * (kBot - y0) / (1700 * u * u));
      for (var q = 0; q < n; q++) {
        var xx = CR() * W, yy = y0 + CR() * (kBot - y0), kind = CR(), a = CR() * Math.PI, d = "";
        var sz = (1.3 + CR() * 1.5) * Math.min(1.25, u);
        if (kind < 0.34) {
          var ca = Math.cos(a), sa = Math.sin(a), L = sz * 1.7, wd = sz * 0.65;
          d = "M" + r1(xx - ca * L + sa * wd) + "," + r1(yy - sa * L - ca * wd) + "L" + r1(xx + ca * L + sa * wd) + "," + r1(yy + sa * L - ca * wd) +
            "L" + r1(xx + ca * L - sa * wd) + "," + r1(yy + sa * L + ca * wd) + "L" + r1(xx - ca * L - sa * wd) + "," + r1(yy - sa * L + ca * wd) + "Z";
        } else if (kind < 0.6) {
          d = "M" + r1(xx - sz) + "," + r1(yy) + "L" + r1(xx - sz * 0.2) + "," + r1(yy - sz * 0.9) + "L" + r1(xx + sz) + "," + r1(yy - sz * 0.2) + "L" + r1(xx + sz * 0.3) + "," + r1(yy + sz * 0.8) + "Z";
        } else if (kind < 0.93) {
          d = "M" + r1(xx - Math.cos(a) * sz) + "," + r1(yy - Math.sin(a) * sz) + "L" + r1(xx + Math.cos(a) * sz) + "," + r1(yy + Math.sin(a) * sz);
        } else {
          d = "M" + r1(xx - sz * 1.3) + "," + r1(yy) + "h" + r1(sz * 2.6) + "M" + r1(xx) + "," + r1(yy - sz * 1.3) + "v" + r1(sz * 2.6);
        }
        var cls = kind < 0.34 ? "fsp" : kind < 0.6 ? "qtz" : kind < 0.93 ? "mica" : "plus";
        if (yy < B + 6) crystalsUp[cls] += d;
        if (yy > B - 6) crystals[cls] += d;
      }
    })();
    defs.push(tag("clipPath", { id: "geo-bsm-clip" }, tag("path", { d: "M" + poly(tl[NU]) + " L" + r1(W + 12) + "," + r1(H + 4) + " L-12," + r1(H + 4) + "Z" })));
    var basementUp = tag("g", { class: "geo-bsm", "clip-path": "url(#geo-bsm-clip)" },
      tag("path", { class: "geo-bsm-base", d: "M" + poly(tl[NU]) + " L" + r1(W + 12) + "," + r1(H + 4) + " L-12," + r1(H + 4) + "Z" }) +
      ["a", "b", "c", "d"].map(function (key) { return tag("path", { class: "geo-bsm-" + key, d: facetsUp[key] }); }).join("") +
      ["fsp", "qtz", "mica", "plus"].map(function (key) { return tag("path", { class: "geo-xl-" + key, d: crystalsUp[key] }); }).join(""));

    /* labels */
    var lab = labels.map(function (L) {
      if (L.bracket) return tag("path", { class: "geo-bracket", d: L.bracket });
      return tag("text", { class: L.cls, x: 0, y: 0, "text-anchor": L.anchor, "dominant-baseline": "central", transform: "translate(" + r1(L.ax) + " " + r1(L.ay) + ") rotate(" + r1(L.angle) + ")" }, esc(L.text));
    }).join("");

    out.push(tag("defs", {}, defs.join("")));
    out.push(tag("g", { class: "geo-fills", mask: "url(#geo-mask-fill)" },
      fills.join("") +
      tag("path", { class: "geo-lens", d: sandFill }) +
      tag("path", { class: "geo-carb", d: carbFill }) +
      basementUp));
    var markOut = "";
    for (var mk in marks) markOut += mk === "geo-flint" ? tag("g", { class: mk }, marks[mk]) : tag("path", { class: mk, d: marks[mk] });
    out.push(tag("g", { class: "geo-marks", mask: "url(#geo-mask-line)" },
      tag("path", { class: "geo-bed", d: beds }) +
      markOut +
      tag("path", { class: "geo-p is-dot geo-p-nordland", d: sandDots }) +
      tag("path", { class: "geo-carb-line", d: carbMarks }) +
      tag("g", { class: "geo-slabs" }, fos.slab) +
      tag("g", { class: "geo-fossils" }, fos.shell) +
      tag("g", { class: "geo-strom" }, fos.strom) +
      tag("g", { class: "geo-fin" }, fos.soft) +
      tag("g", { class: "geo-bones" }, fos.bone) +
      tag("g", { class: "geo-bone-lines" }, fos.boneLine) +
      lines.join("") + seabedLine));
    out.push(tag("g", { class: "geo-labels" }, lab));
    rockSvg.innerHTML = out.join("");

    /* the basement behind Ta kontakt, muted behind its words */
    if (kSvg && m.kH > 0) {
      var kd = [];
      var kq = m.kText ? { l: m.kText.l - 24, r: m.kText.r + 24, t: m.kText.t - 18, b: m.kText.b + 18 } : null;
      if (kq) kd.push(tag("mask", { id: "geo-mask-k", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: m.kH },
        tag("rect", { x: 0, y: 0, width: W, height: m.kH, fill: "#fff" }) + softHole("geo-mk", kq, 48, 0.9, kd)));
      var bt = tr("geo.basement", "Grunnfjell: granitt");
      kSvg.setAttribute("viewBox", "0 0 " + W + " " + m.kH);
      kSvg.setAttribute("width", W);
      kSvg.setAttribute("height", m.kH);
      kSvg.innerHTML = tag("defs", {}, kd.join("")) +
        tag("g", { class: "geo-bsm", mask: kq ? "url(#geo-mask-k)" : null },
          tag("g", { transform: "translate(0 " + r1(-B) + ")" },
            ["a", "b", "c", "d"].map(function (key) { return tag("path", { class: "geo-bsm-" + key, d: facets[key] }); }).join("") +
            ["fsp", "qtz", "mica", "plus"].map(function (key) { return tag("path", { class: "geo-xl-" + key, d: crystals[key] }); }).join(""))) +
        tag("text", { class: "geo-label is-group is-basement", x: r1(RX), y: 16, "text-anchor": "end", "dominant-baseline": "central" }, esc(upper(bt)));
      kSvg.removeAttribute("hidden");
      root.classList.add("geo-on");
    }

    /* ── the platform, the well, the oil, fish and crabs ── */
    var front = [];
    var fdefs = [];

    // the well: down the conductor, straight on below the seabed, then
    // bending gently to the crest of the dome, into the Hod Fm under the oil
    var yFloor = SURFY - 52 * s;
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

    // the platform: a steel jacket on the seabed, the deck and its modules
    var rigParts = platform(xp, SURFY, seabedAt, s);
    fdefs.push(tag("clipPath", { id: "geo-dry" }, tag("rect", { x: 0, y: 0, width: W, height: r1(SURFY) })));
    fdefs.push(tag("clipPath", { id: "geo-wet" }, tag("rect", { x: 0, y: r1(SURFY), width: W, height: r1(H - SURFY) })));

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
    front.push(tag("g", { class: "geo-fish-front" }));
    front.push(tag("g", { class: "geo-crabs" }));
    front.push(tag("g", { class: "geo-oil-labels" }, oilLabels));
    frontSvg.innerHTML = front.join("");

    built = {
      W: W, H: H, s: s, u: u, xp: xp, xw: xw, xc: xCrest, S: S, SURFY: SURFY,
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt,
      yEkLen: lengthAtY(at(tops[EK], xCrest + 4) - 2), yFloor: yFloor, bitScale: bitScale,
      tops: tops, at: at, unitAt: function (yy, xx) { for (var q = NU - 1; q >= 0; q--) if (yy >= at(tops[q], xx)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rigParts.legs, crabSkip: seabedLabel,
      holes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-hole")),
      pipes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-pipe")),
      bit: frontSvg.querySelector(".geo-bit"),
      bitSize: frontSvg.querySelector(".geo-bit-size"),
      bitShake: frontSvg.querySelector(".geo-bit-shake"),
      teeth: frontSvg.querySelector(".geo-bit-teeth"),
      teethPhase: 0
    };

    // the drilling starts when the platform comes into view
    if (drillState === 2 || calm.matches) finishDrill();
    else { showDrill(0, 0); watchDrill(); }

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
  var SECTION_SIZE = [1, 1, 0.9, 0.8];

  // the well drilled down to len: the open hole behind the bit, each casing
  // string run once the bit has reached its shoe, and the bit itself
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
      // each string goes in while the bit waits at its shoe (the liner once
      // the well is at its full depth), and stays
      var on = k === 0 || p.classList.contains("is-set") || (len >= at - 0.5 && (len > at + 0.5 || drillState !== 1 || pausedAt(at)));
      p.classList.toggle("is-set", on);
      if (len > at + 0.5 && k < 3) sec = k + 1;
    });
    var pnt = b.pointAt(Math.max(len, 0.01));
    var sz = b.bitScale * SECTION_SIZE[Math.min(3, sec)];
    b.bit.setAttribute("transform", "translate(" + r1(pnt[0]) + " " + r1(pnt[1]) + ") rotate(" + r1(pnt[2]) + ")");
    b.bitSize.setAttribute("transform", "scale(" + r1(sz * 100) / 100 + ")");
    // the cones turn and the bit shakes a little while it cuts
    if (dt > 0 && drillState === 1 && !pausedAt(-1)) {
      b.teethPhase += dt * 7;
      var t = performance.now() / 1000;
      b.teeth.setAttribute("d", teethPath(b.teethPhase));
      b.bitShake.setAttribute("transform", "translate(" + r1(Math.sin(t * 41) * 0.3) + " " + r1(Math.sin(t * 53) * 0.25) + ") rotate(" + r1(Math.sin(t * 23) * 1.4) + ")");
    } else if (b.bitShake.hasAttribute("transform")) b.bitShake.removeAttribute("transform");
    if (len >= b.yEkLen && !oilShown) { oilShown = true; scene.classList.add("is-oil"); }
  }
  // is the bit standing still at a casing point (at a given one, or at any
  // when shoe < 0) while the casing goes in?
  function pausedAt(shoe) {
    if (drillState !== 1 || !drillTimes) return false;
    var t = (performance.now() - drillT0) / 1000, P = drillTimes.pauses;
    for (var q = 0; q < P.length; q++) if (t >= P[q][0] && t <= P[q][1] && (shoe < 0 || Math.abs(P[q][2] - shoe) < 1)) return true;
    return false;
  }

  function drillPlan() {
    // the bit runs down the conductor, then cuts: soft clay fast, the chalk
    // slowly; it waits at each casing point while the casing goes in
    var b = built, T = [0], Ls = [0], t = 0, pauses = [];
    var speed = [240, 170, 120, 120, 120, 120, 80, 60, 80, 70, 60, 60, 60, 60, 60, 60];
    for (var j = 1; j < b.pts.length; j++) {
      var u = Math.max(0, b.unitAt(b.pts[j][1], b.pts[j][0]));
      var seg = b.cum[j] - b.cum[j - 1];
      var v = b.cum[j] <= b.shoes[0] ? 420 : speed[u];
      for (var k = 0; k < 3; k++) {
        var sh = b.shoes[k];
        if (b.cum[j - 1] < sh && b.cum[j] >= sh) {
          t += (sh - b.cum[j - 1]) / v;
          T.push(t); Ls.push(sh);
          if (k > 0) { pauses.push([t, t + 0.9, sh]); t += 0.9; T.push(t); Ls.push(sh); }
          seg = b.cum[j] - sh;
        }
      }
      t += seg / v;
      T.push(t); Ls.push(b.cum[j]);
    }
    // at the bottom the bit waits while the liner goes in
    pauses.push([t, t + 1, b.total]);
    t += 1;
    T.push(t); Ls.push(b.total);
    return { T: T, L: Ls, pauses: pauses };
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
    if (built) showDrill(built.total, 0);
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
      showDrill(lenAtTime(t), dt);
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
    root.classList.remove("geo-on");
    if (kSvg) { kSvg.setAttribute("hidden", ""); kSvg.innerHTML = ""; }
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
