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
 * - Fish swim in the water and crabs walk on the seabed. (The layers hold no
 *   fossils: the owner had them all taken out, 2026-12-12.)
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
  var SKY0 = -36; // the drawing reaches this far above Jobberfaring's heading
  // the drawings of the platform and the boat, beside this script's folder
  var ART = (function () {
    var src = document.currentScript && document.currentScript.src;
    try { return src ? new URL("../img/north-sea/", src).href : "assets/img/north-sea/"; } catch (e) { return "assets/img/north-sea/"; }
  })();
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
  function r2(v) { return Math.round(v * 100) / 100; }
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
  // page's width), and how wide its fold is. The Hordaland Gp's top lies
  // flat: the dome dies out inside it. (The Smith Bank Fm's and the salt's
  // tops are drawn from the salt's own shape: see saltT.)
  var AMP = [0, 0, 69, 69.4, 69.8, 70.3, 72, 72.6, 73, 77, 82, 88, 0, 0, 0, 0, 0];
  var WID = [0, 1, 1.03, 1.03, 1.02, 1.02, 1, 1, 1, 0.97, 0.94, 0.91, 0, 0, 0, 0, 0];
  // the Zechstein salt: the owner's own drawing of it (zechstein.js), laid
  // over the salt's foot at its own scale: x a share of the page's width, y
  // in 1/1600 of the width over the foot. Thin on the flanks, where it has
  // flowed away, rising gently on the west into a dome under the field
  // whose walls bulge out in overhangs above a narrower neck. SALT_TOP is
  // its outline over the top, left to right, as pairs of (share of the
  // page's width x 10000, height over its foot in 1/1600 of the width x
  // 10); it runs in under each overhang and out again. (Should the drawing
  // be missing, the line traced for the salt before it stands in.)
  var ZS = window.GEO_ZECHSTEIN || null;
  function zsX(rx) {
    var mp = ZS.xmap, q = 1;
    while (q < mp.length - 1 && rx > mp[q][0]) q++;
    return mp[q - 1][1] + (mp[q][1] - mp[q - 1][1]) * (rx - mp[q - 1][0]) / (mp[q][0] - mp[q - 1][0]);
  }
  function zsH(ry) { return (ZS.foot - ry) * ZS.ky; }
  var SALT_TOP = [-600,205,135,205,404,195,519,195,633,198,828,218,915,220,1299,199,1694,159,1921,156,2204,131,2682,119,2837,121,2924,126,3005,136,3278,190,3351,200,3438,204,3640,201,3760,211,4028,253,4101,271,4267,318,4346,335,4440,344,4690,346,4784,353,4857,365,5069,414,5196,435,5297,442,5620,445,5876,457,5936,464,5988,480,6072,520,6158,545,6249,581,6281,599,6311,623,6339,652,6360,680,6377,712,6387,740,6393,780,6393,811,6388,842,6377,880,6331,987,6322,1015,6316,1045,6314,1066,6317,1107,6327,1146,6348,1187,6398,1258,6448,1315,6578,1428,6638,1476,6751,1547,6843,1613,6881,1636,6932,1657,7018,1681,7112,1700,7172,1705,7225,1700,7308,1678,7391,1680,7424,1677,7516,1652,7622,1637,7727,1602,7826,1579,7845,1570,7863,1557,7925,1493,8014,1417,8058,1368,8096,1307,8112,1272,8122,1244,8129,1215,8134,1184,8135,1152,8132,1110,8106,988,8097,936,8082,754,8081,722,8083,691,8089,661,8099,635,8119,608,8143,591,8260,542,8333,526,8359,516,8476,434,8604,365,8663,343,8755,314,8835,294,8902,282,8989,273,9486,245,9560,236,9753,201,9901,182,9955,178,10600,178];
  if (ZS) {
    SALT_TOP = [];
    for (var zq = 0; zq + 1 < ZS.top.length; zq += 2) SALT_TOP.push(zsX(ZS.top[zq]) * 10000, zsH(ZS.top[zq + 1]) * 10);
    // (its shapes, read once: each one's colour and outlines, in raw px)
    ZS.list = ZS.shapes.split("|").map(function (s1) {
      var c = s1.indexOf(":");
      return { c: +s1.slice(0, c), subs: s1.slice(c + 1).split(";").map(function (s2) {
        var v = s2.split(",").map(Number);
        for (var q = 2; q < v.length; q++) v[q] += v[q - 2];
        return v;
      }) };
    });
  }
  // the salt's height over its foot at share f of the width, as seen from
  // above: where an overhang hangs over the flank, the overhang's top
  function saltT(f) {
    var t = 0, q, f0, f1, t0, t1;
    f *= 10000;
    for (q = 0; q + 3 < SALT_TOP.length; q += 2) {
      f0 = SALT_TOP[q]; f1 = SALT_TOP[q + 2];
      if ((f - f0) * (f - f1) > 0 || f0 === f1) continue;
      t0 = SALT_TOP[q + 1]; t1 = SALT_TOP[q + 3];
      t = Math.max(t, t0 + (t1 - t0) * (f - f0) / (f1 - f0));
    }
    return t / 10;
  }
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

  /* ── the drill bit: a tricone bit, its tip at 0,0 and its pin (the thread
       that screws it to the drill string) up, about 26 units tall. Its three
       cones are drawn as wheels set with round carbide buttons (as in the
       owner's picture of one), gold as the owner asked (index.html,
       .geo-bit-cone), and each turns on its own as the bit cuts ── */
  var BIT_W = 17.9;   // its width across the cones' buttons
  var CONES = [
    { x: -4.4, y: -5.9, r: 3.5, n: 9, dir: 1 },    // left
    { x: 4.4, y: -5.9, r: 3.5, n: 9, dir: -1 },    // right
    { x: 0, y: -4.4, r: 3.9, n: 10, dir: 1 }       // the one facing us
  ];
  function coneWheel(c) {
    // the wheel round its own middle (0,0): a ring of carbide buttons
    // standing out round its rim, the cone with a row of smaller buttons set
    // in it, and the hub of its axle
    var teeth = "", i, n = c.n, ro = c.r + 0.35;
    for (i = 0; i < n; i++) {
      var a = i / n * 2 * Math.PI;
      teeth += "M" + r1(Math.cos(a) * ro - 0.7) + "," + r1(Math.sin(a) * ro) + "a0.7,0.7 0 1 0 1.4,0a0.7,0.7 0 1 0 -1.4,0";
    }
    var row = "";
    for (i = 0; i < n; i++) {
      var a2 = (i + 0.5) / n * 2 * Math.PI, rr = c.r * 0.62;
      row += "M" + r1(Math.cos(a2) * rr - 0.42) + "," + r1(Math.sin(a2) * rr) + "a0.42,0.42 0 1 0 0.84,0a0.42,0.42 0 1 0 -0.84,0";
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

  /* ── the tools behind the bit (the bottom-hole assembly), drawn after the
       owner's picture of them. From the bit up: the mud motor that turns it
       (its bearing section with a slot and ports, the bent housing's mark,
       and the spiral wraps of its power section), a stabilizer (three spiral
       blades, out nearly to the hole's wall) and a reamer (on its slim
       mandrel a cage of bowed blades set with round cutters). Each is a
       length of round steel with a threaded pin at its foot, screwed into
       the plain neck at the top of the tool below. Each is drawn with its
       foot at 0,0 and the rest of it up the well (-y), in the bit's own
       units; off is how far above the bit's tip its foot is. Their bodies
       are about 0.6 of the bit's width; the blades and the cutters reach
       out nearly as wide as the bit. They are shaded across their width
       (geo-bha-g), lit from the left, and outlined like a drawing; above
       them the drill pipe runs on up to the rig. ── */
  var BHA = (function () {
    var parts = [], off = 21.4;
    function r2(v) { return Math.round(v * 100) / 100; }
    function rect(x0, y0, x1, y1, cls) { return tag("path", { class: cls, d: "M" + r2(x0) + "," + r2(y0) + " H" + r2(x1) + " V" + r2(y1) + " H" + r2(x0) + " Z" }); }
    // a length of round steel from y0 up to y1, hw half-wide (tapering to
    // hw2 at its top, when that is given)
    function cyl(hw, y0, y1, hw2, cls) {
      var c = "geo-bha-cyl" + (cls ? " " + cls : "");
      if (hw2 == null || hw2 === hw) return rect(-hw, y0, hw, y1, c);
      return tag("path", { class: c, d: "M" + r2(-hw) + "," + r2(y0) + " H" + r2(hw) + " L" + r2(hw2) + "," + r2(y1) + " H" + r2(-hw2) + " Z" });
    }
    // lines cut round it
    function rings(hw, ys) { return tag("path", { class: "geo-bha-line", d: ys.map(function (y) { return "M" + r2(-hw) + "," + r2(y) + " H" + r2(hw); }).join(" ") }); }
    // the threaded pin at a tool's foot, from 0 up to -h
    function pin(hw, h) {
      var d = "";
      for (var y = -0.6; y > -h + 0.3; y -= 0.6) d += "M" + r2(-hw) + "," + r2(y) + " H" + r2(hw);
      return cyl(hw, 0, -h, null, "is-pin") + tag("path", { class: "geo-bha-thread", d: d });
    }
    function circ(x, y, r) { return "M" + r2(x - r) + "," + r2(y) + " a" + r + "," + r + " 0 1 0 " + r2(2 * r) + ",0 a" + r + "," + r + " 0 1 0 " + r2(-2 * r) + ",0"; }
    // ports: small round holes in the steel, their rims catching the light
    function ports(list) { return tag("path", { class: "geo-bha-port", d: list.map(function (p) { return circ(p[0], p[1], p[2]); }).join(" ") }); }
    // a point on a quadratic curve from a (t 0) by way of c to b (t 1)
    function qpt(a, c, b, t) { var s = 1 - t; return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]; }
    // a blade with chamfered ends, slanting from its foot (xa, ya) up to its
    // top (xb, yb), w wide; with t, the side of it (its thickness) shows to
    // its right, in shadow
    function bar(xa, ya, xb, yb, w, t) {
      function d(dx, dy) {
        var h = w / 2;
        return "M" + r2(xa - h + dx) + "," + r2(ya + dy) + " L" + r2(xb - h + dx) + "," + r2(yb + 1.4 + dy) + " L" + r2(xb + dx) + "," + r2(yb + dy) + " L" + r2(xb + h + dx) + "," + r2(yb + 1.4 + dy) +
          " L" + r2(xa + h + dx) + "," + r2(ya + dy) + " L" + r2(xa + dx) + "," + r2(ya + 1.4 + dy) + " Z";
      }
      return (t ? tag("path", { class: "geo-bha-blade is-shade", d: d(t, 0.5) }) : "") + tag("path", { class: "geo-bha-blade", d: d(0, 0) });
    }
    function add(L, svg, name) { parts.push({ off: off, L: L, svg: svg, name: name }); off += L; }

    // the mud motor, the bit screwed into its foot
    var M = 5.8;
    add(50,
      cyl(4.5, 0.4, -3.4) + cyl(4.5, -3.4, -4.6, M) + cyl(M, -4.6, -42.2) +
      // its bearing section: a slot cut in each side, ports, a button, and
      // the mark of the bent housing
      rings(M, [-7.4, -13.6, -15.9]) +
      rect(-M, -16.9, -4.2, -18.8, "geo-bha-slot") + rect(5.1, -16.9, M, -18.8, "geo-bha-slot") +
      tag("path", { class: "geo-bha-line", d: "M-5.8,-11 H0.6 L2.4,-10 H5.8" }) +
      ports([[-3.4, -20.4, 0.45], [-3.1, -17.9, 0.42], [3, -15, 0.5], [3.4, -12.2, 0.5], [3.2, -8.8, 0.55]]) +
      tag("path", { class: "geo-bha-cyl", d: circ(-5.5, -5.9, 0.6) }) +
      // its power section: the spiral wraps round it
      tag("path", { class: "geo-bha-band", d: [-42.2, -38.8, -35.4, -32].map(function (y) { return "M-5.8," + y + " L5.8," + r2(y + 3.4) + " V" + r2(y + 5.6) + " L-5.8," + r2(y + 2.2) + " Z"; }).join(" ") }) +
      ports([[3.4, -40.3, 0.65], [3.5, -33.3, 0.65], [-4, -32.9, 0.38]]) +
      // its top sub, with a port, then the shoulder and the neck that the
      // stabilizer screws into
      cyl(M, -42.2, -45.4) + ports([[3.6, -43.9, 0.45]]) +
      cyl(M, -45.4, -46.4, 3.8) + cyl(3.8, -46.4, -50) + rings(3.8, [-48.2]),
      "motor");

    // the stabilizer: three spiral blades, the one facing us slanting across
    // its middle and the other two standing out at its sides
    var S = 5.3;
    add(44,
      pin(3.4, 3.4) + cyl(3.9, -3.4, -4.2) + cyl(3.9, -4.2, -5.2, S) + cyl(S, -5.2, -35.4) +
      rings(S, [-7.4, -9.6, -10.2, -32, -32.8]) +
      tag("path", { class: "geo-bha-blade", d: "M-5.3,-29.8 L-8.4,-27 L-8,-13.8 L-5.3,-11.6 Z" }) +
      tag("path", { class: "geo-bha-blade is-shade", d: "M5.3,-29.4 L8.5,-26.6 L8.3,-13.6 L5.3,-11.4 Z" }) +
      tag("path", { class: "geo-bha-hl", d: "M-7.7,-26.4 L-7.35,-14.4" }) +
      bar(-2.6, -12, 2.6, -29.4, 2.8, 1.1) +
      cyl(S, -35.4, -36.6, 3.9) + cyl(3.9, -36.6, -44),
      "stab");

    // the reamer: on its slim mandrel a cage of blades bowed out round it,
    // the two at its sides and one facing us, set with round cutters that
    // ream the hole out to its full size
    var cage = (function () {
      var lo = -4.4, hi = -21, mid = (lo + hi) / 2;
      var A = [-3.7, lo], C = [-12, mid], B = [-4, hi], Ci = [-8, mid], Ai = [-3.3, lo - 0.6];
      function side(sx) {
        function p(q) { return r2(q[0] * sx) + "," + r2(q[1]); }
        return "M" + p(A) + " Q" + p(C) + " " + p(B) + " Q" + p(Ci) + " " + p(Ai) + " Z";
      }
      var cut = [], t, q;
      // along the outer edge of each side blade, standing out a little
      for (t = 0.14; t < 0.92; t += 0.126) {
        q = qpt(A, C, B, t);
        cut.push(circ(r2(q[0] + 0.3), r2(q[1]), 0.8), circ(r2(-q[0] - 0.3), r2(q[1]), 0.8));
      }
      // and up the middle of the blade facing us
      for (t = 0.12; t < 0.95; t += 0.19) {
        q = qpt([-0.8, lo - 0.9], [-1.6, mid], [1.6, hi + 0.6], t);
        cut.push(circ(r2(q[0]), r2(q[1]), 0.62));
      }
      return tag("path", { class: "geo-bha-cage", d: "M-3.7," + lo + " Q-12," + mid + " -4," + hi + " H4 Q12," + mid + " 3.7," + lo + " Z" }) +
        tag("path", { class: "geo-bha-blade", d: side(1) }) + tag("path", { class: "geo-bha-blade is-shade", d: side(-1) }) +
        tag("path", { class: "geo-bha-blade", d: "M-2.4,-5 Q-3.4,-13.2 0.6,-20.8 L2.6,-20.4 Q0.4,-12.4 0.8,-4.8 Z" }) +
        tag("path", { class: "geo-bha-cut", d: cut.join(" ") });
    })();
    add(46,
      pin(3.2, 3.2) + cyl(3.7, -3.2, -4.4) + cage + cyl(3.9, -3.9, -5.4) +
      cyl(4, -19.6, -21.4) + ports([[-1.9, -20.5, 0.5], [1.7, -20.5, 0.5]]) +
      cyl(4, -21.4, -22.4, 3.6) + cyl(3.6, -22.4, -30) +
      cyl(3.6, -30, -31, 4.5) + cyl(4.5, -31, -42) + rings(4.5, [-32.4, -33.1, -33.8, -40, -40.6]) +
      cyl(4.5, -42, -42.8, 3.7) + cyl(3.7, -42.8, -46),
      "reamer");
    return { parts: parts, top: off, pipeW: 4.2 };
  })();

  /* ── cuttings: chips of rock break off where the bit cuts, fly out to
       its sides and back up past it and its tools, tumbling and fading. A
       few angular shapes, each about 2 units across (scaled up to the
       chip's size), used over and over ── */
  var CHIPS = 44;
  var CHIP_D = (function () {
    var R = rng(909), out = [];
    for (var q = 0; q < 6; q++) {
      var n = 3 + (q % 3 === 0 ? 1 : 0) + (q === 4 ? 1 : 0), a0 = R() * Math.PI, pts = [];
      for (var k = 0; k < n; k++) {
        var a = a0 + (k + (R() - 0.5) * 0.5) / n * 2 * Math.PI, rr = 0.7 + R() * 0.45;
        pts.push(r1(Math.cos(a) * rr * 10) / 10 + "," + r1(Math.sin(a) * rr * 10) / 10);
      }
      out.push("M" + pts.join(" L") + "Z");
    }
    return out;
  })();

  /* ── state ── */
  /* a low-poly mesh over a box: near-equilateral triangles (rows offset by
     half a cell, the corners nudged a little, so there are no slivers or
     spikes), each shaded flat as if lit from the upper left. height(x, y)
     gives the surface's height towards us, rough adds a random bump at each
     corner (as a share of the cell), keep(x, y) says which triangles (by
     their middle) to draw. Returns the triangles by tone: l1..l3 lit, d1..d3
     in shade (and none for those that face us squarely) */
  function facets(x0, y0, x1, y1, g, seed, rough, height, keep, tone) {
    var R = rng(seed), rows = [], q, r, gh = g * 0.866;
    var nr = Math.ceil((y1 - y0) / gh) + 3, nc = Math.ceil((x1 - x0) / g) + 3;
    for (r = 0; r < nr; r++) {
      var row = [];
      for (q = 0; q < nc; q++) {
        var px = x0 - g + q * g + (r % 2 ? g / 2 : 0) + (R() - 0.5) * 0.4 * g;
        var py = y0 - gh + r * gh + (R() - 0.5) * 0.4 * gh;
        row.push([px, py, height(px, py) + (R() - 0.5) * rough * g]);
      }
      rows.push(row);
    }
    var L = [-0.5, -0.62, 0.6], ll = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]), o = {};
    L = [L[0] / ll, L[1] / ll, L[2] / ll];
    function tri(a, b, c) {
      if (!keep((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) return;
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      var sh = (nx * L[0] + ny * L[1] + nz * L[2]) / Math.sqrt(nx * nx + ny * ny + nz * nz) - L[2];
      if (tone) sh = tone((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, sh);
      var lv = clamp(Math.round(sh / 0.08), -3, 3);
      if (!lv) return;
      var key = lv > 0 ? "l" + lv : "d" + (-lv);
      o[key] = (o[key] || "") + "M" + xy(a) + "L" + xy(b) + "L" + xy(c) + "Z";
    }
    for (r = 0; r + 1 < nr; r++) for (q = 0; q + 1 < nc; q++) {
      var A = rows[r][q], B = rows[r][q + 1], C = rows[r + 1][q], D = rows[r + 1][q + 1];
      if (r % 2 === 0) { tri(A, B, C); tri(B, D, C); } else { tri(A, B, D); tri(A, D, C); }
    }
    return o;
  }
  function facetPaths(cls, o) {
    return ["d3", "d2", "d1", "l1", "l2", "l3"].map(function (key) { return o[key] ? tag("path", { class: cls + " is-" + key, d: o[key] }) : ""; }).join("");
  }

  var built = null;        // the last drawing: geometry and animated parts
  var drillState = 0;      // 0 waiting, 1 drilling, 2 done
  var life = null;         // fish and crabs
  var running = false;
  var visible = false;
  var lastT = 0;
  var sceneIO = null;
  var seaIO = null, seaSeen = true;  // the water near the window or not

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
    var kTop = bakgrunn.offsetHeight - o.y, kH = 0, kText = null, kPane = null;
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
        // and the pane of glass they stand on
        kPane = { l: io.x - ko.x, r: io.x - ko.x + ir.width, t: io.y - ko.y, b: io.y - ko.y + ir.height };
      }
    }
    return {
      W: bakgrunn.clientWidth,
      ox: o.x,
      surface: oc.t + SURF,
      oceanL: oc.l, oceanEl: ocean, oceanR: box(ocean.parentElement).r,
      oceanGap: parseFloat(getComputedStyle(ocean).getPropertyValue("--ocean-gap")) || 14,
      oceanFade: parseFloat(getComputedStyle(ocean).getPropertyValue("--ocean-fade")) || 20,
      seabed: (t.t + t.b) / 2,
      res: (lastText.t + lastText.b) / 2,
      textTop: box(entries[0]).t,
      textBottom: lastText.b,
      cl: cl, cr: cr, dl: dl,
      kTop: kTop, kH: kH, kText: kText, kPane: kPane
    };
  }

  /* ── drawing ── */
  var lastSig = "";
  function build() {
    // a window a few pixels wide is no real screen (a browser can report one
    // for a moment, e.g. while it captures the whole page as a picture): the
    // drawing stays as it is rather than being taken down and built again
    if (built && window.innerWidth < 200) return;
    if (phone.matches || !clipOK) { clear(); return; }
    var m = measure();
    if (!m) { clear(); return; }
    // nothing to do if the page looks just as it did
    var kt = m.kText || { l: 0, r: 0, t: 0, b: 0 };
    var sig = [m.W, m.ox, m.surface, m.seabed, m.res, m.textTop, m.textBottom, m.cl, m.cr, m.dl, m.kTop, m.kH, kt.l, kt.r, kt.t, kt.b].map(Math.round).join(",") + root.lang + calm.matches;
    if (sig === lastSig && built) return;
    lastSig = sig;
    scene.hidden = false;
    unpaint();
    stopLife();
    // a redrawn well stays drilled as far as it was (as a share of its length)
    var drillShare = built && built.total ? clamp(drillLen / built.total, 0, 1) : 0;

    var W = m.W;
    var u = W / 1600;                                   // the drawing's unit: it grows with the page
    var s = clamp(0.9 * u, 0.6, 1.25);                  // the platform's scale
    // the drawing begins a little above Jobberfaring's heading, in the gap
    // over it, where its sky fades in (and always high enough for the derrick)
    var top = Math.floor(Math.min(m.surface - 150 * s - 14, SKY0));
    var B = m.kTop - top;                               // Ta kontakt's top edge
    var H = Math.ceil(B) + 3;                           // (Ta kontakt covers the last pixels)
    var S = m.seabed - top, R = m.res - top, SURFY = m.surface - top;
    var O = R - S, D = B - R;
    if (O < 120 || D < 220) { clear(); return; }
    var i, j, k, x, y;

    // the text and its dates: no rock is drawn behind them; the rocks stop
    // here with a short fade, as the sea surface does
    var Q = { l: m.dl - 14, r: m.cr + 14, t: m.textTop - top - 10, b: m.textBottom - top + 14 };
    // across the page, everything is a share of its width
    var xc = 0.73 * W;                                  // the crest of the dome
    var wl = 0.2235 * W, wr = 0.14 * W;                 // its half-widths: its long side is the west
    // the platform, and its drilling slot: a little east of the crest, so
    // that the well bends gently over to it
    var xp = xc + 0.05 * W, xw = xp + 4 * s;
    // the horizon lies over the calm water line: between them, the far sea's
    // surface, seen from a little above it, reaching away into the distance
    var HZ = clamp(36 * u, 24, 52), yHor = SURFY - HZ;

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
          if (AMP[k]) y -= AMP[k] * u * dome(x, xc, wl * WID[k], wr * WID[k], 1.02, 1.2, 0.014 * W);
        }
        arr[i] = y;
      }
      tops0.push(arr);
    }
    // the salt's top, from its foot (as seen from above); and the Smith
    // Bank Fm's, which lies thin over the dome and thick in the hollows
    // beside it, where the salt flowed away from under it: between the Tyne
    // Gp's top and the salt's, a smoothed copy of the salt's shape
    function blur(arr2, sig) {
      var o2 = new Float64Array(N), rad = Math.ceil(3 * sig / STEP), wts = [], q, sum;
      for (q = -rad; q <= rad; q++) wts.push(Math.exp(-0.5 * Math.pow(q * STEP / sig, 2)));
      for (var i2 = 0; i2 < N; i2++) {
        sum = 0; o2[i2] = 0;
        for (q = -rad; q <= rad; q++) { var w3 = wts[q + rad]; o2[i2] += w3 * arr2[clamp(i2 + q, 0, N - 1)]; sum += w3; }
        o2[i2] /= sum;
      }
      return o2;
    }
    for (i = 0; i < N; i++) tops0[SALT][i] = tops0[SALT + 1][i] - saltT(xs[i] / W) * u;
    var zs = blur(tops0[SALT], 0.02 * W);
    for (i = 0; i < N; i++) tops0[12][i] = Math.min(tops0[11][i] + 0.4 * (zs[i] - tops0[11][i]), tops0[SALT][i] - 14);
    // the salt lifts the layers above it, and nothing gets thinner than its
    // minimum; the Rotliegend fills the half-grabens and thins out to
    // nothing over the highest crests
    var minT = [40, 40, 10, 9, 11, 9, chalk[0] * 0.8, chalk[1] * 0.8, chalk[2] * 0.8, chalk[3] * 0.8,
      0.5 * DEEP[0] * restD, 0.5 * DEEP[1] * restD, 14, 6, 0.6 * DEEP[4] * restD, 0];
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
       the east flank. Small half-arrows beside each show how it moved. */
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
    // the Smith Bank Fm's beds drape over the salt: where an overhang hangs
    // out over its flank they climb to meet it at no more than SLOPE, rather
    // than dropping straight down from its tip
    var drape = new Float64Array(N), SLOPE = 2.4 * STEP;
    for (i = 0; i < N; i++) drape[i] = Math.min(tops0[SALT][i], i ? drape[i - 1] + SLOPE : Infinity);
    for (i = N - 2; i >= 0; i--) drape[i] = Math.min(drape[i], drape[i + 1] + SLOPE);
    // Round the dome, though, the lower beds neither climb its walls and
    // crowd into the hollows under the overhangs nor run down along them:
    // coming in from either side they rise only gently (no faster than
    // TRUNC), meet under the crest in a low arch, and run into the salt,
    // which cuts them off, as at an unconformity; only the upper beds bend
    // up over the dome with the unit's top. (The owner asked for this on
    // the west flank, 2026-12-16: "the layers are like going slightly up
    // and cutting, and it's getting cut by the salt ... I still want to
    // retain some of this bend", and later that day for the east flank,
    // where the beds still hugged the salt: "you should also do this on the
    // right side ... bending in the middle of the salt, which makes no
    // sense at all".)
    var foot12 = new Float64Array(N), lagW = new Float64Array(N), lagE = new Float64Array(N), TRUNC = 0.3 * STEP;
    for (i = 0; i < N; i++) lagW[i] = i ? Math.max(drape[i], lagW[i - 1] - TRUNC) : drape[0];
    for (i = N - 1; i >= 0; i--) lagE[i] = i < N - 1 ? Math.max(drape[i], lagE[i + 1] - TRUNC) : drape[i];
    // (the two meet under the crest in a low arch, rounded off)
    var RND = 8, lagM = new Float64Array(N);
    for (i = 0; i < N; i++) lagM[i] = Math.max(lagW[i], lagE[i]);
    for (i = 0; i < N; i++) {
      var sw = 0, sv = 0;
      for (var j = Math.max(0, i - RND); j <= Math.min(N - 1, i + RND); j++) { var wj = RND + 1 - Math.abs(j - i); sw += wj; sv += wj * lagM[j]; }
      foot12[i] = lagM[i] > drape[i] + 0.01 ? Math.max(drape[i], sv / sw) : drape[i];
    }
    // the foot that the beds of unit kk at share f run down towards
    function footOf(kk, f) { return kk === 12 && f < 1 ? foot12 : tops0[kk + 1]; }
    function frac0(kk, f) { // a line at a share of unit kk, before the faults moved it
      // (the beds of the Nordland Gp run on level under the mound)
      var p = [], foot = footOf(kk, f);
      for (var q = 0; q < N; q++) p.push([xs[q], lvl(kk, tops0[kk][q] + (kk === 0 && f > 0 ? mound[q] : 0), foot[q], f)]);
      return p;
    }
    var tl = [];
    for (k = 0; k <= NU; k++) tl.push(cut(frac0(Math.min(k, NU - 1), k === NU ? 1 : 0)));
    // the salt's top as drawn: the traced line itself, which runs in under
    // each overhang and out again, so the Smith Bank Fm above it fills the
    // pockets there. A traced line in (share x 10000, height x 10) becomes
    // a line on the page, over the salt's foot.
    function saltLine(a) {
      var p = [];
      for (var q = 0; q + 1 < a.length; q += 2) {
        var xx = a[q] / 10000 * W;
        p.push([xx, at0(tops0[SALT + 1], xx) - a[q + 1] / 10 * u]);
      }
      return p;
    }
    // the salt's foot from x = xa back to xb (xa > xb), along its samples
    function saltFoot(xa, xb) {
      var p = [[xa, at0(tops0[SALT + 1], xa)]];
      for (var q = N - 1; q >= 0; q--) if (xs[q] < xa && xs[q] > xb) p.push([xs[q], tops0[SALT + 1][q]]);
      p.push([xb, at0(tops0[SALT + 1], xb)]);
      return p;
    }
    tl[SALT] = cut(saltLine(SALT_TOP));
    // the salt as drawn, which the Smith Bank Fm's lower beds run into on
    // the dome's flanks and over its crest: whether a point lies in it, and whether within
    // m px of it. Its traced top runs in under each overhang, so straight up
    // from a point in the salt that line is crossed an odd number of times,
    // from one over it (or in the hollow under an overhang) an even number.
    // (Nothing moved the salt: the faults all end above it.)
    var saltPts = saltLine(SALT_TOP), saltCols = {}, saltTopY = Infinity;
    saltPts.forEach(function (pp) { saltTopY = Math.min(saltTopY, pp[1]); });
    function saltHas(xx, yy) {
      if (yy < saltTopY || yy >= at0(tops0[SALT + 1], xx)) return false;
      var key = Math.round(xx * 4), c = saltCols[key], n = 0, q;
      if (!c) {
        var x4 = key / 4;
        c = saltCols[key] = [];
        for (q = 1; q < saltPts.length; q++) {
          var a = saltPts[q - 1], b = saltPts[q];
          if ((a[0] > x4) !== (b[0] > x4)) c.push(a[1] + (b[1] - a[1]) * (x4 - a[0]) / (b[0] - a[0]));
        }
      }
      for (q = 0; q < c.length; q++) if (c[q] < yy) n++;
      return n % 2 === 1;
    }
    function nearSalt(p, m) {
      return saltHas(p[0], p[1]) || saltHas(p[0] - m, p[1]) || saltHas(p[0] + m, p[1]) || saltHas(p[0], p[1] - m) || saltHas(p[0], p[1] + m);
    }
    var SALT_GAP = 0.8;

    function at(arr2, xx) { return at0(arr2, xx); }
    // (the Smith Bank Fm's beds run down towards foot12, which the faults
    // moved as they moved the tops, where it lies in the salt under the
    // dome; elsewhere towards the salt's top, as the other units' do)
    var foot12T = new Float64Array(N);
    for (i = 0; i < N; i++) foot12T[i] = foot12[i] > drape[i] + 0.01 ? foot12[i] + move(xs[i], foot12[i], -1)[1] : tops[SALT][i];
    function mid(ui, xx, f) { return lvl(ui, at(tops[ui], xx), at(ui === 12 ? foot12T : tops[ui + 1], xx), f == null ? 0.5 : f); }
    // the owner's line (drawn on their sketch of the page, 2026-12-17):
    // left of the text and under it the rocks are cleared away above it
    // and come in softly under it. It starts under the last job, two
    // thirds of the way across its words, a little under them, and runs
    // down to the left, ever flatter, to two thirds of the way down to the
    // Rotliegend Gp near the page's left edge, then on flat to the edge.
    // (Past its right end it rises on as steeply, under the words, where
    // the rocks fade out into them anyway, and stops.)
    var FLx1 = m.cl + 0.662 * (m.cr - m.cl), FLy1 = Q.b + 15;
    var FLx0 = 0.1212 * FLx1, FLy0 = FLy1 + 0.66 * (at(tops[15], FLx0) - FLy1);
    var FL_UP = 24, FL_DN = 36, FLend = FLx1 + 60;  // (gone 24 px over it, all there 36 px under it)
    function lineS(t) { return 1 + t * (-0.3047 + t * (-0.95696 + t * 0.26168)); }  // (its shape: 1 at the left, 0 at the right)
    var FLslope = -1.4336 * (FLy0 - FLy1) / (FLx1 - FLx0);
    function fadeLineY(xx) {
      if (xx <= FLx0) return FLy0;
      if (xx <= FLx1) return FLy1 + lineS((xx - FLx0) / (FLx1 - FLx0)) * (FLy0 - FLy1);
      return FLy1 + FLslope * (xx - FLx1);
    }
    // where nothing goes: behind the text and its dates, and over that line
    function inQuiet(xx, yy, pad) {
      pad = pad || 0;
      return (xx > Q.l - pad && xx < Q.r + pad && yy > Q.t - pad && yy < Q.b + pad) || (xx < FLend + pad && yy < fadeLineY(xx) - FL_UP + pad);
    }
    var seabedAt = function (xx) { return at(tops[0], xx); };
    function bandPath(a, b) { return "M" + poly(a) + " L" + poly(b.slice().reverse()) + "Z"; }
    function fracBand(kk, fa, fb) { return bandPath(cut(frac0(kk, fa)), cut(frac0(kk, fb))); }

    /* ── labels (placed first: the patterns keep clear of them) ── */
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
    var laneL = RX;    // the left edge of the names at the right
    var labels = [];   // {x, y, angle, anchor, cls, text}
    var keepOut = [];  // boxes the marks stay out of
    // the names' own boxes: the rock's texture and its fine lines run on
    // behind the names (each has a soft halo of its own, which keeps it
    // easy to read), and only the few larger marks keep off the words
    var nameBoxes = [];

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
      nameBoxes.push({ l: x0 - 3, r: x1 + 3, t: Math.min(ya, yb) - h, b: Math.max(ya, yb) + h });
      laneL = Math.min(laneL, x0);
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
      // the bracket; the rock runs on behind it and the group's name
      var xb = gx0 - 8;
      laneL = Math.min(laneL, xb - 3);
      var yt = at(tops[first], xb) + 3, ybt = at(tops[lastU + 1], xb) - 3;
      labels.push({ bracket: "M" + r1(xb - 3) + "," + r1(yt) + " L" + r1(xb) + "," + r1(yt) + " L" + r1(xb) + "," + r1(ybt) + " L" + r1(xb - 3) + "," + r1(ybt) });
      nameBoxes.push({ l: gx0 - 3, r: RX + 3, t: gy - 6.5, b: gy + 6.5 });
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
    var sbY = Math.min(seabedAt(sbX0), seabedAt(RX)) - 9 - clamp(10 * u, 7, 14);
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
    // (or of f.l, f.r, f.t and f.b on each side) outside it; with ease, the
    // fade starts and ends gently, as if the hole's edge were blurred
    function softHole(id, rect, f, strength, list, ease) {
      var g = [], sOp = strength;
      var fl = f.l != null ? f.l : f, fr = f.r != null ? f.r : f, ft = f.t != null ? f.t : f, fb = f.b != null ? f.b : f;
      function stops(a, b) {
        if (!ease) return tag("stop", { offset: 0, "stop-color": "#000", "stop-opacity": a }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": b });
        var o = "";
        for (var q = 0; q <= 12; q++) o += tag("stop", { offset: r1(q / 12 * 1000) / 1000, "stop-color": "#000", "stop-opacity": r1((a + (b - a) * smooth(q / 12)) * 1000) / 1000 });
        return o;
      }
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
      // (its pieces meet edge to edge: snapped to whole pixels, so that no
      // faint seam shows where they meet)
      return tag("g", { "shape-rendering": "crispEdges" }, g.join(""));
    }
    // the rocks and the water fade out into the text, as if the edge of a
    // hole round it had been blurred: from its right they reach a little
    // way in under its last words, dimmer and dimmer, and under its last
    // job they fade in slowly downwards. The lines and marks in the rocks
    // stop at the text's edge; the sea's line stops short of it, with the
    // short fade the line has. Marks also keep clear of the names.
    var full = { x: 0, y: 0, width: W, height: H, fill: "#fff" };
    var QF = { l: 20, r: 20, t: 20, b: 28 };
    var rotMin = Infinity;
    for (x = Q.l; x <= Q.r; x += 8) rotMin = Math.min(rotMin, at(tops[15], x));
    var FB = clamp(0.3 * (W - Q.r), 60, 170), FA = 0.76 * FB;          // (right: out of the text, and into it)
    var FD = clamp(0.42 * (rotMin - Q.b), 50, 160), FC = 30;           // (under it, and into its last lines' margin)
    var QW = { l: Q.l, r: Q.r - FA, t: Q.t, b: Q.b - FC }, QWF = { l: 20, r: FA + FB, t: 20, b: FC + FD };
    // left of the text and under it the rocks are cleared away over the
    // owner's line (fadeLineY): everything over it is gone, and under it
    // the rocks come in softly, from FL_UP px over it to FL_DN px under it.
    // Towards its right end, under the words, the soft band itself fades
    // out, and the rocks fade into the text as they always have.
    var clearD = "";
    if (Q.l > 2) {
      var clp = [], xq, q3, strips = "", cys = "";
      // (cleared outright down to the band, a little into it, so that no
      // seam shows where the two meet ...)
      for (xq = -24; xq < FLend; xq += 4) clp.push([xq, fadeLineY(xq) - FL_UP + 2]);
      clp.push([FLend, fadeLineY(FLend) - FL_UP + 2]);
      for (q3 = 0; q3 <= 12; q3++) cys += tag("stop", { offset: r1(q3 / 12 * 1000) / 1000, "stop-color": "#000", "stop-opacity": r1((1 - smooth(q3 / 12)) * 1000) / 1000 });
      defs.push(tag("linearGradient", { id: "geo-clear-y", x1: 0, x2: 0, y1: 0, y2: 1 }, cys));
      // (... and the band, in narrow upright strips that follow the line)
      for (xq = -24; xq < FLend; xq += 4) {
        var xm = xq + 2, yl = fadeLineY(xm);
        var fo = 1 - smooth((xm - (FLx1 - 60)) / 120);
        strips += tag("rect", { x: r1(xq), y: r1(yl - FL_UP), width: 4, height: FL_UP + FL_DN, fill: "url(#geo-clear-y)",
          "fill-opacity": fo < 1 ? r1(fo * 100) / 100 : null });
      }
      clearD = tag("g", { class: "geo-cleared" },
        tag("path", { d: "M-24,-40 L" + r1(FLend) + ",-40 L" + poly(clp.slice().reverse()) + "Z", fill: "#000" }) +
        tag("g", { "shape-rendering": "crispEdges" }, strips));
    }
    // the owner's upright line (2026-12-18): the Tyne Gp, the Smith Bank Fm
    // and the Zechstein's salt and limestone stop at a line straight down
    // from just left of the last job's first word, and go no further left:
    // they fade out towards it over FS px and are gone past it. (The rocks
    // over them are cleared there already, by the line above; the Rotliegend
    // Gp and the basement under them run on, its top's line with them.)
    var stopD = "", stopL = "";
    var XS = m.cl - 4, FS = clamp(100 * u, 80, 150);
    if (XS > 2) {
      var sts = "";
      for (q3 = 0; q3 <= 12; q3++) sts += tag("stop", { offset: r1(q3 / 12 * 1000) / 1000, "stop-color": "#000", "stop-opacity": r1((1 - smooth(q3 / 12)) * 1000) / 1000 });
      defs.push(tag("linearGradient", { id: "geo-stop-x", x1: 0, x2: 1, y1: 0, y2: 0 }, sts));
      var dn = function (p, dy) { return p.map(function (pt) { return [pt[0], pt[1] + dy]; }); };
      // (from a little over the Tyne Gp's top, so its line goes too, down
      // to the Rotliegend Gp's top: for the rocks half a pixel into it, so
      // no sliver of limestone shows over it, and for the lines and marks
      // a little short of it, so the line along its top stays whole)
      defs.push(tag("clipPath", { id: "geo-stop-f" }, tag("path", { d: bandPath(dn(tl[11], -3), dn(tl[15], 0.5)) })));
      defs.push(tag("clipPath", { id: "geo-stop-l" }, tag("path", { d: bandPath(dn(tl[11], -3), dn(tl[15], -0.8)) })));
      var stopIn = tag("rect", { x: -24, y: -40, width: r1(XS + 24), height: H + 80, fill: "#000" }) +
        tag("rect", { x: r1(XS), y: -40, width: r1(FS), height: H + 80, fill: "url(#geo-stop-x)" });
      stopD = tag("g", { class: "geo-stopped", "clip-path": "url(#geo-stop-f)" }, stopIn);
      stopL = tag("g", { class: "geo-stopped", "clip-path": "url(#geo-stop-l)" }, stopIn);
    }
    var fillMaskIn = tag("rect", full) + softHole("geo-mf", QW, QWF, 1, defs, true) + clearD + stopD;
    defs.push(tag("mask", { id: "geo-mask-fill", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, fillMaskIn));
    // (the lines, marks and the oil stop at the text's edge and fade in out
    // of it no faster than the rocks round them do, so that its words stay
    // easy to read and no line shows stronger than the rock it is in)
    var lineMaskIn = tag("rect", full) + softHole("geo-ml", Q, { l: QF.l, r: FB, t: QF.t, b: FD }, 1, defs, true) + clearD + stopL;
    defs.push(tag("mask", { id: "geo-mask-line", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, lineMaskIn));
    // the soft sediment under the seabed fades into the rock below
    defs.push(tag("linearGradient", { id: "geo-soft", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(S - 2), y2: r1(S + 16) },
      tag("stop", { offset: 0, class: "geo-soft-0" }) + tag("stop", { offset: 1, class: "geo-soft-1" })));

    /* ── the sky over the sea is the page's own colour, only a little warmer
       and lighter round the platform, as if its lights and its flare lit the
       air there. What lies over the sea fades out into the text, like the
       water under it, and left of the text there is none. ── */
    var skyMaskIn = tag("rect", full) + softHole("geo-ms", { l: -60, r: QW.r, t: -60, b: Q.b }, { l: 20, r: QWF.r, t: 20, b: QF.b }, 1, defs, true);
    defs.push(tag("mask", { id: "geo-mask-sky", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, skyMaskIn));
    // the same masks cut down to a band of the drawing, from y0 to y1. When
    // anything under a mask changes, the browser draws the mask's whole
    // region again, so what moves every frame (the water, the far sea) sits
    // under one of these. Where two bands of one thing meet they meet edge
    // to edge with no seam, as a mask's region is cut off at whole pixels.
    function bandMask(list, id, inner, y0, y1) {
      var ya = clamp(r1(y0), 0, H), yb = clamp(r1(y1), ya, H);
      list.push(tag("mask", { id: id, maskUnits: "userSpaceOnUse", x: 0, y: ya, width: W, height: r1(yb - ya) }, inner));
    }
    function stopsOf(cls, offs) { return offs.map(function (o, q) { return tag("stop", { offset: o, class: cls + q }); }).join(""); }
    defs.push(tag("radialGradient", { id: "geo-sky-glow" }, stopsOf("geo-sky-", [0, 0.5, 1])));
    // (round the platform's middle, and not up to the drawing's top edge)
    var skyY = SURFY - 64 * s, skySvg = tag("g", { class: "geo-sky-g", mask: "url(#geo-mask-sky)" },
      tag("ellipse", { class: "geo-sky", cx: r1(xw - 20 * s), cy: r1(skyY), rx: r1(290 * s), ry: r1(Math.max(20, Math.min(150 * s, skyY - 2))) }));

    /* fills: each unit in a muted colour, shaded through its thickness in
       steps that follow its shape (lightest at its top, darkest at its
       foot, like a gradient bent along the layer), with paler and darker
       beds that follow the layering. Nothing is outlined. */
    var fills = [];
    // (the Smith Bank Fm's shading and beds are kept inside it, where the
    // salt cuts them off round the dome)
    defs.push(tag("clipPath", { id: "geo-smith-clip" }, tag("path", { d: bandPath(tl[12], tl[SALT]) })));
    var GRAD = [[0, 0.09, "is-l2"], [0.09, 0.24, "is-l1"], [0.56, 0.74, "is-d1"], [0.74, 0.9, "is-d2"], [0.9, 1, "is-d3"]];
    for (k = 0; k < 15; k++) {
      var un = UNITS[k];
      fills.push(tag("path", { class: "geo-u geo-u-" + un.id, d: bandPath(tl[k], tl[k + 1]) }));
      if (k !== SALT && k !== TZ) {
        var gl = GRAD.map(function (g) { return [g, g[0] === 0 ? tl[k] : cut(frac0(k, g[0])), g[1] === 1 ? tl[k + 1] : cut(frac0(k, g[1]))]; });
        gl.forEach(function (g) { fills.push(tag("path", { class: "geo-grad " + g[0][2], d: bandPath(g[1], g[2]), "clip-path": k === 12 ? "url(#geo-smith-clip)" : null })); });
      }
    }
    /* along each fault the rock is shaded: darker in a narrow strip on the
       hanging wall's side (it dropped, and is dragged down against the
       fault), lit a little on the footwall's */
    var fShade = ["", "", ""], fLit = "";
    function faultStrip(ptAt, nrm, w0, n2) {
      // the strip from the fault out to w(t) on the side nrm points to
      var a = [], b = [];
      for (var q = 0; q <= n2; q++) {
        var t = q / n2, pp = ptAt(t), w = w0 * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.6);
        a.push(pp); b.unshift([pp[0] + nrm[0] * w, pp[1] + nrm[1] * w]);
      }
      return "M" + poly(a) + " L" + poly(b) + "Z";
    }
    FAULTS.forEach(function (f) {
      var ptAt = function (t) { var yy = f.yT + (f.yB - f.yT) * t; return [fx(f, yy), yy]; };
      var dxm = fdx(f, (f.yT + f.yB) / 2), ln = Math.sqrt(1 + dxm * dxm), nrm = [f.dir / ln, -f.dir * dxm / ln];
      [1, 0.62, 0.3].forEach(function (wf, q) { fShade[q] += faultStrip(ptAt, nrm, 12 * u * wf, 30); });
      fLit += faultStrip(ptAt, [-nrm[0], -nrm[1]], 5 * u, 30);
    });
    fills.push(tag("path", { class: "geo-fshade", d: fShade.join("") }) + tag("path", { class: "geo-flit", d: fLit }));
    // beds of a lighter or darker tone: [unit, from, to, light?]
    [[0, 0.3, 0.42, 1], [0, 0.6, 0.7, 0], [1, 0.16, 0.28, 0], [1, 0.46, 0.56, 1], [1, 0.72, 0.8, 0],
      [HOD, 0.12, 0.26, 0], [HOD, 0.42, 0.56, 0], [HOD, 0.72, 0.84, 0], [10, 0.3, 0.5, 1],
      [11, 0.22, 0.4, 0], [11, 0.62, 0.74, 1], [12, 0.25, 0.4, 1], [12, 0.62, 0.7, 0]].forEach(function (t) {
      fills.push(tag("path", { class: "geo-tone " + (t[3] ? "is-light" : "is-dark"), d: fracBand(t[0], t[1], t[2]), "clip-path": t[0] === 12 ? "url(#geo-smith-clip)" : null }));
    });

    /* the salt: the owner's own drawing of it, each of its shapes laid over
       the salt's foot, in the colours of their picture (each shape's own in
       --zc), kept inside the salt's outline */
    if (ZS) (function () {
      function pt(rx, ry) { var xx = zsX(rx) * W; return r1(xx) + "," + r1(at0(tops0[SALT + 1], xx) - zsH(ry) * u); }
      var o = "";
      ZS.list.forEach(function (sh) {
        var d = "", col = ZS.colours[sh.c];
        sh.subs.forEach(function (v) {
          d += "M" + pt(v[0], v[1]);
          for (var q = 2; q + 1 < v.length; q += 2) d += "L" + pt(v[q], v[q + 1]);
          d += "Z";
        });
        o += tag("path", { style: "--zc:" + col.slice(0, 7), d: d });
      });
      defs.push(tag("clipPath", { id: "geo-salt-clip" }, tag("path", { d: bandPath(tl[SALT], tl[SALT + 1]) })));
      fills.push(tag("g", { class: "geo-zs", "clip-path": "url(#geo-salt-clip)" }, o));
    })();
    // the soft sediment at the top of the Nordland Gp
    fills.push(tag("path", { class: "geo-soft", d: bandPath(tl[0], tl[0].map(function (p) { return [p[0], p[1] + 16]; })) }));

    /* marks: where they are not wanted */
    var R2 = rng(4242);
    var marks = {};
    function addMark(cls, d) { marks[cls] = (marks[cls] || "") + d; }
    // (with names false, the names' boxes do not count: the texture runs
    // on behind them)
    function blocked(xx, yy, pad, names) {
      pad = pad || 0;
      if (inQuiet(xx, yy, 4 + pad)) return true;
      var q, b;
      for (q = 0; q < keepOut.length; q++) { b = keepOut[q]; if (xx > b.l - pad && xx < b.r + pad && yy > b.t - pad && yy < b.b + pad) return true; }
      if (names !== false) for (q = 0; q < nameBoxes.length; q++) { b = nameBoxes[q]; if (xx > b.l - pad && xx < b.r + pad && yy > b.t - pad && yy < b.b + pad) return true; }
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
        if (blocked(xx, yy, h + 4) || nearFault(xx, yy, 8)) return false;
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
        if (blocked(xx - 4, yy, 5) || blocked(xx + 2 * dl + sp + 4, yy, 5) || nearFault(xx, yy, 8) || nearFault(xx + 2 * dl + sp, yy, 8)) continue;
        var thick = at(tops[kk + 1], xx) - at(tops[kk], xx), dy = Math.min(3.2, thick * 0.12);
        // (none where the salt cuts the Smith Bank Fm's beds off)
        if (kk === 12 && [xx, xx + dl + sp / 2, xx + 2 * dl + sp].some(function (x2) { return nearSalt([x2, mid(kk, x2, f) + dy / 2], dy / 2 + 2); })) continue;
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
        if (!blocked(xx, ya) && !blocked(xx + L, yb) && !nearFault(xx, ya, 4)) addMark(cls, "M" + r1(xx) + "," + r1(ya) + "L" + r1(xx + L) + "," + r1(yb));
        xx += L + gap * u * (0.6 + R2() * 0.8);
      }
    }
    function grains(kk, density, cls, fa, fb) {
      var n = Math.round(W * (reg[kk + 1] - reg[kk]) * density / 1000);
      for (var q = 0; q < n; q++) {
        var xx = R2() * W, yy = mid(kk, xx, fa + R2() * (fb - fa));
        if (yy < H - 2 && !blocked(xx, yy)) addMark(cls, "M" + r1(xx) + "," + r1(yy) + "h0.01");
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
      if (!blocked(x, yv) && !nearFault(x, yv, 4)) addMark("geo-p geo-p-balder", "M" + r1(x - 2.2) + "," + r1(yv - 1.6) + "L" + r1(x) + "," + r1(yv + 1.6) + "L" + r1(x + 2.2) + "," + r1(yv - 1.6));
    }
    // flint nodules along the chalk's bedding
    [[EK, 0.5], [TOR, 0.3], [TOR, 0.7], [HOD, 0.4]].forEach(function (rw) {
      for (var xx = R2() * 80 * u; xx < W; xx += (50 + R2() * 70) * u) {
        if (R2() < 0.4) continue;
        var yy = mid(rw[0], xx, rw[1]);
        if (blocked(xx, yy, 3) || nearFault(xx, yy, 5)) continue;
        var rx = (1.6 + R2() * 1.4) * Math.min(1.2, u), ry = rx * (0.45 + R2() * 0.2), a = Math.atan2(mid(rw[0], xx + 6, rw[1]) - mid(rw[0], xx - 6, rw[1]), 12) * 180 / Math.PI;
        addMark("geo-flint", tag("ellipse", { cx: r1(xx), cy: r1(yy), rx: r1(rx), ry: r1(ry), transform: "rotate(" + r1(a) + " " + r1(xx) + " " + r1(yy) + ")" }));
      }
    });
    // clay flakes in the tight zone
    dashes(TZ, 0.3, 0.7, 3.5, 34, "geo-p geo-p-tight");
    // a few grains of sand in the Rotliegend, above Ta kontakt's edge
    grains(15, 0.06, "geo-p geo-p-rotliegend is-dot", 0.15, 0.85);

    var fsz = clamp(u, 0.72, 1.3);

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
        if (blocked(xx, yy, 2) || nearFault(xx, yy, 4)) continue;
        var dipN = Math.atan2(mid(kk, xx + 6) - mid(kk, xx - 6), 12) + Math.PI / 2 + (FRr() - 0.5) * 0.5;
        var L = (2.5 + FRr() * 4.5) * fsz;
        frac += "M" + r1(xx - Math.cos(dipN) * L / 2) + "," + r1(yy - Math.sin(dipN) * L / 2) + "L" + r1(xx + Math.cos(dipN) * L / 2) + "," + r1(yy + Math.sin(dipN) * L / 2);
        n++;
      }
    })();

    /* ── the rock's own texture, after the owner's pictures of how its
       layers should look (2026-12-13): fine laminae, dark and pale, in the
       bedded units; stringers of grit in the young mud and in a few beds
       further down; the Våle Fm's marl, the Tor Fm's chalk and the
       Zechstein limestone laid in bricks, as limestone is drawn; speckles
       in the silty and sandy units;
       and a thin dark line where one unit meets the next. All of it
       follows the beds as the faults left them, and keeps clear of the
       text and the faults; it runs on behind the names and along the
       well's path, as the owner asked (2026-12-14). The salt has none of
       it: it is the owner's drawing, as they made it. ── */
    var TXr = rng(1213), tex = {}, texOrder = [], spkEls = "";
    // (the Smith Bank Fm's beds, which the salt now cuts round the dome,
    // take their random draws from TX12; TXr still makes the draws of
    // the beds as they ran before, so that the texture of every other unit
    // keeps its place)
    var TX12 = rng(1216);
    function addTex(cls, d) {
      if (!d) return;
      if (!(cls in tex)) { tex[cls] = ""; texOrder.push(cls); }
      tex[cls] += d;
    }
    // a level at share f of unit kk at x, before the faults moved it (as in
    // frac0), and where the faults put it
    // (foot, if given, in place of footOf's: the Smith Bank Fm's beds as
    // they ran before the salt cut them, for the random draws they made)
    function lvl0(kk, xx, f, foot) {
      var t0 = at0(tops0[kk], xx) + (kk === 0 && f > 0 ? at0(mound, xx) : 0);
      return lvl(kk, t0, at0(foot || footOf(kk, f), xx), f);
    }
    function bedPt(kk, xx, f, foot) { return shift([xx, lvl0(kk, xx, f, foot)]); }
    // whether a mark may go at a point: not where it would be hidden anyway
    // (behind the text, or in the cleared ground left of it), nor on a
    // fault. It runs on behind the names and along the well's path, which
    // is as full of rock as the ground round it until the bit cuts through
    function texOk(p, padF) { return !blocked(p[0], p[1], 0, false) && !nearFault(p[0], p[1], padF == null ? 2.5 : padF); }
    // the stretches of a line that may be drawn, each its own subpath; with
    // salt, they keep SALT_GAP px clear of the salt too, and a stretch that
    // runs into it ends right at that distance from its edge, cut off by it
    function texRuns(p, minLen, padF, salt) {
      var o = "", cur = [], prev = null, prevT = false, prevS = false;
      function flush() {
        if (cur.length > 1) {
          var Lr = 0;
          for (var q2 = 1; q2 < cur.length; q2++) Lr += Math.hypot(cur[q2][0] - cur[q2 - 1][0], cur[q2][1] - cur[q2 - 1][1]);
          if (Lr >= minLen) o += "M" + poly(cur);
        }
        cur = [];
      }
      // (between a, clear of the salt, and b, too near it: the last point clear of it)
      function edge(a, b) {
        for (var it = 0; it < 8; it++) {
          var mp = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          if (nearSalt(mp, SALT_GAP)) b = mp; else a = mp;
        }
        return a;
      }
      for (var q = 0; q < p.length; q++) {
        var t = texOk(p[q], padF), sN = salt ? nearSalt(p[q], SALT_GAP) : false;
        if (t && !sN) {
          if (prev && prevT && prevS) cur.push(edge(p[q], prev));
          cur.push(p[q]);
        } else {
          if (prev && t && sN && prevT && !prevS) cur.push(edge(prev, p[q]));
          flush();
        }
        prev = p[q]; prevT = t; prevS = sN;
      }
      flush();
      return o;
    }
    // the parts of a line that may show: not those behind the text or in
    // the cleared ground left of it (the faults all lie right of the text)
    function shownParts(p) {
      var parts = [], cur = [];
      for (var q = 0; q < p.length; q++) {
        var x2 = p[q][0], y2 = p[q][1];
        if (x2 < Q.l - 6 || (x2 < Q.r + 6 && y2 > Q.t - 6 && y2 < Q.b + 6)) { if (cur.length > 1) parts.push(cur); cur = []; }
        else cur.push(p[q]);
      }
      if (cur.length > 1) parts.push(cur);
      return parts;
    }
    // a line along the beds at share f of unit kk (as frac0 has it, with a
    // faint wave of its own if wave is given), as the faults left it: only
    // the parts of it that may show, each cut at the faults on its own.
    // (A point is left out only where it is hidden for sure, wherever a
    // fault may move it: M px inside the text's box, or left of it.)
    function bedParts(kk, f, wave, foot) {
      var parts = [], cur = [], M = 14;
      foot = foot || footOf(kk, f);
      function brk() { if (cur.length > 1) parts.push(cur); cur = []; }
      for (var q = 0; q < N; q++) {
        var x2 = xs[q];
        if (x2 < Q.l - M) { brk(); continue; }
        var y2 = lvl(kk, tops0[kk][q] + (kk === 0 && f > 0 ? mound[q] : 0), foot[q], f) + (wave ? wave(x2) : 0);
        if (x2 > Q.l + M && x2 < Q.r - M && y2 > Q.t + M && y2 < Q.b - M) { brk(); continue; }
        cur.push([x2, y2]);
      }
      brk();
      return parts.map(cut);
    }
    // a line cut into pieces len() long, gap() apart
    function piecesOf(p, len, gap) {
      var c = [0], q, n = p.length, out = [];
      for (q = 1; q < n; q++) c.push(c[q - 1] + Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1]));
      function ptAt(sl, j2) {
        var f = clamp((sl - c[j2 - 1]) / ((c[j2] - c[j2 - 1]) || 1), 0, 1);
        return [p[j2 - 1][0] + (p[j2][0] - p[j2 - 1][0]) * f, p[j2 - 1][1] + (p[j2][1] - p[j2 - 1][1]) * f];
      }
      var s0 = TXr() * gap(), j = 1;
      while (s0 < c[n - 1]) {
        var e = Math.min(c[n - 1], s0 + len());
        while (j < n - 1 && c[j] < s0) j++;
        var seg = [ptAt(s0, j)], j3 = j;
        while (j3 < n - 1 && c[j3] < e) { seg.push(p[j3]); j3++; }
        seg.push(ptAt(e, j3));
        out.push(seg);
        s0 = e + gap();
      }
      return out;
    }
    // points every step() px along a line
    function along(p, step, fn) {
      var s1 = step() * TXr();
      for (var q = 1; q < p.length; q++) {
        var a = p[q - 1], b = p[q], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // (not along a fault, where the line jumps)
        if (Math.abs(b[1] - a[1]) > 1.5 * Math.abs(b[0] - a[0]) + 1) { s1 = step(); continue; }
        while (s1 < l) { fn(a[0] + (b[0] - a[0]) * s1 / l, a[1] + (b[1] - a[1]) * s1 / l); s1 += step(); }
        s1 -= l;
      }
    }
    // how thick unit kk is, on the whole
    function unitTh(kk) {
      var t = 0;
      for (var xa = 0.05; xa < 1; xa += 0.1) t += (at(tops[kk + 1], xa * W) - at(tops[kk], xa * W)) / 10;
      return t;
    }

    // speckles: small grains, dark or pale, laid over a few of the units
    // from two tiles, one dark and one pale
    // (and grains in the gneiss: paleShare of them pale)
    function speckTile(id, w, h, n, seed, paleShare, cls) {
      var r = rng(seed), d = ["", "", "", "", "", ""], WD = [0.9, 1.4, 2];
      for (var q = 0; q < n; q++) {
        var xx = r() * w, yy = r() * h, sz = r(), kq = sz < 0.6 ? 0 : sz < 0.9 ? 1 : 2, rad = WD[kq] / 2 + 0.2;
        var kd = kq + (r() < paleShare ? 3 : 0);
        // (a grain on the tile's edge is laid on the far edge too, so the
        // tiles join without a seam)
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
          var gx = xx + ox * w, gy = yy + oy * h;
          if (gx > -rad && gx < w + rad && gy > -rad && gy < h + rad) d[kd] += "M" + r1(gx) + "," + r1(gy) + "h0.01";
        }
      }
      return tag("pattern", { id: id, patternUnits: "userSpaceOnUse", width: w, height: h },
        d.map(function (dd, kd) { return dd ? tag("path", { class: (cls || "geo-spk-dot") + (kd > 2 ? " is-l" : ""), d: dd, "stroke-width": WD[kd % 3] }) : ""; }).join(""));
    }
    defs.push(speckTile("geo-spk-d", 137, 97, 70, 31, 0));
    defs.push(speckTile("geo-spk-d2", 181, 127, 90, 37, 0));
    defs.push(speckTile("geo-spk-l", 149, 103, 62, 41, 1));
    // [unit, from, to, tile, strength]
    [[1, 0.4, 0.52, "d", 0.7], [2, 0, 1, "l", 0.7], [4, 0, 1, "d", 0.85], [HOD, 0, 1, "d", 0.75], [HOD, 0, 1, "l", 0.55],
      [10, 0.12, 0.42, "l", 0.85], [10, 0.58, 0.84, "l", 0.7], [11, 0, 1, "d2", 0.6], [12, 0.03, 0.2, "d", 0.9]].forEach(function (sp) {
      // (the Smith Bank Fm's kept over the salt, where its beds run into it)
      var over = sp[0] !== 12 ? null : function (line) { return line.map(function (pp) { return [pp[0], Math.min(pp[1], at0(tops0[SALT], pp[0]) - 1)]; }); };
      var band = over ? bandPath(over(cut(frac0(12, sp[1]))), over(cut(frac0(12, sp[2])))) : fracBand(sp[0], sp[1], sp[2]);
      // (its strength in --spk-k, a fill-opacity, not an opacity of its own:
      // each opacity cut the lines' group into layers of their own, and the
      // browser then laid their mask on them only as it painted the screen,
      // where for a moment it could be missing and the lines showed right
      // across the page)
      spkEls += tag("path", { class: "geo-spk", d: band, fill: "url(#geo-spk-" + sp[3] + ")", style: "--spk-k:" + sp[4] });
    });

    // fine laminae in rows along the beds, each row broken into streaks of
    // its own lengths: [unit, rows' spacing (px), share of the rows dark,
    // from, to]
    [[0, 6.5, 0.72, 0.03, 0.97], [1, 6.5, 0.66, 0.03, 0.97], [2, 5, 0.3, 0.15, 0.85], [3, 4.5, 0.85, 0.12, 0.88],
      [4, 5, 0.75, 0.12, 0.88], [EK, 6, 0.3, 0.1, 0.9], [HOD, 7, 0.5, 0.05, 0.95], [10, 6, 0.5, 0.08, 0.92],
      [11, 6.5, 0.55, 0.05, 0.95], [12, 7, 0.65, 0.04, 0.96]].forEach(function (L) {
      var kk = L[0], n = Math.max(1, Math.round(unitTh(kk) * (L[4] - L[3]) / L[1]));
      for (var r = 0; r < n; r++) {
        var f = L[3] + (L[4] - L[3]) * (r + 0.5 + (TXr() - 0.5) * 0.7) / n;
        var dark = TXr() < L[2], thick = dark && TXr() < 0.25;
        var a = (0.4 + TXr() * 0.6) * u, wq = (120 + TXr() * 140) * u, ph1 = TXr() * 6.283;
        var d = "", smith = kk === 12, TXmain = TXr;
        var wave = function (x2) { return a * Math.sin(x2 / wq + ph1); };
        var len = dark ? function () { return (40 + TXr() * 180) * u; } : function () { return (25 + TXr() * 90) * u; };
        var gap = dark ? function () { return (10 + TXr() * 60) * u; } : function () { return (30 + TXr() * 110) * u; };
        if (smith) {
          bedParts(kk, f, wave, drape).forEach(function (line) { piecesOf(line, len, gap); });
          TXr = TX12;
        }
        bedParts(kk, f, wave).forEach(function (line) {
          piecesOf(line, len, gap).forEach(function (pc) { d += texRuns(pc, 6, null, smith); });
        });
        TXr = TXmain;
        addTex(dark ? "geo-lam " + (thick ? "is-d2" : "is-d") : "geo-lam is-l geo-p-" + UNITS[kk].id, d);
      }
    });

    // stringers of grit: small grains, dark and pale and of a few sizes, in
    // a thin band along a bed, with a pale streak through it: [unit, share]
    var gritD = {};
    [[0, 0.3], [0, 0.56], [0, 0.82], [1, 0.36], [1, 0.62], [HOD, 0.62], [10, 0.3], [10, 0.71], [12, 0.11]].forEach(function (G) {
      var kk = G[0], hw = 2.4, smith = kk === 12, TXmain = TXr;
      // (out: whether to draw it, or only make its draws)
      function row(foot, out) {
       bedParts(kk, G[1], null, foot).forEach(function (line) {
        piecesOf(line, function () { return (90 + TXr() * 320) * u; }, function () { return (25 + TXr() * 160) * u; }).forEach(function (pc) {
         if (out) addTex("geo-grit-streak geo-p-" + UNITS[kk].id, texRuns(pc, 10, null, smith));
         along(pc, function () { return 1.4 + TXr() * 2.6; }, function (xx, yy) {
           var p = [xx, yy + (TXr() + TXr() - 1) * hw];
           if (!texOk(p)) return;
           var key = (TXr() < 0.55 ? "is-d" : "is-l") + " " + (TXr() < 0.6 ? "is-s" : TXr() < 0.75 ? "is-m" : "is-g");
           if (out && !(smith && nearSalt(p, SALT_GAP))) gritD[key] = (gritD[key] || "") + "M" + r1(p[0]) + "," + r1(p[1]) + "h0.01";
         });
        });
       });
      }
      if (smith) { row(drape, false); TXr = TX12; }
      row(null, true);
      TXr = TXmain;
    });

    // bricks: the beds between rows of them, and the joints between the
    // bricks, each half a brick on from the one under it, square to the
    // beds; a few of the bricks a little paler or darker than the rest
    var brickTone = { l: "", d: "" };
    function bricks(kk, rowH, ratio) {
      var nR = Math.max(2, Math.round(unitTh(kk) / rowH)), r, x0;
      for (r = 1; r < nR; r++) bedParts(kk, r / nR).forEach(function (line) { addTex("geo-brick-bed", texRuns(line, 4)); });
      // (whether a and b lie on the same side of every fault)
      function sameSide(pa, pb) {
        for (var q = 0; q < FAULTS.length; q++) {
          var f = FAULTS[q];
          if (Math.max(pa[1], pb[1]) < f.yT - 2 || Math.min(pa[1], pb[1]) > f.yB + 2) continue;
          if ((side(f, pa[0], pa[1]) > 0) !== (side(f, pb[0], pb[1]) > 0)) return false;
        }
        return true;
      }
      for (r = 0; r < nR; r++) {
        var f0 = r / nR, f1 = (r + 1) / nR, fm = (f0 + f1) / 2, bl = ratio * unitTh(kk) / nR;
        var prev = null;
        for (x0 = -16 - (r % 2 ? bl / 2 : 0) - TXr() * bl * 0.4; x0 < W + 16; ) {
          // the joint at x0: from the bed over the row down to the one under
          // it, square to them
          var sl = (lvl0(kk, x0 + 2, fm) - lvl0(kk, x0 - 2, fm)) / 4;
          var yA = lvl0(kk, x0, f0), xB = x0 - sl * (lvl0(kk, x0, f1) - yA);
          var A = shift([x0, yA]), Bq = shift([xB, lvl0(kk, xB, f1)]);
          var jt = { a: A, b: Bq, x0: x0, xB: xB };
          if (sameSide(A, Bq) && texOk(A) && texOk(Bq) && texOk([(A[0] + Bq[0]) / 2, (A[1] + Bq[1]) / 2])) addTex("geo-brick-joint", "M" + xy(A) + "L" + xy(Bq));
          // the brick between the last joint and this one
          if (prev && TXr() < 0.6) {
            var tp = [], bt = [], q;
            for (q = 0; q <= 4; q++) {
              tp.push(shift([prev.x0 + (x0 - prev.x0) * q / 4, lvl0(kk, prev.x0 + (x0 - prev.x0) * q / 4, f0)]));
              bt.push(shift([prev.xB + (xB - prev.xB) * q / 4, lvl0(kk, prev.xB + (xB - prev.xB) * q / 4, f1)]));
            }
            var corners = [tp[0], tp[4], bt[0], bt[4]];
            if (corners.every(function (c) { return texOk(c) && sameSide(c, corners[0]); })) brickTone[TXr() < 0.5 ? "l" : "d"] += "M" + poly(tp) + " L" + poly(bt.reverse()) + "Z";
          }
          prev = jt;
          x0 += bl * (0.8 + TXr() * 0.4);
        }
      }
    }
    bricks(5, 6.5, 3);
    bricks(TOR, 8.4, 2.9);
    bricks(14, 7.2, 4);

    // The Smith Bank Fm had mud cracks here, short dark cracks hanging down
    // from a few of its beds; the owner asked for none (2026-12-16: "Remove
    // the black lines here that are going vertical ... remove them
    // entirely"), so none is drawn. Their random draws stay (along the beds
    // as they ran before the salt cut them), so that all the texture drawn
    // after them keeps its place.
    [[0.18, 0.3, 0.42], [0.44, 0.56, 0.66], [0.68, 0.79, 0.9]].forEach(function (lv) {
      for (var xx = TXr() * 20 * u; xx < W; xx += (10 + TXr() * 56) * u) {
        var f0 = lv[0] + (TXr() - 0.5) * 0.04, f1 = TXr() < 0.3 ? lv[2] : lv[1] + (TXr() - 0.5) * 0.06;
        if (TXr() < 0.3) f1 = f0 + (f1 - f0) * (0.35 + TXr() * 0.3);
        var A = bedPt(12, xx, f0, drape), Bq = bedPt(12, xx + (TXr() - 0.5) * 3, f1, drape);
        var pts = [A], nz = 2 + Math.floor(TXr() * 3), q;
        for (q = 1; q < nz; q++) pts.push([A[0] + (Bq[0] - A[0]) * q / nz + (TXr() - 0.5) * 2.6, A[1] + (Bq[1] - A[1]) * q / nz]);
        pts.push(Bq);
        if (!pts.every(function (p) { return texOk(p, 4); })) continue;
        var d = "M" + pts.map(xy).join("L");
        if (TXr() < 0.3) {
          var mp = pts[1 + Math.floor(TXr() * (pts.length - 2))], tip = [mp[0] + (TXr() < 0.5 ? -1 : 1) * (2 + TXr() * 3), mp[1] + 1.5 + TXr() * 3];
          if (texOk(tip, 4)) d += "M" + xy(mp) + "L" + xy(tip);
        }
        if (TXr() < 0.25) {
          var e0 = TXr() < 0.5 ? A : Bq, fe = e0 === A ? f0 : f1, xe = xx + (TXr() < 0.5 ? -1 : 1) * (3 + TXr() * 5) * u, e1 = bedPt(12, xe, fe, drape);
          if (texOk(e1, 4)) d += "M" + xy(e0) + "L" + xy(e1);
        }
      }
    });

    // the low mound of mud under the platform: the beds of the Nordland Gp
    // run on level under it, so it has beds of its own, laid over it like
    // its top and each ending down against the level beds under it (the
    // deeper the bed, the nearer the middle it ends), with a stringer of
    // grit through it and a few grains, as in the mud round it
    (function () {
      var MDr = rng(1412), rows = [], d, q;
      for (d = 4 + MDr() * 1.5; ; d += 4.6 + MDr() * 1.6) {
        var any = false;
        for (q = 0; q < N; q++) if (mound[q] > d - 1) { any = true; break; }
        if (!any) break;
        rows.push(d);
      }
      // (right under the feet of the near legs, where the cut humps up over
      // them, the top beds leave off: the humps run into the mud with no
      // line through them)
      var feetZ = LEGS.filter(function (lg) { return !lg[1]; }).map(function (lg) {
        var w2 = 2 * LEG_R * s;
        return [xp + (lg[0] - LEG_R) * s - 0.5 * w2, xp + (lg[0] + LEG_R) * s + 0.5 * w2];
      });
      function underFoot(x2, dd) {
        if (dd > 20) return false;
        for (var z = 0; z < feetZ.length; z++) if (x2 > feetZ[z][0] && x2 < feetZ[z][1]) return true;
        return false;
      }
      // a bed d px under the mound's top, from where the mound is thick
      // enough for it, as the faults left it
      function moundRow(dd, wave) {
        var parts = [], cur = [];
        function brk() { if (cur.length > 1) parts.push(cur); cur = []; }
        for (var q2 = 0; q2 < N; q2++) {
          if (mound[q2] < Math.max(2.5, dd - 1) || underFoot(xs[q2], dd)) { brk(); continue; }
          cur.push([xs[q2], tops0[0][q2] + dd + (wave ? wave(xs[q2]) : 0)]);
        }
        brk();
        return parts.map(cut);
      }
      var gritRow = Math.floor(rows.length / 2);
      rows.forEach(function (dd, r) {
        // (two dark beds to each pale one, as in the mud under it)
        var dark = r % 3 !== 1, a2 = (0.3 + MDr() * 0.4) * u, wq2 = (60 + MDr() * 80) * u, ph3 = MDr() * 6.283, o = "";
        moundRow(dd, function (x2) { return a2 * Math.sin(x2 / wq2 + ph3); }).forEach(function (line) {
          piecesOf(line, dark ? function () { return (30 + MDr() * 120) * u; } : function () { return (20 + MDr() * 70) * u; },
            dark ? function () { return (8 + MDr() * 40) * u; } : function () { return (20 + MDr() * 70) * u; }).forEach(function (pc) { o += texRuns(pc, 5); });
        });
        addTex(dark ? "geo-lam is-d" : "geo-lam is-l geo-p-nordland", o);
        if (r !== gritRow) return;
        // (the stringer of grit: a pale streak with grains round it)
        moundRow(dd).forEach(function (line) {
          piecesOf(line, function () { return (60 + MDr() * 140) * u; }, function () { return (20 + MDr() * 60) * u; }).forEach(function (pc) {
            addTex("geo-grit-streak geo-p-nordland", texRuns(pc, 10));
            along(pc, function () { return 1.4 + MDr() * 2.6; }, function (xx, yy) {
              var key = (MDr() < 0.55 ? "is-d" : "is-l") + " " + (MDr() < 0.6 ? "is-s" : MDr() < 0.75 ? "is-m" : "is-g");
              var p = [xx, yy + (MDr() + MDr() - 1) * 2.4];
              if (texOk(p)) gritD[key] = (gritD[key] || "") + "M" + r1(p[0]) + "," + r1(p[1]) + "h0.01";
            });
          });
        });
      });
      // a few grains here and there through it
      var mw = 0.085 * W, nG = Math.round(40 * W / 1600);
      for (q = 0; q < nG; q++) {
        var gx = xp + (MDr() * 2 - 1) * 1.3 * mw, gm = at0(mound, gx), gd = 2 + MDr() * Math.max(0, gm - 1);
        var key2 = (MDr() < 0.6 ? "is-d" : "is-l") + " " + (MDr() < 0.7 ? "is-s" : "is-m");
        if (gm < 3 || underFoot(gx, gd + 3)) continue;
        var gp = shift([gx, at0(tops0[0], gx) + gd]);
        if (texOk(gp)) gritD[key2] = (gritD[key2] || "") + "M" + r1(gp[0]) + "," + r1(gp[1]) + "h0.01";
      }
    })();

    // where one unit meets the next, a thin dark line (none round the salt)
    for (k = 1; k < NU; k++) if (k !== SALT && k !== SALT + 1) shownParts(tl[k]).forEach(function (line) { addTex("geo-contact", texRuns(line, 6, 1.5)); });

    var texSvg = spkEls + tag("path", { class: "geo-brick is-l", d: brickTone.l || null }) + tag("path", { class: "geo-brick is-d", d: brickTone.d || null });
    texOrder.forEach(function (cls) { if (cls !== "geo-contact") texSvg += tag("path", { class: cls, d: tex[cls] }); });
    Object.keys(gritD).sort().forEach(function (key) { texSvg += tag("path", { class: "geo-grit " + key, d: gritD[key] }); });

    /* fine, wavy striations through each unit, following its beds: thin
       lines in the unit's own colour, each now and then broken, gently
       undulating, broken off at the faults like the beds. From the Hod Fm
       down they lie as far apart as in the thick young mud over the chalk
       (a few to each unit), not crowded as thin units would have them */
    var striSvg = "", SRr = rng(6060), SDr = rng(5151), striLines = [], SX0 = -40, SXN = Math.ceil((W + 80) / 4);
    // each line is broken here and there along its own length, a little
    // irregularly, and never right under a break in the line just over it
    // (nor quite under one in the line over that), each break falling
    // where it is clearest of the breaks over it: so the breaks never line
    // up into a seam running down through the layers, as they did when all
    // the lines shared one dash pattern. The lines are made from the top
    // down; each keeps where it runs (its height every 4 px across) and
    // where its breaks are.
    function striYs(p) {
      var ys = new Float64Array(SXN).fill(NaN);
      for (var q = 1; q < p.length; q++) {
        var a = p[q - 1], b = p[q];
        if (Math.abs(b[0] - a[0]) < 0.01) continue;
        var i0 = Math.ceil((Math.min(a[0], b[0]) - SX0) / 4), i1 = Math.floor((Math.max(a[0], b[0]) - SX0) / 4);
        for (var i2 = Math.max(0, i0); i2 <= Math.min(SXN - 1, i1); i2++) {
          if (!isNaN(ys[i2])) continue;
          var xx = SX0 + 4 * i2;
          ys[i2] = a[1] + (b[1] - a[1]) * (xx - a[0]) / (b[0] - a[0]);
        }
      }
      return ys;
    }
    function striDash(p, rh) {
      var c = [0], q, n = p.length;
      for (q = 1; q < n; q++) c.push(c[q - 1] + Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1]));
      function ptAt(sl) {
        var j = 1;
        while (j < n - 1 && c[j] < sl) j++;
        var f = clamp((sl - c[j - 1]) / ((c[j] - c[j - 1]) || 1), 0, 1);
        return [p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f];
      }
      // whether a break of length gl at pc keeps clear of those in the two
      // lines over it there, and how clear it is of all the breaks over it
      // (its distance across from each, less their half lengths, plus a
      // share of the height between them: the least of these)
      function judge(pc, gl) {
        var i2 = clamp(Math.round((pc[0] - SX0) / 4), 0, SXN - 1), over = [], q2, o;
        for (q2 = 0; q2 < striLines.length; q2++) {
          var ly = striLines[q2].ys[i2];
          if (ly < pc[1] - 0.5) over.push([ly, q2]);
        }
        over.sort(function (a2, b2) { return b2[0] - a2[0]; });
        for (var k2 = 0; k2 < Math.min(2, over.length); k2++) {
          var gs = striLines[over[k2][1]].gaps, room = k2 ? 2 * u : 8 * u;
          for (q2 = 0; q2 < gs.length; q2++) if (Math.abs(gs[q2][0] - pc[0]) < (gs[q2][2] + gl) / 2 + room) return -Infinity;
        }
        var best = 1e9;
        for (q2 = 0; q2 < striLines.length; q2++) {
          var gs2 = striLines[q2].gaps;
          for (var q3 = 0; q3 < gs2.length; q3++) {
            o = gs2[q3];
            var dy = Math.abs(o[1] - pc[1]);
            if (dy < 200 * u) best = Math.min(best, Math.abs(o[0] - pc[0]) - (o[2] + gl) / 2 + 0.35 * dy);
          }
        }
        return best;
      }
      var on = [[90, 190], [60, 200], [30, 130]][rh], arr = [], last = 0, mine = [];
      var sl = SDr() * on[1] * u;
      // (every break ends before the line does: a dash pattern with a
      // length under nought in it would not be drawn at all)
      while (sl < c[n - 1] - 40 * u) {
        var g = (12 + SDr() * 18) * u, bestS = -1, bestC = -Infinity;
        // (of a few places for it, a dash's length on, the clearest)
        for (q = 0; q < 10; q++) {
          var s2 = sl + SDr() * (on[1] - on[0]) * u, cl2 = judge(ptAt(s2 + g / 2), g);
          if (cl2 > bestC) { bestC = cl2; bestS = s2; }
        }
        if (bestS < 0) { sl += 0.4 * on[0] * u; continue; }
        if (bestS + g > c[n - 1] - 2) break;
        var sR = r1(bestS), gR = r1(g), pc = ptAt(bestS + g / 2);
        arr.push(r1(sR - last), gR);
        mine.push([pc[0], pc[1], g]);
        last = sR + gR;
        sl = last + on[0] * u;
      }
      striLines.push({ ys: striYs(p), gaps: mine });
      arr.push(r1(Math.max(1, c[n - 1] - last + 10)), 10);
      return "stroke-dasharray:" + arr.join(" ");
    }
    for (k = 0; k < 13; k++) {
      if (k === SALT || k === TZ) continue;
      var th0 = reg[k + 1] - reg[k], thA = 0;
      if (k >= HOD) { for (var xa = 0.05; xa < 1; xa += 0.1) thA += (at(tops[k + 1], xa * W) - at(tops[k], xa * W)) / 10; }
      var nL = k >= HOD ? clamp(Math.round(thA / (44 * Math.max(1, u))), 1, 3) : clamp(Math.round(th0 / (11 * Math.max(1, u))), 1, 6);
      for (var ql = 0; ql < nL; ql++) {
        var fq = (ql + 0.5 + (SRr() - 0.5) * 0.5) / nL, amp = (0.5 + SRr() * 0.9) * u, wq = (20 + SRr() * 34) * u, phq = SRr() * 6.283;
        var wl2 = (70 + SRr() * 60) * u, ph2 = SRr() * 6.283;
        var line = frac0(k, clamp(fq, 0.08, 0.92)).map(function (pp) { return [pp[0], pp[1] + amp * Math.sin(pp[0] / wq + phq) + 0.6 * amp * Math.sin(pp[0] / wl2 + ph2)]; });
        var rh = Math.floor(SRr() * 3), lineC = cut(line);
        striSvg += tag("path", { class: "geo-stri geo-p-" + UNITS[k].id, d: "M" + poly(lineC), style: striDash(lineC, rh), "clip-path": k === 12 ? "url(#geo-smith-clip)" : null });
      }
    }

    /* small half-arrows beside each fault, showing which way the rock moved
       on it: down on the hanging wall's side, up on the footwall's */
    function shearPair(pp, tdir, nrm, L, off) {
      // tdir: down the fault; nrm: towards the hanging wall
      var o2 = "";
      [[1, 1], [-1, -1]].forEach(function (sd) {
        var c = [pp[0] + nrm[0] * off * sd[0], pp[1] + nrm[1] * off * sd[0]], v = [tdir[0] * sd[1], tdir[1] * sd[1]];
        var a = [c[0] - v[0] * L / 2, c[1] - v[1] * L / 2], b = [c[0] + v[0] * L / 2, c[1] + v[1] * L / 2];
        var hb = 0.36 * L, bx = [b[0] - v[0] * hb + nrm[0] * sd[0] * hb * 0.55, b[1] - v[1] * hb + nrm[1] * sd[0] * hb * 0.55];
        o2 += "M" + xy(a) + " L" + xy(b) + " L" + xy(bx);
      });
      return o2;
    }
    var shearD = "";
    FAULTS.forEach(function (f, q) {
      // one pair, a little below the fault's middle, where it is free
      [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78].some(function (t) {
        var yy = f.yT + (f.yB - f.yT) * t, xx = fx(f, yy);
        if (blocked(xx, yy, 14) || nearWell(xx, yy, 18)) return false;
        var d = fdx(f, yy), ln = Math.sqrt(1 + d * d);
        shearD += shearPair([xx, yy], [d / ln, 1 / ln], [f.dir / ln, -f.dir * d / ln], 15 * Math.max(0.9, u), 5.6 * Math.max(0.9, u));
        return true;
      });
    });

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
    // cross-bedding in its dune sands: sets of fine foresets, each running
    // down from the top of its set and bending out along its foot, the sets
    // one over another and the wind's way turning from set to set; a few
    // of the foresets pale, and the foot of each set a little darker
    var xbeds = [];
    (function () {
      var XBr = rng(1214), SETS = [0, 0.19, 0.4, 0.63, 0.86];
      var lines = SETS.map(function (f) { return wedge(f); });
      function yAt(p, xx) { var f = (xx - X0) / STEP, q = clamp(Math.floor(f), 0, N - 2); return p[q][1] + (p[q + 1][1] - p[q][1]) * clamp(f - q, 0, 1); }
      function box(pts, key) {
        var y0 = Infinity, y1 = -Infinity, xa = Infinity, xb = -Infinity;
        pts.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); });
        return { k: key, pts: pts, y0: y0, y1: y1, x0: xa, x1: xb };
      }
      for (var sq = 0; sq + 1 < lines.length; sq++) {
        var A = lines[sq], Bl = lines[sq + 1], dir = sq % 2 ? -1 : 1;
        for (var xx = -60 + XBr() * 8 * u; xx < W + 60; xx += (5 + XBr() * 4) * u) {
          var thk = yAt(Bl, xx) - yAt(A, xx);
          if (thk < 8) continue;
          var Lf = clamp(3.2 * thk, 18 * u, 140 * u) * (0.8 + XBr() * 0.4), pts = [];
          for (var t = 0; t <= 1.0001; t += 0.1) {
            var x2 = xx + dir * Lf * t, ya = yAt(A, x2), yb = yAt(Bl, x2);
            pts.push([x2, ya + (yb - ya) * (1 - (1 - t) * (1 - t))]);
          }
          xbeds.push(box(pts, XBr() < 0.22 ? "l" : "d"));
        }
        if (sq) xbeds.push(box(A, "set"));
      }
    })();
    function xbedSvg(yLo, yHi) {
      var d = { d: "", l: "", set: "" };
      // (each only as far as it reaches into yLo..yHi)
      function inR(p) { return p && p[1] >= yLo - 3 && p[1] <= yHi + 3; }
      xbeds.forEach(function (b) {
        if (b.y1 < yLo || b.y0 > yHi || hidden(b)) return;
        var cur = [], q;
        for (q = 0; q < b.pts.length; q++) {
          if (inR(b.pts[q]) || inR(b.pts[q - 1]) || inR(b.pts[q + 1])) cur.push(b.pts[q]);
          else { if (cur.length > 1) d[b.k] += "M" + poly(cur); cur = []; }
        }
        if (cur.length > 1) d[b.k] += "M" + poly(cur);
      });
      return ["d", "l", "set"].map(function (key) { return d[key] ? tag("path", { class: "geo-xb is-" + key, d: d[key] }) : ""; }).join("");
    }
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
      // and its low-poly facets: rough rock, a little rounded off at the
      // block's top, lit on the upper left
      var bx0 = Infinity, bx1 = -Infinity, by0 = Infinity;
      pg.forEach(function (p) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); });
      var gB = 44 * Math.max(0.8, u);
      var bf = facets(bx0, by0, bx1, YBOT, gB, 8800 + j * 17, 0.62, function (xx, yy) {
        return 0.35 * Math.min(gB * 2, Math.max(0, yy - at0(tops0[NU], xx)));
      }, function () { return true; });
      gn.push({ poly: pg, bands: bands, facets: bf, bx0: bx0, bx1: bx1, by0: by0 });
    }
    // the faults go on down through the basement, below the feet of their
    // scarps
    var riftD = rf.map(function (f, q) { return "M" + r1(f.fx) + "," + r1(f.fy) + " L" + r1(faultX(q, fEnd[q])) + "," + r1(fEnd[q]); }).join(" ");
    // like the faults above, each is shaded along its hanging wall's side
    // and has a pair of half-arrows beside it, a little below the top of the
    // basement where it is free (above Ta kontakt, clear of the names)
    var riftShade = ["", "", ""], riftShear = "";
    rf.forEach(function (f, q) {
      var x0f = f.cx, y0f = f.cy, x1f = faultX(q, fEnd[q]), y1f = fEnd[q];
      var dl = Math.sqrt((x1f - x0f) * (x1f - x0f) + (y1f - y0f) * (y1f - y0f)) || 1, tdir = [(x1f - x0f) / dl, (y1f - y0f) / dl];
      var nrm = [f.dir * tdir[1], -f.dir * tdir[0]];
      if (nrm[0] * f.dir < 0) nrm = [-nrm[0], -nrm[1]];
      var ptAt = function (t) { return [x0f + (x1f - x0f) * t, y0f + (y1f - y0f) * t]; };
      [1, 0.62, 0.3].forEach(function (wf, k2) { riftShade[k2] += faultStrip(ptAt, nrm, 16 * u * wf, 24); });
      // (below the foot of its scarp, in the gneiss, which mostly lies
      // behind Ta kontakt: clear of the pane its words stand on and of the
      // basement's name)
      var kp = m.kPane || m.kText;
      var kw = kp ? { l: kp.l - 40, r: kp.r + 40, t: B + kp.t - 36, b: B + kp.b + 36 } : null;
      for (var yy = f.fy + 20 * u; yy < Math.min(y1f, YBOT) - 30; yy += 8) {
        var t = (yy - y0f) / (y1f - y0f), pp = ptAt(t);
        if (blocked(pp[0], pp[1], 16) || inQuiet(pp[0], pp[1], 30)) continue;
        if (kw && pp[0] > kw.l && pp[0] < kw.r && pp[1] > kw.t && pp[1] < kw.b) continue;
        if (pp[0] > laneL - 40 && pp[1] > B && pp[1] < B + 120) continue;
        riftShear += shearPair(pp, tdir, nrm, 17 * Math.max(0.9, u), 6.4 * Math.max(0.9, u));
        break;
      }
    });
    function deepDefs(sfx) {
      // (the gneiss is granular: dark and pale grains all through it)
      return speckTile("geo-grain" + sfx, 113, 89, 130, 53, 0.4, "geo-grain-dot") +
        tag("clipPath", { id: "geo-rot" + sfx }, tag("path", { d: bandPath(tl[15], tl[NU]) })) +
        gn.map(function (g, q) { return tag("clipPath", { id: "geo-blk" + q + sfx }, tag("path", { d: "M" + poly(g.poly) + "Z" })); }).join("");
    }
    // the deep part's drawing, with only the bands between yLo and yHi, and
    // none that would lie wholly behind Ta kontakt's words
    var kHide = m.kText ? { l: m.kText.l - 4 , r: m.kText.r + 4, t: B + m.kText.t - 4, b: B + m.kText.b + 4 } : null;
    function hidden(bd) { return kHide && bd.x0 > kHide.l && bd.x1 < kHide.r && bd.y0 > kHide.t && bd.y1 < kHide.b; }
    function deepSvg(sfx, yLo, yHi) {
      var o = tag("path", { class: "geo-u geo-u-rotliegend", d: bandPath(tl[15], tl[NU]) }) +
        tag("g", { "clip-path": "url(#geo-rot" + sfx + ")" }, rotBands + xbedSvg(yLo, yHi)) +
        tag("path", { class: "geo-gn", d: "M" + poly(tl[NU]) + " L" + r1(W + 14) + "," + r1(YBOT) + " L-14," + r1(YBOT) + "Z" });
      gn.forEach(function (g, q) {
        var inner = "";
        var fsel = {};
        Object.keys(g.facets).forEach(function (key) {
          // (each triangle as a subpath; keep those that reach into yLo..yHi)
          fsel[key] = g.facets[key].split("M").filter(function (t) {
            if (!t) return false;
            var ys = t.match(/,(-?[\d.]+)/g).map(function (v) { return +v.slice(1); });
            return Math.max.apply(null, ys) > yLo && Math.min.apply(null, ys) < yHi;
          }).map(function (t) { return "M" + t; }).join("");
        });
        inner += facetPaths("geo-bfacet", fsel);
        ["a", "b", "c"].forEach(function (key) {
          var d = g.bands.filter(function (bd) { return bd.k === key && bd.y1 > yLo && bd.y0 < yHi && !hidden(bd); }).map(function (bd) { return bd.d; }).join("");
          if (d) inner += tag("path", { class: "geo-gn-" + key, d: d });
        });
        var gy0 = Math.max(g.by0, yLo), gy1 = Math.min(YBOT, yHi);
        if (gy1 > gy0) inner += tag("rect", { class: "geo-gn-grain", x: r1(g.bx0), y: r1(gy0), width: r1(g.bx1 - g.bx0), height: r1(gy1 - gy0), fill: "url(#geo-grain" + sfx + ")" });
        o += tag("g", { "clip-path": "url(#geo-blk" + q + sfx + ")" }, inner);
      });
      return o + riftShade.map(function (d, k2) { return tag("path", { class: "geo-fshade is-rift", d: d }); }).join("") +
        tag("path", { class: "geo-rift", d: riftD }) + tag("path", { class: "geo-line is-base", d: "M" + poly(tl[NU]) }) +
        (riftShear ? tag("path", { class: "geo-shear is-rift", d: riftShear, "stroke-width": r1(Math.max(0.8, 0.9 * u)) }) : "");
    }

    /* labels */
    var lab = labels.map(function (L) {
      if (L.bracket) return tag("path", { class: "geo-bracket", d: L.bracket });
      return tag("text", { class: L.cls, x: 0, y: 0, "text-anchor": L.anchor, "dominant-baseline": "central", transform: "translate(" + r1(L.ax) + " " + r1(L.ay) + ") rotate(" + r1(L.angle) + ")" }, esc(L.text));
    }).join("");

    out.push(tag("defs", {}, defs.join("") + deepDefs("")));
    out.push(skySvg);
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
      tag("g", { class: "geo-tex" }, texSvg) +
      tag("g", { class: "geo-stris" }, striSvg) + markOut +
      tag("path", { class: "geo-contact", d: tex["geo-contact"] || null }) +
      seabedLine));
    // (the names need no veil behind them: each has its own soft halo)
    out.push(tag("g", { class: "geo-labels" }, lab));
    rockSvg.innerHTML = out.join("");

    /* the deep part on down behind Ta kontakt, right across it: its words
       stand on a pane of frosted glass (CSS), which blurs what lies behind */
    if (kSvg && m.kH > 0) {
      var kd = [];
      kd.push(deepDefs("-k"));
      var bt = upper(tr("geo.basement", "Grunnfjell"));
      // its name sits in the gneiss itself, a little under the top of the
      // block at the right-hand edge, clear of the line along that top, on
      // nothing but its own halo
      var bw = bt.length * 7 + 6, bTop = -Infinity;
      for (var bx = RX - bw; bx <= RX; bx += 4) bTop = Math.max(bTop, at(tops0[NU], bx));
      var bY = clamp(bTop - B + 14, 16, Math.max(16, m.kH - 24));
      kSvg.setAttribute("viewBox", "0 0 " + W + " " + m.kH);
      kSvg.setAttribute("width", W);
      kSvg.setAttribute("height", m.kH);
      kSvg.innerHTML = tag("defs", {}, kd.join("")) +
        tag("g", { class: "geo-deep" },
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
    // the conductor at the top is a little wider; below it the well keeps
    // one size all the way down into the reservoir (the owner wants it as
    // wide there as on its way down from the platform, with no step at the
    // casing points in the Hordaland Gp or above the Balder Fm): each
    // casing string and the liner as wide as the surface casing, each open
    // hole a little wider than the pipe run into it (as wide as the bit
    // that drilled it), and the bit and its tools one size all the way
    var pw = [6 * u, 5 * u, 5 * u, 5 * u], PWMIN = [4.6, 3.9, 3.9, 3.9];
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
    // a warm, metallic glow round the well, drawn in behind the bit as the
    // hole is, growing stronger down towards the trap
    fdefs.push(tag("linearGradient", { id: "geo-wglow-g", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(ySea), x2: 0, y2: r1(yTD) }, stopsOf("geo-wglow-", [0, 0.55, 1])));
    var wgD = sub(0, total);
    [[4.2, "is-0"], [2.4, "is-1"], [1.5, "is-2"]].forEach(function (wg) {
      well += tag("path", { class: "geo-wglow " + wg[1], d: wgD, "stroke-width": r1(wg[0] * pw[1]), "data-from": 0, "data-to": r1(total),
        style: dash(total) + ";stroke-dashoffset:" + r1(total + 2) });
    });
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
    fdefs.push(tag("radialGradient", { id: "geo-tdglow" }, stopsOf("geo-tdglow-", [0, 0.4, 1])));
    var tdP = pts[pts.length - 1];
    var tdGlow = tag("g", { class: "geo-td" }, tag("ellipse", { class: "geo-tdglow", cx: r1(tdP[0]), cy: r1(tdP[1] - 6 * u), rx: r1(34 * u), ry: r1(20 * u), fill: "url(#geo-tdglow)" }));
    // (their own band of the mask, for the oil and the faults: from a little
    // over the highest of them down)
    var breaksTop = FAULTS.reduce(function (y0, f) { return Math.min(y0, f.yT); }, mid(4, xCrest, 0)) - 12;
    bandMask(fdefs, "geo-mask-breaks", lineMaskIn, breaksTop, H);
    var oil = tag("g", { class: "geo-oil", "clip-path": "url(#geo-res)" },
      tag("g", { mask: "url(#geo-mask-breaks)" },
        zp(ek1, "geo-oil-fill is-1") + zp(ek2, "geo-oil-fill is-2") + zp(ek3, "geo-oil-fill is-3") + zp(tz, "geo-oil-fill is-tz") +
        zp(torOil, "geo-oil-fill is-tor") + (torOil ? tag("path", { d: torOil.d, fill: "url(#geo-oil-dots)" }) : "") +
        zp(gas, "geo-gas")) +
      tag("path", { class: "geo-owc", mask: "url(#geo-mask-breaks)", d: "M" + r1(owcX0) + "," + r1(yOWC) + " L" + r1(owcX1) + "," + r1(yOWC) }));
    var oilLabels = tag("text", { class: "geo-label is-gas", x: r1(oxL), y: r1(yGasLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(gasTxt)) +
      tag("text", { class: "geo-label is-oil", x: r1(oxL), y: r1(yEkLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(oilTxt)) +
      tag("text", { class: "geo-label is-oil", x: r1(oxL), y: r1(yTorLab), "text-anchor": "end", "dominant-baseline": "central" }, esc(oilTxt)) +
      tag("text", { class: "geo-label is-owc", x: r1(xCrest + 10), y: r1(yOWC + 9), "text-anchor": "start", "dominant-baseline": "central" }, esc(owcTxt));

    // the platform over the well, and the supply boat off its crane side,
    // its bow towards it, a little way out (and always on the page)
    var rig = platform(xp, SURFY, seabedAt, s);
    var boat = supplyBoat(s), xb = Math.min(rig.crane + 16 * s + boat.fore, W - 10 * s - 1.15 * boat.aft);

    /* the sea surface: a straight line, level with the .ocean drawing's calm
       water, on which small waves run in from the left. Where it begins
       after the text it is calm; a little way on the waves are up, and from
       there to the page's right edge they are all much alike. It begins
       where the .ocean line would begin again after the text, with the same
       short fade, and this drawing draws it (the .ocean drawing leaves it
       out) */
    var seaA = m.oceanR + m.oceanGap, seaA2 = seaA + m.oceanFade;     // where the line fades in
    var wA = m.oceanR;                                                // and its water
    var seaOn = seaA2 + 80 < W;
    var SEA_STEP = 2, sxs = [], senv = [];
    var waves = { u: u, t: 0, x0: seaA2 + 6, ramp: 110 * Math.max(0.75, u), amp: 2.4 * Math.max(0.75, u) };
    for (x = Math.floor(Math.min(seaA, wA, QW.r)) - 4; x <= W + 14; x += SEA_STEP) { sxs.push(x); senv.push(waveEnv(waves, x)); }
    if (sxs.length < 8) seaOn = false;
    // (the boat rides it: the waves under it lift it and tilt it a little)
    var by = SURFY, bp = 0;
    fdefs.push(tag("clipPath", { id: "geo-above" }, tag("path", { class: "geo-cut-above" })));
    fdefs.push(tag("clipPath", { id: "geo-below" }, tag("path", { class: "geo-cut-below" })));
    // no crest rises over calmTop and no trough sinks under calmBot (the
    // waves are never more than 1.69 of amp high or deep): over and under
    // that band the water and the far sea never change. They are drawn once,
    // each under its own band of its mask (bandMask), and only the band the
    // waves move in is drawn again each frame.
    var WAVE_MAX = 1.7 * waves.amp, calmTop = r1(SURFY - WAVE_MAX - 1), calmBot = r1(SURFY + WAVE_MAX + 1);
    // (over the band from y0 to y1 only: see bandMask)
    function fadeIn(id, xa, xb2, y0, y1) {
      fdefs.push(tag("linearGradient", { id: id + "-g", gradientUnits: "userSpaceOnUse", x1: r1(xa), y1: 0, x2: r1(xb2), y2: 0 },
        tag("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 1 })));
      fdefs.push(tag("mask", { id: id, maskUnits: "userSpaceOnUse", x: -20, y: r1(y0), width: W + 60, height: r1(y1 - y0), style: "mask-type:alpha" },
        tag("rect", { x: -20, y: r1(y0), width: W + 60, height: r1(y1 - y0), fill: "url(#" + id + "-g)" })));
    }
    // (the line, the glow round it and the crest over it: round the glow's
    // own blur region, which reaches three times its blur past its stroke
    // at the highest crest and the deepest trough, where nothing of it is
    // left to see)
    var GLOW = WAVE_MAX + 2.5 + 3 * 3.5 + 1.5;
    fadeIn("geo-sea-fade", seaA, seaA2, SURFY - GLOW - 2, SURFY + GLOW + 2);
    function floorBack(x1, x0) { var o2 = []; for (var xx = x1; xx > x0; xx -= 4) o2.push(xy([xx, seabedAt(xx)])); o2.push(xy([x0, seabedAt(x0)])); return o2.join(" L"); }
    // (the line and the water under it are set each frame)
    fdefs.push(tag("path", { id: "geo-sea-line" }));
    fdefs.push(tag("filter", { id: "geo-sea-blur", filterUnits: "userSpaceOnUse", x: -60, y: r1(SURFY - GLOW), width: W + 120, height: r1(2 * GLOW) },
      tag("feGaussianBlur", { stdDeviation: 3.5 })));
    // the water: a bright lip just under its surface, teal below that and
    // navy down at the seabed; and over what lies in it, a haze that grows
    // with depth
    var yFloor = S + 8;
    fdefs.push(tag("linearGradient", { id: "geo-sea-depth", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(SURFY - 6), x2: 0, y2: r1(yFloor) },
      stopsOf("geo-sea-d", [0, 0.07, 0.4, 1])));
    fdefs.push(tag("linearGradient", { id: "geo-sea-haze", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(SURFY), x2: 0, y2: r1(yFloor) },
      stopsOf("geo-haze-", [0, 1])));
    // (the water under the waves' band, drawn once, and the band down from
    // the line, set each frame; each reaches a little into the other's band,
    // where its mask hides it)
    fdefs.push(tag("path", { id: "geo-water-calm", d: !seaOn ? null : "M" + r1(sxs[0]) + "," + r1(calmBot - 2) + " L" + r1(sxs[sxs.length - 1]) + "," + r1(calmBot - 2) + " L" + floorBack(sxs[sxs.length - 1], sxs[0]) + "Z" }));
    fdefs.push(tag("path", { id: "geo-water" }));

    /* the far sea: its surface seen from a little above, reaching away to
       the horizon in rows of full waves, smaller and closer together the
       further off they lie, painted as the reference painting paints them:
       in long, round-ended strokes of a few blues. Each row is a shade
       deeper than the one beyond it (the far water mirrors more of the
       sky). Its crests come in groups, so that in places it runs high and
       in others it all but lies flat; the face under a crest catches the
       light, paler on a few, a darker streak lies lower down, and on the
       nearer rows the odd crest breaks into foam. Every row drifts slowly to
       the right, as the waves on the line run, the far ones slower, and
       rises and falls a little, a beat after the one beyond it. The water
       line cuts it off in front, and left of the text there is none. */
    var ROWS = [0.04, 0.12, 0.23, 0.37, 0.53, 0.72, 0.93];
    var RW = rng(2468), uw = Math.max(0.75, u), rowSvg = "", rowBand = [], rowList = [], rowX0 = QW.r - 30;
    ROWS.forEach(function (v, q) {
      var lam = Math.max(10, 120 * uw * Math.pow(v, 1.1)), amp = Math.max(0.55, 4.8 * uw * Math.pow(v, 1.05));
      var L = 4 * lam, ph1 = RW() * 6.283, ph2 = RW() * 6.283, ph3 = RW() * 6.283, pg1 = RW() * 6.283, pg2 = RW() * 6.283;
      var y0 = yHor + v * HZ;
      var yNext = q < ROWS.length - 1 ? yHor + ROWS[q + 1] * HZ : SURFY + 3;
      var nS = Math.max(8, Math.round(L / clamp(lam / 20, 1, 5))), stp = L / nS, pts = [], ks = [], kk, c, xx;
      // (a crest is sharper than a trough is deep; three trains of waves run
      // across each other, so that no two crests are quite alike, and they
      // come in groups)
      function grp(x3) { return 0.6 + 0.26 * Math.cos(2 * Math.PI * x3 / L + pg1) + 0.14 * Math.cos(4 * Math.PI * x3 / L + pg2); }
      function prof(x3) {
        var t1 = 2 * Math.PI * 4 * x3 / L + ph1, t2 = 2 * Math.PI * 7 * x3 / L + ph2, t3 = 2 * Math.PI * 2 * x3 / L + ph3;
        return -amp * grp(x3) * (0.6 * (Math.cos(t1) + 0.34 * Math.cos(2 * t1)) + 0.24 * (Math.cos(t2) + 0.3 * Math.cos(2 * t2)) + 0.26 * Math.cos(t3)) / 1.08;
      }
      // (sampled on a grid that repeats with the row, far enough to the left
      // that it can drift on a whole repeat to the right)
      for (kk = Math.floor((rowX0 - L) / stp) - 1; kk * stp <= W + stp; kk++) { pts.push([kk * stp, y0 + prof(kk * stp)]); ks.push(kk); }
      // a stroke: a long, round-ended patch that lies on the wave, following
      // its rise and fall, a little under its top
      function lens(xc, hw, th, dy) {
        var tp = [], bt = [];
        for (xx = xc - hw; xx <= xc + hw + 0.01; xx += Math.max(0.6, hw / 7)) {
          var sd = clamp((xx - xc) / hw, -1, 1), yy = y0 + prof(xx) + (dy || 0), bb = Math.sqrt(1 - sd * sd);
          tp.push([xx, yy - 0.1 * th * bb]); bt.push([xx, yy + th * bb * (1 - 0.25 * sd)]);
        }
        return "M" + tp.map(xy).join(" L") + " L" + bt.reverse().map(xy).join(" L") + "Z";
      }
      // (the pattern repeats with the row, so that it drifts on without a
      // seam: each crest draws its strokes from its place in the repeat)
      var lit = "", lit2 = "", mid = "", dk = "", hi = "", foam = "", deep = Math.max(1, yNext - y0);
      for (c = 1; c < pts.length - 1; c++) {
        var yc = pts[c][1], isTop = yc <= pts[c - 1][1] && yc < pts[c + 1][1], isLow = yc >= pts[c - 1][1] && yc > pts[c + 1][1];
        if (!isTop && !isLow) continue;
        var pick = rng(((ks[c] % nS) + nS) % nS + 1 + q * 1000), xc = pts[c][0], rr = clamp((y0 - yc) / amp, 0, 1.3);
        if (isLow) {
          // low on the row, where the water turns from the light: a dark streak
          if (pick() < 0.55) dk += lens(xc + (pick() - 0.5) * 0.3 * lam, lam * (0.22 + 0.22 * pick()), (0.16 + 0.14 * pick()) * deep + 0.2, (0.35 + 0.25 * pick()) * deep);
          continue;
        }
        if (rr < 0.18) continue;
        // the face under the crest, in the light, and on some a paler light
        var hw = lam * (0.2 + 0.2 * pick()) * (0.55 + 0.45 * Math.min(rr, 1)), th = (0.4 + 0.35 * pick()) * amp * Math.min(rr, 1) + 0.35;
        var side = (pick() - 0.42) * 0.18 * lam;
        var stroke = lens(xc + side, hw, th, 0.1 * amp + 0.1);
        if (pick() < 0.5) lit += stroke; else lit2 += stroke;
        if (pick() < 0.7) mid += lens(xc + (pick() - 0.5) * 0.6 * lam, lam * (0.2 + 0.24 * pick()), (0.14 + 0.12 * pick()) * deep + 0.25, (0.3 + 0.3 * pick()) * amp + 0.3 * deep);
        if (v > 0.1 && rr > 0.55 && pick() < 0.55) hi += lens(xc + side + (pick() - 0.5) * 0.4 * hw, hw * (0.35 + 0.2 * pick()), th * 0.5, 0.12 * amp + 0.15);
        if (v > 0.3 && rr > 0.7 && pick() < 0.42) {
          var fw = hw * (0.28 + 0.22 * pick());
          foam += lens(xc + side + (pick() - 0.5) * 0.3 * hw, fw, Math.max(0.55, 0.32 * amp), 0.08 * amp + 0.1) +
            (pick() < 0.55 ? lens(xc + side + fw * (1.3 + 0.7 * pick()), fw * 0.38, Math.max(0.45, 0.2 * amp), 0.25 * amp) : "");
        }
      }
      // (each row's own water, a shade deeper the nearer it lies, and deeper
      // down its faces to where the next row hides it)
      var gid = "geo-row-" + q;
      fdefs.push(tag("linearGradient", { id: gid, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(y0 - amp), y2: r1(Math.max(yNext, y0 + 1) + 0.6 * amp) },
        tag("stop", { offset: 0, class: "geo-row-top", "stop-opacity": r1((0.02 + 0.22 * v) * 100) / 100 }) +
        tag("stop", { offset: 0.35, class: "geo-row-top", "stop-opacity": r1((0.08 + 0.34 * v) * 100) / 100 }) +
        tag("stop", { offset: 1, class: "geo-row-low", "stop-opacity": r1((0.4 + 0.45 * v) * 100) / 100 })));
      var foot = SURFY + 40, body = "M" + poly(pts) + " L" + r1(pts[pts.length - 1][0]) + "," + r1(foot) + " L" + r1(pts[0][0]) + "," + r1(foot) + "Z";
      function op(a) { return r1(a * 100) / 100; }
      // (it drifts and rises and falls, moved each frame by seaFrame, it and
      // the copy of it in the waves' band, if any, in step. Not a CSS
      // animation: a row moved by the browser on a layer of its own has its
      // mask laid on only as the screen is painted, and for a moment that
      // can be missing, when the far sea flashed up unmasked)
      var bob = 0.25 * amp, drift = 12.8 * uw * v, low = -Infinity;
      pts.forEach(function (p2) { low = Math.max(low, p2[1]); });
      rowList.push({ L: L, speed: drift, bob: bob, ph: q * 0.8 });
      var rowIn =
        tag("path", { class: "geo-swell-f", d: body }) +
        tag("path", { class: "geo-swell-d", fill: "url(#" + gid + ")", d: body }) +
        tag("path", { class: "geo-swell-dk", d: dk || null, "fill-opacity": op(0.3 + 0.3 * v) }) +
        tag("path", { class: "geo-swell-mid", d: mid || null, "fill-opacity": op(0.35 + 0.35 * v) }) +
        tag("path", { class: "geo-swell-lit", d: lit || null, "fill-opacity": op(0.5 + 0.38 * v) }) +
        tag("path", { class: "geo-swell-lit", d: lit2 || null, "fill-opacity": op(0.3 + 0.3 * v) }) +
        tag("path", { class: "geo-swell-glint", d: hi || null, "fill-opacity": op(0.35 + 0.5 * v) }) +
        tag("path", { class: "geo-swell-foam", d: foam || null, "fill-opacity": op(0.55 + 0.35 * v) });
      rowSvg += tag("g", { class: "geo-swell", "data-q": q }, rowIn);
      // (its body's top at its lowest, risen and fallen, simplified: under
      // it the row hides all beyond it)
      rowBand.push({ low: low + 0.3 + bob, svg: tag("g", { class: "geo-swell-b", "data-q": q }, rowIn) });
    });
    // (under the sky's mask, in two bands: over the waves' band it is drawn
    // as it is, and the waves' band shows it again, cut off at the water
    // line, which moves every frame)
    bandMask(fdefs, "geo-mask-surf", skyMaskIn, yHor - 24, calmTop);
    bandMask(fdefs, "geo-mask-surf-band", skyMaskIn, calmTop, calmBot);
    // (in the waves' band only the nearest rows can show: the first row
    // whose body lies over the whole band hides the rows beyond it, and the
    // far water behind them all)
    var rowK = -1, farRect = { x: r1(rowX0), y: r1(yHor), width: r1(W + 20 - rowX0), height: r1(SURFY + 40 - yHor) };
    rowBand.forEach(function (rb, q) { if (rb.low + 1 <= calmTop) rowK = q; });
    var surfSvg = tag("g", { class: "geo-surf" },
      tag("g", { mask: "url(#geo-mask-surf)" },
        tag("rect", Object.assign({ class: "geo-surf-far" }, farRect)) + rowSvg +
        tag("path", { class: "geo-horizon", d: "M" + r1(rowX0) + "," + r1(yHor + 0.5) + " H" + r1(W + 20) })) +
      tag("g", { mask: "url(#geo-mask-surf-band)" },
        tag("g", { "clip-path": "url(#geo-above)" },
          (rowK < 0 ? tag("rect", Object.assign({ class: "geo-surf-far-b" }, farRect)) : "") +
          rowBand.slice(Math.max(0, rowK)).map(function (rb) { return rb.svg; }).join(""))));
    // the shading of the columns, and the lights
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
    fdefs.push(tag("radialGradient", { id: "geo-pool" }, stopsOf("geo-pool-", [0, 0.32, 0.68, 1])));
    fdefs.push(tag("radialGradient", { id: "geo-spot" }, tag("stop", { offset: 0, class: "geo-spot-0" }) + tag("stop", { offset: 1, class: "geo-spot-1" })));
    fdefs.push(tag("radialGradient", { id: "geo-flare-light" }, tag("stop", { offset: 0, class: "geo-fl-0" }) + tag("stop", { offset: 0.4, class: "geo-fl-1" }) + tag("stop", { offset: 1, class: "geo-fl-2" })));

    /* the platform's light: a soft glow round it, floodlights from under its
       lowest deck down onto the water, where they make bright patches; red
       lights on its heights; and the flare's flickering light, with its
       reflection under it in the water. Under the water the only light is
       theirs: the water right under the platform takes it up, brightest
       just under the surface between the columns, spreading a little to the
       sides and fading with depth, and under each lamp it reaches a little
       further down, leaning out the way the lamp faces */
    var floods = rig.lamps.filter(function (lp) { return lp.kind === "flood"; });
    var rays = "", beams = "", beamCore = "", spotsSvg = "", glows = "", lc = rig.mid;
    floods.forEach(function (lp) {
      var yw = SURFY, lean = clamp((lp.x - lc) / (40 * s), -1, 1);
      // in the air a faint cone down to the water, a little wider at its
      // soft edge than at its core, the outer lamps aimed a little outwards
      function cone(w0, w1, sh) {
        return "M" + r1(lp.x - w0) + "," + r1(lp.y) + " L" + r1(lp.x + w0) + "," + r1(lp.y) +
          " L" + r1(lp.x + sh + w1) + "," + r1(yw + 1) + " L" + r1(lp.x + sh - w1) + "," + r1(yw + 1) + "Z";
      }
      var reach = clamp((yw - lp.y) / (24 * s), 0.45, 1.3);
      beams += cone(1.7 * s, (6 + 6 * reach + 3 * Math.abs(lean)) * s, lean * 4 * s);
      beamCore += cone(0.9 * s, (2.4 + 2.4 * reach) * s, lean * 2.6 * s);
      // in the water the same light goes on, widening and fading as the
      // water takes it up: a broad soft glow and a brighter core, both
      // brightest just under the surface
      var rot = "rotate(" + r1(-lean * 13) + " " + r1(lp.x) + " " + r1(yw) + ")";
      rays += tag("ellipse", { class: "geo-ray", cx: r1(lp.x), cy: r1(yw + 26 * s), rx: r1(19 * s), ry: r1(40 * s), transform: rot }) +
        tag("ellipse", { class: "geo-ray is-core", cx: r1(lp.x), cy: r1(yw + 15 * s), rx: r1(7.5 * s), ry: r1(24 * s), transform: rot });
      spotsSvg += tag("ellipse", { class: "geo-spot", cx: r1(lp.x), cy: r1(yw), rx: r1(13 * s), ry: r1(3.2 * s) });
    });
    // (and all of it together: a glow round the legs right under the
    // platform, spreading a little to the sides, gone by half way down)
    // (it needs no clip at the moving sea line: what of it reaches above the
    // water is covered by the sea's far surface, drawn over it; and it is
    // masked away from the text only if it could come near it)
    var pool = tag("ellipse", { class: "geo-pool", cx: r1(lc), cy: r1(SURFY - 2 * s), rx: r1(78 * s), ry: r1(62 * s) });
    var underLight = tag("g", { class: "geo-underlight", mask: lc - 84 * s < Q.r + FB + 6 ? "url(#geo-mask-bed)" : null },
      pool + tag("g", { class: "geo-rays" }, rays));
    // (the lamps themselves: small warm lamps along the decks, white ones
    // at the corners and up the derrick, red ones on its crown and the
    // crane's tip; the plant between the decks lit from inside; and the
    // floodlights under the cellar deck)
    rig.lamps.forEach(function (lp) {
      if (lp.kind === "flood" || lp.kind === "inner") return;
      if (lp.kind === "deck") {
        glows += tag("circle", { class: "geo-lampglow is-deck", cx: r1(lp.x), cy: r1(lp.y), r: r1(3 * s) }) +
          tag("circle", { class: "geo-bulb", cx: r1(lp.x), cy: r1(lp.y), r: r1(Math.max(0.5, 0.5 * s)) });
        return;
      }
      var red = lp.kind === "red", gr = (red ? 5 : 4.2) * s;
      glows += tag("circle", { class: "geo-lampglow" + (red ? " is-red" : ""), cx: r1(lp.x), cy: r1(lp.y), r: r1(gr) }) +
        tag("circle", { class: "geo-bulb" + (red ? " is-red" : ""), cx: r1(lp.x), cy: r1(lp.y), r: r1(Math.max(0.6, 0.75 * s)) });
    });
    rig.lamps.forEach(function (lp) {
      if (lp.kind === "inner") glows += tag("ellipse", { class: "geo-lampglow is-inner", cx: r1(lp.x), cy: r1(lp.y), rx: r1(14 * s), ry: r1(5 * s) });
      if (lp.kind === "flood") glows += tag("circle", { class: "geo-lampglow", cx: r1(lp.x), cy: r1(lp.y + 0.6 * s), r: r1(4.4 * s) }) +
        tag("rect", { class: "geo-bulb", x: r1(lp.x - 1.3 * s), y: r1(lp.y), width: r1(2.6 * s), height: r1(Math.max(0.8, 0.9 * s)) });
    });
    // (the flare's reflection: on the sea's far surface under it, where the
    // waves catch its light, glints in a loose column from the horizon to
    // the near water, no two alike, longer, thicker and more scattered the
    // nearer they lie)
    var fx0 = rig.flare.x, refl = "", RF = rng(733);
    var rTop = yHor + 1.5, rBot = SURFY - 2.5 * s, nR = 16;
    for (k = 0; k < nR && rBot > rTop + 4; k++) {
      var f2 = (k + 0.25 + 0.5 * RF()) / nR, ry0 = rTop + (rBot - rTop) * Math.pow(f2, 1.2);
      var hw = (0.45 + 3.1 * f2) * s * (0.5 + 0.9 * RF()), th = (0.3 + 0.55 * f2) * Math.max(0.85, s);
      var gx = fx0 + (RF() - 0.5) * (1.2 + 8 * f2) * s;
      refl += "M" + r1(gx - hw) + "," + r1(ry0) + " Q" + r1(gx) + "," + r1(ry0 - th) + " " + r1(gx + hw) + "," + r1(ry0) +
        " Q" + r1(gx) + "," + r1(ry0 + 0.8 * th) + " " + r1(gx - hw) + "," + r1(ry0) + "Z";
    }
    var halo = tag("ellipse", { class: "geo-halo", cx: r1(rig.glow), cy: r1(SURFY - 40 * s), rx: r1(104 * s), ry: r1(70 * s) });
    var flareLight = tag("g", { class: "geo-flare-light" },
      tag("circle", { cx: r1(fx0), cy: r1(rig.flare.y), r: r1(64 * s), fill: "url(#geo-flare-light)" }) +
      tag("path", { class: "geo-reflect", d: refl || null }));
    var bl2 = boat.lamps.map(function (lp) { return tag("circle", { class: "geo-lampglow", cx: r1(lp[0]), cy: r1(lp[1]), r: r1(3.6 * s) }); }).join("");

    // the line itself, a crisp light crest along it, the water under it and
    // the haze over what lies in the water
    var seaSvg = tag("g", { class: "geo-sea" },
      tag("g", { mask: "url(#geo-sea-fade)" },
        tag("use", { href: "#geo-sea-line", class: "geo-sea-glow", filter: "url(#geo-sea-blur)" }) + tag("use", { href: "#geo-sea-line", class: "geo-sea-ln" })));
    var crestSvg = tag("g", { class: "geo-crest" },
      tag("g", { mask: "url(#geo-sea-fade)" }, tag("use", { href: "#geo-sea-line", transform: "translate(0 -1.3)" })));
    // (under the rocks' mask, in two bands: the still water from the foot of
    // the waves' band down to the deepest seabed under it, and the waves'
    // band, from over the highest crest)
    var floorMax = S + 8;
    for (x = sxs.length ? sxs[0] : W; x <= sxs[sxs.length - 1] + 4; x += 4) floorMax = Math.max(floorMax, seabedAt(Math.min(x, sxs[sxs.length - 1])));
    // (the seabed's own band: the sand, its humps and the light on it)
    bandMask(fdefs, "geo-mask-bed", fillMaskIn, yHor - 80 * s, Math.ceil(floorMax) + 14);
    bandMask(fdefs, "geo-mask-water", fillMaskIn, calmBot, floorMax + 6);
    bandMask(fdefs, "geo-mask-water-band", fillMaskIn, calmTop, calmBot);
    // (the band that moves is a layer of its own, .geo-band, so that only
    // the water itself is drawn again each frame, not what lies round it)
    var waterSvg = tag("g", { class: "geo-water" },
      tag("g", { mask: "url(#geo-mask-water)" }, tag("use", { href: "#geo-water-calm", class: "geo-sea-water" })) +
      tag("g", { class: "geo-band", mask: "url(#geo-mask-water-band)" }, tag("use", { href: "#geo-water", class: "geo-sea-water" })));
    var hazeSvg = tag("g", { class: "geo-haze" },
      tag("g", { mask: "url(#geo-mask-water)" }, tag("use", { href: "#geo-water-calm" })) +
      tag("g", { class: "geo-band", mask: "url(#geo-mask-water-band)" }, tag("use", { href: "#geo-water" })));
    // the boat: under the water its hull, dimmed; over it the drawing, with
    // its hull carried on down a little, for when a trough runs under it;
    // and the foam along its side, over the line
    var poseT = "translate(" + r1(xb) + " " + r1(by) + ") rotate(" + r1(bp) + ")";
    var shipWet = tag("g", { class: "geo-ship is-wet", "clip-path": "url(#geo-below)" }, tag("g", { class: "geo-ship-pose", transform: poseT }, boat.wet));
    var shipDry = tag("g", { class: "geo-ship", "clip-path": "url(#geo-above)" }, tag("g", { class: "geo-ship-pose", transform: poseT }, boat.wet + boat.svg + tag("g", { class: "geo-lights" }, bl2)));
    var shipFoam = tag("g", { class: "geo-ship-foam" }, tag("g", { class: "geo-ship-pose", transform: poseT }, boat.foam));

    /* ── the seabed, seen from a little above: a strip of sand behind its
       edge with low ripples on it; pipelines lying on the sand and up the
       platform's legs, and small life: starfish, anemones and weed ── */
    var bh0 = clamp(10 * u, 7, 14);
    function bandH(xx) { return bh0 * (1 + 0.18 * Math.sin(xx / (53 * u) + 1.3) + 0.08 * Math.sin(xx / (19 * u))); }
    function onBand(xx, f) { return seabedAt(xx) - bandH(xx) * f; }   // f: 0 at the edge, 1 at the back
    function bandLine(x0, x1, f) { var o2 = []; for (var xx = x0; xx <= x1; xx += 4) o2.push([xx, onBand(xx, f)]); o2.push([x1, onBand(x1, f)]); return o2; }
    var spans = [[QW.r - 24, W + 20]];
    var sbBack = "", sbFront = "", sbRip = "", sbEdge = "";
    spans.forEach(function (sp) {
      var back = bandLine(sp[0], sp[1], 1), midL = bandLine(sp[0], sp[1], 0.45), edge = bandLine(sp[0], sp[1], 0);
      sbBack += "M" + poly(back) + " L" + poly(midL.slice().reverse()) + "Z";
      sbFront += "M" + poly(midL) + " L" + poly(edge.slice().reverse()) + "Z";
      sbEdge += "M" + poly(edge);
      // ripples: short, gently curved strokes across the strip
      var RP = rng(Math.round(sp[0]) + 909);
      for (var xx = sp[0] + RP() * 20; xx < sp[1]; xx += (9 + RP() * 16) * u) {
        var f = 0.2 + RP() * 0.65, L2 = (5 + RP() * 9) * u;
        sbRip += "M" + xy([xx, onBand(xx, f)]) + " Q" + xy([xx + L2 / 2, onBand(xx + L2 / 2, f) - 0.9]) + " " + xy([xx + L2, onBand(xx + L2, f)]);
      }
    });
    var cols = rig.feet.filter(function (ft) { return !ft.far; }).sort(function (a2, b2) { return a2.x - b2.x; });
    /* where the legs stand, the seabed is pushed up a little round their
       feet: low, rounded mounds of its own sediment, which rise gently out
       of it and run back into it without an edge. Behind the legs they lie
       on the sand, lit a little on top and shaded on their far side, and
       fade into the sand at their foot; in front of the near legs the cut
       through the seabed itself humps up over their feet, in the colours of
       the sediment under it, and the seabed's line runs on over the humps */
    var RH = rng(808), heapsB = [], humps = { b: "", ln: "", hl: "" }, heapSpan = [];
    function smoothD(p) {
      var o2 = "M" + xy(p[0]);
      for (var q = 1; q < p.length - 1; q++) o2 += " Q" + xy(p[q]) + " " + xy([(p[q][0] + p[q + 1][0]) / 2, (p[q][1] + p[q + 1][1]) / 2]);
      return o2 + " L" + xy(p[p.length - 1]);
    }
    // the top of a mound w wide and h high round cx, on the strip's line f
    // (0 at its edge, 1 at its back): it rises gently from the seabed, a
    // little lopsided and uneven, and sinks back into it as gently
    function moundTop(cx, w, h, f) {
      var n = 18, tp = [], x0 = cx - w / 2, ph1 = RH() * 6.28, ph2 = RH() * 6.28, lean = (RH() - 0.5) * 0.3;
      for (var q = 0; q <= n; q++) {
        var t = q / n, tt = clamp(t + lean * Math.sin(Math.PI * t), 0, 1), xx = x0 + w * t, sn = Math.sin(Math.PI * tt);
        tp.push([xx, onBand(xx, f) - h * Math.pow(sn, 1.4) * (1 + sn * (0.14 * Math.sin(7 * t + ph1) + 0.07 * Math.sin(15 * t + ph2)))]);
      }
      heapSpan.push([x0, x0 + w]);
      return tp;
    }
    function backMound(cx, w, h, f) {
      var tp = moundTop(cx, w, h, f), top = smoothD(tp), crest = 0, q;
      for (q = 1; q < tp.length; q++) if (tp[q][1] < tp[crest][1]) crest = q;
      var foot = function (xx) { return [xx, onBand(xx, f) + 1]; };
      // (its far side, from the crest down, in its own shade)
      var shade = tp.slice(crest), xs0 = tp[crest][0] - 0.1 * w, shFoot = [];
      for (q = tp.length - 1; q >= 0 && tp[q][0] > xs0; q--) shFoot.push(foot(tp[q][0]));
      shFoot.push(foot(xs0));
      heapsB.push({ b: top + " L" + poly(tp.map(function (p2) { return foot(p2[0]); }).reverse()) + "Z", sh: smoothD(shade) + " L" + poly(shFoot) + "Z", ln: top });
    }
    var humpTops = [];
    function frontHump(cx, w, h) { humpTops.push(moundTop(cx, w, h, 0)); }
    rig.feet.slice().sort(function (a2, b2) { return (b2.far ? 1 : 0) - (a2.far ? 1 : 0); }).forEach(function (ft) {
      var lw = ft.r - ft.l;
      // behind the leg, on the back of the sand strip: one each side
      backMound(ft.l - 0.55 * lw, (1.35 + 0.25 * RH()) * lw, (0.3 + 0.06 * RH()) * lw, 0.62);
      backMound(ft.r + 0.6 * lw, (1.45 + 0.25 * RH()) * lw, (0.32 + 0.06 * RH()) * lw, 0.68);
      if (ft.far) return;
      // in front: the seabed humped up over its foot, and a little over the
      // foot of the leg behind it
      frontHump(ft.x - 0.2 * lw, (2.1 + 0.2 * RH()) * lw, (0.3 + 0.05 * RH()) * lw);
      frontHump(ft.x + 1.25 * lw, (1.3 + 0.15 * RH()) * lw, (0.2 + 0.04 * RH()) * lw);
    });
    // the humps where they run into each other as one: the highest of them
    // at each point along the seabed; and none where the well goes down
    // between the legs, with its glow round it. Each run of them is drawn
    // down over the seabed's line and the feet of the legs, which it hides
    function humpAt(tp, xx) {
      if (xx <= tp[0][0] || xx >= tp[tp.length - 1][0]) return 0;
      for (var q = 1; q < tp.length; q++) {
        if (tp[q][0] >= xx) return onBand(xx, 0) - (tp[q - 1][1] + (tp[q][1] - tp[q - 1][1]) * (xx - tp[q - 1][0]) / (tp[q][0] - tp[q - 1][0]));
      }
      return 0;
    }
    var wellClear = 2.1 * pw[1] + 3 * s, hRun = [], humpTop = Infinity;
    if (humpTops.length) {
      var hx0 = Math.min.apply(null, humpTops.map(function (tp) { return tp[0][0]; })), hx1 = Math.max.apply(null, humpTops.map(function (tp) { return tp[tp.length - 1][0]; }));
      for (var hxx = hx0; hxx <= hx1 + 0.75; hxx += 1.5) {
        var hh = 0;
        humpTops.forEach(function (tp) { hh = Math.max(hh, humpAt(tp, hxx)); });
        hh *= smooth((Math.abs(hxx - xw) - wellClear) / (6 * s));
        if (hh > 0.04) {
          if (!hRun.length) hRun.push([hxx - 1.5, onBand(hxx - 1.5, 0)]);
          hRun.push([hxx, onBand(hxx, 0) - hh]);
          humpTop = Math.min(humpTop, onBand(hxx, 0) - hh);
        }
        if ((hh <= 0.04 || hxx + 1.5 > hx1 + 0.75) && hRun.length) {
          hRun.push([hxx + (hh > 0.04 ? 1.5 : 0), onBand(hxx + (hh > 0.04 ? 1.5 : 0), 0)]);
          if (hRun.length > 3) {
            var htop = smoothD(hRun), down = function (dy) { return smoothD(hRun.map(function (p2) { return [p2[0], p2[1] + dy]; })); };
            humps.b += htop + " L" + poly(hRun.map(function (p2) { return [p2[0], onBand(p2[0], 0) + 4.5]; }).reverse()) + "Z";
            // (the seabed's line over them as it looks where the water lies
            // on it: only its lower half shows clear, with the strip's light
            // edge along its top, so it runs on over them without a step)
            humps.ln += down(0.4);
            humps.hl += down(0.25);
          }
          hRun = [];
        }
      }
    }
    // (the mounds behind: each faded towards its foot by a gradient over its
    // own height; the humps in front: the sediment's own colours)
    fdefs.push(tag("linearGradient", { id: "geo-heap-g", x1: 0, y1: 0, x2: 0, y2: 1 }, stopsOf("geo-heap-g", [0, 0.45, 0.72, 1])));
    fdefs.push(tag("linearGradient", { id: "geo-heap-sg", x1: 0, y1: 0, x2: 0, y2: 1 }, stopsOf("geo-heap-sg", [0, 0.6, 1])));
    fdefs.push(tag("linearGradient", { id: "geo-heap-lg", x1: 0, y1: 0, x2: 0, y2: 1 }, stopsOf("geo-heap-lg", [0, 0.55, 1])));
    var heapsSvg = tag("g", { class: "geo-heaps is-back" }, heapsB.map(function (hp) {
      return tag("path", { class: "geo-heap", d: hp.b }) + tag("path", { class: "geo-heap-sh", d: hp.sh }) +
        tag("path", { class: "geo-heap-ln", d: hp.ln, "stroke-width": r1(Math.max(0.6, 0.7 * s)) });
    }).join(""));
    // (the sediment's colours laid over each other in full, then masked to
    // the humps' shape all at once, so that their edges blend into the cut
    // without a seam)
    // (over their own height only, from a little over the highest of them to
    // a little under the lowest: the waves' band, drawn again each frame,
    // then never meets them, and the browser has no masks as large as the
    // whole drawing to lay over the page in every frame of the scrolling)
    var hTop = Math.max(SURFY, Math.floor(humpTop) - 6);
    var hBox = { x: -10, y: r1(hTop), width: W + 20, height: r1(Math.min(H, Math.ceil(floorMax) + 14) - hTop) };
    fdefs.push(tag("mask", { id: "geo-hump-m", maskUnits: "userSpaceOnUse", x: hBox.x, y: hBox.y, width: hBox.width, height: hBox.height },
      tag("path", { class: "geo-hump-shape", d: humps.b || "M0,0", fill: "#fff" })));
    function hRect(cls) { return tag("rect", { class: cls, x: hBox.x, y: hBox.y, width: hBox.width, height: hBox.height }); }
    var humpsSvg = !humps.b ? "" : tag("g", { class: "geo-humps", mask: "url(#geo-mask-bed)" },
      tag("g", { mask: "url(#geo-hump-m)" }, hRect("geo-hump-bg") + hRect("geo-hump-u") + hRect("geo-hump-l2") + hRect("geo-hump-soft")) +
      tag("path", { class: "geo-hump-ln", d: humps.ln }) + tag("path", { class: "geo-hump-hl", d: humps.hl }));
    var pipes = "";
    // a pipe on the sand from x0 to x1, laid along the strip at f (0 at its
    // edge, 1 at its back)
    function pipeOnSand(x0, x1, f) {
      var o2 = [], n = Math.max(4, Math.ceil(Math.abs(x1 - x0) / 6));
      for (var q = 0; q <= n; q++) { var xx = x0 + (x1 - x0) * q / n; o2.push([xx, onBand(xx, f)]); }
      return "M" + poly(o2);
    }
    // the pipelines: one comes in from behind the text to the left column
    // and goes up it to the surface, another comes down the right column and
    // runs off to the east
    var pf = 0.45, rx0 = cols[0].l - 1.5 * s, rx1 = cols[cols.length - 1].r + 1.5 * s;
    pipes += pipeOnSand(Q.r - 10, rx0, pf);
    pipes += "M" + xy([rx0, onBand(rx0, pf)]) + " Q" + xy([rx0 - 0.5 * s, onBand(rx0, pf) - 4 * s]) + " " + xy([rx0, onBand(rx0, pf) - 8 * s]) + " L" + xy([rx0, SURFY + 3]);
    pipes += "M" + xy([rx1, SURFY + 3]) + " L" + xy([rx1, onBand(rx1, pf) - 8 * s]) + " Q" + xy([rx1 + 0.5 * s, onBand(rx1, pf) - 4 * s]) + " " + xy([rx1 + 6 * s, onBand(rx1 + 6 * s, pf)]);
    pipes += pipeOnSand(rx1 + 6 * s, W + 20, pf);
    // starfish, anemones and tufts of weed, here and there on the sand
    var LF = rng(4321), stars = "", anem = "", weed = "", taken = [];
    function freeSand(xx, pad) {
      if (xx < Q.r + 30 || xx > W - 8) return false;
      if (xx > seabedLabel.l - 6 && xx < seabedLabel.r) return false;
      if (Math.abs(xx - xw) < 16 * s) return false;
      for (var q = 0; q < rig.feet.length; q++) if (xx > rig.feet[q].l - 6 * s && xx < rig.feet[q].r + 6 * s) return false;
      for (q = 0; q < heapSpan.length; q++) if (xx > heapSpan[q][0] - 4 * s && xx < heapSpan[q][1] + 4 * s) return false;
      for (q = 0; q < taken.length; q++) if (Math.abs(xx - taken[q]) < pad) return false;
      return true;
    }
    function star(cx, cy, rr, rot) {
      var o2 = "";
      for (var q = 0; q < 10; q++) { var a = rot + q * Math.PI / 5, r0 = q % 2 ? rr * 0.42 : rr; o2 += (q ? "L" : "M") + r1(cx + Math.cos(a) * r0) + "," + r1(cy + Math.sin(a) * r0 * 0.55); }
      return o2 + "Z";
    }
    for (k = 0; k < 40 && taken.length < 9; k++) {
      var lx = LF() * W;
      if (!freeSand(lx, 22 * u)) continue;
      var kind = taken.length % 3, ly = onBand(lx, 0.2 + LF() * 0.5);
      taken.push(lx);
      if (kind === 0) stars += star(lx, ly - 0.6 * u, (2.2 + LF() * 1.2) * u, LF() * 6.28);
      else if (kind === 1) {
        // an anemone: a short stalk and a crown of tentacles
        anem += "M" + r1(lx - 1.1 * u) + "," + r1(ly) + " L" + r1(lx - 0.8 * u) + "," + r1(ly - 2.6 * u) + " L" + r1(lx + 0.8 * u) + "," + r1(ly - 2.6 * u) + " L" + r1(lx + 1.1 * u) + "," + r1(ly) + "Z";
        for (var tq = 0; tq < 7; tq++) { var ta = -Math.PI / 2 + (tq - 3) * 0.36; anem += "M" + r1(lx) + "," + r1(ly - 2.4 * u) + " q" + r1(Math.cos(ta) * 1.6 * u) + "," + r1(Math.sin(ta) * 1.2 * u) + " " + r1(Math.cos(ta) * 2.8 * u) + "," + r1(Math.sin(ta) * 2.6 * u); }
      } else {
        for (var wq = 0; wq < 3; wq++) { var wh2 = (4 + LF() * 4) * u, wx = lx + (wq - 1) * 1.6 * u; weed += "M" + r1(wx) + "," + r1(ly) + " q" + r1((LF() - 0.5) * 4 * u) + "," + r1(-wh2 * 0.55) + " " + r1((LF() - 0.3) * 2.4 * u) + "," + r1(-wh2); }
      }
    }
    var seabedSvg = tag("g", { class: "geo-sand", mask: "url(#geo-mask-bed)" },
      tag("path", { class: "geo-sand-back", d: sbBack }) + tag("path", { class: "geo-sand-front", d: sbFront }) +
      tag("path", { class: "geo-sand-rip", d: sbRip || null, "stroke-width": r1(Math.max(0.7, 0.8 * u)) }) +
      tag("path", { class: "geo-sand-edge", d: sbEdge }) +
      tag("path", { class: "geo-weed", d: weed || null, "stroke-width": r1(Math.max(0.7, 0.75 * u)) }) +
      tag("path", { class: "geo-pipe-sub", d: pipes, "stroke-width": r1(Math.max(1.8, 2.6 * s)) }) +
      tag("path", { class: "geo-pipe-sub-hi", d: pipes, "stroke-width": r1(Math.max(0.6, 0.8 * s)), transform: "translate(0 " + r1(-0.7 * s) + ")" }) +
      tag("path", { class: "geo-star", d: stars || null }) +
      tag("path", { class: "geo-anem", d: anem || null, "stroke-width": r1(Math.max(0.6, 0.7 * u)) }));

    // fish swim in the water beside the text, and crabs walk on the seabed
    var water = { top: SURFY + 16, bottom: function (xx) { return seabedAt(xx) - 8; } };
    var regions = [{ l: Q.r + 26, r: W - 12, side: "right" }];

    // the bit is as wide as the hole it cuts (BIT_W across its cones), a
    // touch more so that it can still be made out
    var bitSz = hw2.map(function (w) { return w * 1.12 / BIT_W; });
    // (the drill string is kept below the seabed; its steel is round, lit
    // from the upper left: darker at its edges, brightest a little left of
    // its middle)
    fdefs.push(tag("clipPath", { id: "geo-bed-clip" }, tag("rect", { x: -10, y: r1(ySea - 0.5), width: W + 20, height: r1(H - ySea + 10) })));
    fdefs.push(tag("linearGradient", { id: "geo-bha-g", x1: 0, y1: 0, x2: 1, y2: 0 },
      [[0, "e0"], [0.16, "e1"], [0.34, "e2"], [0.62, "e3"], [0.86, "e4"], [1, "e5"]].map(function (st) { return tag("stop", { offset: st[0], class: "geo-bha-" + st[1] }); }).join("")));
    front.push(tag("defs", {}, fdefs.join("")));
    front.push(oil);
    front.push(tdGlow);
    front.push(tag("g", { class: "geo-breaks", mask: "url(#geo-mask-breaks)" },
      tag("path", { class: "geo-fault", d: faultD }) + tag("path", { class: "geo-frac", d: frac }) +
      tag("path", { class: "geo-shear", d: shearD || null, "stroke-width": r1(Math.max(0.8, 0.9 * u)) })));
    // the drill string behind the bit: the drill pipe from the seabed down
    // (as far as it reaches, set as the bit goes down) and the tools at its
    // foot, each laid along the well where it is (drawn over the bit's pin,
    // which screws into the first of them); none of it above the seabed,
    // where it goes on up out of sight. Round the pipe, down to the tools,
    // the well is drawn as wide as the casing and just like it (a steel wall
    // round a dark bore), so that while the bit drills, below the last
    // casing point too, the well keeps the one size it has all the way down
    // from the platform (the owner saw it narrow to the thin drill pipe in
    // the reservoir). The chips of rock the bit cuts fly up round it, some
    // behind it and some in front.
    var dpD = sub(0, total), dpDash = "stroke-dasharray:0 " + r1(total + 20);
    var bhaSvg = tag("g", { class: "geo-bha", "clip-path": "url(#geo-bed-clip)" },
      tag("path", { class: "geo-dp-wall", d: dpD, "stroke-width": r1(pw[1]), style: dpDash }) +
      tag("path", { class: "geo-dp-bore", d: dpD, "stroke-width": r1(Math.max(0.8, pw[1] - 1.8)), style: dpDash }) +
      tag("path", { class: "geo-dp-edge", d: dpD, style: dpDash }) +
      tag("path", { class: "geo-dp", d: dpD, style: dpDash }) +
      BHA.parts.map(function (pt) { return tag("g", { class: "geo-bha-part is-" + pt.name, "data-off": pt.off, "data-l": pt.L, style: "display:none" }, pt.svg); }).join(""));
    // (half of the chips pass behind the bit and its tools, half in front)
    var chipSvg = ["", ""];
    for (k = 0; k < CHIPS; k++) chipSvg[k % 2] += tag("path", { class: "geo-chip", d: CHIP_D[k % CHIP_D.length], style: "display:none" });
    front.push(tag("g", { class: "geo-well" }, well +
      tag("g", { class: "geo-chips is-back", "clip-path": "url(#geo-bed-clip)" }, chipSvg[1]) +
      tag("g", { class: "geo-bit" }, tag("g", { class: "geo-bit-size" }, bitSvg())) + bhaSvg +
      tag("g", { class: "geo-chips", "clip-path": "url(#geo-bed-clip)" }, chipSvg[0])));
    front.push(waterSvg);
    front.push(seabedSvg);
    front.push(heapsSvg);
    front.push(tag("g", { class: "geo-fish-back" }));
    front.push(tag("g", { class: "geo-legs is-wet", "clip-path": "url(#geo-below)" }, rig.legs));
    front.push(shipWet);
    front.push(hazeSvg);
    front.push(humpsSvg);
    front.push(underLight);
    front.push(surfSvg);
    // what the platform's lights are added onto (mix-blend-mode: screen in
    // index.html), in a group of its own: blending needs a picture of all
    // that lies under it, and without the group that was the whole drawing,
    // put together again for every frame
    var lit = [];
    lit.push(tag("g", { class: "geo-glow-back" }, halo));
    lit.push(seaSvg);
    lit.push(crestSvg);
    lit.push(tag("g", { class: "geo-legs", "clip-path": "url(#geo-above)" }, rig.legs));
    lit.push(rig.top);
    lit.push(shipDry);
    lit.push(shipFoam);
    lit.push(tag("g", { class: "geo-lights" },
      tag("path", { class: "geo-beam", d: beams }) + tag("path", { class: "geo-beam is-core", d: beamCore }) + spotsSvg + glows + flareLight));
    front.push(tag("g", { class: "geo-lit" }, lit.join("")));
    front.push(tag("g", { class: "geo-fish-front" }));
    front.push(tag("g", { class: "geo-crabs" }));
    front.push(tag("g", { class: "geo-oil-labels" }, oilLabels));
    frontSvg.innerHTML = front.join("");

    // the .ocean drawing leaves out its line and water right of the text,
    // where this one draws them
    if (m.oceanEl) {
      if (seaOn) m.oceanEl.style.setProperty("--ocean-r", "transparent");
      else m.oceanEl.style.removeProperty("--ocean-r");
    }
    var seaState = !seaOn ? null : {
      xs: sxs, env: senv, base: SURFY, ys: new Float64Array(sxs.length), x0: sxs[0], waves: waves,
      floor: floorBack(sxs[sxs.length - 1], sxs[0]),
      lineEl: frontSvg.querySelector("#geo-sea-line"), waterEl: frontSvg.querySelector("#geo-water"),
      aboveEl: frontSvg.querySelector(".geo-cut-above"), belowEl: frontSvg.querySelector(".geo-cut-below"),
      calmBot: calmBot,
      // (each row, where it is now, and its drawings: itself, and any copy of
      // it in the waves' band)
      rows: rowList.map(function (rw, q) {
        return { els: Array.prototype.slice.call(frontSvg.querySelectorAll('.geo-swell[data-q="' + q + '"], .geo-swell-b[data-q="' + q + '"]')), L: rw.L, speed: rw.speed, bob: rw.bob, ph: rw.ph, dx: 0, dy: 0 };
      }),
      rowAt: -Infinity, moved: false,
      poses: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-ship-pose")), pose: [xb, by, bp],
      spots: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-spot")).map(function (el) { return { el: el, x: parseFloat(el.getAttribute("cx")), y: SURFY }; }),
      halo: frontSvg.querySelector(".geo-halo"), flare: frontSvg.querySelector(".geo-flare-light"), br: 1, fl: 0.9,
      bx: xb, by: by, bp: bp, hullX: boat.hull.map(function (hu) { return xb + hu; }),
      H: H, W: W, u: u, s: s,
      t: 0, heave: 0, hv: 0, pitch: 0, pv: 0
    };

    built = {
      W: W, H: H, s: s, u: u, xp: xp, xw: xw, xc: xCrest, S: S, SURFY: SURFY,
      // (for scene-paint.js: where the parts of the sea lie, and how far
      // down each row of the far sea shows over the next)
      zones: { left: Math.max(0, rowX0), rowX0: rowX0, x0: sxs[0], x1: sxs[sxs.length - 1], yHor: yHor, calmTop: calmTop, calmBot: calmBot, seaA: seaA, seaA2: seaA2, floor: Math.min(H, Math.ceil(floorMax) + 14) },
      rows: rowList.map(function (rw, q) { return { L: rw.L, bob: rw.bob, low: rowBand[q].low }; }),
      drill: drill, life: function () { return life; },
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt, lengthAtY: lengthAtY, ySea: ySea,
      docTop: docOffset(scene).y,
      yEkLen: lengthAtY(at(tops[EK], xCrest + 4) - 2), bitSz: bitSz,
      tops: tops, at: at, unitAt: function (yy, xx) { for (var q = NU - 1; q >= 0; q--) if (yy >= at(tops[q], xx)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rig.feet.map(function (ft) { return [ft.l - 4, ft.r + 4]; }).concat(heapSpan.map(function (hs) { return [hs[0] - 2, hs[1] + 2]; })), crabSkip: seabedLabel, sea: seaState,
      holes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-hole, .geo-wglow")),
      pipes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-pipe")),
      bit: frontSvg.querySelector(".geo-bit"),
      bhaParts: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-bha-part")),
      // (the chips taken in turn from the layer in front and the one behind)
      chips: (function () {
        var fr = frontSvg.querySelectorAll(".geo-chips:not(.is-back) .geo-chip"), bk = frontSvg.querySelectorAll(".geo-chips.is-back .geo-chip"), o = [];
        for (var q = 0; q < Math.max(fr.length, bk.length); q++) {
          if (fr[q]) o.push({ el: fr[q], back: false, on: false, t: 1, life: 0 });
          if (bk[q]) o.push({ el: bk[q], back: true, on: false, t: 1, life: 0 });
        }
        return o;
      })(),
      chipKinds: UNITS.reduce(function (all, un, q) { return all.concat([0, 1, 2].map(function (tone) { return chipClass(q, tone); })); }, []),
      dps: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-dp, .geo-dp-edge")),
      dpTube: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-dp-wall, .geo-dp-bore")),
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
    repaint(300);
  }

  /* ── the platform, drawn a little in 3D: each module is a box seen from
       the front, with its top and its right-hand side in view, and the
       round legs and tanks are shaded as cylinders. In its own units (s px
       each): x from the middle, y from the sea surface, upwards negative; z
       is how far into the picture a thing stands. (The supply boat beside
       it is the owner's own drawing.) ── */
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
    var legsFar = "", legsNear = "", feet = [];
    LEGS.forEach(function (lg) {
      var c = lg[0] + DEP[0] * lg[1], dv = DEP[1] * lg[1];
      var xl = xp + (c - LEG_R) * s, xr = xp + (c + LEG_R) * s;
      var yT = sy + (-24 + dv) * s, yB = Math.max(seabedAt(xl), seabedAt(xr)) + 0.6;
      var w = r1(2 * LEG_R * s), xa = r1(xl);
      var band = "";
      [[-19, -16], [-10, -7]].forEach(function (bd) { band += "M" + xa + "," + Yv(bd[0] + dv) + " h" + w + " V" + Yv(bd[1] + dv) + " h" + r1(-2 * LEG_R * s) + "Z"; });
      // (weathered: rust run down from the bands, and weed and barnacles
      // round the splash zone, where the sea rises and falls on it)
      var rust = "", RL = rng(77 + lg[0] * 3 + lg[1]);
      for (var rq = 0; rq < 5; rq++) {
        var ru = c - LEG_R * 0.8 + RL() * LEG_R * 1.6, rv = (RL() < 0.5 ? -16 : -7) + dv, rl = 2 + RL() * 4.5;
        rust += "M" + X(ru) + "," + Yv(rv) + " v" + r1(rl * s);
      }
      var growth = "M" + xa + "," + Yv(-2.6 + dv) + " h" + w + " V" + Yv(3.4 + dv) + " h" + r1(-2 * LEG_R * s) + "Z";
      var one = tag("g", { class: "geo-leg" + (lg[1] ? " is-far" : "") },
        tag("rect", { class: "geo-leg-body", x: xa, y: r1(yT), width: w, height: r1(yB - yT) }) +
        tag("path", { class: "geo-leg-band", d: band }) +
        tag("path", { class: "geo-leg-growth", d: growth }) +
        tag("path", { class: "geo-rust", d: rust, "stroke-width": r1(Math.max(0.6, 0.7 * s)) }) +
        tag("rect", { class: "geo-cyl-shade", x: xa, y: r1(yT), width: w, height: r1(yB - yT) }));
      if (lg[1]) legsFar += one; else legsNear += one;
      feet.push({ x: (xl + xr) / 2, l: xl, r: xr, y: yB - 0.6, far: !!lg[1] });
    });
    // under the water the legs are tied together by tubular braces: a
    // horizontal at each level and an X in each bay between, the far pair's
    // behind the conductors, the near pair's in front
    function braces(z) {
      var dv = DEP[1] * z, uL = -28 + LEG_R * 0.7 + DEP[0] * z, uR = 28 - LEG_R * 0.7 + DEP[0] * z;
      var vTop = 9 + dv, vBot = (Math.min(seabedAt(xp + uL * s), seabedAt(xp + uR * s)) - sy) / s - 7;
      var n = Math.max(2, Math.round((vBot - vTop) / 38)), bd = "", q2;
      for (q2 = 0; q2 <= n; q2++) {
        var v = vTop + (vBot - vTop) * q2 / n;
        bd += "M" + X(uL) + "," + Yv(v) + " L" + X(uR) + "," + Yv(v);
        if (q2 < n) {
          var v2 = vTop + (vBot - vTop) * (q2 + 1) / n;
          bd += "M" + X(uL) + "," + Yv(v) + " L" + X(uR) + "," + Yv(v2) + " M" + X(uR) + "," + Yv(v) + " L" + X(uL) + "," + Yv(v2);
        }
      }
      return bd;
    }
    var bw = r1(Math.max(1.4, 2.4 * s));
    // the conductors down the middle, the well's own in front
    var cond = "";
    [-2, 4, 10].forEach(function (cu) { cond += " M" + P(cu, -30, 12) + " L" + X(cu + DEP[0] * 12) + "," + r1(seabedAt(xp + cu * s) + 2); });
    var legs = tag("path", { class: "geo-brace is-far", d: braces(24), "stroke-width": bw }) + legsFar +
      tag("path", { class: "geo-conductor", d: cond }) +
      tag("path", { class: "geo-brace", d: braces(0), "stroke-width": bw }) + legsNear;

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
    [-38.5, -14, 9.5, 35].forEach(function (lu) { lamp(lu, -24, 0, "flood"); });
    lamp(-47, -42.5, 0, "dot"); lamp(47, -42.5, 0, "dot");
    for (q = -40; q <= 40; q += 10) { lamp(q + 5, -24.6, 0, "deck"); lamp(q, -39.4, 0, "deck"); }

    // the plant on the left: tanks and exhaust stacks behind, the process
    // module in front, with pipes along it, and a grey module beside it
    top += cyl("is-tank", -40, -66, -42, 3.4, 16) + cyl("is-tank", -31, -63, -42, 3, 18);
    top += cyl("is-stack", -16, -77, -42, 1.9, 22) + cyl("is-stack", -10.5, -73, -42, 1.9, 22);
    top += box("is-proc", -46, -58, -24, -42, 18, 3);
    top += tag("path", { class: "geo-pipes", d: "M" + P(-46, -47.4, 3) + " L" + P(-24, -47.4, 3) + " M" + P(-46, -45.4, 3) + " L" + P(-24, -45.4, 3), "stroke-width": r1(Math.max(0.7, 0.9 * s)) });
    top += box("is-mod", -24, -51, -11, -42, 15, 6);
    // the drill floor on its substructure, and the derrick over the well:
    // a tapering lattice, its far side faint behind
    top += box("is-floor", -9, -55, 17, -42, 18, 5);
    top += box("is-dfloor", -6, -61, 14, -55, 13, 7);
    var dz = 9, b0 = -61, b1 = -126, h0 = 8.6, h1 = 2.5, cu = 4, nD = 11, stp = (b1 - b0) / nD;
    var der = "M" + P(cu - h0, b0, dz) + " L" + P(cu - h1, b1, dz) + " M" + P(cu + h0, b0, dz) + " L" + P(cu + h1, b1, dz), derFar = "";
    for (q = 0; q < nD; q++) {
      var d0 = b0 + stp * q, d1 = d0 + stp, f0 = q / nD, f1 = (q + 1) / nD;
      var la = cu - h0 + (h0 - h1) * f0, ra = cu + h0 - (h0 - h1) * f0, lb = cu - h0 + (h0 - h1) * f1, rb = cu + h0 - (h0 - h1) * f1;
      der += " M" + P(la, d0, dz) + " L" + P(ra, d0, dz) + " M" + P(la, d0, dz) + " L" + P(rb, d1, dz) + " M" + P(ra, d0, dz) + " L" + P(lb, d1, dz);
      // (its far side, seen through it: offset into the picture)
      derFar += " M" + P(la, d0, dz + 8) + " L" + P(rb, d1, dz + 8);
    }
    top += tag("path", { class: "geo-derrick is-far", d: "M" + P(cu - h0, b0, dz + 9) + " L" + P(cu - h1, b1, dz + 5) + " M" + P(cu + h0, b0, dz + 9) + " L" + P(cu + h1, b1, dz + 5) + derFar });
    top += tag("path", { class: "geo-derrick", d: der });
    // the travelling block on its lines, hanging from the crown
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(cu - 0.5, b1, dz) + " L" + P(cu - 0.5, -84, dz) + " M" + P(cu + 0.5, b1, dz) + " L" + P(cu + 0.5, -84, dz) + " M" + P(cu, -79, dz) + " L" + P(cu, -64, dz) });
    top += box("is-floor", cu - 1.6, -84, cu + 1.6, -79, 2, dz);
    top += box("is-floor", cu - 4.6, -99, cu + 4.6, -97.6, 5, dz);
    top += box("is-floor", cu - 3.4, b1 - 4.5, cu + 3.4, b1, 6, dz);
    top += tag("path", { class: "geo-derrick", d: "M" + P(cu - 2.6, b1 - 4.5, dz) + " L" + P(cu, b1 - 9, dz) + " L" + P(cu + 2.6, b1 - 4.5, dz) });
    lamp(cu, -80, dz, "dot"); lamp(cu, -104, dz, "dot"); lamp(cu, b1 - 9.6, dz, "red");

    // the living quarters, their windows lit, and the helideck on the roof
    top += box("is-lq", 18, -72, 44, -42, 20, 3);
    top += tag("path", { class: "geo-lq-band", d: "M" + P(18, -72, 3) + " L" + P(44, -72, 3) + " L" + P(44, -69.6, 3) + " L" + P(18, -69.6, 3) + "Z" });
    // (not all of them lit)
    var win = "", winD = "", RWn = rng(1717);
    [-66, -61, -56, -51, -46.5].forEach(function (wy) {
      for (var wx = 20.4; wx < 42; wx += 3.3) {
        var wd = "M" + P(wx, wy, 3) + " h" + r1(1.9 * s) + " v" + r1(1.7 * s) + " h" + r1(-1.9 * s) + "Z";
        if (RWn() < 0.58) win += wd; else winD += wd;
      }
    });
    top += tag("path", { class: "geo-windows is-dark", d: winD }) + tag("path", { class: "geo-windows", d: win });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(19, -72, 3) + " L" + P(16, -76) + " M" + P(43, -72, 3) + " L" + P(48, -76) });
    top += box("is-heli", 13, -77.4, 49, -75.8, 26);
    var hc = [31, -77.4], ring = [];
    for (q = 0; q <= 24; q++) {
      var an = q / 24 * 2 * Math.PI;
      ring.push(P(hc[0] + 7.4 * Math.cos(an), hc[1], 13 + 7.4 * Math.sin(an) * 1.55));
    }
    top += tag("path", { class: "geo-heli-ring", d: "M" + ring.join(" L") + "Z", "stroke-width": r1(1.1 * s) });
    lamp(13.5, -77.6, 0, "dot"); lamp(48.5, -77.6, 0, "dot");

    // years of use: the modules' cladding in panels, grime gathered at
    // their feet, rust run down from their edges and from under the decks,
    // and handrails round the decks
    var clad = "", grime = "", rustT = "", RT = rng(5050);
    function panels(u0, u1, v0, v1, z, du, dv2) {
      var o3 = "", t;
      if (du) for (t = u0 + du; t < u1 - 0.5; t += du) o3 += "M" + P(t, v0, z) + " L" + P(t, v1, z);
      if (dv2) for (t = v0 + dv2; t < v1 - 0.5; t += dv2) o3 += "M" + P(u0, t, z) + " L" + P(u1, t, z);
      return o3;
    }
    function foot(u0, u1, v1, h, z) { return "M" + P(u0, v1 - h, z) + " L" + P(u1, v1 - h, z) + " L" + P(u1, v1, z) + " L" + P(u0, v1, z) + "Z"; }
    function runs(u0, u1, v, n, len, z) {
      var o3 = "";
      for (var t = 0; t < n; t++) o3 += "M" + P(u0 + (u1 - u0) * (t + 0.2 + 0.6 * RT()) / n, v, z) + " v" + r1((0.8 + RT() * len) * s);
      return o3;
    }
    clad += panels(-46, -24, -58, -48.6, 3, 0, 2.35) + panels(-24, -11, -51, -42, 6, 3.2, 0) + panels(-9, 17, -55, -42, 5, 4.3, 0) + panels(18, 44, -72, -42, 3, 0, 0);
    grime += foot(-46, -24, -42, 3.2, 3) + foot(-24, -11, -42, 2.6, 6) + foot(-9, 17, -42, 3, 5) + foot(18, 44, -42, 4.2, 3) + foot(-44, 44, -24, 1.8, 0);
    rustT += runs(-48, 48, -39, 13, 2.6, 0) + runs(-44, 44, -24, 11, 3.4, 0) + runs(18, 44, -69.6, 5, 4, 3) + runs(-46, -24, -58, 4, 3, 3) + runs(-9, 17, -55, 4, 2.4, 5);
    var hand = "M" + P(-48, -44.2) + " L" + P(48, -44.2);
    for (q = -48; q <= 48; q += 4) hand += " M" + P(q, -44.2) + " L" + P(q, -42);
    top += tag("path", { class: "geo-grime", d: grime }) + tag("path", { class: "geo-clad", d: clad }) +
      tag("path", { class: "geo-rust", d: rustT, "stroke-width": r1(Math.max(0.6, 0.75 * s)) }) +
      tag("path", { class: "geo-steel is-thin geo-hand", d: hand });

    // the crane at the near corner, on its pedestal, its boom up and out
    // over the supply boat
    top += cyl("is-crane", 47, -53, -42, 2.1, 2);
    top += box("is-crane", 42.6, -59.5, 51.4, -53, 6);
    var c0u = 48, c0v = -57, ang = 47 * Math.PI / 180, bl = 54;
    var btu = c0u + Math.cos(ang) * bl, btv = c0v - Math.sin(ang) * bl;
    var nx = Math.sin(ang), ny = Math.cos(ang);
    // the chords: 2.2 units apart at the heel, 0.7 at the tip
    function chord(t, side) { var hw2 = 2.2 - 1.5 * t; return [c0u + (btu - c0u) * t + side * nx * hw2, c0v + (btv - c0v) * t + side * ny * hw2]; }
    var boom = "", nb = 14;
    [-1, 1].forEach(function (sd) { var a0 = chord(0, sd), a1 = chord(1, sd); boom += "M" + P(a0[0], a0[1]) + " L" + P(a1[0], a1[1]); });
    for (q = 0; q < nb; q++) {
      var ca = chord(q / nb, q % 2 ? 1 : -1), cb = chord((q + 1) / nb, q % 2 ? -1 : 1);
      boom += " M" + P(ca[0], ca[1]) + " L" + P(cb[0], cb[1]);
    }
    top += tag("path", { class: "geo-crane", d: boom });
    // (the A-frame on the crane house, and the pendants from it to the tip)
    var af = [c0u - 2.4, c0v - 13];
    top += tag("path", { class: "geo-crane is-thin", d: "M" + P(c0u - 4.2, -59.5) + " L" + P(af[0], af[1]) + " L" + P(c0u + 1.2, -59.5) });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(af[0], af[1]) + " L" + P(btu - nx * 0.8, btv - ny * 0.8) });
    top += tag("path", { class: "geo-ship-windows", d: "M" + P(43.4, -58.4) + " h" + r1(3.2 * s) + " v" + r1(2.6 * s) + " h" + r1(-3.2 * s) + "Z" });
    top += tag("path", { class: "geo-steel is-thin", d: "M" + P(btu, btv) + " L" + P(btu, btv + 30) + " M" + P(btu - 1, btv + 30) + " q" + r1(s) + "," + r1(2 * s) + " " + r1(2 * s) + ",0" });
    top += box("is-crane", btu - 1.1, btv + 25.4, btu + 1.1, btv + 28.6, 1.4, 0);
    lamp(btu, btv - 1, 0, "red");

    // the flame at the flare boom's tip: a ragged outer flame, its bright
    // core low down by the tip, and a soft glow round it
    var flame = tag("g", { class: "geo-flare", transform: "translate(" + X(ftu) + " " + Yv(ftv) + ") scale(" + r1(s * 165) / 100 + ")" },
      tag("circle", { class: "geo-flare-glow", cx: -0.5, cy: -8, r: 19, fill: "url(#geo-flare-glow)" }) +
      tag("path", { class: "geo-flame", d: "M0,0 C-4.6,-2.6 -5.4,-9.6 -1.8,-16.6 C-1.2,-12 2.2,-10.6 1.6,-6.8 C3.4,-8.2 4.2,-10.4 3.8,-12.6 C6.8,-7.4 5.2,-1.6 0,0 Z" }) +
      tag("path", { class: "geo-flame-core", d: "M0.2,-0.4 C-2.4,-2.2 -2.6,-5.8 -0.8,-9.4 C0,-6.6 1.8,-5.8 1.4,-3.4 C2.4,-4.2 2.8,-5.6 2.6,-6.8 C3.8,-3.8 2.8,-1 0.2,-0.4 Z" }));

    return {
      legs: legs, top: tag("g", { class: "geo-rig" }, top + flame), lamps: lamps,
      flare: { x: xp + ftu * s, y: sy + (ftv - 13) * s },
      feet: feet,
      l: xp + (ftu - 12) * s, r: xp + (btu + 2) * s, mid: xp + 1 * s, glow: xp + 6 * s, crane: xp + btu * s, deckY: sy - 30 * s
    };
  }

  function r4(v) { return Math.round(v * 10000) / 10000; }
  // the boat's drawing: its size in its own units; its middle along it; its
  // waterline (y = a + b x in its units, where its hull meets the water),
  // which ends at the stern and at the bow; and its lamps: the mast's top
  // and the two on the wheelhouse's roof. BOAT_K is its scale.
  var BOAT = { w: 396.7, h: 185.8, mid: 205, wl: [185.51, -0.016], stern: 372, bow: 38, end: [395, 2], lamps: [[125, 3], [82, 50], [156, 60]] };
  var BOAT_K = 0.29;
  function supplyBoat(s) {
    var k = BOAT_K * s, a = Math.atan(-BOAT.wl[1]), ca = Math.cos(a), sa = Math.sin(a), y0 = BOAT.wl[0] + BOAT.wl[1] * BOAT.mid;
    // where a point of the drawing lies: round its middle on the waterline,
    // with the waterline level and the bow to the left, as drawn, towards
    // the platform
    function pt(ax, ay) { var x1 = ax - BOAT.mid, y1 = ay - y0; return [(x1 * ca - y1 * sa) * k, (x1 * sa + y1 * ca) * k]; }
    var img = tag("image", { class: "geo-boat-art", href: ART + "boat.svg", x: 0, y: 0, width: BOAT.w, height: BOAT.h, preserveAspectRatio: "none",
      transform: "scale(" + r4(k) + " " + r4(k) + ") rotate(" + r4(a * 180 / Math.PI) + ") translate(" + r1(-BOAT.mid) + " " + r1(-y0) + ")" });
    var L = (BOAT.stern - BOAT.bow) / 2, R = rng(9090), q;
    // under the water its hull: down from the transom at the stern, along
    // the flat of the keel, and up past the bulb at the bow to the stem
    // (in units of the drawing, from its middle on the waterline, drawn with
    // the bow to the right and turned round, as the drawing's bow is left)
    var hull = tag("path", { class: "geo-boat-hull", transform: "scale(" + r4(-k) + " " + r4(k) + ")",
      d: "M" + r1(-L - 1.2) + ",-0.5 L" + r1(-L + 0.4) + ",10 C" + r1(-L + 4) + ",20 " + r1(-L + 13) + ",24 " + r1(-L + 31) + ",24 L" + r1(L - 49) + ",24" +
        " C" + r1(L - 31) + ",24 " + r1(L - 19) + ",23.2 " + r1(L - 9) + ",21.5 C" + r1(L + 2) + ",19.6 " + r1(L + 9) + ",15.6 " + r1(L + 8) + ",11.2" +
        " C" + r1(L + 7) + ",7.6 " + r1(L + 1) + ",6.4 " + r1(L - 5) + ",6.8 L" + r1(L) + ",-0.5Z" });
    // foam where the water breaks along its side, a little more at the bow
    // and under the stern: short white streaks, some longer than others
    var foam = "";
    function streak(x0, x1, yc, h) {
      var xm = (x0 + x1) / 2;
      return "M" + r1(x0) + "," + r1(yc) + " Q" + r1(xm) + "," + r1(yc - h) + " " + r1(x1) + "," + r1(yc) + " Q" + r1(xm) + "," + r1(yc + 0.7 * h) + " " + r1(x0) + "," + r1(yc) + "Z";
    }
    for (var x = -L - 10; x < L + 8;) {
      var len = 14 + R() * 34, edge = Math.min(1, (x + L + 14) / 26, (L + 10 - x) / 20);
      foam += streak(x, Math.min(L + 12, x + len), 0.4 + (R() - 0.5) * 1.6, (1.6 + R() * 2.4) * Math.max(0.35, edge));
      x += len * (0.55 + R() * 0.4);
    }
    for (q = 0; q < 5; q++) foam += streak(L + 1 + q * 4 + R() * 3, L + 9 + q * 5 + R() * 4, 1.4 - R() * 3, 1.6 + R() * 1.8);
    for (q = 0; q < 4; q++) foam += streak(-L - 26 + q * 6 + R() * 3, -L - 16 + q * 7 + R() * 3, 0.8 - R() * 2.4, 1.2 + R() * 1.4);
    var hullX = [];
    for (q = -4; q <= 4; q++) hullX.push(q / 4 * (L - 12) * k);
    return {
      svg: img,
      wet: hull,
      foam: tag("path", { class: "geo-boat-foam", transform: "scale(" + r4(-k) + " " + r4(k) + ")", d: foam }),
      // its lamps, in place; where it is sampled for how it lies on the water;
      // and how far it reaches behind its middle (to the right) and in front
      // of it (to the left)
      lamps: BOAT.lamps.map(function (p) { return pt(p[0], p[1]); }),
      hull: hullX,
      aft: pt(BOAT.end[0], y0)[0], fore: -pt(BOAT.end[1], y0)[0]
    };
  }

  /* ── the sea: small waves run along its line from the left, calm where
       it begins after the text, up a little way on, and from there on much
       alike on both sides of the platform; the boat rides them, rocking
       from bow to stern, a beat behind; the rows of waves on the
       far sea drift and rise and fall. The platform's lights flicker with
       the flare and breathe a little. With less motion asked for, it all
       holds still, as it is at the start ── */
  // how big the waves are at x: nothing at first, then soon all of them
  function waveEnv(w, x) { return w.amp * smooth((x - w.x0) / Math.max(1, w.ramp)); }
  // how far the water at x stands over its calm line (upwards negative), for
  // waves e high: two trains running to the right, the shorter one slower,
  // their crests a little sharper than their troughs are deep; and under
  // them a long, low swell, running on faster, twice as long as the boat,
  // which lifts its bow and then its stern as it passes under it. (With
  // feel, only that share of each of the three is taken: the water as the
  // boat feels it.)
  function waveAt(w, x, e, feel) {
    if (e == null) e = waveEnv(w, x);
    if (e <= 0) return 0;
    var uu = Math.max(0.75, w.u), t = w.t, k1 = feel ? feel[0] : 1, k2 = feel ? feel[1] : 1, k3 = feel ? feel[2] : 1;
    var t1 = 2 * Math.PI * (x - 18 * uu * t) / (64 * uu), t2 = 2 * Math.PI * (x - 11.7 * uu * t) / (27 * uu) + 1.3;
    var t3 = 2 * Math.PI * (x - 30 * uu * t) / (180 * uu) + 0.7;
    return -e * (k1 * 0.72 * (Math.cos(t1) + 0.22 * Math.cos(2 * t1)) + k2 * 0.28 * (Math.cos(t2) + 0.2 * Math.cos(2 * t2)) + k3 * 0.42 * (Math.cos(t3) + 0.12 * Math.cos(2 * t3)));
  }
  // the boat's hull is longer than the two trains' waves: it bridges the
  // short one and feels the other only in part, so that it rides the swell,
  // heaving as it rocks and never quite still. (When it felt all of them in
  // full they now and then cancelled under it, and it stood still for up to
  // a second before it rocked on, which the owner saw as the end of a loop:
  // 2026-12-16, "it's got to be continually".) It heaves and tilts a little
  // more on what it feels, as much as it did before.
  var BOAT_FEEL = [0.4, 0, 1], BOAT_HEAVE = 1.4, BOAT_TILT = 1.1;
  function seaFrame(dt) {
    var b = built, sea = b && b.sea;
    if (!sea) return;
    var still = calm.matches, q, k, n = sea.xs.length;
    if (!still) sea.t += dt;
    var t = sea.t, w = sea.waves;
    w.t = still ? 0 : t;
    // the line
    for (k = 0; k < n; k++) sea.ys[k] = sea.base + waveAt(w, sea.xs[k], sea.env[k]);
    // the far sea's rows drift to the right and rise and fall: about 30
    // times a second (every other frame), as they move only slowly
    sea.moved = still || !(t - sea.rowAt < 1 / 36);
    if (sea.moved) {
      sea.rowAt = t;
      sea.rows.forEach(function (rw) {
        rw.dx = still ? 0 : (rw.speed * t) % rw.L;
        rw.dy = still ? 0 : rw.bob * Math.sin(t * 0.7 - rw.ph);
      });
    }

    // the boat: it lies as the water lies along its hull, a rigid thing on
    // the waves: as the swell runs under it from the bow, its bow rises and
    // then its stern while its bow sinks again, so that it rocks, and it
    // rises and falls a little with them. It follows on springs, so that it
    // lags a little behind, overshoots and settles (held still, it lies on
    // the water at its middle, tilted as the water lies along it)
    // (held still it lies on the water as it is; moving, on the water as it
    // feels it: BOAT_FEEL)
    var feel = still ? null : BOAT_FEEL, mx = 0, my = 0, mxx = 0, mxy = 0, nh = sea.hullX.length;
    for (q = 0; q < nh; q++) {
      var hx = sea.hullX[q], hy = waveAt(w, hx, null, feel);
      mx += hx; my += hy; mxx += hx * hx; mxy += hx * hy;
    }
    var wMid = waveAt(w, sea.bx, null, feel), hT = 0.3 * wMid + 0.7 * my / nh, pT = Math.atan((mxy - mx * my / nh) / (mxx - mx * mx / nh)) * 180 / Math.PI * 1.2;
    if (!still) { hT *= BOAT_HEAVE; pT *= BOAT_TILT; }
    // (never more than a few degrees, however small it is on the waves)
    var ex = Math.exp(2 * pT / 3);
    pT = 3 * (ex - 1) / (ex + 1);
    if (still) { sea.heave = wMid; sea.pitch = pT; sea.hv = 0; sea.pv = 0; }
    else if (dt > 0) {
      var steps = Math.ceil(dt / 0.01), h = dt / steps, wh = 2 * Math.PI / 1.5, wp = 2 * Math.PI / 1.9;
      for (q = 0; q < steps; q++) {
        sea.hv += (wh * wh * (hT - sea.heave) - 2 * 0.32 * wh * sea.hv) * h; sea.heave += sea.hv * h;
        sea.pv += (wp * wp * (pT - sea.pitch) - 2 * 0.3 * wp * sea.pv) * h; sea.pitch += sea.pv * h;
      }
    } else if (!sea.posed) { sea.heave = hT; sea.pitch = pT; }
    sea.posed = true;
    sea.pose = [sea.bx, sea.by + sea.heave, sea.bp + sea.pitch];

    // the bright patches under the floodlights ride the water
    sea.spots.forEach(function (sp) { sp.y = sea.base + waveAt(w, sp.x); });
    // the light: the flare's flickers, the rest breathes slowly
    sea.fl = still ? 0.9 : 0.84 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 15.3 + 2);
    sea.br = still ? 1 : 0.93 + 0.07 * Math.sin(t * 0.7);
    if (drawn()) writeSea();
  }
  // the sea as it now is, set in the SVG
  function writeSea() {
    var sea = built && built.sea, pts = [], k, n;
    if (!sea) return;
    n = sea.xs.length;
    for (k = 0; k < n; k++) pts.push(r1(sea.xs[k]) + "," + r1(sea.ys[k]));
    // the line, its water, and the cuts above and below it
    var line = pts.join(" L");
    sea.lineEl.setAttribute("d", "M" + line);
    // (the water's band: from the line down a little past the still water's top)
    sea.waterEl.setAttribute("d", "M" + line + " L" + r1(sea.xs[n - 1]) + "," + r1(sea.calmBot + 2) + " L" + r1(sea.xs[0]) + "," + r1(sea.calmBot + 2) + "Z");
    sea.aboveEl.setAttribute("d", "M-20,-20 L-20," + r1(sea.base) + " L" + line + " L" + (sea.W + 28) + ",-20Z");
    sea.belowEl.setAttribute("d", "M-20," + (sea.H + 20) + " L-20," + r1(sea.base) + " L" + line + " L" + (sea.W + 28) + "," + (sea.H + 20) + "Z");
    sea.rows.forEach(function (rw) {
      var tr = "translate(" + r1(rw.dx) + " " + r2(rw.dy) + ")";
      if (tr === rw.tr) return;
      rw.tr = tr;
      rw.els.forEach(function (el) { el.setAttribute("transform", tr); });
    });
    var pose = "translate(" + r1(sea.pose[0]) + " " + r2(sea.pose[1]) + ") rotate(" + r2(sea.pose[2]) + ")";
    sea.poses.forEach(function (el) { el.setAttribute("transform", pose); });
    sea.spots.forEach(function (sp) { sp.el.setAttribute("cy", r1(sp.y)); });
    if (sea.flare) sea.flare.style.opacity = r1(sea.fl * 100) / 100;
    if (sea.halo) sea.halo.style.opacity = r1(sea.br * 100) / 100;
  }

  /* ── the drilling: one continuous drill down to the reservoir. As the
       reader comes down the page the bit drills on at its own steady pace,
       down through the window, until it is out of sight under the window's
       foot (under the taskbar), and there it waits; when the reader scrolls
       on it drills on again, until the well is finished. The casing goes in
       behind it without holding it up. (2026-12-18, the owner: "one
       continuous drill ... once it goes behind my taskbar on PC, then it's
       going to stop ... once I scroll down, then it's going to start
       drilling again".) ── */
  var drillLen = 0;          // how far the well is drilled (px along it)
  var drillGoalLen = 0;      // how far the reader has brought it (never less)
  var drillV = 0;            // how fast the bit goes down now (px a second)
  var drillSz = 0;           // how big the bit and its tools are drawn now
  var drillMoving = false, oilShown = false, chipOwed = 0;
  // the well as it is to be seen: how far it is drilled, the bit (where it
  // is and its turn, its size, its shaking, how far its cones have turned),
  // the tools behind it, the pipe above them; state as drillState, and seen
  // counts every change
  var drill = { len: 0, at: null, sz: 0, shake: [0, 0, 0], turn: 0, dirs: CONES.map(function (c) { return c.dir; }), parts: [], pipe: 0, pipeW: [0, 0], state: 0, done: false, oil: false, seen: 0 };
  var HIDE = 70;             // it waits this far under the window's foot
  // it gathers speed and slows to a new pace gently (ACC, px/s²); out of
  // sight under the window it comes to rest at BRAKE, and at the end of the
  // well, where it can be seen, gently at BRAKE_END
  var ACC = 150, BRAKE = 900, BRAKE_END = 120;
  // how fast the bit cuts each unit (px a second): soft clay faster, the
  // chalk slowest (the speed changes gently from one to the next)
  var CUT = [150, 135, 115, 115, 115, 115, 85, 75, 85, 80, 80, 80, 80, 80, 80, 80];

  // the well drilled down to len: the open hole behind the bit, each casing
  // string run in once the bit has passed its shoe, the bit and the tools
  // behind it, the drill pipe above them
  function showDrill(len, dt) {
    var b = built;
    if (!b) return;
    var sec = 1;
    b.pipes.forEach(function (p, k) {
      var at = parseFloat(p.getAttribute("data-at"));
      if ((k === 0 || len >= at - 0.5) && !p.classList.contains("is-set")) p.classList.add("is-set");
      if (len > at + 0.5 && k < 3) sec = k + 1;
    });
    var pnt = b.pointAt(Math.max(len, 0.01));
    // the bit for this section (one size below the conductor now; if the
    // sizes ever differ again it changes over a moment)
    var szT = b.bitSz[Math.min(3, sec)];
    drillSz = dt > 0 && drillSz > 0 ? drillSz + (szT - drillSz) * (1 - Math.exp(-dt / 0.3)) : szT;
    var sz = Math.round(drillSz * 1000) / 1000;
    bitAt = pnt;
    var d = drill;
    d.len = len; d.sz = sz; d.at = pnt; d.state = drillState; d.done = drillState === 2; d.seen++;
    // the tools behind it, each where it has got to along the well, and the
    // drill pipe down to the top of them
    d.parts = BHA.parts.map(function (pt) {
      var l = len - pt.off * sz, q = b.pointAt(Math.max(l, 0.01));
      return { on: l > 0, x: q[0], y: q[1], r: q[2] };
    });
    d.pipe = Math.max(0, len - (BHA.top - 0.6) * sz);
    d.pipeW = [0.9, 0].map(function (edge) { return r2((BHA.pipeW + edge) * sz); });
    // the cones turn, and the bit shakes a little, while it cuts: faster
    // the faster it goes, slowing to a stop with it
    var pace = dt > 0 ? smooth(drillV / 45) : 0;
    d.shake = [0, 0, 0];
    if (pace > 0.01) {
      d.turn = (d.turn + dt * 420 * pace) % 360;
      var t = performance.now() / 1000;
      d.shake = [Math.sin(t * 41) * 0.25 * pace, Math.sin(t * 53) * 0.2 * pace, Math.sin(t * 23) * 1.2 * pace];
    }
    if (drawn() || d.done) writeDrill();
    if (len >= b.yEkLen && !oilShown) { oilShown = true; scene.classList.add("is-oil"); }
    d.oil = oilShown;
  }
  // the well as it now is, set in the SVG
  function writeDrill() {
    var b = built, d = drill;
    if (!b || !d.at) return;
    b.holes.forEach(function (h) {
      var from = parseFloat(h.getAttribute("data-from")), to = parseFloat(h.getAttribute("data-to"));
      h.style.strokeDashoffset = r1(to - from + 2 - clamp(d.len - from, 0, to - from));
    });
    b.bit.setAttribute("transform", "translate(" + r1(d.at[0]) + " " + r1(d.at[1]) + ") rotate(" + r1(d.at[2]) + ")");
    b.bitSize.setAttribute("transform", "scale(" + d.sz + ")");
    b.bhaParts.forEach(function (el, q) {
      var p = d.parts[q];
      el.style.display = p.on ? "" : "none";
      if (p.on) el.setAttribute("transform", "translate(" + r1(p.x) + " " + r1(p.y) + ") rotate(" + r1(p.r) + ") scale(" + d.sz + ")");
    });
    b.dps.forEach(function (el, q) {
      el.style.strokeDasharray = r1(d.pipe) + " " + r1(b.total + 20);
      el.style.strokeWidth = d.pipeW[q];
    });
    b.dpTube.forEach(function (el) { el.style.strokeDasharray = r1(d.pipe) + " " + r1(b.total + 20); });
    b.wheels.forEach(function (w, q) { w.setAttribute("transform", "rotate(" + r1(d.turn * CONES[q].dir) + ")"); });
    if (d.shake[0] || d.shake[1] || d.shake[2]) b.bitShake.setAttribute("transform", "translate(" + r1(d.shake[0]) + " " + r1(d.shake[1]) + ") rotate(" + r1(d.shake[2]) + ")");
    else b.bitShake.removeAttribute("transform");
  }

  // how far down the reader has brought the well: to HIDE under the foot
  // of the window, and never back up again
  function drillGoal() {
    var b = built;
    var sy = window.pageYOffset || root.scrollTop || 0, wh = window.innerHeight || root.clientHeight;
    var foot = sy + wh + HIDE - b.docTop;
    // at the foot of the page the well goes all the way down, even when the
    // window cannot reach the bottom of the hole
    if (sy + wh >= root.scrollHeight - 2 && foot > b.ySea) drillGoalLen = b.total;
    else if (foot > b.ySea) drillGoalLen = Math.max(drillGoalLen, b.lengthAtY(foot));
    return drillGoalLen;
  }

  // one step of drilling. Where it can be seen the bit cuts at its rock's
  // pace, steadily, gathering speed and changing pace gently: it never
  // stops or slows down to the goal there, as the goal lies under the
  // window. Above the window, out of sight, it may hurry (up to three
  // times its pace) when the reader has gone on far ahead, slowing in time
  // to come into sight at its pace. It says whether there is more to do.
  function stepDrill(dt) {
    var b = built;
    if (!b || drillState === 2) return false;
    var goal = drillGoal();
    if (drillLen >= b.total - 0.5) { finishDrill(); return false; }
    var dist = goal - drillLen;
    if (dist <= 0.05) {
      drillV = 0;
      if (drillMoving) { drillMoving = false; showDrill(drillLen, 0); }
      return false;
    }
    if (drillState === 0) { drillState = 1; scene.classList.add("is-drilling"); }
    var pnt = b.pointAt(drillLen);
    var pace = CUT[clamp(b.unitAt(pnt[1], pnt[0]), 0, CUT.length - 1)];
    var above = (window.pageYOffset || root.scrollTop || 0) - b.docTop - pnt[1];
    var cruise = above > 0 ? Math.min(3 * pace, Math.sqrt(pace * pace + 2 * ACC * above)) : pace;
    drillV = drillV < cruise ? Math.min(cruise, drillV + ACC * dt) : Math.max(cruise, drillV - ACC * dt);
    // (and it comes to rest at the goal: out of sight, quickly; at the end
    // of the well, gently)
    drillV = Math.min(drillV, Math.sqrt(2 * (goal >= b.total - 0.5 ? BRAKE_END : BRAKE) * dist));
    var next = Math.min(goal, drillLen + drillV * dt);
    var moved = Math.max(0, next - drillLen);
    drillLen += moved;
    drillMoving = moved > 0.001 || drillV > 1;
    showDrill(drillLen, drillMoving ? dt : 0);
    // chips of rock fly off where it cuts, more the faster it goes
    if (moved > 0) {
      chipOwed += dt * 40 * smooth(drillV / 50);
      while (chipOwed >= 1) { chipOwed -= 1; spawnChip(b); }
    }
    if (drillLen >= b.total - 0.5) finishDrill();
    return true;
  }

  // a chip of rock breaking off at the bit: from under its cones it flies
  // out to the side, past the hole's wall to where it can be seen, and back
  // up behind the bit, slowing as it goes, tumbling and fading: a fragment
  // of grey stone from the rock the bit is in. Each chip keeps to the place
  // where it broke off (the bit's place and the way the hole ran there), so
  // the bit goes on down and leaves them behind it, a spray out to both
  // sides of it and its tools.
  var bitAt = [0, 0, 0];     // where the bit is now: x, y and its turn
  function chipClass(unit, tone) { return "geo-chip geo-p-" + UNITS[unit].id + ["", " is-lt", " is-dk"][tone]; }
  function spawnChip(b) {
    var c = null, q;
    for (q = 0; q < b.chips.length; q++) {
      var cq = b.chips[(q + chipNext) % b.chips.length];
      if (cq.t >= cq.life) { c = cq; break; }
    }
    if (!c) { c = b.chips[0]; for (q = 1; q < b.chips.length; q++) if (b.chips[q].t / b.chips[q].life > c.t / c.life) c = b.chips[q]; }
    chipNext = (b.chips.indexOf(c) + 1) % b.chips.length;
    var R = Math.random, sz = drillSz || b.bitSz[1], side = R() < 0.5 ? -1 : 1, k = sz / 0.45;
    c.ox = bitAt[0]; c.oy = bitAt[1]; c.an = bitAt[2] * Math.PI / 180;
    // where it starts, in the bit's frame: under its cones; how far out it
    // flies (out to between 0.6 and 1.2 of the bit's width from its middle,
    // slowing all the way), and how fast it goes back up the hole
    c.x = side * (1.5 + R() * 6) * sz; c.y = (-0.6 - R() * 2.6) * sz;
    c.wall = (11 + R() * 11) * sz;
    c.vx = side * (c.wall - Math.abs(c.x)) * (3.6 + R() * 1.2);
    c.vy = -(16 + R() * 30) * k; c.up = (10 + R() * 16) * k;
    c.r = (R() < 0.25 ? 4 + R() * 1.8 : 2.6 + R() * 1.6) * sz;    // its size
    c.a = R() * 360; c.va = (R() - 0.5) * 900;
    c.t = 0; c.life = 0.5 + R() * 0.4;
    var un = b.unitAt(bitAt[1], bitAt[0]), tone = R();
    c.cls = chipClass(clamp(un, 0, NU - 1), tone < 0.28 ? 1 : tone < 0.56 ? 2 : 0);
    c.on = true;
    drawChip(c);
  }
  var chipNext = 0;
  function drawChip(c) {
    var f = c.t / c.life, ca = Math.cos(c.an), sa = Math.sin(c.an);
    // (where it is, its turn, its size, and how much of it is left to see)
    c.pose = [c.ox + c.x * ca - c.y * sa, c.oy + c.x * sa + c.y * ca, c.a, c.r, f < 0.4 ? 1 : Math.max(0, 1 - (f - 0.4) / 0.6)];
    drill.seen++;
    if (drawn()) writeChip(c);
  }
  function writeChip(c) {
    c.el.style.display = c.on ? "" : "none";
    if (!c.on) return;
    c.el.setAttribute("class", c.cls);
    c.el.setAttribute("transform", "translate(" + r1(c.pose[0]) + " " + r1(c.pose[1]) + ") rotate(" + Math.round(c.pose[2]) + ") scale(" + r2(c.pose[3]) + ")");
    c.el.style.opacity = c.pose[4].toFixed(2);
  }
  // the chips fly on: out to the side, slowing until they stop out there,
  // and back up the hole, slowing to the pace of the mud that carries them
  function stepChips(dt) {
    var b = built;
    if (!b || !dt) return;
    for (var q = 0; q < b.chips.length; q++) {
      var c = b.chips[q];
      if (c.t >= c.life) continue;
      c.t += dt;
      if (c.t >= c.life) { c.on = false; drill.seen++; if (drawn()) writeChip(c); continue; }
      c.x += c.vx * dt;
      if (Math.abs(c.x) > c.wall) { c.x = c.x < 0 ? -c.wall : c.wall; c.vx = 0; }
      c.vx *= Math.exp(-dt * 4);
      c.vy += (-c.up - c.vy) * (1 - Math.exp(-dt / 0.3));
      c.y += c.vy * dt;
      c.a += c.va * dt; c.va *= Math.exp(-dt * 0.8);
      drawChip(c);
    }
  }

  function finishDrill() {
    drillState = 2;
    oilShown = true;
    drillMoving = false;
    drillV = 0;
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
    fish.forEach(function (f) { f.back = f.el.parentNode === backG; f.el.classList.toggle("is-back", f.back); });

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
      b.legs.forEach(function (lg) { cut(lg[0], lg[1]); });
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
      f.wag = Math.sin(f.phase) * (f.kind === "cod" ? 13 : 17);
      f.rot = clamp((f.ty - f.y) * 0.8, -10, 10) + f.wag * 0.12;
      f.px = f.x;
      f.py = Math.min(f.y + bob, b.water.bottom(f.x));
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
      c.px = c.x;
      c.py = b.seabedAt(c.x) - 4.4 - (walking ? Math.abs(Math.sin(c.gait)) * 0.45 : 0);
      // (how far each leg is swung, and its right claw lifted)
      c.la = c.legs.map(function (leg, q) {
        var side = q < 3 ? -1 : 1;
        return walking ? Math.sin(c.gait + (q % 3) * 2.1 + (side < 0 ? 0 : Math.PI)) * 16 * side * 0.6 : 0;
      });
      c.wv = c.wave >= 0 ? Math.sin(Math.PI * c.wave) * -28 : 0;
    });
    if (drawn()) writeLife();
  }
  // the fish and the crabs as they now are, set in the SVG
  function writeLife() {
    if (!life) return;
    life.fish.forEach(function (f) {
      f.el.setAttribute("transform", "translate(" + r1(f.px) + " " + r1(f.py) + ")");
      f.turnEl.setAttribute("transform", "scale(" + (r2(f.sx) || 0.01) + " 1) rotate(" + r1(f.rot) + ")");
      f.tail.setAttribute("transform", "rotate(" + r1(f.wag) + " " + f.tailX + " 0)");
    });
    life.crabs.forEach(function (c) {
      c.el.setAttribute("transform", "translate(" + r1(c.px) + " " + r1(c.py) + ")");
      c.legs.forEach(function (leg, q) { leg.setAttribute("transform", "rotate(" + r1(c.la[q]) + " " + (q < 3 ? -3 : 3) + " 0.6)"); });
      c.claw.setAttribute("transform", "rotate(" + r1(c.wv) + " 3.8 -1.2)");
    });
  }

  /* ── what is seen: the drawing as finished pictures (scene-paint.js),
       which are only moved from frame to frame. The SVG lies hidden under
       them, and nothing is set in it then. While they are being made, a
       second or so, it is hidden too if the reader is further up the page
       (is-waiting: the browser paints ahead of the reader, for nothing here),
       and else it is seen itself, holding still. Where they cannot be made
       it is seen, and moves itself. With data-live on the scene both are
       kept in step, and with data-live="hold" time stands still: for the
       tests, which compare the two ── */
  var paint = window.GeoPaint ? window.GeoPaint(scene, kSvg) : null;
  var paintSoon = 0, next = null; // next: the pictures that are to take their place
  function drawn() { return !paint || !paint.on; }
  function writeAll() {
    writeSea();
    writeLife();
    writeDrill();
    if (built) built.chips.forEach(writeChip);
  }
  // no pictures: the drawing itself
  function unpaint() {
    clearTimeout(paintSoon);
    if (next) next.stop();
    next = null;
    if (paint) paint.stop();
  }
  // make them, once the page has settled
  function repaint(ms) {
    if (!paint || paint.failed) return;
    var was = paint.on || paint.making;
    unpaint();
    if (was) writeAll();
    if (!built || !built.sea || calm.matches) return;
    wait(!visible && scene.getBoundingClientRect().top > 1.2 * window.innerHeight);
    paintSoon = setTimeout(function () {
      if (!built || !built.sea || calm.matches) return;
      paint.make(built, function () { wait(false); lastT = 0; ensureRunning(); }, function () { repaint(1000); });
    }, ms);
  }
  // the same in the colours of another theme: those there are stay, and move
  // on, until the new ones can take their place. (The drawing itself would
  // have to be painted in its new colours only to be hidden again)
  function recolour(ms) {
    if (!paint || !paint.on) { repaint(ms); return; }
    clearTimeout(paintSoon);
    if (next) next.stop();
    next = null;
    paintSoon = setTimeout(function () {
      next = window.GeoPaint(scene, kSvg);
      next.make(built, function () {
        var was = paint;
        paint = next;
        next = null;
        was.stop(paint.on);
        if (!paint.on) writeAll();
        ensureRunning();
      }, function () { repaint(1000); }, true);
    }, ms);
  }
  function wait(so) {
    scene.classList.toggle("is-waiting", so);
    if (kSvg) kSvg.classList.toggle("is-waiting", so);
  }

  // no more than about 60 times a second, also on a screen that shows more:
  // the sea is slow, and the scrolling gets the rest
  var EVERY = 9.5;
  function frame(now) {
    if (!running) return;
    if (lastT && now - lastT < EVERY) { requestAnimationFrame(frame); return; }
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0;
    lastT = now;
    if (paint && paint.making) { requestAnimationFrame(frame); return; }
    if (scene.getAttribute("data-live") === "hold") dt = 0;
    var seen = drill.seen, busy = stepDrill(dt), wet = visible && seaSeen;
    if (visible) { stepChips(dt); if (wet) { drawLife(dt); seaFrame(dt); } }
    if (visible && paint && paint.on) {
      paint.frame({ sea: wet, rows: wet && built.sea.moved, well: drill.seen !== seen });
      if (scene.hasAttribute("data-live")) writeAll();
    }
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
    if (seaIO) seaIO.disconnect();
    seaIO = null;
    seaSeen = true;
    if (calm.matches) return;
    if (!("IntersectionObserver" in window)) { visible = true; scene.classList.add("is-visible"); ensureRunning(); return; }
    sceneIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        // (the flame and the boat move only while they can be seen)
        scene.classList.toggle("is-visible", visible);
        if (visible) wait(false);
        if (visible) ensureRunning();
      });
    }, { rootMargin: "120px 0px" });
    sceneIO.observe(scene);
    // the sea, its boat, fish and crabs move only while the water is near
    // the window: each of their moves has the browser draw them again, and
    // further down, among the rocks, that is work for nothing
    var water = scene.querySelector(".geo-front .geo-water");
    if (water) {
      seaIO = new IntersectionObserver(function (es) {
        es.forEach(function (e) { seaSeen = e.isIntersecting; });
      }, { rootMargin: "200px 0px" });
      seaIO.observe(water);
    }
  }

  function clear() {
    unpaint();
    stopLife();
    built = null;
    lastSig = "";
    scene.hidden = true;
    root.classList.remove("geo-on");
    if (kSvg) { kSvg.setAttribute("hidden", ""); kSvg.innerHTML = ""; }
    var oc2 = we.querySelector(".ocean");
    if (oc2) { oc2.style.removeProperty("--ocean-r"); oc2.style.removeProperty("--ocean-l"); }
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
    ms.forEach(function (mu) { if (mu.attributeName === "lang") later(); else recolour(60); });
  }).observe(root, { attributes: true, attributeFilter: ["lang", "data-theme", "data-mode"] });
  // (a window moved to a screen with finer or coarser dots)
  window.addEventListener("resize", function () { if (paint && paint.on && paint.ratio !== (window.devicePixelRatio || 1)) repaint(300); });
  function onMedia() { later(); }
  // back on this page from another one, which the browser kept just as it
  // was: the well is drilled anew as the reader scrolls down
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    drillState = 0; drillLen = 0; drillGoalLen = 0; drillV = 0; drillSz = 0; chipOwed = 0; drillMoving = false; oilShown = false;
    scene.classList.remove("is-drilling", "is-oil", "is-done");
    built = null;
    lastSig = "";
    build();
  });
  if (phone.addEventListener) { phone.addEventListener("change", onMedia); calm.addEventListener("change", onMedia); }
  else if (phone.addListener) { phone.addListener(onMedia); calm.addListener(onMedia); }
})();
