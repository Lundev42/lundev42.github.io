// @ts-check
// The website on a phone: how it opens, its menus and taps, its tables and
// its words. From the full check of December 2026, which was about iPhones
// above all: they send no click for a tap on plain text, keep a hover look
// after a tap, and turn numbers into phone links.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const INDEX = "/index.html";
const THESIS = "/bacheloroppgave.html";
const PAGES = [INDEX, THESIS, "/geologi.html", "/conocophillips-2024.html", "/conocophillips-2025.html", "/starsteer.html", "/404.html"];

test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

// Keeps site.js back, as a slow connection does. The function it gives lets
// the script through.
async function holdScript(page) {
  let letGo = () => {};
  const gate = new Promise((r) => { letGo = () => r(null); });
  await page.route("**/assets/js/site.js*", async (route) => {
    await gate;
    await route.continue();
  });
  return letGo;
}

// A finger that touches a spot and lifts again ("pointerup"), or that moves
// on and scrolls the page ("pointercancel"). Like an iPhone on plain text,
// it sends no click.
const finger = (page, end, x, y) => page.evaluate(([end, x, y]) => {
  const at = document.elementFromPoint(Number(x), Number(y));
  if (!at) throw new Error("nothing there");
  for (const type of ["pointerdown", String(end)]) {
    at.dispatchEvent(new PointerEvent(type, { pointerType: "touch", bubbles: true, clientX: Number(x), clientY: Number(y) }));
  }
}, [end, x, y]);

const speak = (page, lang) => page.addInitScript((l) => { localStorage.setItem("lang", l); }, lang);

