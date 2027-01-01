// The 3D Wilson cycle on geologi.html: the box in the page, and the model that opens from it.
//
// Most tests use a stand-in for the engine (same functions as
// assets/js/wilson-scene.js, drawn flat), so they test the page and not the
// graphics card of the computer they run on. The last group opens the real one.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const PAGE = "/geologi.html";
const STEPS = 8;
const PLACES = ["river", "village", "nappe", "glacier", "summit", "suture", "granite"];
const ENGINE = "**/assets/js/wilson-scene.js*", LAND = "**/wilson-land.bin*", FILM = "**/wilson-film.mp4*";

// Runs in the page. Everything the page asks of the engine is written down in window.__wil.
const STAND_IN = `(function () {
  var log = window.__wil = window.__wil || { frames: 0, made: 0, gone: 0, time: 0, times: [], places: [], insets: null, orbit: [0, 0], zoom: 1, quality: [], rest: [], rests: 0, size: [], reduced: null, tier: "", bytes: 0 };
  window.WilsonScene = { create: function (canvas, opt) {
    var g = canvas.getContext("2d"), w = 1, h = 1, t = 0, veil = null, small = document.createElement("canvas");
    // the ground under the words, as the engine prints it on its picture (F_PRINT there)
    function ground(paint) {
      var d = new ImageData(veil.w, veil.h), dark = [8, 10, 13], one = [94, 94, 98], two = [112, 112, 118];
      for (var i = 0; i < veil.w * veil.h; i++) for (var k = 0; k < 4; k++) {
        var v = k < 3 ? parseInt(paint.substr(1 + 2 * k, 2), 16) : 255;
        if (k < 3) { v = dark[k] + (v - dark[k]) * veil.map[i * 4] / 255; v -= Math.max(v - one[k], 0) * veil.map[i * 4 + 1] / 255; v -= Math.max(v - two[k], 0) * veil.map[i * 4 + 2] / 255; }
        d.data[i * 4 + k] = v;
      }
      small.width = veil.w; small.height = veil.h; small.getContext("2d").putImageData(d, 0, 0); veil.on = paint;
    }
    log.made++; log.reduced = opt.reduced; log.tier = opt.tier; log.bytes = opt.data.byteLength; opt.told(0.5);
    return Promise.resolve(window.__making).then(function () { return {
      resize: function (cw, ch, ratio, calm) { log.size = [ratio, calm]; if (w !== cw || h !== ch) { w = cw; h = ch; canvas.width = cw; canvas.height = ch; } },
      rest: function (on) { log.rest.push(on); },
      quality: function (k) { log.quality.push(k); },
      // (calm: a picture at rest)
      cost: function (calm) { return Promise.resolve(calm ? (window.__calm || function () { return 8; })() : (window.__cost || function () { return 4; })(log.quality[log.quality.length - 1])); },
      time: function (v) { t = v; log.time = v; if (log.times[log.times.length - 1] !== v) log.times.push(v); },
      orbit: function (y, p) { log.orbit = [y, p]; },
      zoom: function (k) { log.zoom = k; },
      place: function (id) { if (id !== log.places[log.places.length - 1]) { log.places.push(id); log.flown = performance.now(); } },
      insets: function (a, b, c, d) { log.insets = [a, b, c, d]; },
      veil: function (map, w, h) { veil = { map: map.slice(), w: w, h: h }; },
      frame: function () {
        var paint = window.__paint || "#46525e", resting = log.rest[log.rest.length - 1];
        log.frames++; if (resting) log.rests++; g.fillStyle = paint; g.fillRect(0, 0, w, h);
        if (veil) { if (veil.on !== paint) ground(paint); g.drawImage(small, 0, 0, w, h); }
        for (var end = performance.now() + (resting ? window.__slowRest || 0 : window.__slow || 0); performance.now() < end;) { /* a slow computer */ }
        return !!window.__mist;
      },
      anchor: function (id, out) {
        var places = ${JSON.stringify(PLACES)}, i = places.indexOf(id), room = log.insets || [56, 0, 260, 0];
        var free = h - room[0] - room[2], wide = w - room[3];
        if (i >= 0) { out.x = room[3] + wide * (0.2 + 0.1 * i); out.y = room[0] + free * (0.92 - 0.12 * i); out.on = t > 6.7 && performance.now() - (log.flown || 0) >= (window.__flight || 0) ? 1 : 0; return out; }
        // what there is at each step, and where (shares of the free room)
        var at = [{}, { riftvalley: [0.3, 0.6], faults: [0.5, 0.72], thinned: [0.68, 0.55], melt: [0.42, 0.9] },
          { neck: [0.3, 0.6], baremantle: [0.5, 0.72], newcrust: [0.42, 0.5], blocks: [0.68, 0.6], caldera: [0.75, 0.3] },
          { ridge: [0.3, 0.6], shelf: [0.5, 0.72], islands: [0.45, 0.4], sediment: [0.65, 0.85] },
          { ridge: [0.2, 0.45], trench: [0.3, 0.6], slab: [0.5, 0.72], arc: [0.7, 0.84], chamber: [0.8, 0.6], dikes: [0.78, 0.45], islands: [0.45, 0.35] },
          { trench: [0.3, 0.6], slab: [0.5, 0.72], terrane: [0.7, 0.84], arc: [0.6, 0.4], chamber: [0.8, 0.6], dikes: [0.78, 0.45], wedge: [0.45, 0.35] },
          { suture2: [0.3, 0.6], root: [0.5, 0.72], foreland: [0.7, 0.84], pluton: [0.8, 0.6] }, {}][Math.round(t)][id];
        if (!at) { out.on = 0; return out; }
        // (seen from closer by they are further apart)
        out.x = room[3] + wide * (0.5 + (at[0] - 0.5) * log.zoom); out.y = room[0] + free * (0.6 + (at[1] - 0.6) * log.zoom); out.on = Math.abs(t - Math.round(t)) < 0.4 ? 1 : 0;
        return out;
      },
      // the old continent's layers, seen straight from the front: a side that ends at four fifths of the free width
      section: function (x, out) {
        var room = log.insets || [56, 0, 260, 0], free = h - room[0] - room[2], end = room[3] + (w - room[3] - room[1]) * 0.8;
        log.layers = [0.36, 0.5, 0.64, 0.8, 0.88].map(function (k) { return room[0] + free * k; });
        out.corner = out.end = end; out.within = 0; out.on = Math.max(0, Math.min(1, (0.55 - t) / 0.2)); out.parts = Math.max(0, Math.min(1, (0.35 - t) / 0.2));
        log.layers.forEach(function (y, i) { out.x[i] = end + x; out.y[i] = y; });
        return out;
      },
      destroy: function () { log.gone++; }
    }; });
  } };
})();`;

async function standIn(page) {
  await page.route(ENGINE, (r) => r.fulfill({ contentType: "text/javascript", body: STAND_IN }));
  await page.route(LAND, (r) => r.fulfill({ contentType: "application/octet-stream", body: Buffer.alloc(64) }));
}

const toBox = (page, y = 90) => page.evaluate((y) => {
  document.documentElement.style.scrollBehavior = "auto";
  window.scrollTo(0, window.scrollY + document.querySelector(".wil-box").getBoundingClientRect().top - y);
}, y);

async function visit(page, size) {
  await standIn(page);
  if (size) await page.setViewportSize({ width: size[0], height: size[1] });
  await page.goto(PAGE);
  await toBox(page);
}

// the page, with the model open and drawing
async function open(page, size = [1440, 900], hint) {
  if (!hint) await page.addInitScript(() => localStorage.setItem("wilson", "known"));
  await visit(page, size);
  await page.locator(".wil-open").click();
  await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
}

const wil = (page, what) => page.evaluate((what) => window.__wil && window.__wil[what], what);
const step = (page) => page.locator("#wilson").getAttribute("data-step");
const settled = (page, t) => expect.poll(() => wil(page, "time"), { timeout: 14000 }).toBe(t);   // (a step runs for about six seconds)
const shut = (page) => expect(page.locator(".wil-room")).toBeHidden();
const word = (page, id) => page.locator(`.wil-place[data-name="${id}"] .wil-word`);
const stop = (page, i) => page.locator(".wil-stop").nth(i);

// at once: a second press does not wait for the film of the way
const hurry = (page, i) => stop(page, i).evaluate((b) => { b.click(); b.click(); });

async function toMap(page) {
  await hurry(page, 7);
  await settled(page, 7);
  await expect(word(page, "village")).toBeVisible();
}

