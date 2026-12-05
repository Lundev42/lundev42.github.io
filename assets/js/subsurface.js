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
  // the Zechstein salt, traced from the line drawn for it: thin on the
  // flanks, where it has flowed away, rising gently on the west into a
  // dome under the field whose walls bulge out in overhangs above a
  // narrower neck. SALT_TOP is its top, left to right, as pairs of
  // (share of the page's width x 10000, height over its foot in 1/1600 of
  // the width x 10). SALT_SKIN holds its onion skins: the top pushed in by
  // SALT_D (in 1/1600 of the width), as lines that end on its foot.
  var SALT_TOP = [-600,205,135,205,404,195,519,195,633,198,828,218,915,220,1299,199,1694,159,1921,156,2204,131,2682,119,2837,121,2924,126,3005,136,3278,190,3351,200,3438,204,3640,201,3760,211,4028,253,4101,271,4267,318,4346,335,4440,344,4690,346,4784,353,4857,365,5069,414,5196,435,5297,442,5620,445,5876,457,5936,464,5988,480,6072,520,6158,545,6249,581,6281,599,6311,623,6339,652,6360,680,6377,712,6387,740,6393,780,6393,811,6388,842,6377,880,6331,987,6322,1015,6316,1045,6314,1066,6317,1107,6327,1146,6348,1187,6398,1258,6448,1315,6578,1428,6638,1476,6751,1547,6843,1613,6881,1636,6932,1657,7018,1681,7112,1700,7172,1705,7225,1700,7308,1678,7391,1680,7424,1677,7516,1652,7622,1637,7727,1602,7826,1579,7845,1570,7863,1557,7925,1493,8014,1417,8058,1368,8096,1307,8112,1272,8122,1244,8129,1215,8134,1184,8135,1152,8132,1110,8106,988,8097,936,8082,754,8081,722,8083,691,8089,661,8099,635,8119,608,8143,591,8260,542,8333,526,8359,516,8476,434,8604,365,8663,343,8755,314,8835,294,8902,282,8989,273,9486,245,9560,236,9753,201,9901,182,9955,178,10600,178];
  var SALT_D = [6, 15, 28, 46, 70];
  var SALT_SKIN = [[[-562,0,-562,145,134,145,403,135,519,135,634,138,830,158,915,160,1297,139,1692,99,1920,96,2203,71,2681,59,2838,61,2926,66,3008,76,3282,130,3353,140,3438,144,3639,141,3764,151,4034,194,4108,212,4272,259,4350,275,4442,284,4690,286,4788,293,4862,306,5074,355,5199,376,5297,382,5621,385,5877,397,5942,405,5999,422,6080,461,6166,487,6262,524,6297,545,6331,572,6362,604,6386,638,6408,678,6422,719,6430,770,6430,819,6423,862,6409,910,6357,1039,6352,1067,6354,1092,6359,1115,6375,1145,6422,1211,6468,1264,6595,1374,6654,1421,6765,1491,6858,1557,6892,1578,6940,1599,7024,1622,7115,1640,7172,1645,7220,1640,7305,1618,7390,1620,7420,1617,7513,1592,7617,1578,7719,1543,7818,1520,7845,1504,7907,1440,7995,1365,8034,1322,8067,1268,8088,1218,8097,1174,8098,1154,8095,1124,8070,1008,8061,951,8045,757,8044,717,8047,673,8056,634,8072,593,8097,559,8130,534,8251,484,8326,467,8347,459,8464,377,8592,308,8656,284,8749,255,8829,234,8897,222,8988,213,9484,185,9556,176,9750,141,9899,122,9955,118,10562,118,10562,0]],[[-506,0,-506,55,134,55,402,45,518,45,635,48,832,68,914,70,1294,49,1688,9,1918,6,1987,0],[3080,0,3288,41,3356,50,3439,54,3639,51,3770,62,4042,105,4118,124,4281,170,4355,185,4443,194,4690,196,4793,204,4870,217,5081,265,5203,286,5299,292,5623,295,5878,307,5942,314,6005,332,6093,374,6180,399,6282,440,6322,464,6362,496,6395,531,6426,575,6454,627,6475,689,6486,755,6486,815,6483,849,6476,892,6462,943,6410,1071,6415,1083,6457,1140,6498,1187,6621,1295,6676,1338,6786,1407,6879,1474,6909,1493,6952,1510,7032,1533,7120,1551,7172,1555,7214,1551,7301,1528,7389,1530,7413,1528,7508,1502,7608,1489,7707,1455,7806,1432,7818,1425,7881,1361,7966,1288,7998,1253,8024,1210,8037,1178,8041,1161,8040,1145,8017,1037,8006,974,7989,774,7988,729,7991,661,7999,617,8009,582,8031,531,8065,485,8112,449,8237,397,8330,373,8446,292,8574,223,8645,195,8737,167,8820,145,8896,132,8986,123,9481,96,9551,86,9746,51,9950,28,10506,28,10506,0]],[[4148,0,4293,42,4363,56,4446,64,4691,66,4802,74,4882,88,5091,136,5208,156,5301,162,5625,165,5881,177,5948,185,6020,204,6112,247,6199,273,6291,308,6358,348,6405,387,6444,427,6484,483,6511,532,6529,574,6545,622,6555,667,6566,734,6568,788,6566,850,6552,936,6535,998,6517,1049,6541,1077,6659,1179,6709,1219,6815,1286,6934,1369,6970,1383,7045,1404,7128,1421,7171,1425,7205,1422,7295,1399,7403,1398,7501,1373,7597,1360,7690,1328,7784,1306,7843,1246,7923,1177,7945,1153,7953,1140,7936,1059,7924,972,7907,767,7906,735,7909,664,7912,636,7922,578,7933,534,7940,514,7960,464,7972,442,8018,379,8047,352,8099,320,8216,271,8304,249,8420,169,8564,92,8630,68,8728,37,8815,15,8912,0]],[[5910,0,5988,12,6041,27,6139,72,6226,98,6317,134,6381,168,6437,210,6466,235,6511,283,6564,357,6613,450,6647,547,6657,583,6671,660,6677,704,6680,749,6680,825,6677,876,6662,977,6755,1055,6857,1119,6968,1197,6993,1207,7061,1226,7138,1242,7171,1245,7192,1242,7287,1219,7390,1219,7492,1193,7580,1181,7667,1152,7743,1133,7790,1087,7820,1061,7812,996,7797,814,7794,743,7797,647,7801,601,7808,555,7822,489,7844,419,7872,354,7891,318,7912,285,7954,231,7977,208,8026,171,8071,145,8188,97,8272,75,8382,0]],[[6510,0,6546,33,6601,91,6646,151,6672,189,6712,262,6736,313,6757,366,6784,446,6798,501,6816,598,6825,664,6830,732,6829,844,6912,896,7014,968,7084,989,7170,1004,7276,980,7376,980,7479,954,7558,943,7654,912,7645,785,7646,656,7654,553,7665,484,7683,399,7699,345,7727,267,7753,207,7782,152,7835,75,7868,35,7902,0]]];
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
  /* white-line fossils, drawn like a palaeontologist's sketch: lines only,
     no fill (white in the dark themes, dark ink in the light one) */
  // an ammonite of radius r: its coiled shell (each whorl a little over
  // half as wide as the next), ribs across the outer whorls, its aperture
  function ammoLine(r) {
    var b = Math.log(1 / 0.56) / (2 * Math.PI), th1 = 3.1 * 2 * Math.PI, d = "", th, p = [];
    function R(t) { return r * Math.exp(-b * (th1 - t)); }
    function P(t, rr) { return xy([Math.cos(t) * rr, Math.sin(t) * rr]); }
    for (th = 1.2; th <= th1 + 0.001; th += 0.1) p.push(P(th, R(th)));
    d += "M" + p.join(" L");
    for (th = th1 - 2.6 * Math.PI; th < th1 - 0.2; th += 0.3) {
      var ri = R(th - 2 * Math.PI), ro = R(th);
      d += "M" + P(th, ri + 0.14 * (ro - ri)) + " Q" + P(th + 0.13, ri + 0.55 * (ro - ri)) + " " + P(th + 0.06, ri + 0.9 * (ro - ri));
    }
    return d + "M" + P(th1, R(th1 - 2 * Math.PI)) + " L" + P(th1, R(th1));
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
    function frac0(kk, f) { // a line at a share of unit kk, before the faults moved it
      // (the beds of the Nordland Gp run on level under the mound)
      var p = [], foot = kk === 12 && f < 1 ? drape : tops0[kk + 1];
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

    function at(arr2, xx) { return at0(arr2, xx); }
    function mid(ui, xx, f) { return lvl(ui, at(tops[ui], xx), at(tops[ui + 1], xx), f == null ? 0.5 : f); }
    // where nothing goes: behind the text and its dates, and left of them
    // above the Rotliegend Gp, where the rocks are cleared away
    function inQuiet(xx, yy, pad) {
      pad = pad || 0;
      return (xx > Q.l - pad && xx < Q.r + pad && yy > Q.t - pad && yy < Q.b + pad) || (xx < Q.l + pad && yy < at(tops[15], xx) + pad);
    }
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
    var laneL = RX;    // the left edge of the names at the right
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
      // the bracket, and a clear field from it to the page's edge
      var xb = gx0 - 8;
      laneL = Math.min(laneL, xb - 3);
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
    // left of the text and its dates every layer is cleared away, from the
    // top down to the top of the Rotliegend Gp, which stays in view with the
    // basement under it. Towards the cleared side the rocks fade out over
    // the same short distance as towards the text, and the Rotliegend comes
    // in softly at its top.
    var clearD = "";
    function rotTop(xx) { return at(tops[15], xx); }
    if (Q.l > 2) {
      var CF = QF.r, CA = 6, CB = 10, cl = [], cf = [], xq, q3;
      // (cleared outright, and beside that fading out, down to a little over
      // the Rotliegend's top ...)
      for (xq = -24; xq < Q.l + CF; xq += 4) (xq < Q.l ? cl : cf).push([xq, rotTop(xq) - CA]);
      cl.push([Q.l, rotTop(Q.l) - CA]);
      cf.unshift([Q.l, rotTop(Q.l) - CA]);
      cf.push([Q.l + CF, rotTop(Q.l + CF) - CA]);
      defs.push(tag("linearGradient", { id: "geo-clear-x", gradientUnits: "userSpaceOnUse", x1: r1(Q.l), x2: r1(Q.l + CF), y1: 0, y2: 0 },
        tag("stop", { offset: 0, "stop-color": "#000" }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": 0 })));
      defs.push(tag("linearGradient", { id: "geo-clear-y", x1: 0, x2: 0, y1: 0, y2: 1 },
        tag("stop", { offset: 0, "stop-color": "#000" }) + tag("stop", { offset: 1, "stop-color": "#000", "stop-opacity": 0 })));
      // (... and from there on fading out down to a little under it, in
      // narrow upright strips that follow its top)
      var strips = "";
      for (xq = -24; xq < Q.l + CF; xq += q3) {
        q3 = xq < Q.l - 4 ? 4 : 2;
        var xm = xq + q3 / 2, yt = rotTop(xm);
        strips += tag("rect", { x: r1(xq), y: r1(yt - CA), width: q3, height: CA + CB, fill: "url(#geo-clear-y)",
          "fill-opacity": xm <= Q.l ? null : r1(clamp(1 - (xm - Q.l) / CF, 0, 1) * 100) / 100 });
      }
      clearD = tag("g", { class: "geo-cleared" },
        tag("path", { d: "M-24,-40 L" + r1(Q.l) + ",-40 L" + poly(cl.slice().reverse()) + "Z", fill: "#000" }) +
        tag("path", { d: "M" + r1(Q.l) + ",-40 L" + r1(Q.l + CF) + ",-40 L" + poly(cf.slice().reverse()) + "Z", fill: "url(#geo-clear-x)" }) +
        tag("g", { "shape-rendering": "crispEdges" }, strips));
    }
    defs.push(tag("mask", { id: "geo-mask-fill", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-mf", Q, QF, 1, defs) + clearD));
    defs.push(tag("mask", { id: "geo-mask-line", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-ml", Q, QF, 1, defs) + clearD +
      holes.map(function (p) { return tag("path", { d: "M" + poly(p) + "Z", fill: "#000" }); }).join("")));
    // the soft sediment under the seabed fades into the rock below
    defs.push(tag("linearGradient", { id: "geo-soft", gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: r1(S - 2), y2: r1(S + 16) },
      tag("stop", { offset: 0, class: "geo-soft-0" }) + tag("stop", { offset: 1, class: "geo-soft-1" })));

    /* ── the sky over the sea is the page's own colour, only a little warmer
       and lighter round the platform, as if its lights and its flare lit the
       air there. What lies over the sea stops short of the text, like the
       rest, and left of it there is none. ── */
    defs.push(tag("mask", { id: "geo-mask-sky", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H },
      tag("rect", full) + softHole("geo-ms", { l: -60, r: Q.r, t: -60, b: Q.b }, QF, 1, defs)));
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
    var GRAD = [[0, 0.09, "is-l2"], [0.09, 0.24, "is-l1"], [0.56, 0.74, "is-d1"], [0.74, 0.9, "is-d2"], [0.9, 1, "is-d3"]];
    for (k = 0; k < 15; k++) {
      var un = UNITS[k];
      fills.push(tag("path", { class: "geo-u geo-u-" + un.id, d: bandPath(tl[k], tl[k + 1]) }));
      if (k !== SALT && k !== TZ) {
        var gl = GRAD.map(function (g) { return [g, g[0] === 0 ? tl[k] : cut(frac0(k, g[0])), g[1] === 1 ? tl[k + 1] : cut(frac0(k, g[1]))]; });
        gl.forEach(function (g) { fills.push(tag("path", { class: "geo-grad " + g[0][2], d: bandPath(g[1], g[2]) })); });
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
      fills.push(tag("path", { class: "geo-tone " + (t[3] ? "is-light" : "is-dark"), d: fracBand(t[0], t[1], t[2]) }));
    });

    /* the salt, drawn as a deliberate vector shape: flat bands of tone that
       follow its outline at set depths under it, palest under its top and
       darkest in its core, so that in the dome they arch up like the skins
       of an onion, round into each overhang, and on the flanks run on thin
       and level; and a crisp pale line along its top */
    (function () {
      // each skin closed along the foot; a band is the ring between one
      // skin and the next (even-odd), the last the core inside the deepest
      function skin(q) {
        return SALT_SKIN[q].map(function (a) {
          var p = saltLine(a), e = p[p.length - 1], b0 = p[0];
          return "M" + poly(p) + " L" + poly(saltFoot(e[0], b0[0])) + "Z";
        }).join("");
      }
      var whole = bandPath(tl[SALT], tl[SALT + 1]), bands = "", prev = whole;
      for (var q = 0; q <= SALT_D.length; q++) {
        var cur = q < SALT_D.length ? skin(q) : "";
        bands += tag("path", { class: "geo-salt-b is-" + q, "fill-rule": "evenodd", d: prev + cur });
        prev = cur;
      }
      fills.push(tag("g", { class: "geo-salt" }, bands) + tag("path", { class: "geo-salt-rim", d: "M" + poly(tl[SALT]) }));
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
       urchins; after: forams, clams, snails, sea urchins and
       sharks' teeth. The Triassic, Permian and older rocks hold none. */
    var fos = { shell: "", shadow: "", lineD: "" };
    // each fossil casts a soft shadow down and to the right, as if it stood
    // a little proud of the rock and the light came from the upper left
    defs.push(tag("filter", { id: "geo-fos-blur", x: "-60%", y: "-60%", width: "220%", height: "220%" },
      tag("feGaussianBlur", { stdDeviation: 0.8 })));
    defs.push(tag("radialGradient", { id: "geo-fos-shade", cx: 0.4, cy: 0.36, r: 0.72, fx: 0.32, fy: 0.27 },
      tag("stop", { offset: 0, class: "geo-fos-0" }) + tag("stop", { offset: 0.55, class: "geo-fos-1" }) + tag("stop", { offset: 1, class: "geo-fos-2" })));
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
    // white-line fossils in the deeper layers: ammonites in the Jurassic
    // and the Lower and Upper Cretaceous
    var lsc = clamp(1.0 * u, 0.72, 1.3);
    [[10, 0.27, 7.5], [11, 0.33, 6.5], [HOD, 0.22, 6], [10, 0.43, 5.5]].forEach(function (o) {
      var r = o[2] * lsc, kk = o[0];
      for (var t = 0; t < 70; t++) {
        var xx = (t < 30 ? o[1] + (FR() - 0.5) * 0.1 : 0.03 + FR() * 0.5) * W;
        var t0 = at(tops[kk], xx), t1 = at(tops[kk + 1], xx);
        if (t1 - t0 < 2 * r + 8) continue;
        var yy = t0 + r + 4 + FR() * (t1 - t0 - 2 * r - 8);
        if (!freeAt(xx, yy, r * 1.25, 30)) continue;
        fos.lineD += tag("path", { class: "geo-lfos-am", d: ammoLine(r), transform: "translate(" + r1(xx) + " " + r1(yy) + ") rotate(" + r1(FR() * 360) + ")" + (FR() < 0.5 ? " scale(-1 1)" : "") });
        placed.push([xx, yy, r * 1.25]);
        break;
      }
    });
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

    /* fine, wavy striations through each unit, following its beds: thin
       lines in the unit's own colour, each now and then broken, gently
       undulating, broken off at the faults like the beds */
    var stri = {}, SRr = rng(6060);
    for (k = 0; k < 13; k++) {
      if (k === SALT || k === TZ) continue;
      var th0 = reg[k + 1] - reg[k], nL = clamp(Math.round(th0 / (11 * Math.max(1, u))), 1, 6);
      for (var ql = 0; ql < nL; ql++) {
        var fq = (ql + 0.5 + (SRr() - 0.5) * 0.5) / nL, amp = (0.5 + SRr() * 0.9) * u, wq = (20 + SRr() * 34) * u, phq = SRr() * 6.283;
        var wl2 = (70 + SRr() * 60) * u, ph2 = SRr() * 6.283;
        var line = frac0(k, clamp(fq, 0.08, 0.92)).map(function (pp) { return [pp[0], pp[1] + amp * Math.sin(pp[0] / wq + phq) + 0.6 * amp * Math.sin(pp[0] / wl2 + ph2)]; });
        var key2 = UNITS[k].id + " is-" + "abc".charAt(Math.floor(SRr() * 3));
        stri[key2] = (stri[key2] || "") + "M" + poly(cut(line));
      }
    }
    var striSvg = Object.keys(stri).map(function (key2) { return tag("path", { class: "geo-stri geo-p-" + key2, d: stri[key2] }); }).join("");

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
      gn.push({ poly: pg, bands: bands, facets: bf });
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
      // behind Ta kontakt: clear of its words and of the basement's name)
      var kw = m.kText ? { l: m.kText.l - 50, r: m.kText.r + 50, t: B + m.kText.t - 40, b: B + m.kText.b + 40 } : null;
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
      tag("g", { class: "geo-stris" }, striSvg) + markOut +
      tag("g", { class: "geo-fos-sh" }, fos.shadow) +
      tag("g", { class: "geo-fossils" }, fos.shell) +
      tag("g", { class: "geo-lfos" }, fos.lineD) +
      seabedLine));
    // the names' lane at the right, veiled a little (darker in the dark
    // themes, paler in the light one) so the names stand out sharply; it
    // fades in from the left and from just under the seabed
    var vx0 = laneL - 90, vx1 = laneL - 6;
    defs.push(tag("linearGradient", { id: "geo-veil-g", gradientUnits: "userSpaceOnUse", x1: r1(vx0), y1: 0, x2: r1(vx1), y2: 0 }, stopsOf("geo-veil-", [0, 1])));
    defs.push(tag("linearGradient", { id: "geo-veil-v", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(S + 2), x2: 0, y2: r1(S + 40) },
      tag("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 1 })));
    defs.push(tag("mask", { id: "geo-veil-m", maskUnits: "userSpaceOnUse", x: r1(vx0), y: r1(S), width: r1(W - vx0 + 10), height: r1(H - S + 4) },
      tag("rect", { x: r1(vx0), y: r1(S), width: r1(W - vx0 + 10), height: r1(H - S + 4), fill: "url(#geo-veil-v)" })));
    out.push(tag("rect", { class: "geo-veil", x: r1(vx0), y: r1(S), width: r1(W - vx0 + 10), height: r1(H - S + 4), mask: "url(#geo-veil-m)" }));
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
      kd.push(tag("linearGradient", { id: "geo-veil-gk", gradientUnits: "userSpaceOnUse", x1: r1(vx0), y1: 0, x2: r1(vx1), y2: 0 }, stopsOf("geo-veil-", [0, 1])));
      kd.push(tag("linearGradient", { id: "geo-veil-vk", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(bY + 26), x2: 0, y2: r1(bY + 150) },
        tag("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 1 }) + tag("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 })));
      kd.push(tag("mask", { id: "geo-veil-mk", maskUnits: "userSpaceOnUse", x: r1(vx0), y: 0, width: r1(W - vx0 + 10), height: r1(m.kH) },
        tag("rect", { x: r1(vx0), y: 0, width: r1(W - vx0 + 10), height: r1(m.kH), fill: "url(#geo-veil-vk)" })));
      kSvg.innerHTML = tag("defs", {}, kd.join("")) +
        tag("g", { class: "geo-deep", mask: kq ? "url(#geo-mask-k)" : null },
          tag("g", { transform: "translate(0 " + r1(-B) + ")" }, deepSvg("-k", B - 2, YBOT))) +
        tag("rect", { class: "geo-veil is-k", x: r1(vx0), y: 0, width: r1(W - vx0 + 10), height: r1(m.kH), mask: "url(#geo-veil-mk)" }) +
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

    // the platform over the well, and the supply boat off its helideck side
    var rig = platform(xw, SURFY, seabedAt, s);
    var boat = supplyBoat(s), xb = rig.r + 24 * s + boat.aft;

    /* the sea surface: a straight line, level with the .ocean drawing's calm
       water, on which small waves run in from the left. Where it begins
       after the text there are none; they build up slowly towards the
       page's right edge. It begins where the .ocean line would begin again
       after the text, with the same short fade, and this drawing draws it
       (the .ocean drawing leaves it out) */
    var seaA = m.oceanR + m.oceanGap, seaA2 = seaA + m.oceanFade;     // where the line fades in
    var wA = m.oceanR;                                                // and its water
    var seaOn = seaA2 + 80 < W;
    var SEA_STEP = 2, sxs = [], senv = [];
    var waves = { u: u, t: 0, x0: seaA2 + 10, x1: W, amp: 2.4 * Math.max(0.75, u) };
    for (x = Math.floor(Math.min(seaA, wA)) - 4; x <= W + 14; x += SEA_STEP) { sxs.push(x); senv.push(waveEnv(waves, x)); }
    if (sxs.length < 8) seaOn = false;
    // (the boat rides it: the waves under it lift it and tilt it a little)
    var by = SURFY, bp = 0;
    fdefs.push(tag("clipPath", { id: "geo-above" }, tag("path", { class: "geo-cut-above" })));
    fdefs.push(tag("clipPath", { id: "geo-below" }, tag("path", { class: "geo-cut-below" })));
    function fadeIn(id, xa, xb2) {
      fdefs.push(tag("linearGradient", { id: id + "-g", gradientUnits: "userSpaceOnUse", x1: r1(xa), y1: 0, x2: r1(xb2), y2: 0 },
        tag("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0 }) + tag("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 1 })));
      fdefs.push(tag("mask", { id: id, maskUnits: "userSpaceOnUse", x: -20, y: -20, width: W + 60, height: H + 40, style: "mask-type:alpha" },
        tag("rect", { x: -20, y: -20, width: W + 60, height: H + 40, fill: "url(#" + id + "-g)" })));
    }
    fadeIn("geo-sea-fade", seaA, seaA2);
    function floorBack(x1, x0) { var o2 = []; for (var xx = x1; xx > x0; xx -= 4) o2.push(xy([xx, seabedAt(xx)])); o2.push(xy([x0, seabedAt(x0)])); return o2.join(" L"); }
    // (the line and the water under it are set each frame)
    fdefs.push(tag("path", { id: "geo-sea-line" }));
    fdefs.push(tag("filter", { id: "geo-sea-blur", filterUnits: "userSpaceOnUse", x: -60, y: r1(SURFY - 84), width: W + 120, height: 140 },
      tag("feGaussianBlur", { stdDeviation: 3.5 })));
    // the water: a bright lip just under its surface, teal below that and
    // navy down at the seabed; and over what lies in it, a haze that grows
    // with depth
    var yFloor = S + 8;
    fdefs.push(tag("linearGradient", { id: "geo-sea-depth", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(SURFY - 6), x2: 0, y2: r1(yFloor) },
      stopsOf("geo-sea-d", [0, 0.07, 0.4, 1])));
    fdefs.push(tag("linearGradient", { id: "geo-sea-haze", gradientUnits: "userSpaceOnUse", x1: 0, y1: r1(SURFY), x2: 0, y2: r1(yFloor) },
      stopsOf("geo-haze-", [0, 1])));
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
    var RW = rng(2468), uw = Math.max(0.75, u), rowSvg = "", rowList = [], rowX0 = Q.r - 30;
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
      rowSvg += tag("g", { class: "geo-swell" },
        tag("path", { class: "geo-swell-f", d: body }) +
        tag("path", { class: "geo-swell-d", fill: "url(#" + gid + ")", d: body }) +
        tag("path", { class: "geo-swell-dk", d: dk || null, "fill-opacity": op(0.3 + 0.3 * v) }) +
        tag("path", { class: "geo-swell-mid", d: mid || null, "fill-opacity": op(0.35 + 0.35 * v) }) +
        tag("path", { class: "geo-swell-lit", d: lit || null, "fill-opacity": op(0.5 + 0.38 * v) }) +
        tag("path", { class: "geo-swell-lit", d: lit2 || null, "fill-opacity": op(0.3 + 0.3 * v) }) +
        tag("path", { class: "geo-swell-glint", d: hi || null, "fill-opacity": op(0.35 + 0.5 * v) }) +
        tag("path", { class: "geo-swell-foam", d: foam || null, "fill-opacity": op(0.55 + 0.35 * v) }));
      rowList.push({ L: L, speed: 12.8 * uw * v, bob: 0.25 * amp, ph: q * 0.8 });
    });
    var surfSvg = tag("g", { class: "geo-surf", mask: "url(#geo-mask-sky)" },
      tag("g", { "clip-path": "url(#geo-above)" },
        tag("rect", { class: "geo-surf-far", x: r1(rowX0), y: r1(yHor), width: r1(W + 20 - rowX0), height: r1(SURFY + 40 - yHor) }) + rowSvg) +
      tag("path", { class: "geo-horizon", d: "M" + r1(rowX0) + "," + r1(yHor + 0.5) + " H" + r1(W + 20) }));
    // the shading of the columns, and the lights
    fdefs.push(tag("linearGradient", { id: "geo-cyl" },
      tag("stop", { offset: 0, class: "geo-cyl-0" }) + tag("stop", { offset: 0.1, class: "geo-cyl-rim" }) + tag("stop", { offset: 0.3, class: "geo-cyl-1" }) +
      tag("stop", { offset: 0.56, class: "geo-cyl-2" }) + tag("stop", { offset: 0.82, class: "geo-cyl-4" }) + tag("stop", { offset: 1, class: "geo-cyl-3" })));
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
      // (the lamp itself is in the drawing: here only its glow)
      glows += tag("circle", { class: "geo-lampglow", cx: r1(lp.x), cy: r1(lp.y), r: r1(4.6 * s) });
    });
    // (and all of it together: a glow round the columns right under the
    // platform, spreading a little to the sides, gone by half way down)
    // (it needs no clip at the moving sea line: what of it reaches above the
    // water is covered by the sea's far surface, drawn over it; and it is
    // masked away from the text only if it could come near it)
    var pool = tag("ellipse", { class: "geo-pool", cx: r1(lc), cy: r1(SURFY - 2 * s), rx: r1(84 * s), ry: r1(62 * s) });
    var underLight = tag("g", { class: "geo-underlight", mask: lc - 90 * s < Q.r + QF.r + 6 ? "url(#geo-mask-fill)" : null },
      pool + tag("g", { class: "geo-rays" }, rays));
    rig.lamps.forEach(function (lp) {
      if (lp.kind === "glow") glows += tag("circle", { class: "geo-lampglow is-hang", cx: r1(lp.x), cy: r1(lp.y), r: r1(7 * s) });
      if (lp.kind !== "red") return;
      glows += tag("circle", { class: "geo-lampglow is-red", cx: r1(lp.x), cy: r1(lp.y), r: r1(5 * s) }) +
        tag("circle", { class: "geo-bulb is-red", cx: r1(lp.x), cy: r1(lp.y), r: r1(Math.max(0.6, 0.75 * s)) });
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
    var halo = tag("ellipse", { class: "geo-halo", cx: r1(xw - 20 * s), cy: r1(SURFY - 40 * s), rx: r1(122 * s), ry: r1(76 * s) });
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
    var waterSvg = tag("g", { mask: "url(#geo-mask-fill)" }, tag("use", { href: "#geo-water", class: "geo-sea-water" }));
    var hazeSvg = tag("g", { class: "geo-haze", mask: "url(#geo-mask-fill)" }, tag("use", { href: "#geo-water" }));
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
    var spans = [[Q.r - 24, W + 20]];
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
    var seabedSvg = tag("g", { class: "geo-sand", mask: "url(#geo-mask-fill)" },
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
    front.push(tag("defs", {}, fdefs.join("")));
    front.push(oil);
    front.push(tdGlow);
    front.push(tag("g", { class: "geo-breaks", mask: "url(#geo-mask-line)" },
      tag("path", { class: "geo-fault", d: faultD }) + tag("path", { class: "geo-frac", d: frac }) +
      tag("path", { class: "geo-shear", d: shearD || null, "stroke-width": r1(Math.max(0.8, 0.9 * u)) })));
    front.push(tag("g", { class: "geo-well" }, well + tag("g", { class: "geo-bit" }, tag("g", { class: "geo-bit-size" }, bitSvg()))));
    front.push(waterSvg);
    front.push(seabedSvg);
    front.push(rig.berm);
    front.push(tag("g", { class: "geo-fish-back" }));
    front.push(tag("g", { class: "geo-legs is-wet", "clip-path": "url(#geo-below)" }, rig.legs));
    front.push(shipWet);
    front.push(hazeSvg);
    front.push(underLight);
    front.push(surfSvg);
    front.push(tag("g", { class: "geo-glow-back" }, halo));
    front.push(seaSvg);
    front.push(crestSvg);
    front.push(tag("g", { class: "geo-legs", "clip-path": "url(#geo-above)" }, rig.legs));
    front.push(rig.top);
    front.push(shipDry);
    front.push(shipFoam);
    front.push(tag("g", { class: "geo-lights" },
      tag("path", { class: "geo-beam", d: beams }) + tag("path", { class: "geo-beam is-core", d: beamCore }) + spotsSvg + glows + flareLight));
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
      rows: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-swell")).map(function (el, q) { var o2 = rowList[q]; o2.el = el; return o2; }),
      poses: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-ship-pose")),
      spots: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-spot")).map(function (el) { return { el: el, x: parseFloat(el.getAttribute("cx")) }; }),
      halo: frontSvg.querySelector(".geo-halo"), flare: frontSvg.querySelector(".geo-flare-light"),
      bx: xb, by: by, bp: bp, hullX: boat.hull.map(function (hu) { return xb + hu; }),
      H: H, W: W, u: u, s: s,
      t: 0, heave: 0, hv: 0, pitch: 0, pv: 0
    };

    built = {
      W: W, H: H, s: s, u: u, xp: xp, xw: xw, xc: xCrest, S: S, SURFY: SURFY,
      pts: pts, cum: cum, total: total, shoes: shoes, pointAt: pointAt, lengthAtY: lengthAtY, ySea: ySea,
      docTop: docOffset(scene).y,
      yEkLen: lengthAtY(at(tops[EK], xCrest + 4) - 2), bitSz: bitSz,
      tops: tops, at: at, unitAt: function (yy, xx) { for (var q = NU - 1; q >= 0; q--) if (yy >= at(tops[q], xx)) return q; return -1; },
      water: water, regions: regions, seabedAt: seabedAt, legs: rig.feet.map(function (ft) { return [ft.l - 4, ft.r + 4]; }), crabSkip: seabedLabel, sea: seaState,
      holes: Array.prototype.slice.call(frontSvg.querySelectorAll(".geo-hole, .geo-wglow")),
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

  /* ── the platform and the supply boat: the owner's own drawings of them
       (rig.svg and boat.svg in assets/img/north-sea, traced from their
       picture of the North Sea), each turned to face the other way. So the
       flare boom reaches out to the left, over the open water before the
       text, and the boat lies off the helideck's side with its stern and
       open aft deck towards the platform, as in that picture. ── */

  // the platform's drawing: its size in its own units; the riser in it,
  // which stands over the well; and where the derrick's crown, the crane's
  // tip, the helideck's edge, the flare boom's tip and its lamps are. Under
  // it round columns stand down to the seabed (where they stand along it,
  // and their radius, in its units): three in front and one further back,
  // as in the picture. RIG_K is its scale (s px for each of its units),
  // RIG_GAP how high its lowest deck stands over the water (s px).
  var RIG = {
    w: 742, h: 434, riser: 307.5,
    crown: [296, -1.5], crane: [606, 47], heli: [8, 205], flare: [723, 246],
    floods: [[232, 423], [353, 422], [413.5, 420.5], [133.5, 366.5]],
    hang: [305, 357], thin: 348,
    cols: [{ x: 238, r: 19, far: true }, { x: 448, r: 35 }, { x: 278, r: 25 }, { x: 145.5, r: 37.5 }]
  };
  var RIG_K = 0.31, RIG_GAP = 7;
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function platform(xw, sy, seabedAt, s) {
    var k = RIG_K * s, yB = sy - RIG_GAP * s, yT = yB - RIG.h * k, q;
    function X(ax) { return xw - (ax - RIG.riser) * k; }
    function Y(ay) { return yT + ay * k; }
    var lamps = [];
    function lamp(p, kind) { lamps.push({ x: X(p[0]), y: Y(p[1]), kind: kind }); }

    // the columns, the one further back first: each from behind the lowest
    // deck down into the seabed, shaded round, with weed and barnacles round
    // the splash zone, where the sea rises and falls on it, and faint rings
    // where its sections were joined
    var far = "", near = "", feet = [];
    RIG.cols.forEach(function (c) {
      var cx = X(c.x), r = c.r * k, xl = cx - r, xr = cx + r;
      var top = yB - 4 * s, bot = Math.max(seabedAt(xl), seabedAt(xr)) + 3;
      var w = r1(2 * r), xa = r1(xl), rings = "";
      for (var yy = sy + 18 * s; yy < bot - 12 * s; yy += 36 * s) rings += "M" + xa + "," + r1(yy) + " h" + w;
      var one = tag("g", { class: "geo-leg" + (c.far ? " is-far" : "") },
        tag("rect", { class: "geo-leg-body", x: xa, y: r1(top), width: w, height: r1(bot - top) }) +
        tag("path", { class: "geo-leg-ring", d: rings || null, "stroke-width": r1(Math.max(0.6, 0.8 * s)) }) +
        tag("path", { class: "geo-leg-growth", d: "M" + xa + "," + r1(sy - 2.4 * s) + " h" + w + " V" + r1(sy + 4.6 * s) + " h" + r1(-2 * r) + "Z" }) +
        tag("rect", { class: "geo-cyl-shade", x: xa, y: r1(top), width: w, height: r1(bot - top) }));
      if (c.far) far += one; else near += one;
      feet.push({ l: xl, r: xr, x: cx, far: !!c.far });
    });
    // the riser over the well, pale against the water, and a thinner pipe
    // beside it
    var y0 = r1(yB - 3 * s), xt = X(RIG.thin);
    var pipes = tag("path", { class: "geo-riser is-thin", d: "M" + r1(xt) + "," + y0 + " V" + r1(seabedAt(xt) + 2), "stroke-width": r1(Math.max(0.8, 1.2 * s)) });
    var riser = tag("path", { class: "geo-riser", d: "M" + r1(xw) + "," + y0 + " V" + r1(seabedAt(xw) + 2), "stroke-width": r1(Math.max(1.6, 2.8 * s)) }) +
      tag("path", { class: "geo-riser-hi", d: "M" + r1(xw - 0.5 * s) + "," + y0 + " V" + r1(seabedAt(xw) + 2), "stroke-width": r1(Math.max(0.5, 0.8 * s)) });

    // rock dumped round the feet of the front columns against scour
    var RS = rng(31), stones = "", hi = "";
    feet.forEach(function (ft) {
      if (ft.far) return;
      var n = Math.max(5, Math.round((ft.r - ft.l) / (2.8 * s)) + 2);
      for (q = 0; q < n; q++) {
        var f = q / (n - 1), sx = ft.l - 2.5 * s + (ft.r - ft.l + 5 * s) * f + (RS() - 0.5) * 1.4 * s;
        var rx = (2.1 + RS() * 1.5) * s, ry = rx * (0.55 + RS() * 0.2);
        var sy0 = seabedAt(sx) + 1.2 - ry * (0.5 + 0.35 * (1 - Math.abs(2 * f - 1)));
        stones += "M" + r1(sx - rx) + "," + r1(sy0) + "a" + r1(rx) + "," + r1(ry) + " 0 1 0 " + r1(2 * rx) + ",0a" + r1(rx) + "," + r1(ry) + " 0 1 0 " + r1(-2 * rx) + ",0Z";
        hi += "M" + r1(sx - rx * 0.6) + "," + r1(sy0 - ry * 0.35) + "q" + r1(rx * 0.5) + "," + r1(-ry * 0.55) + " " + r1(rx * 1.1) + "," + r1(-ry * 0.1);
      }
    });
    var berm = tag("g", { class: "geo-berm" }, tag("path", { class: "geo-stone", d: stones }) + tag("path", { class: "geo-stone-hi", d: hi }));

    // the drawing itself, turned to face the other way
    var art = tag("image", { class: "geo-rig-art", href: ART + "rig.svg", x: 0, y: 0, width: RIG.w, height: RIG.h, preserveAspectRatio: "none",
      transform: "matrix(" + r4(-k) + " 0 0 " + r4(k) + " " + r1(X(0)) + " " + r1(yT) + ")" });

    // its lamps: floodlights under the lowest deck and under the lifeboats,
    // a lamp hanging in the cellar deck, and red lights on the derrick's
    // crown, at the crane's tip and on the helideck's edge
    RIG.floods.forEach(function (p) { lamp(p, "flood"); });
    lamp(RIG.hang, "glow");
    lamp(RIG.crown, "red"); lamp(RIG.crane, "red"); lamp(RIG.heli, "red");

    // the flame at the flare boom's tip: a ragged outer flame, its bright
    // core low down by the tip, and a soft glow round it
    var fx = X(RIG.flare[0]), fy = Y(RIG.flare[1]);
    var flame = tag("g", { class: "geo-flare", transform: "translate(" + r1(fx) + " " + r1(fy) + ") scale(" + r1(s * 165) / 100 + ")" },
      tag("circle", { class: "geo-flare-glow", cx: -0.5, cy: -8, r: 19, fill: "url(#geo-flare-glow)" }) +
      tag("path", { class: "geo-flame", d: "M0,0 C-4.6,-2.6 -5.4,-9.6 -1.8,-16.6 C-1.2,-12 2.2,-10.6 1.6,-6.8 C3.4,-8.2 4.2,-10.4 3.8,-12.6 C6.8,-7.4 5.2,-1.6 0,0 Z" }) +
      tag("path", { class: "geo-flame-core", d: "M0.2,-0.4 C-2.4,-2.2 -2.6,-5.8 -0.8,-9.4 C0,-6.6 1.8,-5.8 1.4,-3.4 C2.4,-4.2 2.8,-5.6 2.6,-6.8 C3.8,-3.8 2.8,-1 0.2,-0.4 Z" }));

    return {
      legs: far + pipes + near + riser, berm: berm, top: tag("g", { class: "geo-rig" }, art + flame), lamps: lamps,
      flare: { x: fx, y: fy - 13 * s },
      feet: feet,
      l: X(RIG.w), r: X(0), mid: X(285), yTop: yT, deck: yB
    };
  }

  // the boat's drawing: its size in its own units; its middle along it; its
  // waterline (y = a + b x in its units, where its hull meets the water),
  // which ends at the stern and at the bow; and its lamps: the mast's top
  // and the two on the wheelhouse's roof. BOAT_K is its scale.
  var BOAT = { w: 396.7, h: 185.8, mid: 205, wl: [185.51, -0.016], stern: 372, bow: 38, end: [395, 2], lamps: [[125, 3], [82, 50], [156, 60]] };
  var BOAT_K = 0.29;
  function supplyBoat(s) {
    var k = BOAT_K * s, a = Math.atan(-BOAT.wl[1]), ca = Math.cos(a), sa = Math.sin(a), y0 = BOAT.wl[0] + BOAT.wl[1] * BOAT.mid;
    // where a point of the drawing lies: round its middle on the waterline,
    // with the waterline level and the bow to the right
    function pt(ax, ay) { var x1 = ax - BOAT.mid, y1 = ay - y0; return [-(x1 * ca - y1 * sa) * k, (x1 * sa + y1 * ca) * k]; }
    var img = tag("image", { class: "geo-boat-art", href: ART + "boat.svg", x: 0, y: 0, width: BOAT.w, height: BOAT.h, preserveAspectRatio: "none",
      transform: "scale(" + r4(-k) + " " + r4(k) + ") rotate(" + r4(a * 180 / Math.PI) + ") translate(" + r1(-BOAT.mid) + " " + r1(-y0) + ")" });
    var L = (BOAT.stern - BOAT.bow) / 2, R = rng(9090), q;
    // under the water its hull: down from the transom at the stern, along
    // the flat of the keel, and up past the bulb at the bow to the stem
    // (in units of the drawing, from its middle on the waterline)
    var hull = tag("path", { class: "geo-boat-hull", transform: "scale(" + r4(k) + ")",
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
    for (q = -3; q <= 3; q++) hullX.push(q / 3 * (L - 12) * k);
    return {
      svg: img,
      wet: hull,
      foam: tag("path", { class: "geo-boat-foam", transform: "scale(" + r4(k) + ")", d: foam }),
      // its lamps, in place; where it is sampled for how it lies on the water;
      // and how far it reaches behind its middle and in front of it
      lamps: BOAT.lamps.map(function (p) { return pt(p[0], p[1]); }),
      hull: hullX,
      aft: -pt(BOAT.end[0], y0)[0], fore: pt(BOAT.end[1], y0)[0]
    };
  }

  /* ── the sea: small waves run along its line from the left, nothing
       where it begins after the text and building up towards the page's
       right edge; the boat rides them, rising and falling and tilting a
       little, a beat behind; the rows of waves on the far sea drift and rise
       and fall. The platform's lights flicker with the flare and breathe a
       little. With less motion asked for, it all holds still, as it is at
       the start ── */
  // how big the waves are at x: nothing at first, then slowly more
  function waveEnv(w, x) { return w.amp * Math.pow(clamp((x - w.x0) / Math.max(1, w.x1 - w.x0), 0, 1), 1.6); }
  // how far the water at x stands over its calm line (upwards negative), for
  // waves e high: two trains running to the right, the shorter one slower,
  // their crests a little sharper than their troughs are deep
  function waveAt(w, x, e) {
    if (e == null) e = waveEnv(w, x);
    if (e <= 0) return 0;
    var uu = Math.max(0.75, w.u), t = w.t;
    var t1 = 2 * Math.PI * (x - 18 * uu * t) / (64 * uu), t2 = 2 * Math.PI * (x - 11.7 * uu * t) / (27 * uu) + 1.3;
    return -e * (0.72 * (Math.cos(t1) + 0.22 * Math.cos(2 * t1)) + 0.28 * (Math.cos(t2) + 0.2 * Math.cos(2 * t2)));
  }
  function seaFrame(dt) {
    var b = built, sea = b && b.sea;
    if (!sea) return;
    var still = calm.matches, q, k, n = sea.xs.length;
    if (!still) sea.t += dt;
    var t = sea.t, w = sea.waves;
    w.t = still ? 0 : t;
    // the line, its water, and the cuts above and below it
    var pts = [];
    for (k = 0; k < n; k++) {
      sea.ys[k] = sea.base + waveAt(w, sea.xs[k], sea.env[k]);
      pts.push(r1(sea.xs[k]) + "," + r1(sea.ys[k]));
    }
    var line = pts.join(" L");
    sea.lineEl.setAttribute("d", "M" + line);
    sea.waterEl.setAttribute("d", "M" + line + " L" + sea.floor + "Z");
    sea.aboveEl.setAttribute("d", "M-20,-20 L-20," + r1(sea.base) + " L" + line + " L" + (sea.W + 28) + ",-20Z");
    sea.belowEl.setAttribute("d", "M-20," + (sea.H + 20) + " L-20," + r1(sea.base) + " L" + line + " L" + (sea.W + 28) + "," + (sea.H + 20) + "Z");
    // the far sea's rows drift to the right and rise and fall
    sea.rows.forEach(function (rw) {
      var dx = still ? 0 : (rw.speed * t) % rw.L, dy = still ? 0 : rw.bob * Math.sin(t * 0.7 - rw.ph);
      rw.el.setAttribute("transform", "translate(" + (Math.round(dx * 10) / 10) + " " + (Math.round(dy * 100) / 100) + ")");
    });

    // the boat: it follows the water under its hull, on a spring, so that it
    // lags a little behind, overshoots and settles (held still, it lies as
    // the water lies under it)
    var mx = 0, my = 0, mxx = 0, mxy = 0, nh = sea.hullX.length;
    for (q = 0; q < nh; q++) {
      var hx = sea.hullX[q], hy = waveAt(w, hx);
      mx += hx; my += hy; mxx += hx * hx; mxy += hx * hy;
    }
    var hT = my / nh, pT = Math.atan((mxy - mx * my / nh) / (mxx - mx * mx / nh)) * 180 / Math.PI * 0.4;
    if (still) { sea.heave = hT; sea.pitch = pT; sea.hv = 0; sea.pv = 0; }
    else if (dt > 0) {
      var steps = Math.ceil(dt / 0.01), h = dt / steps, wh = 2 * Math.PI / 1.5, wp = 2 * Math.PI / 1.9;
      for (q = 0; q < steps; q++) {
        sea.hv += (wh * wh * (hT - sea.heave) - 2 * 0.32 * wh * sea.hv) * h; sea.heave += sea.hv * h;
        sea.pv += (wp * wp * (pT - sea.pitch) - 2 * 0.3 * wp * sea.pv) * h; sea.pitch += sea.pv * h;
      }
    } else if (!sea.posed) { sea.heave = hT; sea.pitch = pT; }
    sea.posed = true;
    var pose = "translate(" + r1(sea.bx) + " " + (Math.round((sea.by + sea.heave) * 100) / 100) + ") rotate(" + (Math.round((sea.bp + sea.pitch) * 100) / 100) + ")";
    sea.poses.forEach(function (el) { el.setAttribute("transform", pose); });

    // the bright patches under the floodlights ride the water
    sea.spots.forEach(function (sp) { sp.el.setAttribute("cy", r1(sea.base + waveAt(w, sp.x))); });
    // the light: the flare's flickers, the rest breathes slowly
    var fl = still ? 0.9 : 0.84 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 15.3 + 2);
    var br = still ? 1 : 0.93 + 0.07 * Math.sin(t * 0.7);
    if (sea.flare) sea.flare.style.opacity = r1(fl * 100) / 100;
    if (sea.halo) sea.halo.style.opacity = r1(br * 100) / 100;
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