test.describe("Opening on a phone", () => {
  test("the picture and the name show before site.js has come", async ({ page }) => {
    const letGo = await holdScript(page);
    await page.goto(INDEX, { waitUntil: "commit" });
    const open = () => page.evaluate(() => {
      const hero = document.getElementById("hjem"), words = document.querySelector("#hjem .hero-content");
      if (!hero || !words) return "not there yet";
      const cover = getComputedStyle(hero, "::after");
      return [cover.opacity, cover.visibility, getComputedStyle(words).opacity].join(" ");
    });
    await expect.poll(open).toBe("0 hidden 1");
    await expect(page.locator("body")).toHaveClass(/no-transition/); // site.js takes this away
    letGo();
    await expect(page.locator("body")).not.toHaveClass(/no-transition/);
    expect(await open()).toBe("0 hidden 1");
  });

  // With anything but opacity in them the browser runs them between the page's
  // own scripts, and the picture waited up to two seconds on a slow computer.
  test("the picture's fade and the words' fade change nothing but the opacity", async ({ page }) => {
    await page.goto(INDEX);
    const fades = await page.evaluate(() => {
      const found = {};
      for (const sheet of document.styleSheets) for (const rule of sheet.cssRules) {
        if (rule instanceof CSSKeyframesRule && ["hero-cover", "hero-words"].includes(rule.name)) found[rule.name] = [...rule.cssRules].flatMap((k) => [.../** @type {CSSKeyframeRule} */ (k).style]);
      }
      return found;
    });
    expect(fades).toEqual({ "hero-cover": ["opacity"], "hero-words": ["opacity"] });
  });

  test("a reader who has chosen English never sees the Norwegian words on the picture", async ({ page }) => {
    await speak(page, "en");
    const letGo = await holdScript(page);
    await page.goto(INDEX, { waitUntil: "commit" });
    await expect(page.locator("#hjem h1")).toBeVisible();
    for (const s of [".hero-geolog", ".scroll-hint", ".hero-caption"]) await expect(page.locator(`#hjem ${s}`), s).toBeHidden();
    letGo();
    await expect(page.locator("#hjem .hero-geolog")).toBeVisible();
    await expect(page.locator("#hjem .hero-geolog")).toHaveText("geologist");
    for (const s of [".scroll-hint", ".hero-caption"]) await expect(page.locator(`#hjem ${s}`), s).toBeVisible();
  });

  for (const { name, width, height, file, place } of [
    { name: "an upright phone gets its own copy of the photo", width: 390, height: 664, file: "hero-galdhopiggen-phone.webp", place: "62% 42%" },
    { name: "an upright tablet gets the 1200 px one", width: 820, height: 1180, file: "hero-galdhopiggen-1200.webp", place: "50% 42%" },
    { name: "a phone held sideways gets the 1200 px one", width: 844, height: 390, file: "hero-galdhopiggen-1200.webp", place: "50% 42%" },
    { name: "a computer gets the 2000 px one", width: 1440, height: 900, file: "hero-galdhopiggen-2000.webp", place: "50% 42%" },
  ]) {
    test(`${name}, and only that one, over a small blurred stand-in`, async ({ page }) => {
      const got = new Set();
      page.on("request", (r) => { const m = r.url().match(/hero-galdhopiggen[^/?]*/); if (m) got.add(m[0]); });
      await page.setViewportSize({ width, height });
      await page.goto(INDEX, { waitUntil: "networkidle" });
      expect([...got]).toEqual([file]);
      const bg = await page.evaluate(() => { const c = getComputedStyle(document.getElementById("hjem")); return [c.backgroundImage, c.backgroundPosition]; });
      expect(bg[0]).toMatch(new RegExp(`${file}"\\), url\\("data:image/webp`));
      expect(new Set(bg[1].split(", ")), bg[1]).toEqual(new Set([place]));
    });
  }

  test("the phone's copy shows the same slice as the whole photo would", async ({ page }) => {
    await page.goto(INDEX);
    const apart = await page.evaluate(async () => {
      const w = 98, h = 166;
      const draw = async (src) => {
        const im = new Image();
        im.src = src;
        await im.decode();
        const c = document.createElement("canvas"), k = Math.max(w / im.width, h / im.height), g = c.getContext("2d");
        c.width = w; c.height = h;
        if (!g) throw new Error("no canvas");
        g.imageSmoothingQuality = "high";
        g.drawImage(im, (w - im.width * k) * 0.62, (h - im.height * k) * 0.42, im.width * k, im.height * k);
        return g.getImageData(0, 0, w, h).data;
      };
      const [a, b] = await Promise.all(["phone", "2000"].map((n) => draw(`images/optimized/hero-galdhopiggen-${n}.webp`)));
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / a.length;
    });
    expect(apart).toBeLessThan(5);
  });

  // "Move the front photo on iPhone so your whole head shows?" "Move it a
  // little": face and ear are in the picture, and the poem stays off them (its
  // last letter may just touch the frame of the glasses). In the photo the
  // glasses begin at 67.2% of its width and the ear ends at 71.7%.
  test("the owner's face is in the picture on an upright phone, clear of the poem", async ({ page }) => {
    await page.goto(INDEX);
    for (const [width, height] of [[375, 629], [390, 664], [393, 659], [402, 681], [430, 739], [440, 763], [393, 852]]) {
      await page.setViewportSize({ width, height });
      const r = await page.evaluate(() => {
        const hero = document.getElementById("hjem"), by = document.querySelector("#hjem .quote-attr");
        if (!hero || !by) throw new Error("not found");
        const box = hero.getBoundingClientRect(), photo = Math.max(box.width, box.height * 4 / 3), left = (box.width - photo) * 0.62;
        const line = document.createRange();
        line.selectNodeContents(by);
        return { glasses: left + photo * 0.672, ear: left + photo * 0.717, screen: box.width, words: line.getBoundingClientRect().right };
      });
      expect(r.ear, `the ear at ${width}x${height}`).toBeLessThan(r.screen - 8);
      expect(r.words, `the poem at ${width}x${height}`).toBeLessThanOrEqual(r.glasses + 8);
    }
  });

  test("the North Sea drawing, which a phone never shows, is not fetched until the window is wider", async ({ page }) => {
    const got = [];
    page.on("request", (r) => { if (/subsurface|zechstein|scene-paint/.test(r.url())) got.push(r.url()); });
    await page.goto(INDEX, { waitUntil: "networkidle" });
    expect(got).toEqual([]);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator(".geo-scene")).toBeVisible();
    expect(got.length).toBeGreaterThanOrEqual(3);
  });

  test("the mountains have a layer of their own on a phone, so that scrolling does not draw them again", async ({ page }) => {
    await page.goto(INDEX);
    await expect(page.locator("#om-meg .about-scene")).toHaveCSS("will-change", "transform");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator("#om-meg .about-scene")).toHaveCSS("will-change", "auto");
  });
});