test.describe("3D Wilson cycle: the box in the page", () => {
  test("stands between plate tectonics and Norway's history, with a picture, a button and a link in the contents", async ({ page }) => {
    await visit(page, [1440, 900]);
    const ids = await page.locator("main > section").evaluateAll((s) => s.map((x) => x.id));
    expect(ids.slice(ids.indexOf("platetektonikk"))).toEqual(["platetektonikk", "wilson", "norge"]);
    await expect(page.locator('.toc a[href="#wilson"]')).toHaveCount(1);
    await expect(page.locator("#wilson h2")).toBeVisible();
    await expect(page.locator(".wil-pictures[role=img]")).toHaveAttribute("aria-label", /.{20}/);
    await expect(page.locator(".wil-open")).toBeVisible();
    // the steps are read in the model; as a list they are for browsers without it
    await expect(page.locator(".wil-list")).toBeHidden();
    await expect(page.locator(".wil-list .wil-step")).toHaveCount(STEPS);
    await expect(page.locator(".wil-list .wil-panel")).toHaveCount(PLACES.length);
    // the page keeps its ordinary length
    expect(await page.locator("#wilson").evaluate((e) => e.offsetHeight)).toBeLessThan(1700);
  });

  test("nothing of the model is fetched before the reader asks for it", async ({ page }) => {
    const asked = [];
    page.on("request", (r) => { if (/wilson-scene|land\.bin/.test(r.url())) asked.push(r.url().replace(/.*\//, "")); });
    await visit(page, [1440, 900]);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
    await toBox(page);
    await page.waitForTimeout(400);
    expect(asked).toEqual([]);
    // the pointer on the box is a sign that it may be opened soon
    await page.locator(".wil-pictures").hover({ force: true });
    await expect.poll(() => asked.slice().sort()).toEqual(["wilson-land.bin", "wilson-scene.js"]);
    await page.waitForTimeout(200);
    expect(await wil(page, "made")).toBe(0);
    // and it is fetched only once
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(asked.length).toBe(2);
    expect(await wil(page, "bytes")).toBe(64);
  });

  test("the model's files carry the version mark of the deploy", async ({ page }) => {
    // what .github/workflows/deploy.yml does with the page
    await standIn(page);
    await page.route("**" + PAGE, async (r) => {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: (await res.text()).replace(/((href|src)="assets\/(css|js)\/[A-Za-z0-9_-]+\.(css|js))"/g, '$1?v=abc123"') });
    });
    const asked = [];
    page.on("request", (r) => { if (/wilson/.test(r.url())) asked.push(r.url().replace(/.*\//, "")); });
    await page.goto(PAGE);
    await toBox(page);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(asked).toEqual(expect.arrayContaining(["wilson.css?v=abc123", "wilson.js?v=abc123", "wilson-scene.js?v=abc123", "wilson-land.bin?v=abc123"]));
  });

  test("the picture goes from step to step, but not under the pointer", async ({ page }) => {
    await visit(page, [1440, 900]);
    const sign = page.locator(".wil-sign-step strong");
    const first = await sign.textContent();
    await expect(sign).not.toHaveText(first, { timeout: 9000 });
    await expect(page.locator(".wil-pictures img").last()).toHaveAttribute("src", /wilson-1\.webp/);
    await page.locator(".wil-pictures").hover({ force: true });
    await page.waitForTimeout(700);
    const now = await sign.textContent();
    await page.waitForTimeout(6200);
    await expect(sign).toHaveText(now);
  });

  test("less motion: one picture, which stays", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit(page, [390, 780]);
    await expect(page.locator(".wil-pictures img").last()).toHaveAttribute("src", /wilson-4\.webp/);
    const says = await page.locator(".wil-sign-step strong").textContent();
    await page.waitForTimeout(6000);
    await expect(page.locator(".wil-sign-step strong")).toHaveText(says);
  });

  for (const w of [320, 375, 640, 641, 768, 900, 1100, 1440, 1920]) {
    test(`fits a page ${w} px wide`, async ({ page }) => {
      await visit(page, [w, 800]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const b = await page.evaluate(() => {
        const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
        return { frame: box(".wil-frame"), picture: box(".wil-pictures"), step: box(".wil-sign-step"), button: box(".wil-open"), text: box("#wilson .prose") };
      });
      // the box and the text share the same middle, and the sign and the button do not meet
      expect(Math.abs((b.frame.l + b.frame.r) - (b.text.l + b.text.r)) / 2).toBeLessThanOrEqual(1);
      expect(b.button.h).toBeGreaterThanOrEqual(44);
      expect(b.button.r).toBeLessThanOrEqual(b.frame.r);
      expect(b.step.r <= b.button.l || b.step.b <= b.button.t).toBe(true);
      // the whole box is the button
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [b.picture.l + 20, Math.max(80, b.picture.t + 20)]);
      expect(hit).toBe("wil-open");
    });
  }
});

test.describe("3D Wilson cycle: opening and closing", () => {
  const where = (page) => page.evaluate(() => Math.round(window.scrollY));

  test("the whole box opens a real dialog, and the page behind stands still", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("wilson", "known"));
    await visit(page, [1440, 900]);
    const y = await where(page);
    await page.mouse.click(400, 300);
    const room = page.locator(".wil-room");
    await expect(room).toHaveClass(/is-ready/);
    await expect(page.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    await expect(page.getByRole("dialog")).toHaveAttribute("aria-label", /.{8}/);
    expect(await room.evaluate((e) => e.contains(document.activeElement))).toBe(true);
    // it fills the window
    expect(await page.locator(".wil-stage").evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right - innerWidth, r.bottom - innerHeight].map(Math.round); })).toEqual([0, 0, 0, 0]);
    // Tab goes round inside it
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest(".wil-room"))).toBe(true);
    }
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(200);
    expect(await where(page)).toBe(y);
    expect(await page.evaluate(() => location.hash)).toBe("");
  });

  for (const how of ["the button", "Escape", "the browser's Back"]) {
    test(`closes with ${how}; the reader is back where they were`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("wilson", "known"));
      await visit(page, [1440, 900]);
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = ""; });   // (the page's own smooth scrolling)
      const y = await where(page), n = await page.evaluate(() => history.length);
      await page.locator(".wil-open").click();
      await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
      expect(await page.evaluate(() => history.length)).toBe(n + 1);
      await stop(page, 3).click();
      await settled(page, 3);
      if (how === "the button") await page.locator(".wil-close").click();
      else if (how === "Escape") await page.keyboard.press("Escape");
      else await page.goBack();
      await shut(page);
      await page.waitForTimeout(300);
      expect(await where(page)).toBe(y);
      expect(await page.evaluate(() => [history.state, document.documentElement.className.includes("wil-held"), document.documentElement.scrollWidth - document.documentElement.clientWidth])).toEqual([null, false, 0]);
      await expect(page.locator(".wil-open")).toBeFocused();
      // the box shows the step the reader had come to
      await expect(page.locator(".wil-pictures img").last()).toHaveAttribute("src", /wilson-3\.webp/);
      await expect(page.locator(".wil-sign-step strong")).toHaveText(await page.locator(".wil-list h3").nth(3).textContent());
      // nothing is drawn any more
      const frames = await wil(page, "frames");
      await page.waitForTimeout(400);
      expect(await wil(page, "frames")).toBe(frames);
      // and it opens again, without fetching anything a second time
      await page.locator(".wil-open").click();
      await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
      expect(await wil(page, "made")).toBe(1);
      await settled(page, 3);
    });
  }

  test("the browser's Forward opens it again, and a reload closes it", async ({ page }) => {
    await open(page);
    await page.goBack();
    await shut(page);
    await page.goForward();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await page.reload();
    await expect(page.locator(".wil-open")).toBeVisible();
    await expect(page.locator(".wil-room")).toBeHidden();
    await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
    await expect(page.locator(".wil-room")).toBeHidden();
  });

  test("opened and closed in quick turns it always ends well", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem("wilson", "known"));
    await visit(page, [1440, 900]);
    // closed before the box has grown
    await page.locator(".wil-open").click();
    await page.waitForTimeout(120);
    await page.keyboard.press("Escape");
    await shut(page);
    await page.locator(".wil-open").click();
    await page.waitForTimeout(300);
    await page.goBack();
    await shut(page);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await shut(page);
    expect(await page.evaluate(() => [history.state, document.querySelector(".wil-room").getAnimations().length])).toEqual([null, 0]);
    expect(errors).toEqual([]);
  });

  test("closed and opened again before the model has come, only one model is made", async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem("wilson", "known"); window.__making = new Promise((r) => { window.__made = r; }); });
    await standIn(page);
    let answer;
    const wait = new Promise((r) => { answer = r; });
    await page.route(LAND, async (r) => { await wait; await r.fulfill({ body: Buffer.alloc(64) }); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE);
    await toBox(page);
    const again = async () => {
      await page.keyboard.press("Escape");
      await shut(page);
      await page.locator(".wil-open").click();
      await expect(page.locator(".wil-room")).toHaveClass(/is-in/);
    };
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-in/);
    await again();                         // while its land is fetched
    answer();
    await expect.poll(() => wil(page, "made")).toBe(1);
    await again();                         // while it is made
    await page.evaluate(() => window.__made());
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await page.waitForTimeout(200);
    expect(await wil(page, "made")).toBe(1);
  });

  test("Forward while it closes opens it again, and leaves no extra step in the history", async ({ page }) => {
    await open(page);
    const n = await page.evaluate(() => history.length);
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
    await page.evaluate(() => history.forward());
    await expect(page.locator(".wil-room")).not.toHaveClass(/is-ready/);
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await page.keyboard.press("Escape");
    await shut(page);
    await expect.poll(() => page.evaluate(() => [history.state, history.length])).toEqual([null, n]);
  });

  test("turned while it is open (a phone, or a window of another width): the box is in sight again after it", async ({ page }) => {
    await open(page, [390, 844]);
    await toBox(page);
    await page.keyboard.press("Escape");   // (closed and opened once: the page has found its place)
    await shut(page);
    await toBox(page);
    const y = await where(page), turn = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300); };
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await turn(844, 390);
    // where the box stands in every picture of the way back, and after it (the page's scroll events come before this, so it is what is painted)
    await page.evaluate(() => {
      window.__tops = [];
      const box = document.querySelector(".wil-frame");
      (function look() { requestAnimationFrame(() => { window.__tops.push(Math.round(box.getBoundingClientRect().top)); look(); }); })();
    });
    await page.locator(".wil-close").click();
    await shut(page);
    await page.waitForTimeout(200);
    const tops = [...new Set(await page.evaluate(() => window.__tops))], b = await page.locator(".wil-frame").evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; });
    expect(b[0]).toBeGreaterThanOrEqual(56);
    expect(b[1]).toBeLessThanOrEqual(390);
    expect(tops.length, String(tops)).toBe(1);
    // turned back before it is closed: exactly where it was
    await turn(390, 844);
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await turn(844, 390);
    await turn(390, 844);
    await page.keyboard.press("Escape");
    await shut(page);
    expect(await where(page)).toBe(y);
  });

  test("while the model is fetched, the picture stays and a line shows how much has come", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("wilson", "known"));
    await standIn(page);
    let answer;
    const wait = new Promise((r) => { answer = r; });
    await page.route(LAND, async (r) => { await wait; await r.fulfill({ body: Buffer.alloc(64) }); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE);
    await toBox(page);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-load")).toBeVisible();
    await expect(page.locator(".wil-room .wil-step.is-on h3")).toBeVisible();
    await expect(page.locator(".wil-still")).toBeVisible();
    await expect(page.locator(".wil-play")).toBeHidden();
    await expect(page.locator(".wil-toggle")).toBeHidden();
    const share = () => page.locator(".wil-rail-fill").evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    expect(await share()).toBeLessThan(0.5);
    // the keys and the wheel wait for the model
    await page.keyboard.press("ArrowRight");
    await page.mouse.wheel(0, 300);
    expect(await step(page)).toBe("0");
    answer();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await expect(page.locator(".wil-load")).toBeHidden();
    await expect(page.locator(".wil-play")).toBeVisible();
    await expect.poll(share).toBe(0);      // the line is the time line now, and stands at the first step
  });

  test("a link in a place's text to another part of the page goes there", async ({ page }) => {
    await open(page);
    await toMap(page);
    await word(page, "glacier").click();
    await page.locator("#wil-glacier .wil-more a").click();
    await shut(page);
    expect(new URL(page.url()).hash).toBe("#norge");
    await expect(page.locator("#norge h2")).toBeInViewport();
    await expect(page.locator("#norge h2")).toBeFocused();
    expect(await page.evaluate(() => Math.round(document.getElementById("norge").getBoundingClientRect().top))).toBeLessThan(80);
    await page.goBack();
    expect(new URL(page.url()).hash).toBe("");
    await expect(page.locator(".wil-room")).toBeHidden();
  });

  test("ctrl and a click on such a link opens a new tab, and the model stays", async ({ page, context }) => {
    await open(page);
    await toMap(page);
    await word(page, "glacier").click();
    const tab = context.waitForEvent("page");
    await page.locator("#wil-glacier .wil-more a").click({ modifiers: ["Control"] });
    expect(new URL((await tab).url()).hash).toBe("#norge");
    await expect(page.locator("#wil-glacier")).toBeVisible();
  });

  test("less motion: it only fades in and out", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      window.__moves = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, how) { window.__moves.push(Object.keys(frames[0]).join()); return animate.call(this, frames, how); };
    });
    await open(page);
    await page.keyboard.press("Escape");
    await shut(page);
    expect([...new Set(await page.evaluate(() => window.__moves))]).toEqual(["opacity"]);
  });
});

test.describe("3D Wilson cycle: the opened model", () => {
  test("the wheel moves time: one notch a step, a trackpad freely, and it comes to rest at whole steps", async ({ page }) => {
    await open(page);
    await page.mouse.move(800, 400);
    await page.mouse.wheel(0, 100);
    await settled(page, 1);
    expect(await step(page)).toBe("1");
    await page.mouse.wheel(0, 100);
    await settled(page, 2);
    await page.mouse.wheel(0, -100);
    await settled(page, 1);
    // small bits: it follows them, and is drawn on when they stop
    const from = (await wil(page, "times")).length;
    for (let i = 0; i < 26; i++) { await page.mouse.wheel(0, 22); await page.waitForTimeout(16); }
    const between = await wil(page, "time");
    expect(between).toBeGreaterThan(1.4);
    await expect.poll(async () => { const t = await wil(page, "time"); return t === Math.round(t); }).toBe(true);
    const at = await wil(page, "time");
    expect(at).toBeGreaterThanOrEqual(2);
    expect(at).toBeLessThanOrEqual(3);
    // it glided there, never backwards
    const way = (await wil(page, "times")).slice(from);
    for (let i = 1; i < way.length; i++) expect(way[i]).toBeGreaterThanOrEqual(way[i - 1] - 1e-6);
    // and it ends at the ends
    for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(16); }
    await settled(page, 7);
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(300);
    expect(await wil(page, "time")).toBe(7);
  });

  test("a sweep over a trackpad goes one way, though the fingers stray a little", async ({ page }) => {
    await open(page);
    await page.mouse.move(800, 400);
    const sweep = async (bits) => { for (const [dx, dy] of bits) { await page.mouse.wheel(dx, dy); await page.waitForTimeout(12); } await page.waitForTimeout(220); };
    // up and down: time only, the model is not turned bit by bit
    for (let i = 0; i < 4; i++) await sweep([[0, 1], [1, 4], [2, 14], [1, 30], [0, 22], [1, 9], [2, 3], [2, 1], [2, 1], [1, 0], [2, 0], [1, 0]]);
    expect(await wil(page, "orbit")).toEqual([0, 0]);
    await expect(page.locator(".wil-view")).toBeHidden();
    expect(await wil(page, "time")).toBeGreaterThan(0.5);
    // sideways: it turns, and the story goes on playing
    await page.keyboard.press("Space");
    await expect(page.locator(".wil-room")).toHaveClass(/is-playing/);
    await sweep([[0, 1], [2, 1], [12, 2], [40, 3], [52, 2], [30, 1], [9, 1], [2, 1], [1, 1], [0, 1], [1, 0]]);
    await expect.poll(async () => (await wil(page, "orbit"))[0]).toBeGreaterThan(0.3);
    await expect(page.locator(".wil-room")).toHaveClass(/is-playing/);
    // very slowly it moves too
    await page.keyboard.press("Space");
    await stop(page, 2).click();
    await settled(page, 2);
    for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, 1); await page.waitForTimeout(8); }
    await settled(page, 3);
  });

  test("a step runs like a film: about six seconds, evenly, and a second press does not wait for it", async ({ page }) => {
    await open(page);
    const start = Date.now();
    await stop(page, 1).click();
    await expect(stop(page, 1)).toHaveAttribute("aria-current", "step");      // the mark changes at once
    await expect.poll(() => wil(page, "time"), { timeout: 5000 }).toBeGreaterThan(0.3);
    expect(await wil(page, "time")).toBeLessThan(0.9);
    await settled(page, 1);
    const long = Date.now() - start;
    expect(long).toBeGreaterThan(4500);
    expect(long).toBeLessThan(11000);
    // no jump on the way
    const way = await wil(page, "times");
    for (let i = 1; i < way.length; i++) { expect(way[i]).toBeGreaterThanOrEqual(way[i - 1]); expect(way[i] - way[i - 1]).toBeLessThan(0.15); }
    const again = Date.now();
    await hurry(page, 2);
    await settled(page, 2);
    expect(Date.now() - again).toBeLessThan(4500);
  });

  test("the keys go step by step, and the text and the marks follow", async ({ page }) => {
    await open(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await settled(page, 2);
    expect(await step(page)).toBe("2");
    await expect(page.locator(".wil-stop[aria-current]")).toHaveCount(1);
    await expect(stop(page, 2)).toHaveAttribute("aria-current", "step");
    await expect.poll(() => page.locator(".wil-room .wil-step").evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity)))).toEqual([0, 0, 1, 0, 0, 0, 0, 0]);
    await page.keyboard.press("ArrowLeft");
    await settled(page, 1);
    await page.keyboard.press("End");
    await settled(page, 7);
    await page.keyboard.press("Home");
    await settled(page, 0);
    // on a mark the focus goes along
    await stop(page, 0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(stop(page, 1)).toBeFocused();
    await settled(page, 1);
  });

  test("the keys go on working when what had the focus has gone from the scene", async ({ page }) => {
    await open(page);
    await toMap(page);
    // a place that closes because time goes on
    await word(page, "village").click();
    await expect(page.locator("#wil-village h4")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await settled(page, 6);
    await expect(page.locator(".wil-room")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await settled(page, 5);
    // a name that goes with the map
    await toMap(page);
    await word(page, "summit").focus();
    await page.keyboard.press("ArrowLeft");
    await settled(page, 6);
    await expect(word(page, "summit")).toBeHidden();
    await page.waitForTimeout(100);
    await page.keyboard.press("ArrowLeft");
    await settled(page, 5);
  });

  test("only the step where time comes to rest is read aloud, not those it passes", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.__said = [];
      const list = [...document.querySelectorAll(".wil-room .wil-step")];
      new MutationObserver(() => list.forEach((e, i) => { if (e.matches(".is-on:not([aria-hidden=true])") && window.__said.slice(-1)[0] !== i) window.__said.push(i); }))
        .observe(document.querySelector(".wil-said"), { subtree: true, attributes: true });
    });
    const said = () => page.evaluate(() => window.__said);
    await page.mouse.move(800, 300);
    for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 110); await page.waitForTimeout(25); }
    await expect.poll(said).toEqual([7]);
    // (all three at once: on a busy computer a picture came between the first two, and then 6 is a place of rest too)
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); });
    await expect.poll(said).toEqual([7, 4]);
  });

  test("the time line can be clicked and dragged", async ({ page }) => {
    await open(page);
    await stop(page, 5).click();
    await settled(page, 5);
    const rail = await page.locator(".wil-rail").boundingBox();
    const at = (t) => rail.x + (rail.width * t) / 7;
    await page.mouse.move(at(5), rail.y);
    await page.mouse.down();
    await page.mouse.move(at(4), rail.y, { steps: 6 });
    await page.mouse.move(at(2.5), rail.y + 30, { steps: 6 });
    // between two steps it stays where it is put
    await expect.poll(() => wil(page, "time")).toBeCloseTo(2.5, 1);
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await wil(page, "time")).toBeCloseTo(2.5, 1);
    // close to a mark it goes there
    await page.mouse.move(at(2.5), rail.y);
    await page.mouse.down();
    await page.mouse.move(at(6.12), rail.y, { steps: 8 });
    await page.mouse.up();
    await settled(page, 6);
    // past the end
    await page.mouse.move(at(6), rail.y);
    await page.mouse.down();
    await page.mouse.move(at(-1), rail.y, { steps: 8 });
    await page.mouse.up();
    await settled(page, 0);
    // pressed, and let go of beside the line: after that it does not follow a hand that only passes
    await page.mouse.move(at(2), rail.y);
    await page.mouse.down();
    await page.mouse.move(at(2) + 1, rail.y - 200, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => { const n = await wil(page, "frames"); await page.waitForTimeout(250); return (await wil(page, "frames")) - n; }, { timeout: 8000 }).toBe(0);
    await page.mouse.move(at(3), rail.y);
    await page.mouse.move(at(6), rail.y, { steps: 8 });
    await page.waitForTimeout(400);
    expect(await wil(page, "time")).toBe(0);
    // closed while it is held: the next time nobody holds it
    await page.mouse.move(at(0), rail.y);
    await page.mouse.down();
    await page.mouse.move(at(1), rail.y, { steps: 4 });
    await page.keyboard.press("Escape");
    await shut(page);
    await page.mouse.up();
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await expect(page.locator(".wil-line")).not.toHaveClass(/is-held/);
  });

  test("the story plays by itself, and a touch stops it", async ({ page }) => {
    await open(page);
    const play = page.locator(".wil-play");
    const says = await play.innerText();
    await play.click();
    await expect.poll(() => wil(page, "time"), { timeout: 9000 }).toBeGreaterThan(0.2);
    expect(await play.innerText()).not.toBe(says);
    await settled(page, 1);
    // space stops it, and it goes on to a whole step
    await page.locator(".wil-canvas").click({ position: { x: 900, y: 300 } });
    await expect.poll(() => wil(page, "time"), { timeout: 9000 }).toBeGreaterThan(1.3);
    await page.keyboard.press("Space");
    expect(await play.innerText()).toBe(says);
    await expect.poll(async () => { const t = await wil(page, "time"); return t === Math.round(t); }).toBe(true);
    const rest = await wil(page, "time");
    await page.waitForTimeout(500);
    expect(await wil(page, "time")).toBe(rest);
    // from the end it starts at the beginning again; the wheel stops it too
    await page.keyboard.press("End");
    await settled(page, 7);
    const from = (await wil(page, "times")).length;
    await page.keyboard.press("Space");
    await expect.poll(async () => (await wil(page, "times")).slice(from).some((t) => t < 0.01), { timeout: 14000 }).toBe(true);   // (it does not rest there for long)
    await page.mouse.wheel(0, 100);
    expect(await play.innerText()).toBe(says);
    await settled(page, 1);
  });

  test("the light stands still: nothing on the scene moves the sun, and the engine has one hour for all steps", async ({ page }) => {
    await open(page);
    await expect(page.locator(".wil-room").getByRole("slider")).toHaveCount(0);
    await expect(page.locator(".wil-room")).not.toContainText(/\bsol|kl\. \d/i);
    const engine = await (await page.request.get("/assets/js/wilson-scene.js")).text();
    expect(engine.match(/^const HOUR = .*$/gm)).toEqual(["const HOUR = 10;"]);
    expect(engine).not.toMatch(/^ +(sun|hour)\(/m);          // (what the page could ask it for)
  });

  test("the model turns all the way round, stays there, and finds back to its start view", async ({ page }) => {
    await open(page);
    const yaw = async () => (await wil(page, "orbit"))[0], back = page.locator(".wil-view");
    await expect(back).toBeHidden();
    // the land follows the hand: to the right turns it that way
    await page.mouse.move(700, 350);
    await page.mouse.down();
    await page.mouse.move(1000, 352, { steps: 8 });
    await expect.poll(yaw).toBeLessThan(-0.9);
    await page.waitForTimeout(300);
    const turned = await yaw();
    await page.mouse.up();
    await expect(back).toBeVisible();
    // it does not swing back
    await page.waitForTimeout(700);
    expect(await yaw()).toBeCloseTo(turned, 1);
    // several times round
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(300, 350);
      await page.mouse.down();
      await page.mouse.move(1300, 350, { steps: 6 });
      await page.mouse.up();
    }
    await expect.poll(yaw).toBeLessThan(-2 * Math.PI);
    // up and down tilts it, within limits
    await page.mouse.move(700, 200);
    await page.mouse.down();
    await page.mouse.move(702, 780, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const pitch = (await wil(page, "orbit"))[1];
    expect(pitch).toBeGreaterThan(0.5);
    expect(pitch).toBeLessThanOrEqual(0.86);
    await back.click();
    await expect.poll(() => wil(page, "orbit"), { timeout: 8000 }).toEqual([0, 0]);
    await expect(back).toBeHidden();
    // with the keys
    await page.keyboard.press("Shift+ArrowLeft");
    await expect.poll(yaw).toBeGreaterThan(0.1);
    // a turn is not a click: no step has changed
    expect(await step(page)).toBe("0");
  });

  test("a throw goes on turning for a moment", async ({ page }) => {
    await open(page);
    await page.mouse.move(700, 350);
    await page.mouse.down();
    for (let x = 720; x <= 900; x += 30) { await page.mouse.move(x, 350); await page.waitForTimeout(12); }
    await page.mouse.up();
    const at = (await wil(page, "orbit"))[0];
    await page.waitForTimeout(900);
    expect((await wil(page, "orbit"))[0]).toBeLessThan(at - 0.1);
  });

  test("zoom: ctrl and the wheel, and the keys, between 0.6 and 3", async ({ page }) => {
    await open(page);
    await page.mouse.move(800, 400);
    await page.keyboard.down("Control");
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await expect.poll(() => wil(page, "zoom")).toBeGreaterThan(1.8);
    await expect(page.locator(".wil-view")).toBeVisible();
    for (let i = 0; i < 12; i++) await page.keyboard.press("+");
    await expect.poll(() => wil(page, "zoom")).toBeCloseTo(3, 2);
    for (let i = 0; i < 20; i++) await page.keyboard.press("-");
    await expect.poll(() => wil(page, "zoom")).toBeCloseTo(0.6, 2);
    // Safari on a Mac has events of its own for a pinch on the trackpad
    const kept = await page.locator(".wil-canvas").evaluate((e) => [["gesturestart", 1], ["gesturechange", 1.5], ["gesturechange", 2]].map(([what, scale]) => {
      const g = new Event(what, { bubbles: true, cancelable: true }); g.scale = scale; e.dispatchEvent(g); return g.defaultPrevented;
    }));
    expect(kept).toEqual([true, true, true]);   // (the page itself is not made larger)
    await expect.poll(() => wil(page, "zoom")).toBeCloseTo(1.2, 2);
    expect(await step(page)).toBe("0");
  });

  test("the names can be hidden and shown", async ({ page }) => {
    await open(page);
    const name = page.locator('.wil-layer[data-name="crust"] .wil-word'), bracket = page.locator('.wil-layer[data-name="lithosphere"] .wil-brace'), toggle = page.locator(".wil-toggle");
    const seen = (el) => el.evaluate((e) => getComputedStyle(e).visibility === "visible" && Number(getComputedStyle(e.closest(".wil-layer")).opacity) > 0.9);
    await expect(name).toBeVisible();
    expect(await seen(bracket)).toBe(true);
    await expect(toggle).toHaveText("Skjul navn", { useInnerText: true });
    await toggle.click();
    await expect(name).toBeHidden();
    expect(await seen(bracket)).toBe(false);
    await expect(toggle).toHaveText("Vis navn", { useInnerText: true });
    await toggle.click();
    await expect(name).toBeVisible();
    expect(await seen(bracket)).toBe(true);
  });

  test("a name stands over its spot, but two of the narrow sea under theirs, where they hide nothing", async ({ page }) => {
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    const at = (id) => page.locator(`.wil-name[data-name="${id}"]`).evaluate((e) => {
      const dot = e.querySelector(".wil-dot").getBoundingClientRect(), word = e.querySelector(".wil-word").getBoundingClientRect(), y = (dot.top + dot.bottom) / 2;
      return { down: Math.round(word.top - y), up: Math.round(y - word.bottom), side: Math.round((word.left + word.right) / 2 - (dot.left + dot.right) / 2) };
    });
    await hurry(page, 2);
    await settled(page, 2);
    await expect(page.locator('.wil-name[data-name="neck"] .wil-word')).toBeVisible();
    await expect(page.locator('.wil-name[data-name="baremantle"] .wil-word')).toBeVisible();
    await expect.poll(async () => (await at("neck")).down).toBe(20);
    await expect.poll(async () => (await at("baremantle")).down).toBe(40);
    expect((await at("neck")).side).toBeLessThan(0);
    expect((await at("baremantle")).side).toBeGreaterThan(0);
    await hurry(page, 3);
    await settled(page, 3);
    await expect(page.locator('.wil-name[data-name="ridge"] .wil-word')).toBeVisible();
    await expect.poll(async () => (await at("ridge")).up).toBeGreaterThan(20);
  });

  /* ── Few names, and dots for the others ── */
  // what is written out at each step, and what is only a dot
  const WRITTEN = {
    1: [["faults", "thinned", "melt"], ["riftvalley"]],
    2: [["newcrust", "baremantle", "neck"], ["blocks", "caldera"]],
    3: [["ridge", "islands", "sediment"], ["shelf"]],
    4: [["slab", "trench", "arc", "ridge"], ["chamber", "dikes", "islands"]],
    5: [["slab", "terrane", "trench"], ["wedge", "arc", "chamber", "dikes"]],
    6: [["suture2", "root", "foreland"], ["pluton"]],
  };
  const nameOf = (page, id) => page.locator(`.wil-name[data-name="${id}"]`);
  // is its word seen, and its dot?
  const seenOf = (page, id) => nameOf(page, id).evaluate((e) => {
    const on = (el) => getComputedStyle(e).visibility === "visible" && Number(getComputedStyle(e).opacity) > 0.9 && Number(getComputedStyle(el).opacity) > 0.9;
    return [on(e.querySelector(".wil-word")), on(e.querySelector(".wil-dot"))];
  });
  // no hand on the model and no time running: the names are there again
  const still = (page) => expect.poll(() => page.evaluate(() => !document.querySelector(".wil-room").matches(".is-stirring") && getComputedStyle(document.querySelector(".wil-spots")).opacity)).toBe("1");

  test("at each step three or four names are written out, and the others are dots", async ({ page }) => {
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    for (const [i, [words, dots]] of Object.entries(WRITTEN)) {
      await hurry(page, Number(i));
      await settled(page, Number(i));
      await still(page);
      for (const id of words) await expect.poll(() => seenOf(page, id), id).toEqual([true, true]);
      for (const id of dots) await expect.poll(() => seenOf(page, id), id).toEqual([false, true]);
      // who listens to the page gets every one of them once: the words as they are, the dots as buttons
      const list = page.getByRole("list", { name: "Navn på modellen" });
      for (const id of words) { await expect(list.getByText(await nameOf(page, id).locator(".wil-word").textContent(), { exact: true })).toHaveAttribute("id", "wil-l-" + id); await expect(nameOf(page, id).locator(".wil-word")).not.toHaveAttribute("aria-hidden", /./); await expect(nameOf(page, id).getByRole("button")).toHaveCount(0); }
      for (const id of dots) await expect(list.getByRole("button", { name: await nameOf(page, id).locator(".wil-word").textContent(), exact: true })).toBeVisible();
      await expect(list.getByRole("button")).toHaveCount(dots.length);
    }
  });

  test("a dot says its name under the mouse, with the focus of the keyboard, and when it is pressed", async ({ page }) => {
    await open(page);
    await hurry(page, 2);
    await settled(page, 2);
    await still(page);
    const blocks = nameOf(page, "blocks").getByRole("button"), caldera = nameOf(page, "caldera").getByRole("button");
    await blocks.hover();
    await expect.poll(() => seenOf(page, "blocks")).toEqual([true, true]);
    await caldera.hover();
    await expect.poll(() => seenOf(page, "caldera")).toEqual([true, true]);
    await expect.poll(() => seenOf(page, "blocks")).toEqual([false, true]);      // (one at a time)
    // pressed, it stays; a press beside it takes it away
    await caldera.click();
    await page.mouse.move(700, 120);
    await page.waitForTimeout(400);
    expect(await seenOf(page, "caldera")).toEqual([true, true]);
    await page.mouse.click(700, 120);
    await expect.poll(() => seenOf(page, "caldera")).toEqual([false, true]);
    // the keyboard
    await page.locator(".wil-toggle").focus();
    await page.keyboard.press("Tab");
    for (let i = 0; i < 4 && !(await blocks.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(blocks).toBeFocused();
    await expect.poll(() => seenOf(page, "blocks")).toEqual([true, true]);
    await page.keyboard.press("Tab");
    await expect.poll(() => seenOf(page, "blocks")).toEqual([false, true]);
    // no dot without names
    await page.locator(".wil-toggle").click();
    await expect(blocks).toBeHidden();
    await expect.poll(() => seenOf(page, "blocks")).toEqual([false, false]);
  });

  test("a turn of the model can begin on a dot", async ({ page }) => {
    await open(page);
    await hurry(page, 2);
    await settled(page, 2);
    await still(page);
    const at = await nameOf(page, "blocks").getByRole("button").boundingBox();
    await page.mouse.move(at.x + 14, at.y + 14);
    await page.mouse.down();
    await page.mouse.move(at.x - 120, at.y + 14, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await wil(page, "orbit"))[0])).toBeGreaterThan(0.2);
    await still(page);
    expect(await seenOf(page, "blocks")).toEqual([false, true]);
  });

  for (const [w, h] of [[1440, 810], [1100, 700], [820, 1180], [700, 480]]) {
    test(`a dot is large enough to hit, and never under a word or a key (${w}x${h})`, async ({ page }) => {
      await open(page, [w, h]);
      await page.evaluate(() => document.fonts.ready);
      let dots = 0;
      for (const i of [1, 2, 3, 4, 5, 6]) {
        await hurry(page, i);
        await settled(page, i);
        await still(page);
        const found = await page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll(".wil-spot")].filter((e) => getComputedStyle(e).visibility === "visible" && !e.hidden);
          const others = [".wil-step.is-on", ".wil-toggle", ".wil-close", ".wil-foot"].map((q) => box(document.querySelector(".wil-room " + q)));
          return all.map((e) => {
            const r = box(e), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { id: e.parentNode.dataset.name, size: Math.min(r.width, r.height), free: !others.some((o) => Math.min(r.right, o.right) - Math.max(r.left, o.left) > 0.5 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 0.5), hit: hit === e };
          });
        });
        for (const d of found) expect(d, `step ${i + 1}`).toEqual({ id: d.id, size: 28, free: true, hit: true });
        dots += found.length;
      }
      expect(dots).toBeGreaterThan(2);
    });
  }

  test("seen from close by more names are written out", async ({ page }) => {
    await open(page);
    await hurry(page, 4);
    await settled(page, 4);
    await still(page);
    const many = () => page.locator(".wil-name:not(.wil-place):not(.is-dot) .wil-word:visible").count();
    await expect.poll(many).toBe(4);
    for (let i = 0; i < 3; i++) await page.keyboard.press("+");
    await expect.poll(many).toBeGreaterThan(4);
  });

  test("the names are almost gone while the model is turned or time runs, and come back", async ({ page }) => {
    await open(page);
    const seen = () => page.evaluate(() => Number(getComputedStyle(document.querySelector(".wil-spots")).opacity));
    await still(page);
    await page.mouse.move(800, 300);
    await page.mouse.down();
    expect(await seen()).toBe(1);          // (a mere press does nothing to them)
    await page.mouse.move(860, 300, { steps: 4 });
    await expect.poll(seen).toBeLessThan(0.15);
    await page.mouse.up();
    await still(page);
    await stop(page, 1).click();
    await expect.poll(seen).toBeLessThan(0.15);
    await settled(page, 1);
    await still(page);
    await page.keyboard.press("+");
    await expect.poll(seen).toBeLessThan(0.15);
    await still(page);
  });

  test("sediment is called just that", async ({ page }) => {
    await open(page);
    await expect(nameOf(page, "sediment").locator(".wil-word")).toHaveText("Sedimenter");
    const texts = await page.evaluate(() => JSON.parse(document.querySelector("#i18n-data").textContent));
    expect([texts.nb["wil.l.sediment"], texts.en["wil.l.sediment"]]).toEqual(["Sedimenter", "Sediment"]);
  });

  // the names of the old continent's layers and the two brackets, as they are seen
  const layersOf = (page) => page.evaluate(() => [...document.querySelectorAll(".wil-layer")].filter((e) => getComputedStyle(e).visibility === "visible" && Number(getComputedStyle(e).opacity) > 0.02).map((e) => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const line = e.querySelector(".wil-brace path");
    return { id: e.dataset.name, word: box(e.querySelector(".wil-word")), bracket: line && box(line) };
  }));
  // (the block glides to its place when the words have got their font)
  const atRest = async (page) => { let was = ""; await expect.poll(async () => { const now = JSON.stringify(await layersOf(page)), same = now === was; was = now; return same; }, { intervals: [250] }).toBe(true); };
  const cross = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;

  for (const [w, h] of [[1440, 900], [1280, 620], [1920, 1080], [1100, 700], [900, 560], [820, 1180]]) {
    for (const lang of ["nb", "en"]) {
      test(`the old continent (${w}x${h}, ${lang}): each name in its layer, and each bracket as high as what it stands for`, async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem("lang", l), lang);
        await open(page, [w, h]);
        await page.evaluate(() => document.fonts.ready);
        await expect.poll(async () => (await layersOf(page)).length).toBe(6);
        await atRest(page);
        const all = await layersOf(page), y = await wil(page, "layers"), of = (id) => all.find((n) => n.id === id), mid = (b) => (b.t + b.b) / 2;
        for (const [id, from, to] of [["uppercrust", 0, 1], ["lowercrust", 1, 2], ["mantle", 2, 3]]) {
          expect(Math.abs(mid(of(id).word) - (y[from] + y[to]) / 2), id).toBeLessThan(2);
          expect(of(id).bracket, id).toBe(null);
        }
        expect(mid(of("asthenosphere").word)).toBeGreaterThan(y[3]);
        for (const [id, foot] of [["crust", 2], ["lithosphere", 3]]) {
          const n = of(id);
          expect(Math.abs(n.bracket.t - y[0]), id).toBeLessThan(2);
          expect(Math.abs(n.bracket.b - y[foot]), id).toBeLessThan(2);
          expect(Math.abs(mid(n.word) - mid(n.bracket)), id).toBeLessThan(2);    // (its name at its point)
          expect(n.word.l - n.bracket.r, id).toBeGreaterThan(2);
          expect(n.word.l - n.bracket.r, id).toBeLessThan(14);
        }
        // from the left: the two kinds of crust, the crust, the lithosphere
        for (const id of ["uppercrust", "lowercrust", "mantle"]) expect(of(id).word.r, id).toBeLessThan(of("crust").bracket.l);
        expect(of("crust").word.r).toBeLessThan(of("lithosphere").bracket.l);
        // nothing lies on anything else
        const boxes = all.flatMap((n) => (n.bracket ? [n.word, n.bracket] : [n.word]).map((b) => ({ ...b, id: n.id })));
        for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) expect(cross(boxes[i], boxes[k]), `${boxes[i].id} / ${boxes[k].id}`).toBe(false);
        const others = await page.evaluate(() => [".wil-room .wil-step.is-on", ".wil-close", ".wil-toggle", ".wil-foot"].map((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, sel }; }));
        for (const b of boxes) {
          for (const o of others) expect(cross(b, o), `${b.id} / ${o.sel}`).toBe(false);
          expect(b.l >= 0 && b.t >= 0 && b.r <= w && b.b <= h, b.id).toBe(true);
        }
      });
    }
  }

  test("the names of the layers go before the continent has cracked, first the two kinds of crust", async ({ page }) => {
    await open(page);
    await expect.poll(async () => (await layersOf(page)).length).toBe(6);
    await page.evaluate(() => {
      window.__seen = new Set();
      (function look() { window.__seen.add([...document.querySelectorAll(".wil-layer")].filter((e) => getComputedStyle(e).visibility === "visible").map((e) => e.dataset.name).join(" ")); requestAnimationFrame(look); })();
    });
    await stop(page, 1).click();
    await settled(page, 1);
    expect(await layersOf(page)).toEqual([]);
    const seen = await page.evaluate(() => [...window.__seen]);
    expect(seen).toEqual(["uppercrust lowercrust mantle asthenosphere crust lithosphere", "mantle asthenosphere crust lithosphere", ""]);
    await stop(page, 0).click();
    await settled(page, 0);
    await expect.poll(async () => (await layersOf(page)).length).toBe(6);
  });

  test("where there is no room the names of the layers stay away, and never lie on each other", async ({ page }) => {
    await open(page);
    for (const [w, h] of [[1000, 420], [640, 400], [560, 700], [360, 640], [320, 480]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(600);
      await atRest(page);
      const all = await layersOf(page), boxes = all.flatMap((n) => (n.bracket ? [n.word, n.bracket] : [n.word]).map((b) => ({ ...b, id: n.id })));
      const y = await wil(page, "layers");
      for (let i = 0; i < boxes.length; i++) {
        for (let k = i + 1; k < boxes.length; k++) expect(cross(boxes[i], { ...boxes[k], t: boxes[k].t + 4, b: boxes[k].b - 4 }), `${w}x${h}: ${boxes[i].id} / ${boxes[k].id}`).toBe(false);
        expect(boxes[i].l >= 0 && boxes[i].r <= w, `${w}x${h}: ${boxes[i].id}`).toBe(true);
      }
      // a bracket that is seen is right
      for (const n of all) if (n.bracket) expect(Math.abs(n.bracket.b - y[n.id === "crust" ? 2 : 3]), `${w}x${h}: ${n.id}`).toBeLessThan(2);
    }
  });

  test("the places of the map open, go on to the next one and close", async ({ page }) => {
    await open(page);
    await expect(word(page, "village")).toBeHidden();
    await toMap(page);
    for (const id of PLACES) await expect(word(page, id)).toBeVisible();
    await word(page, "village").click();
    await expect(page.locator("#wil-village")).toBeVisible();
    await expect(page.locator("#wil-village h4")).toBeFocused();
    await expect(page.locator(".wil-panel:visible")).toHaveCount(1);
    await expect(page.locator(".wil-room .wil-step:visible")).toHaveCount(0);
    expect((await wil(page, "places")).slice(-1)[0]).toBe("village");
    await page.locator(".wil-next").click();
    await expect(page.locator("#wil-nappe")).toBeVisible();
    await expect(page.locator("#wil-village")).toBeHidden();
    // Escape closes the place first, and the focus is back on its name
    await page.keyboard.press("Escape");
    await expect(page.locator(".wil-panel:visible")).toHaveCount(0);
    expect((await wil(page, "places")).slice(-1)[0]).toBe(null);
    await expect(word(page, "nappe")).toBeFocused();
    await expect(page.locator(".wil-room")).toBeVisible();
    // ... but not when the reader has gone on to something else before the camera is home
    await word(page, "nappe").click();
    await page.evaluate(() => { window.__flight = 700; });
    await page.keyboard.press("Escape");
    await page.locator(".wil-close").focus();
    await expect(word(page, "nappe")).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator(".wil-close")).toBeFocused();
    await page.evaluate(() => { window.__flight = 0; });
    // from the last place "next" goes round to the first
    await word(page, "granite").click();
    await page.locator(".wil-next").click();
    await expect(page.locator("#wil-river")).toBeVisible();
    await page.locator(".wil-back").click();
    await expect(page.locator(".wil-panel:visible")).toHaveCount(0);
    // it closes when time goes on
    await word(page, "summit").click();
    await expect(page.locator("#wil-summit")).toBeVisible();
    await page.mouse.move(900, 300);
    await page.mouse.wheel(0, -200);
    await expect(page.locator(".wil-panel:visible")).toHaveCount(0);
    await settled(page, 6);
    expect((await wil(page, "places")).slice(-1)[0]).toBe(null);
    await page.keyboard.press("Escape");
    await shut(page);
  });

  test("the hint is there the first time, until the reader has found out", async ({ page }) => {
    await open(page, [1440, 900], true);
    const hint = page.locator(".wil-hint");
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(/Scroll for å la tiden gå/, { useInnerText: true });
    await page.keyboard.press("ArrowRight");
    await expect(hint).toBeHidden();
    await page.keyboard.press("Escape");
    await shut(page);
    await page.reload();
    await toBox(page);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await page.waitForTimeout(900);
    await expect(hint).toBeHidden();
  });

  test("everything changes language, in the box, the list and the model", async ({ page }) => {
    await open(page);
    const texts = () => page.evaluate(() => {
      const own = [...document.querySelectorAll("#wilson [data-i18n]")].map((e) => [e.dataset.i18n, e.textContent]);
      const labels = [...document.querySelectorAll("#wilson [data-i18n-aria-label]")].map((e) => [e.dataset.i18nAriaLabel, e.getAttribute("aria-label")]);
      return own.concat(labels);
    });
    const data = await page.evaluate(() => JSON.parse(document.getElementById("i18n-data").textContent));
    for (const [key, text] of await texts()) expect(text, key).toBe(data.nb[key]);
    await page.keyboard.press("Escape");
    await shut(page);
    await page.locator(".lang-toggle").first().click();
    const en = await texts();
    expect(en.length).toBeGreaterThan(100);
    for (const [key, text] of en) expect(text, key).toBe(data.en[key]);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    // (Pause is Pause in both)
    const same = Object.keys(data.nb).filter((k) => k.startsWith("wil.") && !/\.href$/.test(k) && data.nb[k] === data.en[k]);
    expect(same).toEqual(["wil.pause"]);
  });

  test("less motion: whole steps only, and nothing is drawn while the reader reads", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    expect(await wil(page, "reduced")).toBe(true);
    await page.mouse.move(800, 400);
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 30); await page.waitForTimeout(16); }
    await expect.poll(() => wil(page, "time")).toBeGreaterThanOrEqual(1);
    await page.keyboard.press("End");
    await settled(page, 7);
    await page.mouse.move(700, 350);
    await page.mouse.down();
    await page.mouse.move(900, 350, { steps: 4 });
    await page.mouse.up();
    expect((await wil(page, "times")).filter((t) => t !== Math.round(t))).toEqual([]);
    // Play goes on to the last step, the map
    await page.keyboard.press("ArrowLeft");
    await settled(page, 6);
    await page.keyboard.press("Space");
    await settled(page, 7);
    await expect(page.locator(".wil-room")).not.toHaveClass(/is-playing/);
    await page.waitForTimeout(500);
    const before = await wil(page, "frames");
    await page.waitForTimeout(500);
    expect(await wil(page, "frames")).toBe(before);
  });

  test("less motion asked for while it is open: the model comes again, at the same step", async ({ page }) => {
    await open(page);
    await stop(page, 4).click();
    await settled(page, 4);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => wil(page, "reduced")).toBe(true);
    await expect(page.locator(".wil-still")).toHaveAttribute("src", /wilson-4\.webp/);
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(await wil(page, "time")).toBe(4);
    expect(await wil(page, "gone")).toBe(1);
  });

  test("on a slow computer it draws with fewer pixels, and the model is a coarser one the next time", async ({ page }) => {
    // each frame takes as long as its number of pixels asks for, and never less than 45 ms
    await page.addInitScript(() => { window.__slow = 120; setInterval(() => { const q = window.__wil && window.__wil.quality; if (q && q.length) window.__slow = 45 + 75 * q[q.length - 1] ** 2; }, 20); });
    await open(page);
    expect(await wil(page, "tier")).toBe(await page.evaluate(() => (navigator.hardwareConcurrency < 4 ? "mid" : "high")));
    await page.locator(".wil-play").click();
    expect((await wil(page, "quality")).pop()).toBe(1);
    await expect.poll(async () => (await wil(page, "quality")).pop(), { timeout: 30000 }).toBe(0.5);
    await page.waitForTimeout(6000);
    await page.keyboard.press("Escape");
    await shut(page);
    expect(await wil(page, "gone")).toBe(1);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(["mid", "low"]).toContain(await wil(page, "tier"));
    expect(await wil(page, "made")).toBe(2);
  });

  test("before it is shown the model is measured: as many pixels as this computer can draw in time", async ({ page }) => {
    // (2 ms whatever the size, and 40 ms for all the pixels)
    await page.addInitScript(() => { window.__cost = (k) => 2 + 40 * k * k; });
    await open(page);
    const all = await wil(page, "quality");
    expect(all.slice(0, 2)).toEqual([0.5, 0.75]);
    expect(all.pop()).toBeCloseTo(Math.sqrt(11 / 40), 3);
    expect(await wil(page, "made")).toBe(1);
  });

  /* A screen of 120 pictures a second (here a test browser draws 60).
     weighed: what the model thinks a picture takes. takes: what it does take, in ms: a beat goes by without a picture while the last ones are not done. */
  const quickScreen = (page, weighed, { takes = 0, rate = 120 } = {}) => page.addInitScript(([weighed, takes, rate]) => {
    let now = 0, id = 0, done = 0, list = new Map();
    const drawn = () => (window.__wil ? window.__wil.frames : 0);
    window.__beats = 0; window.__stop = 0; window.__cost = new Function("k", "return " + weighed);
    window.requestAnimationFrame = (f) => { list.set(++id, f); return id; };
    window.cancelAnimationFrame = (id) => { list.delete(id); };
    setInterval(() => {
      now += 1000 / rate + window.__stop; window.__stop = 0; window.__beats++;
      if (done > now + 4) return;
      const due = [...list.values()], before = drawn();
      list = new Map();
      for (const f of due) f(now);
      if (drawn() > before) done = Math.max(done, now) + takes;
    }, 8);
  }, [weighed, takes, rate]);
  // how many of the screen's beats bring a picture while time runs
  const pace = async (page) => {
    const count = () => page.evaluate(() => [window.__beats, window.__wil.frames]), a = await count();
    await page.waitForTimeout(1500);
    const b = await count();
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const play = async (page) => { await open(page); await page.locator(".wil-play").click(); await page.waitForTimeout(1200); };

  test("a heavy model on a quick screen is drawn at every second beat, evenly", async ({ page }) => {
    await quickScreen(page, "2 + 10.5 * k * k");
    await play(page);
    expect(await pace(page)).toBeCloseTo(0.5, 1);
  });

  test("so is one that cannot quite follow a quick screen", async ({ page }) => {
    await quickScreen(page, "2 + 6 * k * k", { takes: 10 });
    await play(page);
    expect(await pace(page)).toBeCloseTo(0.5, 1);
  });

  test("a light model is drawn at every beat of a quick screen, also after a stop", async ({ page }) => {
    await quickScreen(page, "2 + 6 * k * k", { takes: 7 });
    await play(page);
    expect(await pace(page)).toBeGreaterThan(0.9);
    await page.evaluate(() => { window.__stop = 200; });
    expect(await pace(page)).toBeGreaterThan(0.9);
  });

  test("and at every beat of a screen of 100 pictures a second", async ({ page }) => {
    await quickScreen(page, "1 + 3 * k * k", { rate: 100 });
    await play(page);
    expect(await pace(page)).toBeGreaterThan(0.9);
  });

  test.describe("on a screen with two points to a px", () => {
    test.use({ deviceScaleFactor: 2 });
    // (2 ms whatever the size, and 40 ms for all the pixels: half of them each way while something moves)
    const heavy = (page) => page.addInitScript(() => { window.__mist = true; window.__cost = (k) => 2 + 40 * k * k; });

    test("the picture at rest has all the points of the screen, and the moving one as many as it can be drawn with", async ({ page }) => {
      await heavy(page);
      // a picture at rest takes long here, and nobody minds
      await page.addInitScript(() => { window.__calm = () => 90; window.__slowRest = 90; });
      await open(page, [1440, 810]);
      const resting = () => page.evaluate(() => window.__wil.rest.slice(-1)[0] || false);
      await expect.poll(resting).toBe(true);
      const quality = (await wil(page, "quality")).pop(), [live, calm] = await wil(page, "size");
      expect(quality).toBeCloseTo(Math.sqrt(11 / 40), 3);
      expect(live * live * 1440 * 810).toBeLessThan(3.21e6);
      expect(calm).toBe(2);
      // the hand on it: from the first picture that shows the turn it is the light one
      await page.evaluate(() => {
        const log = window.__wil;
        window.__first = null;
        (function look() { if (!window.__first && Math.abs(log.orbit[0]) > 0.001) window.__first = { resting: log.rest.slice(-1)[0], rests: log.rests }; requestAnimationFrame(look); })();
      });
      await page.mouse.move(800, 300);
      await page.mouse.down();
      await page.mouse.move(900, 300, { steps: 6 });
      await expect.poll(() => page.evaluate(() => window.__first)).toBeTruthy();
      const first = await page.evaluate(() => window.__first);
      expect(first.resting).toBe(false);
      expect(await resting()).toBe(false);          // (the hand still holds it)
      expect(await wil(page, "rests")).toBe(first.rests);
      await page.mouse.up();
      await expect.poll(resting).toBe(true);
      // the same while time runs, and for a place that is flown to
      await stop(page, 1).click();
      await expect.poll(resting).toBe(false);
      await settled(page, 1);
      await expect.poll(resting).toBe(true);
      // at rest it comes at a calm beat, and those slow pictures do not make it coarser
      const count = () => page.evaluate(() => [window.__wil.frames, window.__wil.rests]), before = await count();
      await page.waitForTimeout(3000);
      const after = await count(), n = after[0] - before[0];
      expect(n).toBeGreaterThan(5);
      expect(n).toBeLessThan(24);
      expect(after[1] - before[1]).toBe(n);
      expect((await wil(page, "quality")).pop()).toBe(quality);
      expect(await wil(page, "size")).toEqual([live, calm]);
    });

    test("a picture at rest that would take too long has fewer points", async ({ page }) => {
      await heavy(page);
      await page.addInitScript(() => { window.__calm = () => 250; });
      await open(page, [1440, 810]);
      const [live, calm] = await wil(page, "size"), quality = (await wil(page, "quality")).pop();
      expect(calm).toBeCloseTo(2 * Math.sqrt(100 / 250), 3);
      expect(calm).toBeGreaterThan(live * quality);
    });

    test("where all the points can be drawn in time there is one kind of picture", async ({ page }) => {
      await page.addInitScript(() => { window.__mist = true; });
      await open(page, [1440, 810]);
      const [live, calm] = await wil(page, "size");
      expect(calm).toBe(live);
      expect((await wil(page, "quality")).pop()).toBe(1);
    });
  });

  test("a model that is far too fine for this computer is made coarser at once, and for a week", async ({ page }) => {
    await page.addInitScript(() => { window.__cost = () => ({ high: 100, mid: 70, low: 30 })[window.__wil.tier]; });
    await open(page);
    expect(await wil(page, "tier")).toBe("low");
    expect(await wil(page, "made")).toBe(2);
    expect(await wil(page, "gone")).toBe(1);
    await expect(page.locator(".wil-canvas")).toHaveCount(1);
    await open(page);
    expect(await wil(page, "tier")).toBe("low");
    expect(await wil(page, "made")).toBe(1);
    await page.evaluate(() => { const at = localStorage.getItem("wilson-detail").split(" "); localStorage.setItem("wilson-detail", at[0] + " " + (at[1] - 8 * 864e5)); });
    await open(page);
    expect(await wil(page, "made")).toBe(2);
  });

  test("the drawing is lost while the model is made ready: the box plays the film", async ({ page }) => {
    await page.addInitScript(() => { window.__cost = () => NaN; });
    await visit(page);
    await page.locator(".wil-open").click();
    await expect(page.locator("#wilson")).toHaveClass(/is-film/, { timeout: 12000 });
    await shut(page);
    await expect(page.locator(".wil-how")).toBeFocused();
  });

  test("when the browser takes the drawing context, the picture stands in until the model is back", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await open(page);
    await stop(page, 3).click();
    await settled(page, 3);
    // (the reader is just turning it)
    await page.mouse.move(700, 300);
    await page.mouse.down();
    await page.mouse.move(740, 300, { steps: 3 });
    await page.evaluate(() => document.querySelector(".wil-canvas").dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    await page.mouse.move(800, 310, { steps: 3 });
    await page.mouse.up();
    await expect(page.locator(".wil-room")).not.toHaveClass(/is-ready/);
    await expect(page.locator(".wil-still")).toHaveAttribute("src", /wilson-3\.webp/);
    await expect(page.locator(".wil-room .wil-step.is-on h3")).toBeVisible();
    // it does not come back by itself here: a new canvas takes over, with a model that is easier to draw
    const tiers = ["high", "mid", "low"], first = tiers.indexOf(await wil(page, "tier"));
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/, { timeout: 12000 });
    expect(await wil(page, "made")).toBe(2);
    expect(await wil(page, "tier")).toBe(tiers[first + 1]);
    await settled(page, 3);
    // the second time it is too much for this graphics card: the box, and the film in it
    await page.evaluate(() => document.querySelector(".wil-canvas").dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    await shut(page);
    await expect(page.locator("#wilson")).toHaveClass(/is-film/);
    await expect(page.locator(".wil-how")).toBeFocused();
    await expect(page.locator(".wil-open")).toHaveText("Se videoen", { useInnerText: true });
    await page.waitForTimeout(5000);
    expect(await wil(page, "made")).toBe(2);
    expect(errors).toEqual([]);
  });

  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [667, 375], [844, 390], [820, 1180], [900, 560], [1100, 700], [1440, 900], [1920, 1080]]) {
    test(`fits a window of ${w}x${h}: nothing lies on anything else, large enough to read and to hit`, async ({ page }) => {
      await open(page, [w, h], true);
      const touch = w < 900 || h < 541;
      const seen = () => page.evaluate(() => {
        const list = (sel) => [...document.querySelectorAll(sel)].filter((e) => getComputedStyle(e).visibility === "visible" && e.offsetWidth).map((e) => {
          const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, what: (e.className + " " + e.textContent.trim().slice(0, 20)).trim() };
        });
        return {
          text: list(".wil-room .wil-step.is-on > *, .wil-room .wil-panel.is-on, .wil-go"), hint: list(".wil-hint"), keys: list(".wil-close, .wil-toggle, .wil-view, .wil-play"), line: list(".wil-line"),
          marks: list(".wil-stop-name").filter((b) => b.w > 2), places: list(".wil-place .wil-word"),
          small: [...document.querySelectorAll(".wil-room *")].filter((e) => e.children.length === 0 && e.textContent.trim() && getComputedStyle(e).visibility === "visible" && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.className),
          body: parseFloat(getComputedStyle(document.querySelector(".wil-room .wil-step.is-on .wil-what")).fontSize)
        };
      });
      const meets = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
      const inside = (b) => { expect(b.l, b.what).toBeGreaterThanOrEqual(-0.5); expect(b.r, b.what).toBeLessThanOrEqual(w + 0.5); expect(b.t, b.what).toBeGreaterThanOrEqual(0); expect(b.b, b.what).toBeLessThanOrEqual(h + 0.5); };
      const clear = (s) => {
        for (const b of [...s.text, ...s.hint, ...s.keys, ...s.marks, ...s.places, ...s.line]) inside(b);
        for (const t of [...s.text, ...s.hint]) for (const other of [...s.keys, ...s.line]) expect(meets(t, other), `${t.what} / ${other.what}`).toBe(false);
        for (let i = 0; i < s.keys.length; i++) for (let k = i + 1; k < s.keys.length; k++) expect(meets(s.keys[i], s.keys[k]), `${s.keys[i].what} / ${s.keys[k].what}`).toBe(false);
        for (let i = 1; i < s.marks.length; i++) expect(meets(s.marks[i - 1], s.marks[i]), s.marks[i].what).toBe(false);
      };
      // the first time: the hint too
      const first = await seen();
      clear(first);
      expect(first.hint.length).toBe(1);
      for (const t of first.text) expect(meets(t, first.hint[0]), `${t.what} / the hint`).toBe(false);
      // the step with the longest text, turned a little, so that every button is there
      const long = await page.locator(".wil-room .wil-step").evaluateAll((els) => els.map((e) => e.textContent.length).reduce((m, v, i, a) => (v > a[m] ? i : m), 0));
      await stop(page, long).evaluate((b) => b.click());
      await settled(page, long);
      await page.keyboard.press("+");
      await expect(page.locator(".wil-view")).toBeVisible();
      await page.waitForTimeout(500);
      const s = await seen();
      clear(s);
      expect(s.keys.length).toBe(4);
      for (const b of s.keys) expect(b.h, b.what).toBeGreaterThanOrEqual(40);
      expect(s.line[0].h).toBeGreaterThanOrEqual(44);
      expect(s.small).toEqual([]);
      expect(s.body).toBeGreaterThanOrEqual(h < 541 ? 15 : 16);
      // the map: every place's text fits, or can be scrolled
      await page.locator(".wil-view").click();
      await toMap(page);
      for (const id of PLACES) {
        await word(page, id).evaluate((b) => b.click());
        await expect(page.locator("#wil-" + id)).toBeVisible();
        await page.waitForTimeout(220);
        clear(await seen());
        const r = await page.locator("#wil-" + id).evaluate((e) => ({ fits: e.scrollHeight <= e.clientHeight + 1, scrolls: getComputedStyle(e).overflowY === "auto" }));
        expect(r.fits || r.scrolls, id).toBe(true);
        if (!touch && h > 600) expect(r.fits, id).toBe(true);
        await page.keyboard.press("Escape");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }

  test("a small window enlarged to 200 %: the text keeps clear of the buttons, and can be scrolled", async ({ page }) => {
    await open(page, [512, 300], true);
    await page.keyboard.press("+");        // (so that every button is there)
    for (const i of [4, 7]) {
      await stop(page, i).evaluate((b) => b.click());
      await settled(page, i);
      await page.waitForTimeout(600);
      const b = await page.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, what: e.className }; };
        return { text: box(document.querySelector(".wil-room .wil-step.is-on")), others: [...document.querySelectorAll(".wil-close, .wil-toggle, .wil-view, .wil-play, .wil-line")].filter((e) => e.offsetWidth && getComputedStyle(e).visibility === "visible").map(box) };
      });
      for (const o of b.others) {
        expect(Math.min(b.text.r, o.r) - Math.max(b.text.l, o.l) > 0.5 && Math.min(b.text.b, o.b) - Math.max(b.text.t, o.t) > 0.5, o.what).toBe(false);
        expect(o.l >= 0 && o.t >= 0 && o.r <= 512 && o.b <= 300, o.what).toBe(true);
      }
    }
    const end = () => page.locator(".wil-room .wil-step.is-on").evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
    await stop(page, 4).evaluate((b) => b.click());
    await settled(page, 4);
    expect(await end()).toBeGreaterThan(5);
    await page.keyboard.press("PageDown");
    await expect.poll(end).toBeLessThan(2);
    await page.mouse.move(150, 140);
    await page.mouse.wheel(0, -60);
    await expect.poll(end).toBeGreaterThan(5);
    expect(await step(page)).toBe("4");
  });

  for (const [w, h] of [[375, 667], [844, 390], [1440, 900]]) {
    test(`everything can be read even with nothing but snow behind it (${w}x${h})`, async ({ page }) => {
      test.setTimeout(90000);
      await page.addInitScript(() => { window.__paint = "#ffffff"; });
      await open(page, [w, h], true);
      const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const check = async (what) => {
        await page.waitForTimeout(900);
        const parts = await page.evaluate(() => [...document.querySelectorAll(".wil-room .wil-step.is-on > *, .wil-panel.is-on > *, .wil-go button, .wil-toggle span, .wil-view, .wil-close, .wil-play span, .wil-stop-name, .wil-hint span")]
          .filter((e) => getComputedStyle(e).visibility === "visible" && e.offsetWidth > 2 && !e.hidden).map((e) => {
            const range = document.createRange(); range.selectNodeContents(e);
            const r = range.getBoundingClientRect(), s = getComputedStyle(e);
            return { x: Math.floor(r.left), y: Math.floor(r.top), width: Math.ceil(r.width), height: Math.ceil(r.height), color: s.color.match(/[\d.]+/g).map(Number), what: e.className || e.parentNode.className || e.tagName };
          }));
        expect(parts.length).toBeGreaterThan(6);
        const style = await page.addStyleTag({ content: ".wil-room :is(h3, h4, p, a, span, button) { color: transparent !important; text-decoration-color: transparent !important; transition: none !important; } .wil-names { opacity: 0 !important; }" });
        const shot = await page.screenshot();
        const worst = await page.evaluate(async ([b64, parts]) => {
          const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
          return parts.map((p) => {
            const d = g.getImageData(p.x, p.y, p.width, p.height).data; let m = [0, 0, 0], best = -1;
            for (let k = 0; k < d.length; k += 4) { const s = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; if (s > best) { best = s; m = [d[k], d[k + 1], d[k + 2]]; } }
            return m;
          });
        }, [shot.toString("base64"), parts]);
        await style.evaluate((e) => e.remove());
        parts.forEach((p, i) => expect((lum(...p.color.slice(0, 3)) + 0.05) / (lum(...worst[i]) + 0.05), `${what}: ${p.what}, brightest spot behind it ${worst[i]}`).toBeGreaterThanOrEqual(4.5));
      };
      await check("the first time");
      await stop(page, 5).evaluate((b) => b.click());
      await settled(page, 5);
      await page.keyboard.press("+");
      await check("step 5");
      await toMap(page);
      await check("the map");
      await word(page, "nappe").evaluate((b) => b.click());
      await check("a place");
    });
  }

  test("nothing that has to be blended anew for every picture lies on the model", async ({ page }) => {
    await open(page, [1440, 900], true);
    const costly = () => page.evaluate(() => [...document.querySelectorAll(".wil-room, .wil-room *")].filter((e) => {
      const s = getComputedStyle(e);
      return s.visibility === "visible" && s.display !== "none" && (s.mixBlendMode !== "normal" || (s.maskImage || "none") !== "none" || s.filter !== "none" || (s.backdropFilter || "none") !== "none");
    }).map((e) => e.className));
    await expect.poll(costly).toEqual([]);
    await toMap(page);
    await word(page, "nappe").evaluate((b) => b.click());
    await page.waitForTimeout(500);
    expect(await costly()).toEqual([]);
    // while the model is fetched again, the shades lie on the picture of the step
    await page.evaluate(() => document.querySelector(".wil-canvas").dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    await expect(page.locator(".wil-still")).toBeVisible();
    await expect(page.locator(".wil-shade.is-on").first()).toBeVisible();
  });

  test("no errors on the way through", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
    await open(page);
    for (let i = 0; i < STEPS; i++) { await stop(page, i).click(); await page.waitForTimeout(250); }
    await page.setViewportSize({ width: 700, height: 1000 });
    await toMap(page);
    await word(page, "summit").click();
    await page.setViewportSize({ width: 1300, height: 760 });
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await shut(page);
    expect(errors).toEqual([]);
  });
});