test.describe("Tre Cime in About me", () => {
  // the middle of the three towers' tops from the middle of the window, and
  // how far the picture reaches past the section's sides
  const look = (page) => page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const svg = document.querySelector("#om-meg .about-peaks"), m = svg.getScreenCTM();
    const x = (n) => m.a * n + m.e, part = box("#om-meg"), pic = box("#om-meg .about-scene"), lines = box("#om-meg .about-peaks");
    return {
      off: (x(125.3) + x(745.4)) / 2 - innerWidth / 2, left: x(-2553) - part.left, right: x(2697) - part.right,
      pic: [pic.left, pic.width], lines: [lines.left, lines.width], part: [part.left, part.width],
      sideways: document.documentElement.scrollWidth - innerWidth,
    };
  });

  for (const [width, height] of [[320, 568], [360, 740], [390, 664], [430, 932], [600, 900]]) {
    test(`stands in the middle on an upright phone, ${width}x${height}, and is the only name`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(INDEX);
      const r = await look(page);
      expect(Math.abs(r.off)).toBeLessThanOrEqual(6);
      expect(r.left).toBeLessThanOrEqual(0);
      expect(r.right).toBeGreaterThanOrEqual(0);
      expect(r.lines).toEqual(r.pic);
      expect(r.sideways).toBeLessThanOrEqual(0);
      await page.evaluate(() => { /** @type {HTMLElement} */ (document.querySelector("#om-meg .scene-caption")).click(); });
      await expect(page.locator("#om-meg .peak-group-name.is-placed")).toHaveCount(1);
      await expect(page.locator('#om-meg .peak-group[data-group="trecime"] .peak-group-name')).toHaveClass(/is-placed/);
    });
  }

  for (const [width, height] of [[667, 375], [844, 390], [768, 1024], [820, 1180], [1440, 900]]) {
    test(`the picture keeps its place on wider screens, ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(INDEX);
      const r = await look(page);
      expect(r.pic).toEqual(r.part);
      expect(r.lines).toEqual(r.part);
      // as far past the section on both sides: the picture's own middle
      expect(Math.abs(r.left + r.right)).toBeLessThanOrEqual(1);
    });
  }

  test("turning the phone brings the other names back", async ({ page }) => {
    await page.goto(INDEX);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("#om-meg .peak-group-name.is-placed")).toHaveCount(3);
    await page.setViewportSize({ width: 390, height: 664 });
    await expect(page.locator("#om-meg .peak-group-name.is-placed")).toHaveCount(1);
  });
});

test.describe("Menus on a phone", () => {
  for (const [width, height] of [[390, 664], [375, 553], [320, 568], [844, 390]]) {
    test(`"Om meg" lands with its heading just under the menu bar (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(INDEX);
      if (await page.locator("#hamburger").isVisible()) await page.tap("#hamburger");
      await page.tap('#nav-menu a[href="#om-meg"]');
      const look = () => page.evaluate(() => {
        const box = (s) => { const e = document.querySelector(s); if (!e) throw new Error(s); return e.getBoundingClientRect(); };
        return { y: window.scrollY, nav: box("nav").bottom, heading: box("#om-meg h2").top, picture: box("#hjem").bottom, section: box("#om-meg").top };
      });
      let last = -1;
      await expect.poll(async () => { const { y } = await look(), still = y > 0 && y === last; last = y; return still; }, { intervals: [150] }).toBe(true);
      const r = await look(), where = JSON.stringify(r);
      expect(r.picture, where).toBeLessThanOrEqual(r.nav);
      expect(r.heading, where).toBeGreaterThan(r.nav);
      expect(r.heading, where).toBeLessThan(r.nav + 60);
      await expect(page.locator('#nav-menu a[href="#om-meg"]')).toHaveClass(/nav-active/);
      // a little scrolling either way leaves it in place
      for (const by of [-60, 120]) {
        await page.evaluate((d) => window.scrollBy({ top: d, behavior: "instant" }), by);
        expect(Math.abs((await look()).section - r.section), `after ${by}`).toBeLessThanOrEqual(1);
      }
    });
  }

  test("one menu at a time: opening one closes the other", async ({ page }) => {
    await page.goto(INDEX);
    const menu = page.locator("#nav-menu"), colours = page.locator(".theme-menu");
    await page.tap("#hamburger");
    await expect(menu).toBeVisible();
    await page.tap("#theme-toggle");
    await expect(colours).toBeVisible();
    await expect(menu).toBeHidden();
    await page.tap("#hamburger");
    await expect(menu).toBeVisible();
    await expect(colours).toBeHidden();
    await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-expanded", "false");
  });

  test("a tap beside a menu closes it, a finger that scrolls does not", async ({ page }) => {
    await page.goto(INDEX);
    for (const [button, menu] of [["#hamburger", "#nav-menu"], ["#theme-toggle", ".theme-menu"]]) {
      await page.tap(button);
      await expect(page.locator(menu)).toBeVisible();
      await finger(page, "pointercancel", 100, 640);
      await expect(page.locator(menu)).toBeVisible();
      await finger(page, "pointerup", 100, 640);
      await expect(page.locator(menu)).toBeHidden();
    }
  });

  test("a tap beside an explanation closes it, a finger that scrolls does not", async ({ page }) => {
    await page.goto(THESIS);
    const pop = page.locator(".term-pop");
    await page.locator("a.term").nth(3).tap();
    await expect(pop).toBeVisible();
    await finger(page, "pointercancel", 200, 90);
    await expect(pop).toBeVisible();
    // a tap on the explanation itself is no reason to close it
    const words = await page.locator(".term-pop-text").boundingBox();
    await finger(page, "pointerup", (words?.x ?? 0) + 20, (words?.y ?? 0) + 8);
    await expect(pop).toBeVisible();
    await finger(page, "pointerup", 200, 90);
    await expect(pop).toHaveCount(0);
  });

  for (const lang of ["nb", "en"]) {
    for (const width of [320, 390]) {
      test(`the colour menu hangs clear of the bar, with every line on one line (${lang}, ${width} px)`, async ({ page }) => {
        await speak(page, lang);
        await page.setViewportSize({ width, height: 664 });
        await page.goto(INDEX);
        await page.tap("#theme-toggle");
        await expect(page.locator(".theme-menu")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const r = await page.evaluate(() => {
          const menu = document.querySelector(".theme-menu"), nav = document.querySelector("nav");
          if (!menu || !nav) throw new Error("no menu");
          const box = menu.getBoundingClientRect(), broken = [], walk = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
          for (let t = walk.nextNode(); t; t = walk.nextNode()) {
            if (!t.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(t);
            if (new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size > 1) broken.push(t.textContent);
          }
          return { broken, under: box.top - nav.getBoundingClientRect().bottom, left: box.left, right: document.documentElement.clientWidth - box.right };
        });
        expect(r.broken).toEqual([]);
        expect(r.under).toBeGreaterThanOrEqual(0);
        expect(r.left).toBeGreaterThanOrEqual(8);
        expect(r.right).toBeGreaterThanOrEqual(8);
      });
    }
  }
});