test.describe("3D Wilson cycle: with a finger, on a tablet", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 744, height: 1000 }, screen: { width: 744, height: 1133 } });

  // a finger that moves over the model
  async function swipe(page, from, to, ms = 160) {
    const cdp = await page.context().newCDPSession(page), n = 8;
    const at = (k) => [{ x: from[0] + (to[0] - from[0]) * k, y: from[1] + (to[1] - from[1]) * k }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i / n) }); await page.waitForTimeout(ms / n); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  test("up moves time on, sideways turns, two fingers zoom", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("wilson", "known"));
    await visit(page);
    await page.locator(".wil-open").tap();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(await wil(page, "tier")).toBe("mid");
    await swipe(page, [200, 420], [204, 300]);
    await settled(page, 1);
    await swipe(page, [200, 300], [204, 420]);
    await settled(page, 0);
    expect(await wil(page, "orbit")).toEqual([0, 0]);
    await swipe(page, [100, 320], [300, 326]);
    await expect.poll(async () => (await wil(page, "orbit"))[0]).toBeLessThan(-0.5);
    expect((await wil(page, "orbit"))[1]).toBe(0);
    expect(await wil(page, "time")).toBe(0);
    const cdp = await page.context().newCDPSession(page);
    const two = (d) => [{ x: 372 - d, y: 400, id: 1 }, { x: 372 + d, y: 400, id: 2 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: two(40) });
    for (let d = 45; d <= 80; d += 5) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: two(d) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => wil(page, "zoom")).toBeCloseTo(2, 1);
    await expect(page.locator(".wil-view")).toBeVisible();
    await page.locator(".wil-view").tap();
    await expect.poll(() => wil(page, "zoom")).toBe(1);
  });
});

// Not every browser that runs the tests can play H.264, so a tiny grey film of
// the same length stands in: tests/wilson-film.webm.
const GREY = fs.readFileSync(path.join(__dirname, "wilson-film.webm"));
const greyFilm = (page) => page.route(FILM, (r) => {
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || "");
  if (!m) return r.fulfill({ contentType: "video/webm", body: GREY });
  const from = Number(m[1]), to = m[2] ? Number(m[2]) : GREY.length - 1;
  return r.fulfill({ status: 206, contentType: "video/webm", body: GREY.subarray(from, to + 1), headers: { "Accept-Ranges": "bytes", "Content-Range": `bytes ${from}-${to}/${GREY.length}` } });
});

// On a phone the box plays a film of the model, and the model itself stays away.
test.describe("3D Wilson cycle: on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 }, screen: { width: 390, height: 844 } });
  const film = (page) => page.locator(".wil-film"), button = (page) => page.locator(".wil-open");
  const sign = (page) => page.locator(".wil-sign-step").evaluate((e) => [...e.children].map((x) => x.textContent));
  const at = (page, t) => film(page).evaluate((f, t) => { f.currentTime = t; }, t);
  // almost at the end of the stand-in, which is a little longer than the film
  const toEnd = (page) => film(page).evaluate((f) => { f.currentTime = f.duration - 0.3; });

  async function onPhone(page, size) {
    const asked = [];
    page.on("request", (r) => { if (/wilson/.test(r.url())) asked.push(r.url().replace(/.*\//, "").replace(/\?.*/, "")); });
    await page.addInitScript(() => {
      window.__gl = 0;
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, o) { if (/webgl/.test(kind)) window.__gl++; return get.call(this, kind, o); };
    });
    await greyFilm(page);
    if (size) await page.setViewportSize({ width: size[0], height: size[1] });
    await page.goto(PAGE);
    await toBox(page);
    return asked;
  }

  test("the box plays the film in its place; the model is neither fetched nor drawn", async ({ page }) => {
    const asked = await onPhone(page);
    await expect(button(page)).toHaveText("Se videoen", { useInnerText: true });
    await expect(button(page)).not.toHaveAttribute("aria-haspopup");
    await expect(page.locator(".wil-how")).toHaveText(/^Dette er en video av modellen/, { useInnerText: true });
    await expect(film(page)).toBeHidden();
    await page.waitForTimeout(500);
    expect(asked).not.toContain("wilson-film.mp4");
    // the whole box is the button
    await page.locator(".wil-pictures").tap({ force: true });
    await expect(film(page)).toBeVisible();
    await expect.poll(() => film(page).evaluate((f) => f.currentTime)).toBeGreaterThan(0.2);
    const f = await film(page).evaluate((f) => ({ inline: f.playsInline, controls: f.controls, poster: /wilson-\d\.webp$/.test(f.poster), says: f.getAttribute("aria-label").length }));
    expect(f).toEqual({ inline: true, controls: true, poster: true, says: expect.any(Number) });
    expect(f.says).toBeGreaterThan(60);
    // it lies on the picture, as large as it, and the finger meets the film
    const b = await page.evaluate(() => {
      const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
      const r = document.querySelector(".wil-film").getBoundingClientRect();
      return { film: box(".wil-film"), pictures: box(".wil-pictures"), top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).className };
    });
    expect(b.film).toEqual(b.pictures);
    expect(b.top).toBe("wil-film");
    await expect(page.locator(".wil-room")).toBeHidden();
    expect(asked.filter((a) => /scene|land/.test(a))).toEqual([]);
    expect(await page.evaluate(() => [window.__gl, !!window.WilsonScene, history.state])).toEqual([0, false, null]);
  });

  test("the sign follows the film, and the button is Pause and Play", async ({ page }) => {
    await onPhone(page);
    await button(page).tap();
    await expect(button(page)).toHaveText("Pause", { useInnerText: true });
    const high = await page.locator(".wil-frame").evaluate((e) => e.offsetHeight);
    await button(page).tap();
    await expect(button(page)).toHaveText("Spill av", { useInnerText: true });
    expect(await film(page).evaluate((f) => f.paused)).toBe(true);
    const data = await page.evaluate(() => JSON.parse(document.getElementById("i18n-data").textContent)), nb = data.nb, en = data.en;
    const starts = await film(page).evaluate((f) => f.dataset.steps.split(" ").map(Number));
    expect(starts.length).toBe(STEPS + 1);
    for (let i = 1; i <= STEPS; i++) expect(starts[i]).toBeGreaterThan(starts[i - 1] + 1);
    for (let i = 0; i < STEPS; i++) {
      await at(page, starts[i] + 0.1);
      await expect.poll(() => sign(page)).toEqual([nb[`wil.s${i}.name`], nb[`wil.s${i}.time`]]);
    }
    // at the end it goes down to the village, which is a place and has no time
    await at(page, starts[STEPS] + 0.1);
    await expect.poll(() => sign(page)).toEqual([nb["wil.p.village.name"], "\u00a0"]);
    expect(await page.locator(".wil-frame").evaluate((e) => e.offsetHeight)).toBe(high);
    await page.locator(".lang-toggle").first().tap();
    await expect.poll(() => sign(page)).toEqual([en["wil.p.village.name"], "\u00a0"]);
    await expect(button(page)).toHaveText("Play", { useInnerText: true });
    // and back again
    await at(page, starts[2] + 0.5);
    await expect.poll(() => sign(page)).toEqual([en["wil.s2.name"], en["wil.s2.time"]]);
    // nothing on the page moves when the film starts or stops
    expect(await page.locator(".wil-frame").evaluate((e) => e.offsetHeight)).toBe(high);
  });

  test("where the film fills the screen, the same words are written on it", async ({ page }) => {
    await onPhone(page);
    await button(page).tap();
    const tracks = () => film(page).evaluate((f) => [...f.textTracks].map((t) => [t.kind, t.language, t.mode, t.cues ? t.cues.length : 0]));
    expect(await tracks()).toEqual([["subtitles", "nb", "hidden", STEPS + 1]]);
    expect(await film(page).evaluate((f) => f.textTracks[0].cues[1].text)).toBe("Kontinentet sprekker\nEtter rundt 20 millioner år");
    // what an iPhone tells the page then
    const large = (on) => film(page).evaluate((f, on) => { Object.defineProperty(f, "webkitDisplayingFullscreen", { value: on, configurable: true }); f.dispatchEvent(new Event(on ? "webkitbeginfullscreen" : "webkitendfullscreen")); }, on);
    await large(true);
    expect((await tracks())[0][2]).toBe("showing");
    // it ends there: the box waits until the reader is back in the page
    await toEnd(page);
    await expect.poll(() => film(page).evaluate((f) => f.ended)).toBe(true);
    await page.waitForTimeout(1500);
    await expect(film(page)).toBeVisible();
    await large(false);
    expect((await tracks())[0][2]).toBe("hidden");
    await expect(film(page)).toBeHidden();
  });

  test("when it has ended, the box shows the mountains and can play it again", async ({ page }) => {
    const asked = await onPhone(page);
    await button(page).tap();
    await expect.poll(() => film(page).evaluate((f) => f.currentTime)).toBeGreaterThan(0);
    await toEnd(page);
    await expect(film(page)).toBeHidden({ timeout: 8000 });
    await expect(button(page)).toHaveText("Se videoen", { useInnerText: true });
    await expect(page.locator(".wil-pictures img").last()).toHaveAttribute("src", /wilson-7\.webp/);
    expect((await sign(page))[0]).toBe("Fjellkjeden");
    // and the pictures go on
    await expect.poll(async () => (await sign(page))[0], { timeout: 9000 }).toBe("Et gammelt kontinent");
    await button(page).tap();
    await expect(film(page)).toBeVisible();
    await expect.poll(() => film(page).evaluate((f) => !f.paused && f.currentTime > 0 && f.currentTime < 5)).toBe(true);
    expect(await film(page).evaluate((f) => f.textTracks.length)).toBe(1);
    expect(asked.filter((a) => /film/.test(a)).length).toBeGreaterThan(0);
  });

  test("the film carries the version mark of the deploy", async ({ page }) => {
    const asked = [];
    page.on("request", (r) => { if (/film/.test(r.url())) asked.push(r.url().replace(/.*\//, "")); });
    await page.route("**" + PAGE, async (r) => {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: (await res.text()).replace(/((href|src)="assets\/(css|js)\/[A-Za-z0-9_-]+\.(css|js))"/g, '$1?v=abc123"') });
    });
    await onPhone(page);
    await button(page).tap();
    await expect.poll(() => asked[0]).toBe("wilson-film.mp4?v=abc123");
  });

  test("the steps can be read under it", async ({ page }) => {
    await onPhone(page);
    const more = page.locator(".wil-read summary");
    await expect(more).toHaveText("Les om hvert steg");
    expect((await more.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(0);
    await expect(page.locator(".wil-nogl:visible")).toHaveCount(0);
    const short = await page.locator("#wilson").evaluate((e) => e.offsetHeight);
    expect(short).toBeLessThan(1500);
    await more.tap();
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(STEPS);
    await expect(page.locator(".wil-list .wil-panel:visible")).toHaveCount(PLACES.length);
    await more.tap();
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(0);
  });

  test("a film that cannot be played: a note, and the steps as text", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await onPhone(page);
    await page.unroute(FILM);
    await page.route(FILM, (r) => r.fulfill({ status: 404, body: "" }));
    await button(page).tap();
    await expect(page.locator(".wil-nofilm")).toBeVisible();
    await expect(page.locator(".wil-nofilm")).toBeFocused();
    await expect(page.locator(".wil-nogl:visible")).toHaveCount(1);
    await expect(film(page)).toBeHidden();
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(STEPS);
    await expect(button(page)).toHaveText("Se videoen", { useInnerText: true });
    expect(errors).toEqual([]);
  });

  for (const [w, h] of [[320, 454], [375, 553], [430, 740], [568, 320], [844, 340]]) {
    test(`fits a phone of ${w}x${h}`, async ({ page }) => {
      await onPhone(page, [w, h]);
      await button(page).tap();
      await expect(film(page)).toBeVisible();
      const b = await page.evaluate(() => {
        const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
        return { film: box(".wil-film"), sign: box(".wil-sign-step"), button: box(".wil-open"), frame: box(".wil-frame"), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, nav: document.querySelector("nav").offsetHeight };
      });
      expect(b.over).toBeLessThanOrEqual(0);
      // the film is all in sight at once, with its words and its button under it
      expect(b.film.h).toBeLessThanOrEqual(h - b.nav);
      expect(b.film.h).toBeGreaterThan(150);
      expect(b.sign.t).toBeGreaterThanOrEqual(b.film.b);
      expect(b.button.t).toBeGreaterThanOrEqual(b.film.b);
      expect(b.sign.r <= b.button.l || b.sign.b <= b.button.t).toBe(true);
      expect(b.button.h).toBeGreaterThanOrEqual(44);
      expect(b.button.r).toBeLessThanOrEqual(b.frame.r);
    });
  }

  test("the film itself: H.264, its index first so that it starts at once, and as long as the page thinks", async ({ page }) => {
    const file = fs.readFileSync(path.join(__dirname, "..", "assets", "3d", "wilson-film.mp4"));
    const boxes = [];
    for (let i = 0; i < file.length;) { const n = file.readUInt32BE(i); boxes.push(file.toString("latin1", i + 4, i + 8)); expect(n).toBeGreaterThan(7); i += n; }
    expect(boxes.indexOf("moov")).toBeGreaterThan(0);
    expect(boxes.indexOf("moov")).toBeLessThan(boxes.indexOf("mdat"));
    expect(file.includes("avc1")).toBe(true);
    expect(file.length).toBeLessThan(8e6);
    // its length, from the movie header
    const head = file.indexOf("mvhd") + 4, seconds = file.readUInt32BE(head + 16) / file.readUInt32BE(head + 12);
    await page.goto(PAGE);
    const length = await film(page).evaluate((f) => Number(f.dataset.length));
    expect(seconds - length).toBeGreaterThanOrEqual(0);
    expect(seconds - length).toBeLessThan(0.2);
    const starts = await film(page).evaluate((f) => f.dataset.steps.split(" ").map(Number));
    expect(starts[STEPS]).toBeLessThan(seconds);
  });
});

test.describe("3D Wilson cycle: without the model", () => {
  const film = (page) => page.locator(".wil-film");
  // the box plays the film instead, as on a phone, and the line under it says why
  const FAILED = "Modellen ville ikke starte på denne maskinen, så her er den som video.", NO3D = "Nettleseren viser ikke 3D akkurat nå, så her er modellen som video.";
  const isFilm = async (page, why = FAILED) => {
    await expect(page.locator("#wilson")).not.toHaveClass(/is-live/);
    await expect(page.locator("#wilson")).toHaveClass(/is-film/);
    await expect(page.locator(".wil-room")).toBeHidden();
    await expect(page.locator(".wil-open")).toBeVisible();
    await expect(page.locator(".wil-open")).toHaveText("Se videoen", { useInnerText: true });
    expect((await page.locator(".wil-how").innerText()).startsWith(why)).toBe(true);
    // where the browser says no to all 3D, trying again would do nothing
    await expect(page.locator(".wil-again")).toBeVisible({ visible: why === FAILED });
    await expect(page.locator(".wil-pictures img").first()).toBeVisible();
    await expect(page.locator(".wil-nogl:visible")).toHaveCount(0);
    // the steps can be read under it
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(0);
    await page.locator(".wil-read summary").click();
    await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(STEPS);
    await expect(page.locator(".wil-list .wil-panel:visible")).toHaveCount(PLACES.length);
    await page.locator(".wil-read summary").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  };
  const plays = async (page) => {
    await page.locator(".wil-open").click();
    await expect(film(page)).toBeVisible();
    await expect.poll(() => film(page).evaluate((f) => f.currentTime)).toBeGreaterThan(0.2);
    await expect(page.locator(".wil-room")).toBeHidden();
    await expect(page.locator(".wil-open")).toHaveText("Pause", { useInnerText: true });
  };

  test("a browser without WebGL 2 plays the film", async ({ page }) => {
    await page.addInitScript(() => { delete window.WebGL2RenderingContext; });
    await greyFilm(page);
    await visit(page, [1280, 720]);
    await isFilm(page, NO3D);
    await plays(page);
  });

  test("a graphics card that cannot give a drawing: the film too, before the button is seen", async ({ page }) => {
    await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { return kind === "webgl2" ? null : get.call(this, kind, o); }; });
    await greyFilm(page);
    await visit(page, [1440, 900]);
    await isFilm(page, NO3D);
    await plays(page);
    // back and forward in the history while it plays: nothing opens or closes
    await page.evaluate(() => { history.pushState(null, "", "#tidsskala"); history.back(); });
    await page.waitForTimeout(300);
    await expect(film(page)).toBeVisible();
    await expect(page.locator(".wil-room")).toBeHidden();
  });

  const failures = {
    "the drawing cannot start": (page) => page.route(ENGINE, (r) => r.fulfill({ contentType: "text/javascript", body: "window.WilsonScene = { create: function () { return Promise.resolve(null); } };" })),
    "the drawing's script is missing": (page) => page.route(ENGINE, (r) => r.fulfill({ status: 404, body: "" })),
    "the land's file is missing": (page) => page.route(LAND, (r) => r.fulfill({ status: 404, body: "" })),
    "the line breaks": (page) => page.route(LAND, (r) => r.abort()),
  };
  for (const [what, breakIt] of Object.entries(failures)) {
    test(`when ${what}, the box closes again and plays the film instead`, async ({ page }) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await standIn(page);
      await breakIt(page);
      await greyFilm(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(PAGE);
      await toBox(page);
      await page.locator(".wil-open").click();
      await expect(page.locator("#wilson")).not.toHaveClass(/is-live/);
      await shut(page);
      await expect(page.locator(".wil-how")).toBeFocused();
      await expect(page.locator(".wil-how")).toBeInViewport({ ratio: 1 });
      await isFilm(page);
      expect(await page.evaluate(() => [history.state, document.documentElement.className.includes("wil-held")])).toEqual([null, false]);
      await plays(page);
      expect(errors).toEqual([]);
    });
  }

  test("after a failure the reader can try the model once more, and gets the lightest one", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__cost = () => (window.__wil.made === 1 ? NaN : 4);
      // (the stand-in draws flat; the page asks its canvas if there is 3D at all)
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, o) { return kind === "webgl2" && this.className === "wil-canvas" ? {} : get.call(this, kind, o); };
    });
    await greyFilm(page);
    await visit(page, [1440, 900]);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-how")).toBeFocused();
    await isFilm(page);
    // (also while the film runs, and with the keyboard)
    await plays(page);
    await page.locator(".wil-how").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator(".wil-again")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    expect(await wil(page, "made")).toBe(2);
    expect(await wil(page, "tier")).toBe("low");
    await expect(film(page)).toBeHidden();
    await page.keyboard.press("Escape");
    await shut(page);
    // the box is the model's again
    await expect(page.locator("#wilson")).toHaveClass(/is-live/);
    await expect(page.locator("#wilson")).not.toHaveClass(/is-film/);
    await expect(page.locator(".wil-open")).toBeFocused();
    await expect(page.locator(".wil-open")).toHaveText("Åpne modellen", { useInnerText: true });
    await expect(page.locator(".wil-open")).toHaveAttribute("aria-haspopup", "dialog");
    await expect(page.locator(".wil-how")).toHaveText(/^I modellen kan du/, { useInnerText: true });
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/);
    await expect(film(page)).toBeHidden();
    expect(await wil(page, "made")).toBe(2);
    expect(errors).toEqual([]);
  });

  test("a model that fails twice: the film again, and a word about it when the browser has turned 3D off", async ({ page }) => {
    await page.addInitScript(() => {
      window.__cost = () => NaN;
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, o) { return kind === "webgl2" && window.__refuses ? null : get.call(this, kind, o); };
    });
    await greyFilm(page);
    await visit(page, [390, 844]);
    await page.locator(".wil-open").click();
    await isFilm(page);
    await page.locator(".wil-again").click();
    await expect.poll(() => wil(page, "made")).toBe(2);
    await expect(page.locator("#wilson")).toHaveClass(/is-film/);
    await isFilm(page);
    await plays(page);
    await page.evaluate(() => { window.__refuses = true; });
    await page.locator(".wil-again").click();
    await expect(page.locator(".wil-how")).toBeFocused();
    await isFilm(page, NO3D);
    expect(await wil(page, "made")).toBe(2);
    await plays(page);
  });

  test("on paper the steps are a list", async ({ page }) => {
    await visit(page, [1024, 800]);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".wil-list .wil-step").nth(5)).toBeVisible();
    await expect(page.locator(".wil-open")).toBeHidden();
    await expect(page.locator(".wil-pictures img").first()).toBeVisible();
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });
    test("the steps are a list", async ({ page }) => {
      await page.goto(PAGE);
      await expect(page.locator(".wil-room")).toBeHidden();
      await expect(page.locator(".wil-open")).toBeHidden();
      await expect(page.locator(".wil-how")).toBeHidden();
      await expect(page.locator(".wil-pictures img").first()).toBeVisible();
      await expect(page.locator(".wil-nogl:visible")).toHaveCount(1);
      await expect(page.locator(".wil-nogl:visible")).toHaveText(/Her er stegene som tekst/);
      await expect(page.locator(".wil-list .wil-step:visible")).toHaveCount(STEPS);
      await expect(page.locator(".wil-list .wil-panel:visible")).toHaveCount(PLACES.length);
      // an ordinary list: one under the other
      const boxes = await page.locator(".wil-list .wil-step, .wil-list .wil-panel").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }));
      for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1]);
    });
  });
});