test.describe("Taps", () => {
  test("hover looks are only for a pointer that hovers", async ({ page }) => {
    for (const url of PAGES) {
      await page.goto(url);
      const loose = await page.evaluate(() => {
        const out = [];
        const walk = (rules, hovers) => {
          for (const r of rules) {
            if (r instanceof CSSStyleRule) {
              // (a rule that only takes a movement away again does no harm)
              if (!hovers && r.selectorText.includes(":hover") && r.style.cssText !== "transform: none;") out.push(r.selectorText);
            } else if ("cssRules" in r) {
              walk(/** @type {any} */ (r).cssRules, hovers || (r instanceof CSSMediaRule && /\(hover: hover\)/.test(r.conditionText)));
            }
          }
        };
        for (const s of document.styleSheets) walk(s.cssRules, false);
        return out;
      });
      expect(loose, url).toEqual([]);
    }
  });

  test("a mountain's ridge does not stay lit after its name has been put away again", async ({ page }) => {
    await page.goto(INDEX);
    await page.evaluate(() => document.querySelector("#om-meg .scene-caption")?.scrollIntoView({ block: "end", behavior: "instant" }));
    await page.tap("#om-meg .scene-caption");
    const name = page.locator("#om-meg .peak-group-name.is-placed").first();
    await name.tap();
    await expect(page.locator(".peak-outline.is-on")).toHaveCount(1);
    await name.tap();
    await expect(page.locator(".peak-outline.is-on")).toHaveCount(0);
  });

  // the size of the area round the middle of an element that takes a tap for it
  const area = (page, selector, nth = 0) => page.locator(selector).nth(nth).evaluate((el) => {
    if (!el.closest("nav")) el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const reach = (dx, dy) => {
      let n = 0;
      for (; n < 150; n++) {
        const e = document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1));
        if (!e || !(e === el || el.contains(e))) break;
      }
      return n;
    };
    return { width: reach(-1, 0) + reach(1, 0) + 1, height: reach(0, -1) + reach(0, 1) + 1 };
  });

  test("every button is as big as a finger needs, 44 px, also where it looks smaller", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const parts = {
      [INDEX]: ["nav .nav-brand", ".lang-toggle", "#theme-toggle", "#hamburger", "#om-meg .scene-caption", ".accordion summary", ".reveal-slider-tab", ".contact-link-btn"],
      "/geologi.html": ["nav .nav-brand", ".lang-toggle"],
      "/starsteer.html": [".back-link"],
      "/404.html": [".home-link"],
    };
    for (const [url, selectors] of Object.entries(parts)) {
      await page.goto(url);
      for (const s of selectors) {
        const a = await area(page, s);
        expect(Math.min(a.width, a.height), `${url} ${s} ${JSON.stringify(a)}`).toBeGreaterThanOrEqual(44);
      }
    }
    await page.goto(THESIS);
    await page.locator("a.term").nth(3).tap();
    for (const s of [".term-pop-close", ".term-pop-more"]) {
      const a = await area(page, s);
      expect(Math.min(a.width, a.height), `${s} ${JSON.stringify(a)}`).toBeGreaterThanOrEqual(44);
    }
  });

  test("on a phone held sideways the links in the bar take taps over the bar's height", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(INDEX);
    for (let i = 0; i < await page.locator("#nav-menu a").count(); i++) {
      const a = await area(page, "#nav-menu a", i);
      expect(a.height, `link ${i + 1}`).toBeGreaterThanOrEqual(44);
    }
  });

  test("the lines of the contents list stand far enough apart for a finger", async ({ page }) => {
    for (const url of ["/geologi.html", THESIS]) {
      await page.goto(url);
      for (let i = 0; i < await page.locator(".toc a").count(); i++) {
        const a = await area(page, ".toc a", i);
        expect(a.height, `${url} link ${i + 1}`).toBeGreaterThanOrEqual(32);
      }
    }
  });
});