test.describe("3D Wilson cycle: the real model", () => {
  const look = async (page) => {
    const shot = await page.screenshot({ clip: { x: 260, y: 110, width: 360, height: 200 } });
    return page.evaluate(async (b64) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = document.createElement("canvas"); c.width = 36; c.height = 20;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0, 36, 20);
      return [...g.getImageData(0, 0, 36, 20).data].filter((_, i) => i % 4 !== 3);
    }, shot.toString("base64"));
  };
  const spread = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
  const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  const start = async (page) => {
    // (small and coarse, as it may be drawn without a graphics card)
    await page.addInitScript(() => { localStorage.setItem("wilson", "known"); localStorage.setItem("wilson-detail", "2 " + Date.now()); });
    await page.setViewportSize({ width: 640, height: 400 });
    await page.goto(PAGE);
    const can = await page.evaluate(() => { const c = document.createElement("canvas").getContext("webgl2"); if (!c) return false; c.getExtension("WEBGL_lose_context")?.loseContext(); return true; });
    test.skip(!can, "this browser has no WebGL 2");
    await toBox(page, 20);
    await page.locator(".wil-open").click();
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/, { timeout: 90000 });
  };
  const rests = (page, i) => expect.poll(() => page.locator(".wil-knob").evaluate((e) => (new DOMMatrix(getComputedStyle(e).transform).e / e.offsetWidth) * 7), { timeout: 90000 }).toBeCloseTo(i, 1);

  test("draws a scene that changes from step to step, without errors", async ({ page }) => {
    test.setTimeout(240000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && /3D model|WebGL.*(error|invalid)/i.test(m.text()))) errors.push(m.text()); });
    await start(page);
    const pictures = [];
    for (const i of [0, 3, 7]) {
      await stop(page, i).evaluate((b) => b.click());
      await rests(page, i);
      await page.waitForTimeout(2500);
      pictures.push(await look(page));
    }
    for (const p of pictures) expect(spread(p)).toBeGreaterThan(8);
    expect(apart(pictures[0], pictures[1])).toBeGreaterThan(6);
    expect(apart(pictures[1], pictures[2])).toBeGreaterThan(6);
    await expect(page.locator(".wil-place .wil-word:visible").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  // the engine alone, on a page without the rest
  const engine = async (page) => {
    await page.goto("/404.html");
    await page.addScriptTag({ url: "/assets/js/wilson-scene.js" });
  };

  /* Chrome on Windows (152 and later) refuses a program that looks up v[i] in
     a vector when i is a variable, if one of the vectors comes from a block of
     uniforms and another does not. The first drawing with it takes the whole
     graphics process down: a white window, and no model. (An array is fine.) */
  test("no program looks up a number in a vector by a variable", async ({ page }) => {
    await engine(page);
    const texts = await page.evaluate(async () => {
      const texts = [], data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer();
      // a graphics card that takes every program, and then says that none of them works
      const says = { shaderSource: (s, t) => { texts.push(t); }, getExtension: () => gl, isContextLost: () => false, getProgramParameter: (p, what) => what === "COMPLETION_STATUS_KHR", getAttachedShaders: () => [] };
      const gl = new Proxy({}, { get: (_, k) => says[k] || (/^[A-Z0-9_]+$/.test(k) ? k : () => ({})) });
      await window.WilsonScene.create({ getContext: () => gl, addEventListener() {} }, { data, tier: "low" });
      return texts;
    });
    expect(texts.length).toBeGreaterThan(40);
    const found = new Set();
    for (const text of texts) {
      const code = text.replace(/\/\/.*/g, "");
      for (const at of code.matchAll(/([\w)\]]+)\s*\[([^\[\]]+)\]/g)) {
        if (/^\s*\d+\s*$/.test(at[2])) continue;
        // where the name was last declared before this: as a list, or as something else
        const said = /^[a-zA-Z_]\w*$/.test(at[1]) && [...code.slice(0, at.index).matchAll(new RegExp(`\\b(?:float|u?int|bool|[biu]?vec[234]|mat[234])\\s+(?:[^;{}]*,\\s*)?${at[1]}\\b\\s*(\\[?)`, "g"))].pop();
        const declares = new RegExp(`(?:float|int|vec[234]|mat[234])\\s+$`).test(code.slice(0, at.index));
        if (!declares && !(said && said[1])) found.add(at[0]);
      }
    }
    expect([...found]).toEqual([]);
  });

  test("a drawing surface that is taken away while the model is made ready, and given back at once, is not taken for a model", async ({ page }) => {
    test.setTimeout(240000);
    await engine(page);
    const made = await page.evaluate(async () => {
      const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2"), lose = gl && gl.getExtension("WEBGL_lose_context");
      if (!lose) return "skip";
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setTimeout(() => lose.restoreContext(), 0); });
      const data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer();
      let lost = 0;
      const scene = await window.WilsonScene.create(canvas, { data, tier: "low", reduced: true, told: () => { if (!lost++) lose.loseContext(); } });
      return [lost > 0, scene];
    });
    test.skip(made === "skip", "this browser has no WebGL 2");
    expect(made).toEqual([true, null]);
  });

  test("prints the ground under the words that the page asks for", async ({ page }) => {
    test.setTimeout(240000);
    await engine(page);
    const off = await page.evaluate(async () => {
      const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2");
      if (!gl) return "skip";
      const data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer(), scene = await window.WilsonScene.create(canvas, { data, tier: "low", reduced: true, told() {} });
      const W = 160, H = 100, look = () => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
      // the mountains with their snow, without a word on them
      scene.resize(W, H, 1); scene.time(7); scene.still(); scene.frame(0);
      const bare = look();
      // four fields: as it was, darker, under the first ceiling, under the second (the top row of the map is the top of the picture)
      const map = new Uint8Array([255, 0, 0, 0, 148, 0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0]);
      scene.veil(map, 2, 2, true);
      const now = look(), dark = [8, 10, 13], one = [94, 94, 98], two = [112, 112, 118];
      let off = 0, bright = 0;
      for (const [x0, y0, field] of [[0, 75, 0], [120, 75, 1], [0, 0, 2], [120, 0, 3]]) for (let y = y0; y < y0 + 25; y++) for (let x = x0; x < x0 + 40; x++) for (let k = 0; k < 3; k++) {
        const i = (y * W + x) * 4 + k, was = bare[i], should = [was, dark[k] + (was - dark[k]) * 148 / 255, Math.min(was, one[k]), Math.min(was, two[k])][field];
        off = Math.max(off, Math.abs(now[i] - should)); if (field > 1 && was > 130) bright++;
      }
      return { off, bright: bright > 200, error: gl.getError() };
    });
    test.skip(off === "skip", "this browser has no WebGL 2");
    expect(off.off).toBeLessThanOrEqual(2);
    expect(off.bright).toBe(true);
    expect(off.error).toBe(0);
  });

  test("the picture at rest is the same one, only sharper, and nothing has to be made when it changes", async ({ page }) => {
    test.setTimeout(240000);
    await engine(page);
    const seen = await page.evaluate(async () => {
      const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2");
      if (!gl) return "skip";
      const data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer(), scene = await window.WilsonScene.create(canvas, { data, tier: "low", told() {} });
      let made = 0;
      for (const k of ["texStorage2D", "renderbufferStorageMultisample", "bufferData"]) { const was = gl[k]; gl[k] = function (...a) { made++; return was.apply(gl, a); }; }
      scene.resize(480, 270, 1, 2); scene.quality(0.5); scene.insets(20, 0, 20, 0); scene.time(1); scene.still();
      const W = 960, H = 540, look = (now, rest) => {
        made = 0; scene.rest(rest); scene.frame(now);
        const size = [canvas.width, canvas.height], p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p);
        let sum = 0, fine = 0; const fields = new Array(36).fill(0), cells = new Array(36).fill(0);
        for (let y = 0; y < H; y++) for (let x = 1; x < W; x++) { const i = (y * W + x) * 4, k = Math.floor(y / 90) * 6 + Math.floor(x / 160); sum += p[i + 1]; fields[k] += p[i + 1]; cells[k]++; fine += Math.abs(p[i + 1] - p[i - 3]); }
        return { size, made, mean: sum / W / H, fine: fine / W / H, fields: fields.map((v, k) => v / cells[k]), error: gl.getError() };
      };
      look(1000, false); look(1000, true);
      return { moving: look(1000, false), first: look(1010, true), rest: look(1400, true), again: look(1410, false) };
    });
    test.skip(seen === "skip", "this browser has no WebGL 2");
    for (const k in seen) expect([...seen[k].size, seen[k].made, seen[k].error], k).toEqual([960, 540, 0, 0]);
    const { moving, first, rest } = seen;
    expect(rest.fine).toBeGreaterThan(moving.fine * 1.2);
    // it grows out of the last one
    expect(first.fine).toBeGreaterThan(moving.fine * 1.01);
    expect(first.fine).toBeLessThan(rest.fine);
    // as bright, and in the same place
    expect(Math.abs(rest.mean - moving.mean)).toBeLessThan(1);
    rest.fields.forEach((v, k) => expect(Math.abs(v - moving.fields[k]), "field " + k).toBeLessThan(10));
  });

  test("the layers of the old continent are where it says they are, from every side", async ({ page }) => {
    test.setTimeout(240000);
    await engine(page);
    const views = await page.evaluate(async () => {
      const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2");
      if (!gl) return "skip";
      const data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer(), scene = await window.WilsonScene.create(canvas, { data, tier: "low", reduced: true, told() {} });
      const W = 960, H = 600, p = new Uint8Array(W * H * 4), cut = { x: [], y: [] }, views = [];
      scene.resize(W, H, 1); scene.insets(0, 0, 80, 0); scene.time(0);
      for (const yaw of [0, 0.6, 1.2, -1]) {
        scene.orbit(yaw, 0); scene.still(); scene.frame(0);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p);
        scene.section(-30, cut);
        // red, and how much more of it than green, between two heights right down through the layers there
        const look = (from, to) => {
          let red = 0, more = 0, n = 0;
          for (let y = Math.round(from); y <= to; y++) for (let k = -3; k <= 3; k++) {
            const i = ((H - 1 - y) * W + Math.round(cut.x[0] + (cut.x[3] - cut.x[0]) * (y - cut.y[0]) / (cut.y[3] - cut.y[0])) + k) * 4;
            red += p[i]; more += p[i] - p[i + 1]; n++;
          }
          return { red: red / n, more: more / n };
        };
        const y = cut.y;
        views.push({ yaw, on: cut.on, parts: cut.parts, rising: y.every((v, i) => !i || v > y[i - 1] + 5), lighter: look(y[0] + 8, y[1] - 8).red / look(y[1] + 8, y[2] - 8).red,
          moho: look(y[2] - 9, y[2] - 3).more - look(y[2] + 3, y[2] + 9).more, foot: look(y[3] + 3, y[3] + 9).more - look(y[3] - 9, y[3] - 3).more });
      }
      scene.orbit(0, 0); scene.time(1); scene.still(); scene.frame(0);
      return { views, later: scene.section(0, cut).on };
    });
    test.skip(views === "skip", "this browser has no WebGL 2");
    for (const v of views.views) {
      expect([v.on, v.parts, v.rising], `turned by ${v.yaw}`).toEqual([1, 1, true]);
      expect(v.lighter, `turned by ${v.yaw}: the upper crust is lighter`).toBeGreaterThan(1.1);
      expect(v.moho, `turned by ${v.yaw}: brown crust over green mantle`).toBeGreaterThan(5);
      expect(v.foot, `turned by ${v.yaw}: green mantle over red`).toBeGreaterThan(8);
    }
    expect(views.later).toBe(0);
  });

  test("each step has its own names, and the page has a word for all of them", async ({ page }) => {
    test.setTimeout(240000);
    await page.goto(PAGE);
    const words = await page.locator(".wil-name:not(.wil-place)").evaluateAll((els) => els.map((e) => e.dataset.name));
    await engine(page);
    const seen = await page.evaluate(async (words) => {
      const canvas = document.createElement("canvas");
      if (!canvas.getContext("webgl2")) return "skip";
      const data = await (await fetch("/assets/3d/wilson-land.bin")).arrayBuffer(), scene = await window.WilsonScene.create(canvas, { data, tier: "low", reduced: true, told() {} });
      scene.resize(320, 200, 1); scene.insets(0, 0, 0, 0);
      return [2, 3, 4, 5].map((t) => {
        scene.time(t); scene.still(); scene.frame(0);
        return words.map((id) => { const at = { on: 0 }; scene.anchor(id, at); return { id, on: at.on, x: at.x, y: at.y }; }).filter((n) => n.on > 0.99).sort((a, b) => a.x - b.x);
      });
    }, words);
    test.skip(seen === "skip", "this browser has no WebGL 2");
    const [narrow, wide, sinks, closes] = seen.map((s) => s.map((n) => n.id));
    // the narrow sea, from left to right: the crust thins, the new floor, bare mantle and the blocks of the other side
    expect(narrow.filter((id) => id !== "caldera")).toEqual(["neck", "newcrust", "baremantle", "blocks"]);
    expect(narrow).toContain("caldera");           // (what became of the volcanoes beside the rift)
    expect([...wide].sort()).toEqual(["islands", "ridge", "sediment", "shelf"]);
    // the ridge is still at work when the floor begins to sink, and gone when the ocean closes; then an island is welded on
    expect([...sinks].sort()).toEqual(["arc", "chamber", "dikes", "islands", "ridge", "slab", "trench"]);
    expect([...closes].sort()).toEqual(["arc", "chamber", "dikes", "slab", "terrane", "trench", "wedge"]);
    for (const s of seen) for (const n of s) expect(n.x > 0 && n.x < 320 && n.y > 0 && n.y < 200, n.id).toBe(true);
  });

  test("comes back after the browser has taken its drawing context", async ({ page }) => {
    test.setTimeout(240000);
    await start(page);
    await page.waitForTimeout(3000);
    const before = await look(page), canvas = page.locator(".wil-canvas");
    await canvas.evaluate((c) => { window.__lose = c.getContext("webgl2").getExtension("WEBGL_lose_context"); window.__lose.loseContext(); });
    await expect(page.locator(".wil-room")).not.toHaveClass(/is-ready/);
    await canvas.evaluate(() => window.__lose.restoreContext());
    await expect(page.locator(".wil-room")).toHaveClass(/is-ready/, { timeout: 90000 });
    await expect.poll(async () => apart(before, await look(page)), { timeout: 30000 }).toBeLessThan(6);
  });
});