test.describe("Tables and long words on a phone", () => {
  for (const lang of ["nb", "en"]) {
    test(`both tables of the thesis fit the screen (${lang})`, async ({ page }) => {
      await speak(page, lang);
      await page.goto(THESIS);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [360, 375, 390, 430]) {
        await page.setViewportSize({ width, height: 700 });
        const over = await page.locator(".table-wrap").evaluateAll((all) => all.map((w) => w.scrollWidth - w.clientWidth));
        expect(over, `${width} px`).toEqual([0, 0]);
      }
    });
  }

  test("where a table still has to scroll, its edge fades out until its end is reached", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(THESIS);
    const wrap = page.locator(".table-wrap.more-right").first();
    await expect(wrap).toHaveCSS("mask-image", /linear-gradient/);
    await wrap.evaluate((w) => { w.id = "the-one"; w.scrollLeft = w.scrollWidth; });
    await expect(page.locator("#the-one")).not.toHaveClass(/more-right/);
    await expect(page.locator("#the-one")).toHaveCSS("mask-image", "none");
  });

  for (const lang of ["nb", "en"]) {
    test(`the course tables show all three columns (${lang})`, async ({ page }) => {
      await speak(page, lang);
      await page.goto(INDEX);
      await page.evaluate(() => document.querySelectorAll("details.accordion").forEach((d) => { /** @type {HTMLDetailsElement} */ (d).open = true; }));
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 375, 390, 430]) {
        await page.setViewportSize({ width, height: 700 });
        const over = await page.locator(".accordion-content").evaluateAll((all) => all.map((c) => c.scrollWidth - c.clientWidth));
        expect(over, `${width} px`).toEqual([0, 0]);
      }
    });
  }

  test("the boxes that wait for figures, and the longest words, stay inside a small screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const url of [THESIS, "/conocophillips-2024.html"]) {
      await page.goto(url);
      const out = await page.evaluate(() => [...document.querySelectorAll(".fig-slot, .fig-slot-label, .card-value, .origin-row > span, h1, h2, h3")]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 16 || r.right > 320 - 16 || e.scrollWidth > e.clientWidth + 1); })
        .map((e) => `${e.className} ${e.textContent}`.slice(0, 60)));
      expect(out, url).toEqual([]);
    }
  });

  test("a number and its unit, a map scale and U-Pb are never split over two lines", async ({ page }) => {
    for (const lang of ["nb", "en"]) {
      await page.goto("/bacheloroppgave.html");
      if (await page.locator("html").getAttribute("lang") !== lang) await page.tap(".lang-toggle");
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 375, 390, 393, 402, 414, 430, 440]) {
        await page.setViewportSize({ width, height: 664 });
        const split = await page.evaluate(() => {
          const found = [], texts = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
          for (let n = /** @type {Text | null} */ (texts.nextNode()); n; n = /** @type {Text | null} */ (texts.nextNode())) {
            if (n.parentElement?.closest("script, style, template, .fig-slot")) continue;
            for (const m of n.data.matchAll(/U-Pb|\d[\d.,]*\s(?:g\/cm³|km²|km|cm|mm|m|moh)(?![\w²³])|1:\d+\s\d{3}/g)) {
              const r = document.createRange();
              r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
              const lines = [...r.getClientRects()].filter((b) => b.width > 1).map((b) => b.top);
              if (lines.length && Math.max(...lines) - Math.min(...lines) > 6) found.push(m[0]);
            }
          }
          return found;
        });
        expect(split, `${lang} at ${width} px`).toEqual([]);
      }
    }
  });

  test("the words in the rock cycle can be read, and stay clear of its lines", async ({ page }) => {
    await page.goto("/geologi.html");
    for (const [lang, width, least] of /** @type {[string, number, number][]} */ ([["nb", 390, 12], ["nb", 320, 10], ["en", 320, 10], ["en", 390, 12]])) {
      await page.setViewportSize({ width, height: 664 });
      if (await page.locator("html").getAttribute("lang") !== lang) await page.tap(".lang-toggle");
      const r = await page.evaluate(() => {
        const words = /** @type {SVGTextElement[]} */ ([...document.querySelectorAll(".rock-cycle svg text")].filter((e) => e.getBoundingClientRect().width));
        const lines = /** @type {SVGLineElement[]} */ ([...document.querySelectorAll(".rock-cycle .cycle-edge")]);
        return words.map((t) => {
          const b = t.getBBox(), scale = t.getScreenCTM()?.a ?? 0, box = t.getBoundingClientRect();
          // does a line of the drawing run through the word?
          const crossed = lines.some((l) => {
            for (let k = 0; k <= 100; k++) {
              const x = l.x1.baseVal.value + (l.x2.baseVal.value - l.x1.baseVal.value) * k / 100, y = l.y1.baseVal.value + (l.y2.baseVal.value - l.y1.baseVal.value) * k / 100;
              if (x > b.x - 3 && x < b.x + b.width + 3 && y > b.y && y < b.y + b.height) return true;
            }
            return false;
          });
          return { word: t.textContent, size: parseFloat(getComputedStyle(t).fontSize) * scale, crossed, inside: box.left >= 8 && box.right <= window.innerWidth - 8 };
        });
      });
      expect(r.length).toBe(8);
      for (const w of r) {
        expect(w.size, `${w.word} at ${width} px`).toBeGreaterThanOrEqual(least);
        expect([w.crossed, w.inside], `${w.word} at ${width} px`).toEqual([false, true]);
      }
    }
  });

  test("a place and its years stay together on one line in the degree headings", async ({ page }) => {
    for (const lang of ["nb", "en"]) {
      await page.goto(INDEX);
      if (lang === "en") await page.tap(".lang-toggle");
      const lines = await page.locator(".degree-title .nowrap").evaluateAll((all) => all.map((e) => e.getClientRects().length));
      expect(lines, lang).toEqual([1, 1]);
    }
  });
});

test.describe("What a phone reads from the head of a page", () => {
  test("a home-screen picture, no phone links, and the right colour round the page before site.js has come", async ({ page, request }) => {
    for (const url of PAGES) {
      await page.goto(url);
      const head = await page.evaluate(() => {
        const get = (s, a) => document.querySelector(s)?.getAttribute(a);
        const link = /** @type {HTMLLinkElement | null} */ (document.querySelector('link[rel="apple-touch-icon"]'));
        return { icon: link && link.href, numbers: get('meta[name="format-detection"]', "content") };
      });
      expect(head.numbers, url).toBe("telephone=no");
      const icon = await request.get(String(head.icon));
      expect(icon.status(), url).toBe(200);
      const png = await icon.body(); // (width and height stand in its first bytes)
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], url).toEqual([180, 180]);
    }
    for (const theme of ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"]) {
      const letGo = await holdScript(page);
      await page.addInitScript((t) => { localStorage.setItem("theme", t); }, theme);
      await page.goto(INDEX, { waitUntil: "commit" });
      const colour = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute("content"));
      await expect(page.locator("#hjem h1")).toBeVisible();
      const early = await colour();
      letGo();
      await expect(page.locator("body")).not.toHaveClass(/no-transition/);
      expect(await colour(), theme).toBe(early); // site.js keeps the same list
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(early).slice(i, i + 2), 16));
      await expect(page.locator("body"), theme).toHaveCSS("background-color", `rgb(${r}, ${g}, ${b})`);
      await page.unrouteAll({ behavior: "wait" });
    }
  });
});

test.describe("Words", () => {
  test("the corrected mistakes do not come back", () => {
    const wrong = [
      "karakteriserings teamet", "tetthet og resistivitetslogger", "tetthet- og", "Eldfisk-feltene", "Oslo's", "coronatiden",
      "bestod av databehandling", "Akershus Festning", "bachelorgraden i Geologi", "Steep mountain sides", "\"Work Experience\"",
    ];
    for (const url of PAGES) {
      const source = fs.readFileSync(path.join(__dirname, "..", url), "utf8");
      for (const w of wrong) expect(source.includes(w), `${url}: ${w}`).toBe(false);
    }
  });
});
