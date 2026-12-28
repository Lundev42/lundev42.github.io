// @ts-check
const { test, expect } = require("@playwright/test");

// Paths are resolved against baseURL (see playwright.config.js)
const PAGE_URL = "/index.html";
const BACHELOR_URL = "/bacheloroppgave.html";
const STARSTEER_URL = "/starsteer.html";
const COP2025_URL = "/conocophillips-2025.html";
const COP2024_URL = "/conocophillips-2024.html";

// how far two screenshots (base64) lie apart, px by px (0 to 255, the channel
// that differs most): on average, the share of px far apart, and the most
// among px inside an even patch of the first picture
const apart = (page, a, b) => page.evaluate(async (shots) => {
  const D = [];
  let W = 0;
  for (const src of shots) {
    const im = new Image();
    im.src = "data:image/png;base64," + src;
    await im.decode();
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    W = ctx.canvas.width = im.width;
    ctx.canvas.height = im.height;
    ctx.drawImage(im, 0, 0);
    D.push(ctx.getImageData(0, 0, im.width, im.height).data);
  }
  const [p, q] = D, n = p.length / 4, same = (i, j) => p[4 * i] === p[4 * j] && p[4 * i + 1] === p[4 * j + 1] && p[4 * i + 2] === p[4 * j + 2];
  let sum = 0, far = 0, even = 0, evenMost = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.max(Math.abs(p[4 * i] - q[4 * i]), Math.abs(p[4 * i + 1] - q[4 * i + 1]), Math.abs(p[4 * i + 2] - q[4 * i + 2]));
    sum += d;
    if (d > 40) far++;
    if (i >= W && i < n - W && same(i, i - 1) && same(i, i + 1) && same(i, i - W) && same(i, i + W)) { even++; evenMost = Math.max(evenMost, d); }
  }
  return { mean: sum / n, far: far / n, even: even / n, evenMost };
}, [a, b]);

// The front picture lies on "Om meg" and lifts off it as the page scrolls
// (.front in index.html), so from the top of the page nothing in that section
// can be seen or clicked. This goes to where it rests: the picture gone, the
// section's foot on the window's lower edge.
const toAbout = (page) => page.evaluate(() => {
  const foot = document.querySelector(".front").getBoundingClientRect().bottom + window.scrollY;
  window.scrollTo({ top: Math.ceil(foot - window.innerHeight), behavior: "instant" });
});

test.describe("Bacheloroppgave section", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(BACHELOR_URL);
  });

  test("has three images in the bachelor gallery", async ({ page }) => {
    const images = page.locator("#metode .gallery-grid img");
    await expect(images).toHaveCount(3);
  });

  test("bachelor images use local sources", async ({ page }) => {
    const images = page.locator("#metode .gallery-grid img");
    const src1 = await images.nth(0).getAttribute("src");
    const src2 = await images.nth(1).getAttribute("src");
    // Optimised WebP copies of IMG_3906.JPG and IMG_7509.jpeg
    expect(src1).toContain("images/optimized/bachelor-trondelag");
    expect(src2).toContain("images/optimized/bachelor-fjellsider");
  });

  test("first image has caption 'Den vakre naturen i Trøndelag'", async ({ page }) => {
    const caption = page.locator("#metode .gallery-grid figure:nth-child(1) figcaption");
    await expect(caption).toHaveText("Den vakre naturen i Trøndelag");
  });

  test("second image has caption 'Bratte fjellsider'", async ({ page }) => {
    const caption = page.locator("#metode .gallery-grid figure:nth-child(2) figcaption");
    await expect(caption).toHaveText("Bratte fjellsider");
  });
});

test.describe("Bachelor thesis explainer", () => {
  const NVA = "https://nva.sikt.no/registration/019f9400af1a-0e0fcddc-d41b-4506-89a6-247f57fd2d7c";

  test("the link to the full thesis comes first, above the title", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const banner = page.locator(".thesis-banner");
    const link = banner.locator("a");
    await expect(banner).toContainText("Du kan finne og lese hele bacheloroppgaven på nva.sikt.no");
    await expect(link).toHaveAttribute("href", NVA);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toHaveAttribute("rel", /noreferrer/);
    const bannerBeforeTitle = await banner.evaluate((el) => {
      const h1 = document.querySelector("h1");
      return !!(el.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(bannerBeforeTitle).toBe(true);
    await expect(banner).toBeInViewport();
    await page.click(".lang-toggle");
    await expect(banner).toContainText("You can find and read the full bachelor thesis");
    await expect(link).toHaveAttribute("href", NVA);
  });

  test("the link to the full thesis sits in its highlighted box with the document icon, as before the cleanup", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const banner = page.locator(".thesis-banner");
    await expect(banner.locator("svg")).toHaveCount(1);
    await expect(banner).toHaveCSS("display", "flex");
    await expect(banner).toHaveCSS("border-top-style", "solid");
    await expect(banner).toHaveCSS("border-top-width", "1px");
    expect(await banner.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    expect(parseFloat(await banner.evaluate((e) => getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThan(6);
  });

  test("the story runs from the big picture to the glossary", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const ids = await page.locator("main > section").evaluateAll((s) => s.map((x) => x.id));
    expect(ids).toEqual(["bachelor", "det-store-bildet", "metode", "funn", "betydning", "ordliste"]);
    const toc = await page.locator(".toc a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    expect(toc).toEqual(["#det-store-bildet", "#metode", "#funn", "#betydning", "#ordliste"]);
  });

  test("every figure placeholder names its thesis figure and has a caption", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const read = () =>
      page.locator(".thesis-fig").evaluateAll((figs) =>
        figs.map((f) => ({
          id: f.id,
          num: f.querySelector(".fig-slot").getAttribute("data-figure"),
          label: f.querySelector(".fig-slot-label").textContent.trim(),
          caption: f.querySelector("figcaption").textContent.trim(),
        }))
      );
    let figs = await read();
    expect(figs).toHaveLength(25);
    expect(new Set(figs.map((f) => f.num)).size).toBe(25);
    for (const f of figs) {
      expect(f.id).toBe("figur-" + f.num);
      expect(f.label).toMatch(new RegExp("^\\[SETT INN FIGUR " + f.num + ": .{5,}\\]$"));
      expect(f.caption).toMatch(new RegExp("^Figur " + f.num + " .{20,}"));
    }
    await page.click(".lang-toggle");
    figs = await read();
    for (const f of figs) {
      expect(f.label).toMatch(new RegExp("^\\[INSERT FIGURE " + f.num + ": .{5,}\\]$"));
      expect(f.caption).toMatch(new RegExp("^Figure " + f.num + " .{20,}"));
    }
  });

  test("a glossary term opens a short explanation, and Escape closes it", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const term = page.locator('a.term[href="#ord-zirkon"]').first();
    await expect(term).toHaveAttribute("aria-expanded", "false");
    await term.click();
    const pop = page.locator(".term-pop");
    await expect(pop).toBeVisible();
    await expect(term).toHaveAttribute("aria-expanded", "true");
    await expect(term).toHaveAttribute("aria-controls", "term-pop");
    await expect(pop.locator(".term-pop-title")).toHaveText((await page.locator("#ord-zirkon dt").textContent()) || "");
    await expect(pop.locator(".term-pop-text")).toHaveText((await page.locator("#ord-zirkon dd").textContent()) || "");
    expect(page.url()).not.toContain("#ord-zirkon"); // explained in place, no jump
    await page.keyboard.press("Escape");
    await expect(pop).toHaveCount(0);
    await expect(term).toBeFocused();
    await expect(term).toHaveAttribute("aria-expanded", "false");
  });

  test("the explanation fits a small phone and closes on a tap elsewhere", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(BACHELOR_URL);
    for (const href of ["#ord-baltika", "#ord-mla"]) {
      const term = page.locator(`a.term[href="${href}"]`).first();
      await term.scrollIntoViewIfNeeded();
      await term.click();
      const box = await page.locator(".term-pop").boundingBox();
      expect(box).not.toBeNull();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      await page.mouse.click(4, 600);
      await expect(page.locator(".term-pop")).toHaveCount(0);
    }
  });

  test("the explanation follows the language", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await page.locator('a.term[href="#ord-baltika"]').first().click();
    await page.click(".lang-toggle"); // closes the open one
    await expect(page.locator(".term-pop")).toHaveCount(0);
    await page.locator('a.term[href="#ord-baltika"]').first().click();
    await expect(page.locator(".term-pop-title")).toHaveText("Baltica and Laurentia");
    await expect(page.locator(".term-pop-more")).toHaveText("See the full glossary");
    await expect(page.locator(".term-pop-close")).toHaveAttribute("aria-label", "Close the explanation");
    await page.locator(".term-pop-close").click();
    await expect(page.locator(".term-pop")).toHaveCount(0);
  });

  test("every glossary term has an entry, and every entry is used", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const broken = () =>
      page.locator("a.term").evaluateAll((links) =>
        links
          .map((a) => a.getAttribute("href") || "")
          .filter((h) => {
            const entry = document.getElementById(h.slice(1));
            return !entry || !entry.classList.contains("gloss-item");
          })
      );
    expect(await page.locator("a.term").count()).toBeGreaterThan(20);
    expect(await broken()).toEqual([]);
    await page.click(".lang-toggle");
    expect(await broken()).toEqual([]);
    const unused = await page.locator(".gloss-item").evaluateAll((items) =>
      items.filter((g) => !document.querySelector('a.term[href="#' + g.id + '"]')).map((g) => g.id)
    );
    expect(unused).toEqual([]);
  });

  test("the young-grain bars are drawn to the same scale as their numbers", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const rows = await page.locator(".share").evaluateAll((items) =>
      items.map((r) => ({
        width: parseFloat(getComputedStyle(r, "::after").width),
        value: parseFloat(r.querySelector(".share-num").textContent.replace(",", ".")),
      }))
    );
    expect(rows).toHaveLength(3);
    const top = rows.reduce((a, b) => (b.value > a.value ? b : a));
    for (const r of rows) expect(r.width / top.width).toBeCloseTo(r.value / top.value, 2);
  });

  test("the fieldwork photos sit in the method section, three across on a computer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BACHELOR_URL);
    const figures = page.locator("#metode .gallery-grid figure");
    await expect(figures).toHaveCount(3);
    const tops = await figures.evaluateAll((f) => f.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
  });

  test("every Norwegian string has an English translation", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const missing = await page.evaluate(() => {
      const t = JSON.parse(document.getElementById("i18n-data").textContent);
      return Object.keys(t.nb).filter((k) => !(k in t.en)).concat(Object.keys(t.en).filter((k) => !(k in t.nb)));
    });
    expect(missing).toEqual([]);
  });
});

test.describe("Hero section", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("has a background image (optimised copy of IMG_7173.JPG)", async ({ page }) => {
    const bg = await page.locator("#hjem").evaluate((el) =>
      getComputedStyle(el).backgroundImage
    );
    expect(bg).toContain("hero-galdhopiggen");
  });

  test("has a dark overlay for readability", async ({ page }) => {
    const overlay = page.locator("#hjem .hero-overlay");
    await expect(overlay).toBeVisible();
  });

  test("has one photo caption, spelled Galdhøpiggen", async ({ page }) => {
    await expect(page.locator("#hjem .hero-caption")).toHaveCount(1);
    await expect(page.locator("#hjem")).not.toContainText("Galdhøgpiggen");
  });
});

test.describe("i18n language switching", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("page defaults to Norwegian Bokmål", async ({ page }) => {
    await expect(page.locator("html")).toHaveAttribute("lang", "nb");
    await expect(page.locator("[data-i18n='nav.home']")).toHaveText("Hjem");
    await expect(page.locator("[data-i18n='hero.title']")).toHaveText("Vetle Øyvind Larsen Lunde");
    await expect(page.locator("[data-i18n='nav.bachelor']")).toHaveText("Bacheloroppgave");
  });

  test("switches to English when toggle is clicked", async ({ page }) => {
    await page.click(".lang-toggle");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("[data-i18n='nav.home']")).toHaveText("Home");
    await expect(page.locator("[data-i18n='hero.title']")).toHaveText("Vetle Øyvind Larsen Lunde");
    await expect(page.locator("[data-i18n='nav.bachelor']")).toHaveText("Bachelor Thesis");
  });

  test("switches back to Norwegian when toggle is clicked twice", async ({ page }) => {
    await page.click(".lang-toggle");
    await page.click(".lang-toggle");
    await expect(page.locator("html")).toHaveAttribute("lang", "nb");
    await expect(page.locator("[data-i18n='nav.home']")).toHaveText("Hjem");
    await expect(page.locator("[data-i18n='nav.bachelor']")).toHaveText("Bacheloroppgave");
  });

  test("updates page title on language switch", async ({ page }) => {
    await expect(page).toHaveTitle("Velkommen – Vetle Lunde");
    await page.click(".lang-toggle");
    await expect(page).toHaveTitle("Welcome – Vetle Lunde");
  });

  test("updates image alt texts on language switch", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const img = page.locator("[data-i18n-alt='bachelor.img1.alt']");
    await expect(img).toHaveAttribute("alt", "Bacheloroppgave – feltarbeid bilde 1");
    await page.click(".lang-toggle");
    await expect(img).toHaveAttribute("alt", "Bachelor thesis – fieldwork photo 1");
  });

  test("bachelor page defaults to Norwegian and switches to English", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator("[data-i18n='bachelor.title']")).toHaveText("Bacheloroppgave");
    await page.click(".lang-toggle");
    await expect(page.locator("[data-i18n='bachelor.title']")).toHaveText("Bachelor Thesis");
    await expect(page.locator("[data-i18n='bachelor.caption1']")).toHaveText("The beautiful nature of Trøndelag");
    await expect(page.locator("[data-i18n='bachelor.caption2']")).toHaveText("Steep mountainsides");
  });

  test("language toggle button shows correct label", async ({ page }) => {
    await expect(page.locator(".lang-toggle")).toHaveText("EN");
    await page.click(".lang-toggle");
    await expect(page.locator(".lang-toggle")).toHaveText("NO");
  });
});

test.describe("About section – content", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("displays updated about text in Om meg section", async ({ page }) => {
    const text = page.locator('#om-meg [data-i18n="about.text"]');
    await expect(text).toBeVisible();
    await expect(text).toContainText("Hei, mitt navn er Vetle!");
  });

  test("about text switches to English", async ({ page }) => {
    await page.click(".lang-toggle");
    const text = page.locator('#om-meg [data-i18n="about.text"]');
    await expect(text).toContainText("Hi, my name is Vetle!");
  });

  test("displays job history entries in Bakgrunn section", async ({ page }) => {
    const titles = page.locator('#bakgrunn h4.job-title');
    await expect(titles).toHaveCount(4);
    const job1Text = page.locator('#bakgrunn [data-i18n="about.job1.text"]');
    await expect(job1Text).toBeVisible();
    await expect(job1Text).toContainText("biostratigrafisk database");
    const job2Text = page.locator('#bakgrunn [data-i18n-html="about.job2.text"]');
    await expect(job2Text).toBeVisible();
    await expect(job2Text).toContainText("Well Delivery");
  });

  test("displays ConocoPhillips text titles beside job entries", async ({ page }) => {
    const titles = page.locator('#bakgrunn h4.job-title');
    await expect(titles).toHaveCount(4);
    await expect(titles.nth(0)).toHaveText("ConocoPhillips");
    await expect(titles.nth(1)).toHaveText("ConocoPhillips");
    await expect(titles.nth(2)).toHaveText("Vaktsoldat – Akershus festning");
    await expect(titles.nth(3)).toHaveText("Renovasjonen IKS");
  });

  test("timeline container is visible in Bakgrunn section", async ({ page }) => {
    const timeline = page.locator('#bakgrunn .timeline');
    await expect(timeline).toBeVisible();
    const entries = page.locator('#bakgrunn .timeline-entry');
    await expect(entries).toHaveCount(4);
  });

  test("timeline displays year range labels on the left", async ({ page }) => {
    const dates = page.locator('#bakgrunn .timeline-date');
    await expect(dates).toHaveCount(4);
    await expect(dates.nth(0)).toHaveText("2025");
    await expect(dates.nth(1)).toHaveText("2024");
    await expect(dates.nth(2)).toHaveText("2022–2023");
    await expect(dates.nth(3)).toHaveText("2020–2022");
  });

  test("timeline markers are visible", async ({ page }) => {
    const markers = page.locator('#bakgrunn .timeline-marker');
    await expect(markers).toHaveCount(4);
    await expect(markers.nth(0)).toBeVisible();
    await expect(markers.nth(1)).toBeVisible();
    await expect(markers.nth(2)).toBeVisible();
    await expect(markers.nth(3)).toBeVisible();
  });

  test("job history switches to English", async ({ page }) => {
    await page.click(".lang-toggle");
    const job1Text = page.locator('#bakgrunn [data-i18n="about.job1.text"]');
    await expect(job1Text).toContainText("biostratigraphic database");
    const job2Text = page.locator('#bakgrunn [data-i18n-html="about.job2.text"]');
    await expect(job2Text).toContainText("Well Delivery");
    await expect(job2Text).toContainText("Ekofisk field");
  });

  test("job2 text contains Ekofisk description", async ({ page }) => {
    const job2Text = page.locator('#bakgrunn [data-i18n-html="about.job2.text"]');
    await expect(job2Text).toContainText("Ekofiskfeltet");
    await expect(job2Text).toContainText("StarSteer");
  });

  test("job0 text contains Akershus Festning description", async ({ page }) => {
    const job0Text = page.locator('#bakgrunn [data-i18n="about.job0.text"]');
    await expect(job0Text).toContainText("Akershus festning");
    await expect(job0Text).toContainText("vaktsoldat");
  });

  test("job0 switches to English", async ({ page }) => {
    await page.click(".lang-toggle");
    const job0Text = page.locator('#bakgrunn [data-i18n="about.job0.text"]');
    await expect(job0Text).toContainText("Akershus Fortress");
    await expect(job0Text).toContainText("guard soldier");
  });
});

test.describe("Norwegian Bokmål content", () => {
  test("all text is in Bokmål (not Nynorsk)", async ({ page }) => {
    await page.goto(PAGE_URL);
    const html = await page.content();
    // These Nynorsk words should NOT be present in the rendered HTML
    // (excluding proper nouns like "Høgskulen på Vestlandet")
    expect(html).not.toContain("Bacheloroppgåva");
    expect(html).not.toContain("korleis");
    expect(html).not.toContain("lausmassar");
    expect(html).not.toContain("Ikkje");
  });
});

test.describe("SEO and accessibility must-haves", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("has a meta description tag", async ({ page }) => {
    const desc = page.locator('meta[name="description"]');
    await expect(desc).toHaveAttribute("content", /Vetle/);
  });

  test("has Open Graph meta tags", async ({ page }) => {
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Vetle/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://lundev42.github.io/");
  });

  test("has a theme-color meta tag matching the theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(PAGE_URL);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0f1117");
  });

  test("has a skip-to-content link targeting main content", async ({ page }) => {
    const skipLink = page.locator(".skip-link");
    await expect(skipLink).toHaveAttribute("href", "#hovedinnhold");
    await expect(skipLink).toHaveText("Hopp til hovedinnhold");
    await expect(page.locator("#hovedinnhold")).toHaveCount(1);
  });

  test("skip-to-content link text switches language", async ({ page }) => {
    await page.click(".lang-toggle");
    await expect(page.locator(".skip-link")).toHaveText("Skip to main content");
  });

  test("meta description updates on language switch", async ({ page }) => {
    const desc = page.locator('meta[name="description"]');
    await expect(desc).toHaveAttribute("content", /masterstudent i geologi/);
    await page.click(".lang-toggle");
    await expect(desc).toHaveAttribute("content", /master’s student in geology/);
  });
});

test.describe("Contact section link buttons", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("contact section has email, GitHub, and LinkedIn buttons", async ({ page }) => {
    const emailBtn = page.locator('.contact-link-btn[href^="mailto:"]');
    const githubBtn = page.locator('.contact-link-btn[href*="github.com"]');
    const linkedinBtn = page.locator('.contact-link-btn[href*="linkedin.com"]');
    await expect(emailBtn).toBeVisible();
    await expect(githubBtn).toBeVisible();
    await expect(linkedinBtn).toBeVisible();
  });

  test("email button has correct mailto link", async ({ page }) => {
    const emailBtn = page.locator('.contact-link-btn[href^="mailto:"]');
    await expect(emailBtn).toHaveAttribute("href", "mailto:vetleoyvind@yahoo.com");
  });

  test("GitHub button links to correct profile", async ({ page }) => {
    const githubBtn = page.locator('.contact-link-btn[href*="github.com"]');
    await expect(githubBtn).toHaveAttribute("href", "https://github.com/Lundev42");
  });

  test("LinkedIn button links to correct profile", async ({ page }) => {
    const linkedinBtn = page.locator('.contact-link-btn[href*="linkedin.com"]');
    await expect(linkedinBtn).toHaveAttribute("href", "https://www.linkedin.com/in/vetle-%C3%B8yvind-larsen-lunde-3844753b6/");
  });

  test("buttons have text labels", async ({ page }) => {
    await expect(page.locator('.contact-link-btn[href^="mailto:"]')).toContainText("E-post");
    await expect(page.locator('.contact-link-btn[href*="github.com"]')).toContainText("GitHub");
    await expect(page.locator('.contact-link-btn[href*="linkedin.com"]')).toContainText("LinkedIn");
  });

  test("the pane keeps the owner's own sentence and its full size (as before the design cleanup), in both languages", async ({ page }) => {
    await page.setViewportSize({ width: 1834, height: 1000 });
    const p = page.locator('#kontakt [data-i18n="contact.text"]');
    const size = () => page.evaluate(() => { const r = document.querySelector("#kontakt .section-inner").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
    await expect(p).toHaveText("Har du noen spørsmål eller vil komme i kontakt? Ikke nøl med å sende meg en mail!");
    let s = await size();
    expect(s.w, JSON.stringify(s)).toBeGreaterThan(740);
    expect(s.h, JSON.stringify(s)).toBeGreaterThanOrEqual(276);
    await page.click(".lang-toggle");
    await expect(p).toHaveText("Do you have any questions or want to get in touch? Don’t hesitate to send me an email!");
    s = await size();
    expect(s.w, JSON.stringify(s)).toBeGreaterThan(740);
    expect(s.h, JSON.stringify(s)).toBeGreaterThanOrEqual(276);
  });

  test("button labels switch to English", async ({ page }) => {
    await page.click(".lang-toggle");
    await expect(page.locator('.contact-link-btn[href^="mailto:"]')).toContainText("Email");
    await expect(page.locator('.contact-link-btn[href*="github.com"]')).toContainText("GitHub");
    await expect(page.locator('.contact-link-btn[href*="linkedin.com"]')).toContainText("LinkedIn");
  });

  test("external links open in new tab", async ({ page }) => {
    const githubBtn = page.locator('.contact-link-btn[href*="github.com"]');
    const linkedinBtn = page.locator('.contact-link-btn[href*="linkedin.com"]');
    await expect(githubBtn).toHaveAttribute("target", "_blank");
    await expect(linkedinBtn).toHaveAttribute("target", "_blank");
  });

  test("external links have rel noopener noreferrer", async ({ page }) => {
    const githubBtn = page.locator('.contact-link-btn[href*="github.com"]');
    const linkedinBtn = page.locator('.contact-link-btn[href*="linkedin.com"]');
    await expect(githubBtn).toHaveAttribute("rel", "noopener noreferrer");
    await expect(linkedinBtn).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("buttons have aria-labels", async ({ page }) => {
    await expect(page.locator('.contact-link-btn[href^="mailto:"]')).toHaveAttribute("aria-label", "Send e-post");
    await expect(page.locator('.contact-link-btn[href*="github.com"]')).toHaveAttribute("aria-label", "GitHub");
    await expect(page.locator('.contact-link-btn[href*="linkedin.com"]')).toHaveAttribute("aria-label", "LinkedIn");
  });

  test("contact text is displayed on a single line", async ({ page }) => {
    const p = page.locator("#kontakt p");
    const style = await p.evaluate(el => getComputedStyle(el).whiteSpace);
    expect(style).toBe("nowrap");
  });

  test("email button has envelope icon", async ({ page }) => {
    const icon = page.locator('.contact-link-btn[href^="mailto:"] svg.icon-envelope');
    await expect(icon).toBeAttached();
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  test("GitHub button has GitHub icon", async ({ page }) => {
    const icon = page.locator('.contact-link-btn[href*="github.com"] svg.icon-github');
    await expect(icon).toBeAttached();
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  test("LinkedIn button has LinkedIn icon", async ({ page }) => {
    const icon = page.locator('.contact-link-btn[href*="linkedin.com"] svg.icon-linkedin');
    await expect(icon).toBeAttached();
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  test("icons appear before text in buttons", async ({ page }) => {
    const emailBtn = page.locator('.contact-link-btn[href^="mailto:"]');
    const firstChild = emailBtn.locator('> :first-child');
    await expect(firstChild).toHaveClass(/icon-envelope/);
  });
});

test.describe("Colour theme picker", () => {
  // Themes are geological periods, in time order
  const THEMES = {
    hadean: { mode: "dark", bg: "rgb(22, 12, 10)", meta: "#160c0a" },
    cambrian: { mode: "dark", bg: "rgb(12, 22, 18)", meta: "#0c1612" },
    devonian: { mode: "dark", bg: "rgb(23, 19, 14)", meta: "#17130e" },
    cretaceous: { mode: "dark", bg: "rgb(15, 17, 23)", meta: "#0f1117" },
    quaternary: { mode: "light", bg: "rgb(214, 218, 225)", meta: "#d6dae1" },
  };

  async function choose(page, theme) {
    await page.click("#theme-toggle");
    await page.click(`.theme-option[data-theme-value="${theme}"]`);
  }

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(PAGE_URL);
  });

  test("picker button is visible and labelled", async ({ page }) => {
    const toggle = page.locator("#theme-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-label", "Velg fargetema");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAttribute("aria-controls", "theme-menu");
    await expect(page.locator("#theme-menu")).toBeHidden();
  });

  test("defaults to Kritt (cretaceous, dark)", async ({ page }) => {
    await expect(page.locator("html")).toHaveAttribute("data-theme", "cretaceous");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect(page.locator('.theme-option[data-theme-value="cretaceous"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("opens a menu with four geological periods and focuses the current one", async ({ page }) => {
    await page.click("#theme-toggle");
    await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#theme-menu")).toBeVisible();
    await expect(page.locator(".theme-menu-title")).toHaveText("Geologisk periode");
    await expect(page.locator(".theme-label > span")).toHaveText(["Hadeikum", "Kambrium", "Devon", "Kritt", "Kvartær"]);
    await expect(page.locator(".theme-label small")).toHaveText([
      "4,6–4,0 mrd. år siden", "539–487 mill. år siden", "419–359 mill. år siden", "145–66 mill. år siden", "2,6 mill. år siden – i dag",
    ]);
    await expect(page.locator('.theme-option[data-theme-value="cretaceous"]')).toBeFocused();
  });

  test("each period has its own icon, hidden from screen readers", async ({ page }) => {
    for (const theme of Object.keys(THEMES)) {
      const icon = page.locator(`.theme-option[data-theme-value="${theme}"] .theme-icon`);
      await expect(icon).toHaveAttribute("aria-hidden", "true");
      await expect(icon.locator("svg .ti-a").first()).toBeAttached();
    }
    // magma, trilobite, meteorite (with a fiery trail) and a woolly mammoth
    // with its curved tusk
    await expect(page.locator('.theme-option[data-theme-value="cretaceous"] .ti-trail line')).toHaveCount(3);
    await expect(page.locator('.theme-option[data-theme-value="quaternary"] .theme-icon svg .ti-tusk')).toHaveCount(1);
    // Devon, the age of fishes: an armoured fish with its eye
    await expect(page.locator('.theme-option[data-theme-value="devonian"] .theme-icon svg .ti-eye')).toHaveCount(1);
  });

  test("the palette button shows a rainbow of the main period colours, at the language button's height", async ({ page }) => {
    for (const theme of ["cretaceous", "quaternary"]) {
      if (theme !== "cretaceous") await choose(page, theme);
      const fills = await page.locator("#theme-toggle svg .pal-dot").evaluateAll((dots) =>
        dots.map((d) => getComputedStyle(d).fill)
      );
      expect(fills).toHaveLength(4);
      expect(new Set(fills).size).toBe(4);
      // none of them is the plain outline colour of the button
      const outline = await page.locator("#theme-toggle").evaluate((b) => getComputedStyle(b).color);
      for (const f of fills) expect(f).not.toBe(outline);
    }
    const heights = await page.evaluate(() =>
      ["#theme-toggle", ".lang-toggle"].map((s) => document.querySelector(s).getBoundingClientRect().height)
    );
    expect(heights[0]).toBe(heights[1]);
  });

  for (const [theme, expected] of Object.entries(THEMES)) {
    test(`choosing ${theme} applies, marks and saves it`, async ({ page }) => {
      if (theme === "cretaceous") await choose(page, "quaternary");
      await choose(page, theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("html")).toHaveAttribute("data-mode", expected.mode);
      await expect(page.locator(`.theme-option[data-theme-value="${theme}"]`)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator('.theme-option[aria-pressed="true"]')).toHaveCount(1);
      await expect(page.locator("body")).toHaveCSS("background-color", expected.bg);
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", expected.meta);
      expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(theme);
      // menu closes and focus returns to the button
      await expect(page.locator("#theme-menu")).toBeHidden();
      await expect(page.locator("#theme-toggle")).toBeFocused();
    });
  }

  test("the front photo stays the same in every colour theme", async ({ page }) => {
    for (const theme of Object.keys(THEMES)) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      const bg = await page.locator("#hjem").evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(bg).toContain("hero-galdhopiggen");
    }
  });

  test("saved theme is restored on reload and on other pages", async ({ page }) => {
    await choose(page, "hadean");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "hadean");
    await page.goto(BACHELOR_URL);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "hadean");
    await expect(page.locator('.theme-option[data-theme-value="hadean"]')).toHaveAttribute("aria-pressed", "true");
  });

  for (const [old, now] of [["dark", "cretaceous"], ["light", "quaternary"], ["white", "quaternary"], ["green", "cambrian"], ["purple", "hadean"], ["natural", "devonian"]]) {
    test(`a choice saved under the old name ${old} becomes ${now}`, async ({ page }) => {
      await page.evaluate((v) => localStorage.setItem("theme", v), old);
      await page.goto(PAGE_URL);
      await expect(page.locator("html")).toHaveAttribute("data-theme", now);
      expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(now);
    });
  }

  test("Escape closes the menu and returns focus", async ({ page }) => {
    await page.click("#theme-toggle");
    await page.keyboard.press("Escape");
    await expect(page.locator("#theme-menu")).toBeHidden();
    await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#theme-toggle")).toBeFocused();
  });

  test("arrow keys move between periods and Enter picks one", async ({ page }) => {
    await page.focus("#theme-toggle");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('.theme-option[data-theme-value="quaternary"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('.theme-option[data-theme-value="hadean"]')).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Home");
    await expect(page.locator('.theme-option[data-theme-value="hadean"]')).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator('.theme-option[data-theme-value="quaternary"]')).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('.theme-option[data-theme-value="cretaceous"]')).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('.theme-option[data-theme-value="devonian"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "devonian");
  });

  test("clicking outside closes the menu without changing the theme", async ({ page }) => {
    await page.click("#theme-toggle");
    await page.mouse.click(10, 400);
    await expect(page.locator("#theme-menu")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "cretaceous");
  });

  test("period names follow the language", async ({ page }) => {
    await page.click(".lang-toggle");
    await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-label", "Choose colour theme");
    await expect(page.locator(".theme-menu-title")).toHaveText("Geological period");
    await expect(page.locator(".theme-label > span")).toHaveText(["Hadean", "Cambrian", "Devonian", "Cretaceous", "Quaternary"]);
    await expect(page.locator(".theme-label small").nth(2)).toHaveText("419–359 million years ago");
    await expect(page.locator(".theme-label small").last()).toHaveText("2.6 million years ago – today");
  });

  test("works on the mobile layout", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(PAGE_URL);
    await choose(page, "cambrian");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "cambrian");
    await expect(page.locator("#theme-menu")).toBeHidden();
  });

  test("the open menu fits on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(PAGE_URL);
    await page.click("#theme-toggle");
    const box = await page.locator("#theme-menu").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y + box.height).toBeLessThanOrEqual(568);
  });

  test("an unknown saved value falls back to the system preference", async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("theme", "neon"));
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(PAGE_URL);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "quaternary");
  });

  test("respects prefers-color-scheme light when no saved preference", async ({ page }) => {
    await page.evaluate(() => localStorage.removeItem("theme"));
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(PAGE_URL);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "quaternary");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  });
});

test.describe("The closed theme menu costs nothing", () => {
  // its check mark once showed (to the browser) though the menu was closed,
  // so the header's blur was worked out for the whole height of the menu
  test("the check mark of the chosen theme is hidden with the menu, and shows in the open one", async ({ page }) => {
    await page.goto(PAGE_URL);
    const check = page.locator('.theme-option[aria-pressed="true"] .theme-check');
    await expect(check).toHaveCount(1);
    await expect(check).toHaveCSS("visibility", "hidden");
    await page.locator("#theme-toggle, .theme-toggle").first().click();
    await expect(check).toHaveCSS("visibility", "visible");
    await expect(page.locator('.theme-option[aria-pressed="false"] .theme-check').first()).toHaveCSS("visibility", "hidden");
  });
});

test.describe("Navigation active highlighting", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("bachelor nav link points to bacheloroppgave.html", async ({ page }) => {
    const bachelorLink = page.locator('nav a[href="bacheloroppgave.html"]');
    await expect(bachelorLink).toBeVisible();
    await expect(bachelorLink).toHaveAttribute("href", "bacheloroppgave.html");
  });

  test("there is no Kontakt link in the nav", async ({ page }) => {
    await expect(page.locator('nav a[href="#kontakt"]')).toHaveCount(0);
  });

  test("only one nav link is active at a time", async ({ page }) => {
    const hrefs = ['#hjem', '#om-meg', '#bakgrunn'];
    for (const href of hrefs) {
      await page.locator('nav ul a[href="' + href + '"]').click();
      await page.waitForTimeout(900);
      const activeLinks = page.locator('nav a.nav-active');
      await expect(activeLinks).toHaveCount(1);
    }
  });
});

test.describe("Multi-page navigation", () => {
  test("index.html bachelor nav link points to bacheloroppgave.html", async ({ page }) => {
    await page.goto(PAGE_URL);
    const link = page.locator('nav a[data-i18n="nav.bachelor"]');
    await expect(link).toHaveAttribute("href", "bacheloroppgave.html");
  });

  test("bacheloroppgave.html has nav links back to index.html", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator('nav a[data-i18n="nav.home"]')).toHaveAttribute("href", "index.html#hjem");
    await expect(page.locator('nav a[data-i18n="nav.about"]')).toHaveAttribute("href", "index.html#om-meg");
    await expect(page.locator('nav a[data-i18n="nav.background"]')).toHaveAttribute("href", "index.html#bakgrunn");
    await expect(page.locator('nav a[data-i18n="nav.contact"]')).toHaveCount(0);
  });

  test("bacheloroppgave.html bachelor link points to #bachelor", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator('nav a[data-i18n="nav.bachelor"]')).toHaveAttribute("href", "#bachelor");
  });

  // From a subpage, Om meg and Bakgrunn open the front page right at the
  // section: no glide down from the top of the page.
  for (const [from, hash] of [[BACHELOR_URL, "om-meg"], ["/geologi.html", "om-meg"], [BACHELOR_URL, "bakgrunn"], ["/geologi.html", "bakgrunn"]]) {
    test(`from ${from} the ${hash} link lands straight on the section`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(from);
      await page.addInitScript(() => {
        window.__ys = [];
        const t0 = performance.now();
        const tick = () => {
          window.__ys.push(Math.round(window.scrollY));
          if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.click(`nav a[href="index.html#${hash}"]`);
      await expect(page).toHaveURL(new RegExp(`index\\.html#${hash}$`));
      await page.waitForTimeout(1700);
      const ys = await page.evaluate(() => window.__ys);
      const final = ys[ys.length - 1];
      expect(final).toBeGreaterThan(300);
      // a glide passes through many positions on the way; a jump does not
      const between = new Set(ys.filter((y) => y > 0 && Math.abs(y - final) > 120));
      expect(between.size).toBeLessThanOrEqual(1);
      const r = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), hash);
      if (hash === "om-meg") expect(Math.round(r.bottom)).toBe(900);
      else expect(Math.round(r.top)).toBeLessThanOrEqual(80);
      // in-page links glide again once the page has settled (which a busy
      // machine takes longer over)
      await expect(page.locator("html")).not.toHaveClass(/\barriving\b/);
    });
  }

  // Coming from Geologi or the thesis page, Om meg must end exactly like the
  // menu link on the front page: the picture's bottom edge on the window's
  // bottom edge, with no strip of Bakgrunn under it, even if the page or the
  // window still changes a little after the jump.
  const omBottom = (page) => page.evaluate(() => Math.round(document.getElementById("om-meg").getBoundingClientRect().bottom));
  const arriveAtOmMeg = async (page, height) => {
    await page.setViewportSize({ width: 1440, height });
    await page.goto("/geologi.html");
    await page.click('nav a[href="index.html#om-meg"]');
    await expect(page).toHaveURL(/index\.html#om-meg$/);
    await page.waitForLoadState("load");
  };

  test("from a subpage Om meg leaves no strip under the picture on a window a little taller than the section", async ({ page }) => {
    await arriveAtOmMeg(page, 1000);
    await expect.poll(() => omBottom(page)).toBe(1000);
    await page.waitForTimeout(600);
    expect(await omBottom(page)).toBe(1000);
  });

  test("from a subpage Om meg keeps the picture on the window's bottom edge while the page settles", async ({ page }) => {
    await arriveAtOmMeg(page, 900);
    await expect.poll(() => omBottom(page)).toBe(900);
    // the window grows a few pixels just after the page has loaded
    await page.setViewportSize({ width: 1440, height: 904 });
    await expect.poll(() => omBottom(page)).toBe(904);
    // the page above shrinks a little, in a browser that does not hold the view still
    await page.evaluate(() => {
      document.documentElement.style.overflowAnchor = "none";
      document.getElementById("hjem").style.minHeight = "calc(100vh - 9px)";
    });
    await expect.poll(() => omBottom(page)).toBe(904);
    // the browser's own jump to #om-meg (the section's top at the window's top) is undone too
    await page.evaluate(() => document.getElementById("om-meg").scrollIntoView({ behavior: "instant" }));
    await expect.poll(() => omBottom(page)).toBe(904);
    // and so is a small move that the reader did not make (no wheel, key, touch or mouse)
    await page.evaluate(() => window.scrollBy({ top: 4, behavior: "instant" }));
    await expect.poll(() => omBottom(page)).toBe(904);
  });

  test("from a subpage Om meg stays on the window's bottom edge when the picture changes height", async ({ page }) => {
    // A scroll bar that shows up just after the jump makes the page about
    // 15 px narrower, so the picture gets about 4 px shorter. Chrome's scroll
    // anchoring held the picture's top edge still and slid the whole page
    // 4 px down with it, leaving a strip of Bakgrunn under the picture. This
    // makes the picture 4 px shorter without touching any size property,
    // which Chrome would take as a reason not to anchor.
    const shorter = () => page.evaluate(() => {
      const scene = document.querySelector("#om-meg .about-scene");
      const r = scene.getBoundingClientRect();
      scene.style.aspectRatio = r.width + " / " + (r.height - 4);
    });
    const anchoring = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowAnchor);
    await arriveAtOmMeg(page, 900);
    await expect.poll(() => omBottom(page)).toBe(900);
    await shorter();
    await page.waitForTimeout(300);
    expect(await omBottom(page)).toBe(900);
    // while the page settles, the browser does not nudge the page at all
    expect(await anchoring()).toBe("none");
    // once it has settled, scroll anchoring is back, but holds the section, not the picture
    await expect.poll(anchoring, { timeout: 8000 }).toBe("auto");
    await shorter();
    await page.waitForTimeout(300);
    expect(await omBottom(page)).toBe(900);
  });

  test("from a subpage Om meg never pulls back a reader who has started scrolling", async ({ page }) => {
    // by mouse wheel
    await arriveAtOmMeg(page, 900);
    await expect.poll(() => omBottom(page)).toBe(900);
    let y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 300);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 300);
    // by the scroll bar: Chrome reports the press like any mouse press, so even a short move stays
    await arriveAtOmMeg(page, 900);
    await expect.poll(() => omBottom(page)).toBe(900);
    y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.move(1435, 200);
    await page.mouse.down();
    await page.evaluate(() => window.scrollBy({ top: 20, behavior: "instant" }));
    await page.mouse.up();
    await page.waitForTimeout(700);
    expect(Math.round(await page.evaluate(() => window.scrollY))).toBe(Math.round(y0 + 20));
    // by the scroll bar in a browser that does not report the press: a long
    // move that nothing on the page explains
    await arriveAtOmMeg(page, 900);
    await expect.poll(() => omBottom(page)).toBe(900);
    y0 = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy({ top: 300, behavior: "instant" }));
    await page.waitForTimeout(700);
    expect(Math.round(await page.evaluate(() => window.scrollY))).toBe(Math.round(y0 + 300));
  });

  test("the subpages have no label above their heading, and Geologi ends with Norway's history", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator("#bachelor .section-label")).toHaveCount(0);
    await expect(page.locator("#bachelor h1")).toBeVisible();
    await page.goto("/geologi.html");
    await expect(page.locator("#geo-intro .section-label")).toHaveCount(0);
    await expect(page.locator("#geofare, #geolog, .hazard-list, .geo-home-link")).toHaveCount(0);
    await expect(page.locator(".toc a")).toHaveCount(4);
    await expect(page.locator("main > section").last()).toHaveAttribute("id", "norge");
  });

  test("Geologi no longer has the Earth's history timeline, and the colour menu still works", async ({ page }) => {
    await page.goto("/geologi.html");
    await expect(page.locator("#jordas-historie, .eh, [data-apply-theme]")).toHaveCount(0);
    const ids = await page.locator("main > section").evaluateAll((s) => s.map((x) => x.id));
    expect(ids).toEqual(["geo-intro", "bergarter", "platetektonikk", "wilson", "norge"]);
    const toc = await page.locator(".toc a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    expect(toc).toEqual(["#bergarter", "#platetektonikk", "#wilson", "#norge"]);
    await expect(page.locator("#norge")).toHaveClass(/alt/);
    await page.click("#theme-toggle");
    await page.locator('#theme-menu [data-theme-value="hadean"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "hadean");
  });

  test("Geohazards is written as one word on every page", async ({ page }) => {
    for (const url of [PAGE_URL, BACHELOR_URL, "/geologi.html", STARSTEER_URL, COP2025_URL, COP2024_URL]) {
      await page.goto(url);
      await page.click(".lang-toggle");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      const text = await page.evaluate(() => document.title + " " + document.body.innerText);
      expect(text).not.toMatch(/Geo-?\s?Hazards?/);
      await page.evaluate(() => localStorage.removeItem("lang"));
    }
  });
});

test.describe("Accordion component in Bakgrunn section", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("accordion exists in the bakgrunn section", async ({ page }) => {
    const accordion = page.locator("#bakgrunn .accordion");
    await expect(accordion.first()).toBeVisible();
  });

  test("accordion is collapsed by default", async ({ page }) => {
    const details = page.locator("#bakgrunn details.accordion").first();
    await expect(details).not.toHaveAttribute("open", "");
  });

  test("study subsection heading has correct Norwegian title", async ({ page }) => {
    const heading = page.locator('h3[data-i18n="background.study.title"]');
    await expect(heading).toHaveText("Faglig bakgrunn");
  });

  test("nested accordion contains course table with correct courses", async ({ page }) => {
    const nestedSummary = page.locator('summary[data-i18n="study.accordion.title"]');
    await nestedSummary.click();
    const table = page.locator("#bakgrunn .degree-row .course-table");
    await expect(table).toBeVisible();
    const courseRows = page.locator("#bakgrunn .degree-row .course-table tbody tr:not(.semester-row)");
    await expect(courseRows).toHaveCount(18);
    await expect(courseRows.first()).toContainText("MA414");
  });

  test("study subsection heading switches to English", async ({ page }) => {
    await page.click(".lang-toggle");
    const heading = page.locator('h3[data-i18n="background.study.title"]');
    await expect(heading).toHaveText("Academic background");
  });

  test("nested accordion content switches to English", async ({ page }) => {
    await page.click(".lang-toggle");
    const nestedSummary = page.locator('summary[data-i18n="study.accordion.title"]');
    await nestedSummary.click();
    const firstCourse = page.locator("#bakgrunn .degree-row .course-table tbody tr:not(.semester-row)").first();
    await expect(firstCourse).toContainText("MA414");
    await expect(firstCourse).toContainText("Mathematics for Natural Sciences");
  });
});

test.describe("Footer copyright", () => {
  test("footer shows '© 2026 Vetle Lunde' on index", async ({ page }) => {
    await page.goto(PAGE_URL);
    const footer = page.locator("footer");
    await expect(footer).toContainText("2026 Vetle Lunde");
  });

  test("footer shows '© 2026 Vetle Lunde' on bacheloroppgave", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const footer = page.locator("footer");
    await expect(footer).toContainText("2026 Vetle Lunde");
  });
});

test.describe("StarSteer link", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("StarSteer text is a link to rogii.com", async ({ page }) => {
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    await expect(link).toBeVisible();
    await expect(link).toHaveText("StarSteer");
  });

  test("StarSteer link opens in new tab", async ({ page }) => {
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  });

  test("StarSteer link is underlined, like every link in the text", async ({ page }) => {
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    const textDecoration = await link.evaluate(el => getComputedStyle(el).textDecorationLine);
    expect(textDecoration).toBe("underline");
  });

  test("StarSteer link visited colour matches accent colour", async ({ page }) => {
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    // Verify the link color matches --accent (the :visited rule re-applies the accent colour)
    const { linkColor, accentColor } = await link.evaluate(el => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      // Create a temporary element to resolve the CSS variable to an rgb value
      const tmp = document.createElement("span");
      tmp.style.color = "var(--accent)";
      document.body.appendChild(tmp);
      const resolved = getComputedStyle(tmp).color;
      document.body.removeChild(tmp);
      return { linkColor: getComputedStyle(el).color, accentColor: resolved };
    });
    expect(linkColor).toBe(accentColor);
  });

  test("StarSteer link is also present in English", async ({ page }) => {
    await page.click(".lang-toggle");
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    await expect(link).toBeVisible();
    await expect(link).toHaveText("StarSteer");
  });

  test("StarSteer link in English opens in new tab", async ({ page }) => {
    await page.click(".lang-toggle");
    const link = page.locator('#bakgrunn [data-i18n-html="about.job2.text"] a[href="https://www.rogii.com/products/starsteer"]');
    await expect(link).toHaveAttribute("target", "_blank");
  });
});

test.describe("StarSteer page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(STARSTEER_URL);
  });

  test("has a footer with '© 2026 Vetle Lunde'", async ({ page }) => {
    const footer = page.locator("footer");
    await expect(footer).toContainText("2026 Vetle Lunde");
  });

  test("has nav links back to index.html", async ({ page }) => {
    await expect(page.locator('nav a[data-i18n="nav.home"]')).toHaveAttribute("href", "index.html#hjem");
  });

  test("contains StarSteer content", async ({ page }) => {
    const body = page.locator("body");
    await expect(body).toContainText("StarSteer");
  });
});

test.describe("ConocoPhillips 2025 page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(COP2025_URL);
  });

  test("has a footer with '© 2026 Vetle Lunde'", async ({ page }) => {
    const footer = page.locator("footer");
    await expect(footer).toContainText("2026 Vetle Lunde");
  });

  test("has nav links back to index.html", async ({ page }) => {
    await expect(page.locator('nav a[data-i18n="nav.home"]')).toHaveAttribute("href", "index.html#hjem");
  });

  test("contains ConocoPhillips 2025 content", async ({ page }) => {
    const body = page.locator("body");
    await expect(page.locator(".info-cards")).toContainText("ConocoPhillips");
    await expect(page.locator("h1")).toContainText("2025");
  });

  test("has an h1 element", async ({ page }) => {
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

test.describe("ConocoPhillips 2024 page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(COP2024_URL);
  });

  test("has a footer with '© 2026 Vetle Lunde'", async ({ page }) => {
    const footer = page.locator("footer");
    await expect(footer).toContainText("2026 Vetle Lunde");
  });

  test("has nav links back to index.html", async ({ page }) => {
    await expect(page.locator('nav a[data-i18n="nav.home"]')).toHaveAttribute("href", "index.html#hjem");
  });

  test("contains ConocoPhillips 2024 content", async ({ page }) => {
    const body = page.locator("body");
    await expect(page.locator(".info-cards")).toContainText("ConocoPhillips");
    await expect(page.locator("h1")).toContainText("2024");
  });

  test("has an h1 element", async ({ page }) => {
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

test.describe("Accessibility improvements", () => {
  test("nav has aria-label on index page", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator("nav")).toHaveAttribute("aria-label", "Hovednavigasjon");
  });

  test("nav has aria-label on bacheloroppgave page", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator("nav")).toHaveAttribute("aria-label", "Hovednavigasjon");
  });

  test("nav has aria-label on starsteer page", async ({ page }) => {
    await page.goto(STARSTEER_URL);
    await expect(page.locator("nav")).toHaveAttribute("aria-label", "Hovednavigasjon");
  });

  test("nav aria-label switches to English", async ({ page }) => {
    await page.goto(PAGE_URL);
    await page.click(".lang-toggle");
    await expect(page.locator("nav")).toHaveAttribute("aria-label", "Main navigation");
  });


  test("gallery images have loading=lazy on bacheloroppgave", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const imgs = page.locator("#metode .gallery-grid img");
    await expect(imgs.nth(0)).toHaveAttribute("loading", "lazy");
    await expect(imgs.nth(1)).toHaveAttribute("loading", "lazy");
    await expect(imgs.nth(2)).toHaveAttribute("loading", "lazy");
  });


  test("images have width and height attributes on bacheloroppgave", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const imgs = page.locator("#metode .gallery-grid img");
    await expect(imgs.nth(0)).toHaveAttribute("width");
    await expect(imgs.nth(0)).toHaveAttribute("height");
  });

  test("bacheloroppgave page has an h1 element", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("starsteer page has an h1 element", async ({ page }) => {
    await page.goto(STARSTEER_URL);
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

test.describe("SEO improvements", () => {
  test("index has canonical URL", async ({ page }) => {
    await page.goto(PAGE_URL);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute("href", "https://lundev42.github.io/");
  });

  test("bacheloroppgave has correct canonical URL", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute("href", "https://lundev42.github.io/bacheloroppgave.html");
  });

  test("starsteer has correct canonical URL", async ({ page }) => {
    await page.goto(STARSTEER_URL);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute("href", "https://lundev42.github.io/starsteer.html");
  });

  test("bacheloroppgave has correct og:url", async ({ page }) => {
    await page.goto(BACHELOR_URL);
    const ogUrl = page.locator('meta[property="og:url"]');
    await expect(ogUrl).toHaveAttribute("content", "https://lundev42.github.io/bacheloroppgave.html");
  });

  test("all pages have og:image meta tag", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);

    await page.goto(BACHELOR_URL);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);

    await page.goto(STARSTEER_URL);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  });
});

test.describe('Motion design (impeccable skill)', function () {
  test('CSS motion tokens are defined in :root', async function ({ page }) {
    await page.goto(PAGE_URL);
    var easeOutQuart = await page.evaluate(function () {
      return getComputedStyle(document.documentElement).getPropertyValue('--ease-out-quart').trim();
    });
    expect(easeOutQuart).toBe('cubic-bezier(0.25, 1, 0.5, 1)');
    var easeOutExpo = await page.evaluate(function () {
      return getComputedStyle(document.documentElement).getPropertyValue('--ease-out-expo').trim();
    });
    expect(easeOutExpo).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
  });

  test('interactive elements have active pressed states', async function ({ page }) {
    await page.goto(PAGE_URL);
    var hasActiveRule = await page.evaluate(function () {
      var sheets = document.styleSheets;
      for (var s = 0; s < sheets.length; s++) {
        try {
          var rules = sheets[s].cssRules;
          for (var r = 0; r < rules.length; r++) {
            if (rules[r].selectorText && rules[r].selectorText.indexOf('.contact-link-btn:active') !== -1) {
              return true;
            }
          }
        } catch (e) {}
      }
      return false;
    });
    expect(hasActiveRule).toBe(true);
  });

  test('photos hold still under the mouse', async function ({ page }) {
    await page.goto(BACHELOR_URL);
    var photo = page.locator('.gallery-grid img').first();
    await photo.scrollIntoViewIfNeeded();
    var before = await photo.boundingBox();
    await photo.hover();
    await page.waitForTimeout(400);
    var after = await photo.boundingBox();
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    await expect(photo).toHaveCSS('box-shadow', 'none');
  });

  test('text is there at once: nothing waits to fade in while scrolling', async function ({ page }) {
    // (the words on the front picture do fade in with it, as the page opens,
    // and the ones in the closed Wilson model wait for it to be opened)
    for (var path of ['/index.html', '/geologi.html', '/bacheloroppgave.html']) {
      await page.goto(path);
      var hidden = await page.evaluate(function () {
        return Array.from(document.querySelectorAll('main p, main h2, main h3, main li')).filter(function (el) {
          for (var n = el; n && n.nodeType === 1; n = n.parentElement) if (getComputedStyle(n).opacity !== '1') return !el.closest('#hjem, dialog, .work-sketches, .geo-scene, .about-scene, .peak-group');
          return false;
        }).map(function (el) { return el.textContent.trim().slice(0, 30); });
      });
      expect(hidden, path).toEqual([]);
    }
  });

  test('prefers-reduced-motion is respected', async function ({ page }) {
    await page.goto(PAGE_URL);
    var hasReducedMotion = await page.evaluate(function () {
      var sheets = document.styleSheets;
      for (var s = 0; s < sheets.length; s++) {
        try {
          var rules = sheets[s].cssRules;
          for (var r = 0; r < rules.length; r++) {
            if (rules[r].conditionText && rules[r].conditionText.indexOf('prefers-reduced-motion') !== -1) {
              return true;
            }
          }
        } catch (e) {}
      }
      return false;
    });
    expect(hasReducedMotion).toBe(true);
  });
});

/* ── CSS Fix Tests ── */

// The owner's round portrait (2026-12-17): face, hair, neck and a little of
// the t-shirt, right of the intro text, in a thin ring in the period's colour.
test.describe("Round profile photo", () => {
  for (const theme of ["cretaceous", "devonian", "quaternary"]) {
    test(`the photo is round, with a thin ring in the period's accent colour (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      await page.goto(PAGE_URL);
      const r = await page.locator("#om-meg .profile-photo").evaluate((el) => {
        const cs = getComputedStyle(el);
        const probe = document.createElement("span");
        probe.style.color = "var(--accent)";
        el.appendChild(probe);
        const accent = getComputedStyle(probe).color;
        probe.remove();
        const box = el.getBoundingClientRect();
        return { radius: cs.borderTopLeftRadius, width: cs.borderTopWidth, style: cs.borderTopStyle, color: cs.borderTopColor, accent, w: box.width, h: box.height };
      });
      expect(r.radius).toBe("50%");
      expect(r.width).toBe("2px");
      expect(r.style).toBe("solid");
      expect(r.color).toBe(r.accent);
      expect(Math.abs(r.w - r.h)).toBeLessThanOrEqual(0.5);
    });
  }

  test("on a computer the photo sits where the old photo was: right edge of the content, level with the text", async ({ page }) => {
    // no scroll-reveal slide, so every box is measured at rest
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    const img = page.locator("#om-meg .profile-photo img");
    await expect(img).toHaveAttribute("src", "images/optimized/vetle-portrett-600.webp");
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(600);
    expect(await img.evaluate((el) => el.naturalHeight)).toBe(600);
    const photo = await page.locator("#om-meg .profile-photo").boundingBox();
    const intro = await page.locator('#om-meg [data-i18n="about.text"]').boundingBox();
    const text = await page.locator("#om-meg .text-col").boundingBox();
    expect(photo.x).toBeGreaterThan(text.x + text.width);
    expect(photo.y).toBeLessThan(intro.y + intro.height);
    expect(photo.y + photo.height).toBeGreaterThan(intro.y);
    // the old photo's place (until 2026-11-30): a 250 px column at the right
    // edge of the content, centred on the text; the round photo is centred in it
    const col = await page.locator("#om-meg .media-col").boundingBox();
    const inner = await page.locator("#om-meg .section-inner").boundingBox();
    expect(Math.round(col.width)).toBe(250);
    expect(Math.abs(col.x + col.width - (inner.x + inner.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(photo.x + photo.width / 2 - (col.x + col.width / 2))).toBeLessThanOrEqual(1);
    expect(Math.abs(photo.y + photo.height / 2 - (inner.y + inner.height / 2))).toBeLessThanOrEqual(1);
  });
});

test.describe("The menu shows where the reader is", () => {
  for (const theme of ["devonian", "quaternary"]) {
    test(`the current page's word stands out, with a small peak on the bar's lower edge (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      for (const [url, word] of [[PAGE_URL, "Hjem"], [BACHELOR_URL, "Bacheloroppgave"], [STARSTEER_URL, "Bakgrunn"]]) {
        await page.goto(url);
        const active = page.locator("nav ul a.nav-active");
        await expect(active).toHaveText(word);
        // (after the colour has faded over)
        await page.waitForTimeout(350);
        const r = await active.evaluate((a) => {
          const cs = getComputedStyle(a), peak = getComputedStyle(a, "::after"), other = getComputedStyle(document.querySelector("nav ul a:not(.nav-active)"));
          const heading = document.createElement("i"); heading.style.color = "var(--text-heading)"; heading.style.background = "var(--accent)"; document.body.append(heading);
          const h = getComputedStyle(heading);
          return { color: cs.color, back: cs.backgroundColor, heading: h.color, accent: h.backgroundColor, weight: +cs.fontWeight, other: { color: other.color, weight: +other.fontWeight, peak: getComputedStyle(document.querySelector("nav ul a:not(.nav-active)"), "::after").content },
            peak: { shown: peak.content !== "none", color: peak.backgroundColor, height: parseFloat(peak.height), bottom: a.getBoundingClientRect().bottom - parseFloat(peak.bottom) },
            bar: document.querySelector("nav").getBoundingClientRect().bottom, upper: cs.textTransform };
        });
        expect(r.color).toBe(r.heading);
        expect(r.back).toBe("rgba(0, 0, 0, 0)");
        expect(r.weight).toBeGreaterThan(r.other.weight);
        expect(r.other.color).not.toBe(r.heading);
        expect(r.other.peak).toBe("none");
        expect(r.peak.shown).toBe(true);
        expect(r.peak.color).toBe(r.accent);
        expect(r.peak.height).toBe(8);
        expect(Math.abs(r.peak.bottom - r.bar)).toBeLessThanOrEqual(1);
        expect(r.upper).toBe("none");
      }
    });
  }

  test("the bar is low, with the peak close under the word", async ({ page }) => {
    // (the owner, 2026-12-26: "as long as it doesnt make the header thicker", and 2026-12-27: "make the gap between the
    // mountain and the text slightly closer together so the header doesnt make up as much space"; it was 61, 61, 53 and 57)
    for (const [width, height, bar] of [[1901, 945, 49], [1440, 900, 49], [1000, 800, 49], [390, 844, 57]]) {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      const r = await page.locator("nav").evaluate((n) => {
        const a = n.querySelector("ul a.nav-active"), word = document.createRange(), peak = getComputedStyle(a, "::after");
        word.selectNodeContents(a);
        return { bar: n.getBoundingClientRect().height, root: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-height")),
          gap: a.getBoundingClientRect().bottom - parseFloat(peak.bottom) - parseFloat(peak.height) - word.getBoundingClientRect().bottom };
      });
      expect(r.bar, `${width} px`).toBe(bar);
      expect(r.root, "what the page is told about the bar, without its line").toBe(bar - 1);
      if (width < 769) continue;            // (there the words are in a menu of their own)
      expect(r.gap).toBeGreaterThan(5);
      expect(r.gap).toBeLessThan(10);
    }
  });

  test("the other words stay where they are when the reader comes to the next section", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const lang of ["nb", "en"]) {
      await page.goto(PAGE_URL);
      await page.evaluate(() => document.fonts.ready);
      if (lang === "en") await page.click(".lang-toggle");
      const spread = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll("nav ul a"));
        const seen = links.map(() => []);
        links.forEach((current) => {
          links.forEach((a) => a.classList.toggle("nav-active", a === current));
          links.forEach((a, i) => seen[i].push(a.getBoundingClientRect().left));
        });
        return Math.max(...seen.map((xs) => Math.max(...xs) - Math.min(...xs)));
      });
      expect(spread, lang).toBeLessThan(0.5);
    }
  });
});

test.describe("Navigation bar vertical centering (Fix 3)", () => {
  for (const url of [PAGE_URL, BACHELOR_URL, STARSTEER_URL]) {
    test(`the words and buttons in the bar stand on its middle line (${url})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const off = await page.evaluate(() => {
        const bar = document.querySelector("nav").getBoundingClientRect(), mid = (bar.top + bar.bottom) / 2;
        const words = Array.from(document.querySelectorAll("nav ul a")).map((a) => { const r = document.createRange(); r.selectNodeContents(a); return r.getBoundingClientRect(); });
        const rest = Array.from(document.querySelectorAll(".nav-brand, .lang-toggle, .theme-toggle")).map((e) => e.getBoundingClientRect());
        return words.concat(rest).map((b) => Math.abs((b.top + b.bottom) / 2 - mid));
      });
      expect(off.length).toBe(8);
      expect(Math.max(...off), JSON.stringify(off)).toBeLessThanOrEqual(1);
    });
  }
});

test.describe("About me photos", () => {
  test("only the profile photo is left; the three small photos and the viewer are gone", async ({ page }) => {
    await page.goto(PAGE_URL);
    // The round portrait is the only photo in the section.
    await expect(page.locator("#om-meg img")).toHaveCount(1);
    await expect(page.locator("#om-meg .profile-photo img")).toHaveCount(1);
    await expect(page.locator(".about-sub-gallery")).toHaveCount(0);
    await expect(page.locator("#lightbox")).toHaveCount(0);
    await expect(page.locator("[data-lightbox]")).toHaveCount(0);
  });
});

// the owner, 2026-12-22, picking one of six transitions: "implement nr 2, but
// i dont want the curves on each side": the front picture is a sheet with a
// straight edge that slides up and off "Om meg", which stands still under it
test.describe("The front picture lifts off About me", () => {
  const PERIODS = ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"];
  const go = async (page, y) => {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  // where the picture's edge and the section are, and what a reader sees in
  // the window's first, middle and last column just above and below the edge
  const look = (page) => page.evaluate(() => {
    const hero = document.getElementById("hjem"), about = document.getElementById("om-meg");
    const edge = hero.getBoundingClientRect().bottom, a = about.getBoundingClientRect(), w = document.documentElement.clientWidth;
    const at = (x, y) => { const e = document.elementFromPoint(x, y); return e ? (hero.contains(e) ? "picture" : about.contains(e) ? "about" : "other") : "nothing"; };
    const h2 = about.querySelector("h2"), r = h2.getBoundingClientRect(), nav = document.querySelector("nav").getBoundingClientRect().bottom;
    return {
      edge, top: a.top, bottom: a.bottom,
      above: [1, w / 2, w - 2].map((x) => at(x, edge - 2)), below: [1, w / 2, w - 2].map((x) => at(x, edge + 2)),
      heading: r.top >= nav && r.bottom <= window.innerHeight && [r.top + 1, r.bottom - 1].every((y) => h2.contains(document.elementFromPoint(r.left + 4, y))),
    };
  });

  for (const [width, height] of [[1901, 945], [1440, 1000]]) {
    test(`the section stands still under the picture until the picture has gone, and the picture's edge is straight (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      await expect(page.locator("#hjem")).toHaveCSS("border-radius", "0px");
      // from the first screen on, the section waits with its foot on the
      // window's lower edge, and nothing of it shows
      const first = await look(page);
      expect(first.edge).toBe(height);
      expect(Math.abs(first.bottom - height)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.getElementById("hjem").contains(document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 3)))).toBe(true);
      for (const part of [0.15, 0.4, 0.65, 0.85]) {
        await go(page, Math.round(height * part));
        const r = await look(page);
        const where = `${part}: ${JSON.stringify(r)}`;
        expect(Math.abs(r.edge - (height - Math.round(height * part))), where).toBeLessThanOrEqual(1);
        expect(Math.abs(r.top - first.top), where).toBeLessThanOrEqual(1);
        // straight across: picture above the edge and section below it, also
        // in the very corners
        expect(r.above, where).toEqual(["picture", "picture", "picture"]);
        expect(r.below, where).toEqual(["about", "about", "about"]);
      }
      // the picture has gone, and all of the section is there
      await go(page, height);
      const end = await look(page);
      expect(Math.abs(end.top - first.top), JSON.stringify(end)).toBeLessThanOrEqual(1);
      expect(Math.abs(end.bottom - height)).toBeLessThanOrEqual(1);
      expect(end.heading, JSON.stringify(end)).toBe(true);
    });
  }

  // the owner, 2026-12-23: "change it so that i have to scroll a little extra
  // to continue scrolling after About Me because right now there is a small
  // window where u have to scroll precisely to see the about me header, text
  // and image"
  test.describe("and stands still a little longer once the picture has gone", () => {
    // heading, words and portrait: is all of each in view, free of the menu
    // bar and of the picture?
    const whole = (page) => page.evaluate(() => {
      const from = Math.max(document.querySelector("nav").getBoundingClientRect().bottom, document.getElementById("hjem").getBoundingClientRect().bottom);
      return ["h2", ".text-col p:last-of-type", ".profile-photo"].every((s) => {
        const r = document.querySelector("#om-meg " + s).getBoundingClientRect();
        return r.top >= from - 1 && r.bottom <= window.innerHeight + 1;
      });
    });

    for (const [width, height, stay] of [[1901, 945, 460], [1366, 768, 460], [2560, 1305, 460], [820, 1180, 460], [390, 745, 300], [844, 390, 300]]) {
      test(`heading, words and portrait stay in view for ${stay} px of scrolling, then the page moves on (${width}x${height})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(PAGE_URL);
        await expect(page.locator(".front")).toHaveClass(/lifts/);
        await go(page, height);
        const start = await look(page);
        for (let y = 0; y <= stay; y += stay / 5) {
          await go(page, height + y);
          const r = await look(page);
          expect(Math.abs(r.top - start.top), `${y} px further: ${JSON.stringify(r)}`).toBeLessThanOrEqual(1);
          expect(await whole(page), `${y} px further: ${JSON.stringify(r)}`).toBe(true);
          // the section fills the window: neither the picture nor Bakgrunn,
          // and no empty strip above or below it
          expect(await page.evaluate(() => [0, window.innerHeight - 1].map((q) => document.getElementById("om-meg").contains(document.elementFromPoint(1, q)) || !!document.elementFromPoint(1, q).closest("nav")))).toEqual([true, true]);
          expect(r.top, JSON.stringify(r)).toBeLessThanOrEqual(1);
          expect(r.bottom, JSON.stringify(r)).toBeGreaterThanOrEqual(height - 1);
        }
        // from there the page scrolls on as ever, Bakgrunn right behind
        const end = await page.evaluate(() => { const s = document.getElementById("om-meg").getBoundingClientRect(); return document.querySelector(".front").getBoundingClientRect().bottom + window.scrollY - s.bottom; });
        await go(page, Math.round(end) + 200);
        const next = await look(page);
        expect(Math.abs(next.top - (start.top - 200)), JSON.stringify(next)).toBeLessThanOrEqual(1);
        expect(Math.abs(await page.evaluate(() => document.getElementById("bakgrunn").getBoundingClientRect().top) - next.bottom)).toBeLessThanOrEqual(1);
      });
    }

    test("a mouse wheel stops there for five clicks in a row", async ({ page }) => {
      await page.setViewportSize({ width: 1901, height: 945 });
      await page.goto(PAGE_URL);
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      await page.mouse.move(950, 500);
      const seen = [];
      for (let click = 1; click <= 16; click++) {
        await page.mouse.wheel(0, 100);
        await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(click * 100);
        const r = await look(page);
        seen.push(r.edge <= 0 && Math.abs(r.top + 36) <= 1 && (await whole(page)));
      }
      expect(seen.filter(Boolean).length, seen.join(" ")).toBe(5);
      expect(seen.lastIndexOf(true) - seen.indexOf(true), seen.join(" ")).toBe(4);
    });

    for (const [width, height] of [[1901, 945], [2560, 1305], [390, 844]]) {
      test(`the menu brings the section to where it stands still, with room to scroll either way (${width}x${height})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(PAGE_URL);
        await expect(page.locator(".front")).toHaveClass(/lifts/);
        for (const from of [0, 1e6]) {
          await go(page, from);
          if (width <= 768) await page.locator("#hamburger").click();
          await page.locator('nav a[href="#om-meg"]').click();
          // (the page glides there: wait until it has come to rest)
          let last = -1, same = 0;
          await expect.poll(async () => {
            const y = await page.evaluate(() => window.scrollY), r = await look(page);
            same = y === last ? same + 1 : 0;
            last = y;
            return same >= 2 && r.edge <= 0 && Math.abs(r.bottom - height) <= 1;
          }, { intervals: [120], timeout: 10000 }).toBe(true);
          const at = await look(page);
          // a click of the wheel up or down leaves it there
          for (const step of [-100, 100]) {
            await go(page, last + step);
            const r = await look(page);
            expect(Math.abs(r.top - at.top) + Math.abs(r.bottom - at.bottom), `${from}, ${step}: ${JSON.stringify(r)}`).toBeLessThanOrEqual(1);
            expect(r.edge, JSON.stringify(r)).toBeLessThanOrEqual(0);
          }
        }
      });
    }

    test("it is there from the first layout on: nothing below moves when the script comes, and a reload keeps the reader's place", async ({ page }) => {
      await page.setViewportSize({ width: 1901, height: 945 });
      let let_go;
      const held = new Promise((done) => { let_go = done; });
      await page.route("**/assets/js/site.js", async (route) => { await held; await route.continue(); });
      await page.goto(PAGE_URL, { waitUntil: "commit" });
      const place = () => page.evaluate(() => { const b = document.getElementById("bakgrunn"); return b ? Math.round(b.getBoundingClientRect().top + window.scrollY) : null; });
      await expect.poll(place).not.toBeNull();
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".front")).not.toHaveClass(/lifts/);
      const before = await place();
      let_go();
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      expect(await place()).toBe(before);
      await go(page, before + 300);
      await page.reload();
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(before + 300);
      expect(await place()).toBe(before);
    });

    // a phone's browser takes its own bars away and brings them back
    test("on a phone the section keeps its place when the window grows and shrinks", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 745 });
      await page.goto(PAGE_URL);
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      await go(page, 745 + 120);
      for (const height of [745, 700, 664, 745]) {
        await page.setViewportSize({ width: 390, height });
        await go(page, 745 + 120);
        expect(Math.abs((await look(page)).top), `${height}`).toBeLessThanOrEqual(1);
      }
    });
  });

  // On a window shorter than the section its foot hangs below the window
  // while it waits: with the foot on the window's edge the heading would be
  // above the window at every scroll position, never to be seen.
  for (const [width, height] of [[1366, 768], [1280, 640], [820, 700], [390, 844], [390, 664], [360, 560], [844, 390]]) {
    test(`the heading comes out from under the picture on a short window, and no gap opens (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      await expect(page.locator(".front")).toHaveClass(/lifts/);
      const hero = await page.evaluate(() => document.getElementById("hjem").offsetHeight);
      let seen = false;
      for (let y = 0; y <= hero + 60; y += Math.ceil(hero / 24)) {
        await go(page, y);
        const r = await look(page);
        // the section always reaches up to the picture's edge or past it
        expect(r.top, `${y}: ${JSON.stringify(r)}`).toBeLessThanOrEqual(Math.max(r.edge, 0) + 1);
        seen = seen || r.heading;
      }
      expect(seen).toBe(true);
      await go(page, hero);
      expect((await look(page)).heading, "just as the picture has gone").toBe(true);
    });
  }

  test("the first screen belongs to Hjem in the menu, although the section already lies under it", async ({ page }) => {
    await page.setViewportSize({ width: 1901, height: 945 });
    await page.goto(PAGE_URL);
    const lit = page.locator("nav ul a.nav-active");
    await expect(lit).toHaveAttribute("href", "#hjem");
    await go(page, 300);
    await page.waitForTimeout(150);
    await expect(lit).toHaveAttribute("href", "#hjem");
    await go(page, 900);
    await page.waitForTimeout(150);
    await expect(lit).toHaveAttribute("href", "#om-meg");
  });

  for (const [width, height] of [[1440, 1000], [1366, 768], [390, 664]]) {
    test(`the keyboard brings the section out from under the picture (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      const inAbout = () => page.evaluate(() => !!document.activeElement.closest("#om-meg"));
      for (let i = 0; i < 25 && !(await inAbout()); i++) await page.keyboard.press("Tab");
      expect(await inAbout()).toBe(true);
      // what has the focus is in plain view, not under the picture
      await expect.poll(() => page.evaluate(() => {
        const r = document.activeElement.getBoundingClientRect();
        return document.activeElement.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }), { timeout: 4000 }).toBe(true);
    });
  }

  test("for readers who want less movement, and on paper, the two follow one another", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(PAGE_URL);
    await go(page, 400);
    const r = await look(page);
    expect(Math.abs(r.top - r.edge)).toBeLessThanOrEqual(1);
    await expect(page.locator("#hjem")).toHaveCSS("margin-bottom", "0px");
    await page.emulateMedia({ reducedMotion: "no-preference", media: "print" });
    await expect(page.locator("#om-meg")).toHaveCSS("position", "relative");
    await expect(page.locator("#hjem")).toHaveCSS("margin-bottom", "0px");
  });

  // "Om meg" lies right behind the picture: were the picture itself to fade
  // in, the mountains would show through it for a moment
  test("the picture is never see-through: the page's colour fades off it as the page opens", async ({ page }) => {
    await page.addInitScript(() => {
      window.__seen = [];
      const tick = () => { const h = document.getElementById("hjem"); if (h) window.__seen.push(getComputedStyle(h).opacity); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await page.goto(PAGE_URL);
    const cover = () => page.locator("#hjem").evaluate((el) => { const cs = getComputedStyle(el, "::after"); return [cs.opacity, cs.visibility, cs.pointerEvents].join(" "); });
    await expect.poll(cover).toBe("0 hidden none");
    expect(new Set(await page.evaluate(() => window.__seen))).toEqual(new Set(["1"]));
  });

  // "Extend the yellowish thing background light to the top ... add some of
  // the clouds ... keep the mountains as they are dont edit them"
  test("Devon has a golden evening sky with clouds from the section's top down behind the mountains, and dark words on it; the other periods keep their own skies", async ({ page, request }) => {
    await page.setViewportSize({ width: 1901, height: 945 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "devonian"); } catch (e) {} });
    await page.goto(PAGE_URL);
    const sky = page.locator("#om-meg .about-sky");
    await expect(sky).toHaveAttribute("aria-hidden", "true");
    const url = await sky.evaluate((el) => (getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/) || [])[1]);
    expect(url).toMatch(/assets\/img\/about\/sky-gold\.webp$/);
    const file = await request.get(url);
    expect(file.status()).toBe(200);
    expect((await file.body()).length).toBeLessThan(200 * 1024);
    // it reaches from the top edge to well below the ridges
    const r = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const s = box("#om-meg"), k = box("#om-meg .about-sky"), p = box("#om-meg .about-scene");
      return { top: k.top - s.top, left: k.left - s.left, right: s.right - k.right, foot: k.bottom, horizon: p.top + p.height * 0.5 };
    });
    expect(Math.abs(r.top) + Math.abs(r.left) + Math.abs(r.right), JSON.stringify(r)).toBeLessThan(1);
    expect(r.foot, JSON.stringify(r)).toBeGreaterThan(r.horizon);
    // the scene's own evening-blue sky is kept only behind the land, where it
    // shines through the hairlines between the shapes
    await expect(page.locator("#om-meg .about-scene .sky-devonian")).toHaveCSS("clip-path", /^polygon\(/);
    await toAbout(page);
    await page.waitForTimeout(700);
    const shot = (await page.screenshot()).toString("base64");
    const spots = await page.evaluate(async (shot) => {
      const pic = new Image();
      pic.src = "data:image/png;base64," + shot;
      await pic.decode();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = pic.width;
      ctx.canvas.height = pic.height;
      ctx.drawImage(pic, 0, 0);
      // open sky, from under the menu bar down to between the summits
      return [[120, 90], [120, 300], [1750, 90], [1750, 380], [700, 420], [800, 560], [1400, 560]].map(([x, y]) => [x, y, ...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    }, shot);
    for (const [x, y, red, green, blue] of spots) {
      const say = `at ${x},${y}: ${red} ${green} ${blue}`;
      expect(red, say).toBeGreaterThan(150);
      expect(red, say).toBeGreaterThan(green);
      expect(green, say).toBeGreaterThan(blue + 15);
    }
    await expect(page.locator("#om-meg .text-col h2")).toHaveCSS("color", "rgb(43, 26, 13)");
    await expect(page.locator("#om-meg .text-col p").first()).toHaveCSS("color", "rgb(43, 26, 13)");
    for (const theme of PERIODS) {
      if (theme === "devonian") continue;
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      await expect(sky, theme).toBeHidden();
      await expect(page.locator(`#om-meg .about-scene .sky-${theme}`), theme).toHaveCSS("clip-path", "none");
    }
  });
});

test.describe("About me mountain background", () => {
  const VIEWPORTS = [[2560, 1080], [1920, 1080], [1440, 900], [1280, 800], [1024, 768], [820, 1180], [390, 844], [375, 667], [320, 568]];
  const PERIODS = ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"];

  function measure() {
    const section = document.querySelector("#om-meg").getBoundingClientRect();
    const next = document.querySelector("#bakgrunn").getBoundingClientRect();
    const svgEl = document.querySelector("#om-meg .about-scene");
    const svg = svgEl.getBoundingClientRect();
    // the land's highest point is the top of the big tower on the right
    const towersTop = svgEl.querySelector("g.land").getBoundingClientRect().top;
    const boxes = [];
    document.querySelectorAll("#om-meg .section-inner h2, #om-meg .section-inner p").forEach((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      Array.from(range.getClientRects()).forEach((b) => boxes.push(b));
    });
    const photo = document.querySelector("#om-meg .media-col img");
    if (photo) boxes.push(photo.getBoundingClientRect());
    return {
      section: { top: section.top, bottom: section.bottom, left: section.left, right: section.right, height: section.height },
      next: next.top,
      svg: { top: svg.top, bottom: svg.bottom, left: svg.left, right: svg.right, height: svg.height },
      towersTop,
      contentBottom: Math.max(...boxes.map((b) => b.bottom)),
    };
  }

  // the light in the sky is a picture of its own per period, an SVG inside the
  // scene: its bands and how soft they are, read out of that picture
  const readLight = (page, theme) => page.evaluate((t) => {
    const all = Array.from(document.querySelectorAll("#om-meg .about-scene .atmo-back image.light"));
    const shown = all.filter((e) => getComputedStyle(e).display !== "none");
    const pic = document.querySelector(`#om-meg .about-scene .light-${t}`);
    const doc = new DOMParser().parseFromString(decodeURIComponent(pic.getAttribute("href").replace(/^data:image\/svg\+xml,/, "")), "image/svg+xml");
    const stops = (id) => Array.from(doc.querySelectorAll(`#${id} stop`)).map((s) => parseFloat(s.getAttribute("stop-opacity")));
    return {
      pictures: all.length, shown: shown.map((e) => e.getAttribute("class")),
      blur: parseFloat(doc.querySelector("feGaussianBlur").getAttribute("stdDeviation")),
      beam: stops("b"), shadow: stops("s"),
      bands: Array.from(doc.querySelectorAll("path.beam, path.shadow")).map((p) => {
        const n = p.getAttribute("d").match(/-?[\d.]+/g).map(Number);
        return { cls: p.getAttribute("class"), rot: parseFloat((p.getAttribute("transform").match(/rotate\((-?[\d.]+)\)/) || [])[1]), len: Math.max(...n.filter((v, i) => i % 2 === 0)) };
      }),
    };
  }, theme);

  // the owner's reference pictures (2026-12-13): "a vibrant atmosphere with
  // more dynamic lighting"; and 2026-12-16: "Only the atmosphere behind the
  // mountains ... no colors on the mountains"
  test("the dusk has its light: soft beams across the sky behind the land and nothing drawn over the land, and stars in the dark of the sky but never behind the text", async ({ page }) => {
    await page.setViewportSize({ width: 1834, height: 1000 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "cretaceous"); } catch (e) {} });
    await page.goto(PAGE_URL);
    const scene = page.locator("#om-meg .about-scene");
    const light = await readLight(page, "cretaceous");
    expect(light.bands.filter((b) => b.cls === "beam").length).toBeGreaterThanOrEqual(8);
    expect(light.bands.filter((b) => b.cls === "shadow").length).toBeGreaterThanOrEqual(2);
    // the light lies behind the land, and nothing of it over the land
    await expect(scene.locator(".atmo-front")).toHaveCount(0);
    const order = await page.evaluate(() => {
      const kids = Array.from(document.querySelector("#om-meg .about-scene").children).map((e) => e.getAttribute("class") || e.tagName);
      return [kids.indexOf("atmo atmo-back"), kids.indexOf("land"), kids.length];
    });
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBe(order[2] - 1);
    // stars: on the dark skies, none on the light ones (Kvartær, and Devon's
    // golden evening), none on phones
    const stars = page.locator("#om-meg .about-stars");
    await expect(stars).toHaveAttribute("aria-hidden", "true");
    expect(parseFloat(await stars.evaluate((e) => getComputedStyle(e).opacity))).toBeGreaterThan(0.3);
    // they stay above the highest tower
    const r = await page.evaluate(() => ({ stars: document.querySelector("#om-meg .about-stars").getBoundingClientRect().bottom, land: document.querySelector("#om-meg .about-scene g.land").getBoundingClientRect().top }));
    expect(r.stars).toBeLessThanOrEqual(r.land);
    // and none of them lies behind the text: with only the stars showing (the
    // picture, its fade and the words hidden, the section black), nothing
    // lights up round the text, while the sky beside it has its stars
    const box = await page.evaluate(() => {
      const st = document.createElement("style");
      st.textContent = "#om-meg{background:#000!important}#om-meg::after{display:none!important}#om-meg .about-scene{visibility:hidden!important}#om-meg h2,#om-meg p,#om-meg a,#om-meg .scene-caption{visibility:hidden!important}";
      document.head.appendChild(st);
      window.scrollTo({ top: document.getElementById("hjem").offsetHeight, behavior: "instant" });
      const bs = [];
      document.querySelectorAll("#om-meg h2, #om-meg p").forEach((el) => { const rg = document.createRange(); rg.selectNodeContents(el); Array.from(rg.getClientRects()).forEach((b) => bs.push(b)); });
      return { l: Math.min(...bs.map((b) => b.left)) - 8, r: Math.max(...bs.map((b) => b.right)) + 8, t: Math.min(...bs.map((b) => b.top)) - 8, b: Math.max(...bs.map((b) => b.bottom)) + 8, stars: document.querySelector("#om-meg .about-stars").getBoundingClientRect().bottom };
    });
    await page.waitForTimeout(300);
    const lit = await page.evaluate(async ({ shot, box }) => {
      const pic = new Image();
      pic.src = "data:image/png;base64," + shot;
      await pic.decode();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = pic.width;
      ctx.canvas.height = pic.height;
      ctx.drawImage(pic, 0, 0);
      const count = (x, y, w, h) => {
        const d = ctx.getImageData(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.round(w), Math.round(h)).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) n++;
        return n;
      };
      return { behind: count(box.l, box.t, box.r - box.l, box.b - box.t), beside: count(box.r + 120, 0, pic.width - box.r - 120, Math.min(box.stars, pic.height)) };
    }, { shot: (await page.screenshot()).toString("base64"), box });
    expect(lit.behind, JSON.stringify(lit)).toBe(0);
    expect(lit.beside, JSON.stringify(lit)).toBeGreaterThan(10);
    await page.evaluate(() => document.head.lastElementChild.remove());
    for (const light of ["quaternary", "devonian"]) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), light);
      await expect(stars).toHaveCSS("opacity", "0");
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "cretaceous"));
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(stars).toBeHidden();
  });

  // the owner, 2026-12-16, of their picture of the scene at dusk: "Light is
  // like shining in one direction instead of coming from behind the
  // mountains ... some sun rays coming in one direction and some different
  // colors"; the huts of that picture "are not going to be included"
  test("the light is that of the owner's picture: long soft beams all crossing the sky the same way, rising gently to the right, with a few shadows between them, no sun disc and no huts, clear stars with a few sparkles", async ({ page, request }) => {
    await page.setViewportSize({ width: 1834, height: 1000 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "devonian"); } catch (e) {} });
    await page.goto(PAGE_URL);
    const scene = page.locator("#om-meg .about-scene");
    // every beam and shadow runs the same way, rising gently to the right,
    // long across the picture
    const soft = await readLight(page, "devonian"), beams = soft.bands;
    expect(soft.shown).toEqual(["light light-devonian"]);
    expect(soft.pictures).toBe(5);
    expect(beams.length).toBeGreaterThanOrEqual(10);
    for (const b of beams) {
      expect(b.rot).toBe(beams[0].rot);
      expect(b.len).toBeGreaterThanOrEqual(1000);
    }
    expect(-beams[0].rot).toBeGreaterThanOrEqual(10);
    expect(-beams[0].rot).toBeLessThanOrEqual(25);
    // soft: blurred, and fading in and out along their length
    expect(soft.blur).toBeGreaterThanOrEqual(20);
    for (const st of [soft.beam, soft.shadow]) {
      expect(st[0]).toBe(0);
      expect(st[st.length - 1]).toBe(0);
      expect(Math.max(...st)).toBeGreaterThan(0.1);
    }
    // no sun disc or glow behind the towers, and no huts
    expect(await scene.locator(".sun, .rays, .huts, .hut, .mist, .rim").count()).toBe(0);
    // the stars: few and clear, and a few with four rays
    const tile = await (await request.get(new URL("assets/img/about/stars.svg", page.url()).href)).text();
    expect((tile.match(/<path /g) || []).length).toBeGreaterThanOrEqual(2);
    const dots = tile.match(/<circle [^>]*fill="#[0-9a-f]{6}"[^>]*>/g) || [];
    expect(dots.length).toBeGreaterThanOrEqual(20);
    expect(dots.length).toBeLessThanOrEqual(45);
    expect(Math.min(...dots.map((d) => parseFloat(d.match(/opacity="([\d.]+)"/)[1])))).toBeGreaterThanOrEqual(0.5);
  });

  test("is the hand-off picture over a smooth sky, hidden from screen readers", async ({ page }) => {
    await page.goto(PAGE_URL);
    const svg = page.locator("#om-meg svg.about-scene");
    await expect(svg).toHaveAttribute("aria-hidden", "true");
    // Seceda on the left, then the Tre Cime picture, joined along a seam;
    // nothing is added beyond the two pictures' outer edges
    expect(await svg.locator("g.land > g.seceda > path").count()).toBeGreaterThan(200);
    expect(await svg.locator("g.land > g.tre-cime > path").count()).toBeGreaterThan(300);
    expect(await svg.locator("g.strip").count()).toBe(0);
    // the far mountains between the towers are the picture's own outlines
    // (one brown per mountain); at the right edge stands one copy of the
    // brown mountains beside Seceda
    expect(await svg.locator("g.land > g.ridge").count()).toBe(1);
    await expect(svg).toHaveAttribute("viewBox", "-2553 -67 5250 1507");
    // the banded sky of the source is replaced by one smooth sky image per
    // colour theme, and only the current theme's sky is shown
    expect(await svg.locator("image.sky").count()).toBe(PERIODS.length);
    for (const theme of PERIODS) {
      await expect(svg.locator(`image.sky-${theme}`)).toHaveAttribute("href", /^data:image\/png;base64,/);
    }
    for (const theme of PERIODS) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      const shown = await svg.locator("image.sky").evaluateAll((els) =>
        els.filter((el) => getComputedStyle(el).display !== "none").map((el) => el.getAttribute("class")));
      expect(shown).toEqual([`sky sky-${theme}`]);
    }
    await expect(page.locator("#om-meg .about-sun, #om-meg .about-mountains")).toHaveCount(0);
  });

  for (const [width, height] of [[1920, 1080], [1280, 800], [390, 844]]) {
    test(`the sky fills the whole section up to its top edge at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      for (const theme of PERIODS) {
        await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        const r = await page.evaluate((t) => {
          const section = document.querySelector("#om-meg").getBoundingClientRect();
          const sky = document.querySelector(`#om-meg .about-scene .sky-${t}`).getBoundingClientRect();
          return { sectionTop: section.top, skyTop: sky.top, skyLeft: sky.left, skyRight: sky.right, left: section.left, right: section.right };
        }, theme);
        expect(r.skyTop, theme).toBeLessThanOrEqual(r.sectionTop);
        expect(r.skyLeft).toBeLessThanOrEqual(r.left);
        expect(r.skyRight).toBeGreaterThanOrEqual(r.right);
      }
      await expect(page.locator("#om-meg .about-scene")).toHaveCSS("overflow", "visible");
    });
  }

  for (const [width, height] of VIEWPORTS) {
    test(`scene stands on the border to Bakgrunn, below the text, at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      await toAbout(page);
      await page.waitForTimeout(700);
      const r = await page.evaluate(measure);
      // rests on the border and fills the width
      expect(Math.abs(r.section.bottom - r.svg.bottom)).toBeLessThanOrEqual(1);
      expect(Math.abs(r.next - r.section.bottom)).toBeLessThanOrEqual(1);
      expect(r.svg.left - r.section.left).toBeLessThanOrEqual(0.5);
      expect(r.section.right - r.svg.right).toBeLessThanOrEqual(0.5);
      // beyond phones the whole picture shows, from Seceda at the left edge to
      // Cinque Torri at the right edge (it is not cropped)
      if (width > 768) {
        expect(Math.abs(r.svg.left - r.section.left)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(r.svg.right - r.section.right)).toBeLessThanOrEqual(0.5);
        expect(Math.abs((r.svg.right - r.svg.left) / r.svg.height - 5250 / 1507)).toBeLessThan(0.01);
      }
      // the towers start below the text and photo
      const towersTop = r.towersTop;
      expect(towersTop).toBeGreaterThanOrEqual(r.contentBottom);
      expect(towersTop).toBeGreaterThanOrEqual(r.svg.top + 0.11 * r.svg.height);
      // the scene fills the room below the text, from the border upwards
      const share = (r.section.bottom - towersTop) / r.section.height;
      expect(share).toBeGreaterThan(0.15);
      expect(share).toBeLessThan(0.62);
      // on laptops and desktops the section is as tall as it was with the
      // three photos under the text (980 px); on very wide screens it grows a
      // little, so the whole picture still fits edge to edge below the text.
      // On a window taller than that it is as tall as the window, which it
      // fills while it stands still there (the front, 2026-12-23)
      if (width >= 1280 && width <= 1920) expect(Math.abs(r.section.height - Math.max(980, height))).toBeLessThanOrEqual(20);
      if (width > 1920) expect(r.section.height).toBeGreaterThanOrEqual(960);
    });
  }

  test("the scene is repainted by every colour theme, and every shape has a colour", async ({ page }) => {
    await page.goto(PAGE_URL);
    const fills = new Set();
    const skies = new Set();
    for (const theme of PERIODS) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      const r = await page.evaluate(() => {
        const paths = Array.from(document.querySelectorAll("#om-meg .about-scene g.land path"));
        // a class without a colour for this theme would fall back to black
        const missing = paths.filter((el) => getComputedStyle(el).fill === "rgb(0, 0, 0)").map((el) => el.getAttribute("class"));
        return {
          missing,
          tower: getComputedStyle(document.querySelector("#om-meg .about-scene g.land path")).fill,
          sky: Array.from(document.querySelectorAll("#om-meg .about-scene image.sky"))
            .filter((el) => getComputedStyle(el).display !== "none").map((el) => el.getAttribute("href")).join(),
        };
      });
      expect(r.missing, theme).toEqual([]);
      fills.add(r.tower);
      skies.add(r.sky);
    }
    expect(fills.size).toBe(PERIODS.length);
    expect(skies.size).toBe(PERIODS.length);
    // Devon keeps the pictures' own colours (the first land shape of the Tre
    // Cime picture is #352816): the owner, 2026-12-16, "Revert the exactly
    // how the mountains looked before you changed them"
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "devonian"));
    await expect(page.locator("#om-meg .about-scene g.tre-cime path").first()).toHaveCSS("fill", "rgb(53, 40, 22)");
  });

  for (const theme of PERIODS) {
    test(`text stays readable over the sky in the ${theme} theme`, async ({ page }) => {
      await page.goto(PAGE_URL);
      await page.evaluate((t) => {
        document.documentElement.setAttribute("data-theme", t);
      }, theme);
      // the front picture just gone, the whole text in the window
      await page.evaluate(() => window.scrollTo({ top: document.getElementById("hjem").offsetHeight, behavior: "instant" }));
      await page.waitForTimeout(700);
      // note the text colour and where the text sits, then hide the text and
      // check every pixel of the rendered scene and sky behind it
      const info = await page.evaluate(() => {
        const color = getComputedStyle(document.querySelector("#om-meg .text-col p")).color;
        const boxes = [];
        document.querySelectorAll("#om-meg h2, #om-meg p").forEach((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          Array.from(range.getClientRects()).forEach((r) => boxes.push([r.left, r.top, r.width, r.height]));
        });
        document.querySelectorAll("#om-meg h2, #om-meg p, #om-meg a").forEach((el) => el.style.setProperty("color", "transparent", "important"));
        return { color, boxes };
      });
      const shot = (await page.screenshot()).toString("base64");
      const worst = await page.evaluate(async ({ shot, info }) => {
        const pic = new Image();
        pic.src = "data:image/png;base64," + shot;
        await pic.decode();
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = pic.width;
        ctx.canvas.height = pic.height;
        ctx.drawImage(pic, 0, 0);
        ctx.fillStyle = info.color;
        ctx.fillRect(0, 0, 1, 1);
        const t = ctx.getImageData(0, 0, 1, 1).data;
        ctx.drawImage(pic, 0, 0);
        const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        const text = lum(t[0], t[1], t[2]);
        let min = Infinity;
        let seen = 0;
        for (const [left, top, width, height] of info.boxes) {
          const x = Math.max(0, Math.floor(left));
          const y = Math.max(0, Math.floor(top));
          const w = Math.min(pic.width - x, Math.ceil(width));
          const h = Math.min(pic.height - y, Math.ceil(height));
          if (w < 1 || h < 1) continue;
          const d = ctx.getImageData(x, y, w, h).data;
          for (let i = 0; i < d.length; i += 4) {
            const bg = lum(d[i], d[i + 1], d[i + 2]);
            const ratio = (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05);
            if (ratio < min) min = ratio;
            seen++;
          }
        }
        return seen > 1000 ? min : 0;
      }, { shot, info });
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  }

  // the owner: "The mountains in about me should slowly fade ... the
  // foreground just gradually fades and disappears ... completely natural
  // ... right before the background text". Since December 2026 the colour
  // it fades into is the theme's dusk air (--air-top), which Bakgrunn
  // begins in.
  for (const period of ["devonian", "quaternary"]) {
    test(`the picture's foot fades slowly into the page's colour, with no line anywhere, and is gone where Bakgrunn begins, a little above its heading (${period})`, async ({ page }) => {
      await page.setViewportSize({ width: 1834, height: 1000 });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, period);
      await page.goto(PAGE_URL);
      await toAbout(page);
      const m = await page.evaluate(() => {
        const om = document.querySelector("#om-meg").getBoundingClientRect(), h2 = document.querySelector("#bakgrunn h2").getBoundingClientRect();
        const svg = document.querySelector("#om-meg .about-scene").getBoundingClientRect(), cap = document.querySelector("#om-meg .scene-caption").getBoundingClientRect();
        return { foot: om.bottom + scrollY, h2Top: h2.top + scrollY, picH: svg.height, capLeft: cap.left, page: getComputedStyle(document.querySelector("#om-meg"), "::after").backgroundColor };
      });
      expect(m.h2Top - m.foot, JSON.stringify(m)).toBeGreaterThan(30);
      expect(m.h2Top - m.foot, JSON.stringify(m)).toBeLessThan(80);
      await page.evaluate((y) => window.scrollTo(0, y - 700), m.foot);
      await page.waitForTimeout(400);
      const top = await page.evaluate(() => document.querySelector("#om-meg").getBoundingClientRect().bottom);
      const shot = (await page.screenshot()).toString("base64");
      const rows = await page.evaluate(async ({ shot, m, top }) => {
        const pic = new Image();
        pic.src = "data:image/png;base64," + shot;
        await pic.decode();
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = pic.width;
        ctx.canvas.height = pic.height;
        ctx.drawImage(pic, 0, 0);
        const bg = m.page.match(/[\d.]+/g).map(Number);
        const w = Math.floor(m.capLeft) - 20;       // left of the caption
        const fade = Math.round(m.picH * 0.3);
        // for each row from the foot up: how far its colours are from the
        // page's (mean over the row), and how far from the row under it
        const out = [];
        let under = null;
        for (let up = 2; up <= Math.round(fade * 1.4); up++) {
          const d = ctx.getImageData(0, Math.round(top) - up, w, 1).data;
          let off = 0, step = 0;
          for (let i = 0; i < d.length; i += 4) {
            off += Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
            if (under) step += Math.abs(d[i] - under[i]) + Math.abs(d[i + 1] - under[i + 1]) + Math.abs(d[i + 2] - under[i + 2]);
          }
          out.push({ up, off: off / (3 * w), step: under ? step / (3 * w) : 0 });
          under = d;
        }
        // and Bakgrunn begins in that same colour: no seam where they meet
        const below = ctx.getImageData(0, Math.round(top) + 2, w, 1).data;
        let seam = 0;
        for (let i = 0; i < below.length; i += 4) seam += Math.abs(below[i] - bg[0]) + Math.abs(below[i + 1] - bg[1]) + Math.abs(below[i + 2] - bg[2]);
        return { fade, out, seam: seam / (3 * w) };
      }, { shot, m, top });
      const at = (f) => rows.out[Math.min(rows.out.length - 1, Math.max(0, Math.round(f * rows.fade) - 2))];
      const where = JSON.stringify([at(0), at(0.1), at(0.25), at(0.5), at(0.75), at(1.3)]);
      // at the foot the page's own colour, right across
      expect(at(0).off, where).toBeLessThan(2.5);
      // the picture comes in slowly, more and more of it going up
      expect(at(0.1).off, where).toBeLessThan(at(0.5).off);
      expect(at(0.25).off, where).toBeLessThan(at(0.75).off);
      // and above the fade it is the picture itself
      expect(at(1.3).off, where).toBeGreaterThan(12);
      // no line across: each row much like the one under it
      expect(Math.max(...rows.out.slice(0, rows.fade).map((r) => r.step)), where).toBeLessThan(4);
      expect(rows.seam, where).toBeLessThan(2.5);
    });
  }
});

// the owner, 2026-12-28: "it lags the most on the background i think, but also
// some on the about me i think". The mountains are some 1500 shapes, and were
// painted again from them for every frame while a mountain's name was pointed
// at or opened.
test.describe("The mountains in About me are one finished picture", () => {
  const section = (page) => page.locator("#om-meg");
  const land = (page) => page.locator("#om-meg .about-scene .land");
  const pic = (page) => page.locator("#om-meg .land-pic");
  // the same window with the picture, and with the shapes it was made from
  async function both(page) {
    const clip = await page.evaluate(() => { const r = document.querySelector("#om-meg .about-scene").getBoundingClientRect(); return { x: 0, y: Math.round(r.top), width: innerWidth, height: Math.floor(Math.min(innerHeight, r.bottom) - Math.round(r.top)) }; });
    const picture = (await page.screenshot({ clip })).toString("base64");
    await section(page).evaluate((el) => { el.classList.add("land-drawn"); el.classList.remove("land-painted"); });
    await expect(land(page)).toHaveCSS("visibility", "visible");
    await expect(pic(page)).toHaveCSS("visibility", "hidden");
    await page.waitForTimeout(300);
    const shapes = (await page.screenshot({ clip })).toString("base64");
    await section(page).evaluate((el) => el.classList.add("land-painted"));
    return apart(page, shapes, picture);
  }

  test("ready behind the front photo, in the screen's own px, with every colour of the shapes; and made again for another theme and another window", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "devonian"); } catch (e) {} });
    await page.goto(PAGE_URL);
    await expect(section(page)).toHaveClass(/land-painted/);
    await expect(land(page)).toHaveCSS("visibility", "hidden");
    await expect(pic(page)).toHaveAttribute("aria-hidden", "true");
    const size = () => page.evaluate(() => {
      const c = document.querySelector("#om-meg .land-pic"), r = c.getBoundingClientRect(), p = document.querySelector("#om-meg .about-scene").getBoundingClientRect();
      return { px: [c.width - r.width, c.height - r.height].map(Math.abs), off: [r.left - p.left, r.top - p.top, r.width - p.width, r.height - p.height].map(Math.abs) };
    });
    const fits = async () => { const r = await size(); return Math.max(...r.px) < 1 && Math.max(...r.off) < 0.02; };
    expect(await fits(), JSON.stringify(await size())).toBe(true);
    await toAbout(page);
    await page.addStyleTag({ content: "#om-meg .tap-hint, #om-meg .tap-hint * { animation: none !important; }" });
    await page.waitForTimeout(400);
    // the owner, 2026-12-22: "keep the mountains as they are dont edit them"
    let r = await both(page);
    expect(r.even, JSON.stringify(r)).toBeGreaterThan(0.2);
    expect(r.evenMost, JSON.stringify(r)).toBeLessThanOrEqual(1);
    expect(r.mean, JSON.stringify(r)).toBeLessThan(0.15);
    // in another theme: the old picture's colours would be far off
    const colour = () => pic(page).evaluate((c) => Array.from(c.getContext("2d").getImageData(Math.round(c.width * 0.3), Math.round(c.height * 0.8), 1, 1).data).join());
    const was = await colour();
    await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "quaternary"); document.documentElement.setAttribute("data-mode", "light"); });
    await expect.poll(colour).not.toBe(was);
    await page.waitForTimeout(500);
    r = await both(page);
    expect(r.evenMost, JSON.stringify(r)).toBeLessThanOrEqual(1);
    expect(r.mean, JSON.stringify(r)).toBeLessThan(0.15);
    // in another window
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect.poll(fits).toBe(true);
    await expect(section(page)).toHaveClass(/land-painted/);
    // made narrow and wide again it has the same picture still (a red dot
    // put on it stays); if the theme has changed meanwhile, a new one
    await pic(page).evaluate((c) => { const g = c.getContext("2d"); g.fillStyle = "#f00"; g.fillRect(0, 0, 3, 3); });
    const dot = () => pic(page).evaluate((c) => Array.from(c.getContext("2d").getImageData(1, 1, 1, 1).data).join() === "255,0,0,255");
    for (const theme of ["quaternary", "hadean"]) {
      await page.setViewportSize({ width: 700, height: 800 });
      await expect(land(page)).toHaveCSS("visibility", "visible");
      await expect(pic(page)).toHaveCSS("visibility", "hidden");
      if (theme === "hadean") await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "hadean"); document.documentElement.setAttribute("data-mode", "dark"); });
      await page.setViewportSize({ width: 1200, height: 800 });
      await expect(land(page)).toHaveCSS("visibility", "hidden");
      await expect.poll(fits).toBe(true);
      if (theme === "quaternary") await page.waitForTimeout(500);
      expect(await dot()).toBe(theme === "quaternary");
    }
  });

  test("a name pointed at has its ridge line drawn on a layer of its own, and a line that is not shown is hidden", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await expect(page.locator("#om-meg .about-peaks")).toHaveCSS("will-change", "transform");
    await expect(page.locator("#om-meg .peak-outline").first()).toHaveCSS("visibility", "hidden");
    await toAbout(page);
    await page.locator("#om-meg .scene-caption").click();
    const name = page.locator("#om-meg .peak-group-name").first();
    await expect(name).toBeVisible();
    await name.hover();
    const line = page.locator(`#om-meg .peak-outline[data-group="${await page.locator("#om-meg .peak-group").first().getAttribute("data-group")}"]`);
    await expect(line).toHaveCSS("visibility", "visible");
    await expect(line).toHaveCSS("opacity", "1");
    await page.mouse.move(400, 120);
    await expect(line).toHaveCSS("visibility", "hidden");
  });

  test("the shapes themselves show where there is no such picture: in a narrow window, without its script, and further down a page that is not ready", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    await expect(land(page)).toHaveCSS("visibility", "visible");
    await expect(pic(page)).toHaveCount(0);
    // (as when the script does not come: the page opens without the shapes,
    // under the front photo, and has them as soon as the reader scrolls)
    await page.route("**/scene-paint.js", (route) => route.abort());
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await expect(section(page)).not.toHaveClass(/land-painted/);
    await expect(land(page)).toHaveCSS("visibility", "hidden");
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 200);
    await expect(land(page)).toHaveCSS("visibility", "visible");
    // opened at About me it has them from the start
    await page.goto("about:blank");
    await page.goto(PAGE_URL + "#om-meg");
    await expect(land(page)).toHaveCSS("visibility", "visible");
    // and nobody waits for them for long, scrolling or not
    await page.goto("about:blank");
    await page.goto(PAGE_URL);
    await expect(land(page)).toHaveCSS("visibility", "visible", { timeout: 6000 });
  });
});

test.describe("The page's atmosphere", () => {
  // the owner: "I want the entire website to have a more vibrant feel, to
  // like you are in like an atmosphere type thing, that all the sections
  // fit nicely together with some sort of color gradient, or just that it
  // looks natural."

  // mean colour of each asked-for row of the window, between x0 and x1
  async function rowMeans(page, x0, x1, ys) {
    const shot = (await page.screenshot()).toString("base64");
    return page.evaluate(async ({ shot, x0, x1, ys }) => {
      const pic = new Image();
      pic.src = "data:image/png;base64," + shot;
      await pic.decode();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = pic.width;
      ctx.canvas.height = pic.height;
      ctx.drawImage(pic, 0, 0);
      return ys.map((y) => {
        const d = ctx.getImageData(x0, Math.round(y), x1 - x0, 1).data;
        const s = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
        return s.map((v) => v / (x1 - x0));
      });
    }, { shot, x0, x1, ys });
  }
  const off = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;

  async function colours(page) {
    return page.evaluate(() => {
      const rgb = (v) => {
        const i = document.createElement("i");
        i.style.color = v;
        document.body.appendChild(i);
        const c = getComputedStyle(i).color.match(/[\d.]+/g).slice(0, 3).map(Number);
        i.remove();
        return c;
      };
      const root = getComputedStyle(document.documentElement);
      return { top: rgb(root.getPropertyValue("--air-top")), deep: rgb(root.getPropertyValue("--air-deep")), page: rgb(getComputedStyle(document.body).backgroundColor), alt: rgb(root.getPropertyValue("--bg-secondary")) };
    });
  }

  for (const period of ["devonian", "quaternary"]) {
    test(`Bakgrunn begins in the dusk the About picture sinks into and eases slowly into the page's colour, and the page ends in warm earth under the footer's line (${period})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1834, height: 1000 });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, period);
      await page.goto(PAGE_URL);
      await expect(page.locator("html")).toHaveClass(/geo-on/);
      // (the drifting pools of light, and the owner's sketches beside
      // Jobberfaring, held out of the way)
      await page.addStyleTag({ content: ".aurora, .work-sketches { visibility: hidden; }" });
      const c = await colours(page);
      expect(off(c.top, c.page), JSON.stringify(c)).toBeGreaterThan(3);
      // (the owner liked the line across the page's end, over their name)
      await expect(page.locator("footer")).toHaveCSS("border-top-width", "1px");

      // from the About picture's foot down through Bakgrunn's first 900 px,
      // left of the text
      const bak = await page.evaluate(() => document.getElementById("bakgrunn").getBoundingClientRect().top + scrollY);
      await page.evaluate((y) => window.scrollTo(0, y - 90), bak);
      await page.waitForTimeout(300);
      const at = await page.evaluate(() => document.getElementById("bakgrunn").getBoundingClientRect().top);
      const ys = Array.from({ length: 900 }, (_, i) => at + i);
      const rows = await rowMeans(page, 0, 60, [at - 2, ...ys]);
      const where = JSON.stringify({ c, foot: rows[0], top: rows[1], mid: rows[400], low: rows[880] });
      expect(off(rows[0], c.top), where).toBeLessThan(2.5);
      expect(off(rows[1], c.top), where).toBeLessThan(2.5);
      expect(off(rows[880], c.page), where).toBeLessThan(2);
      expect(off(rows[1], c.page) - off(rows[400], c.page), where).toBeGreaterThan(1);
      let step = 0;
      for (let i = 1; i < rows.length; i++) step = Math.max(step, off(rows[i], rows[i - 1]));
      expect(step, where).toBeLessThan(1.5);

      // the gneiss behind Ta kontakt runs on right down to the footer's
      // line, with no fade (the owner did not like it fading out), and the
      // footer stands on the earth
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(300);
      const kb = await page.evaluate(() => document.getElementById("kontakt").getBoundingClientRect().bottom);
      const [k100, k1, f3, f20] = await rowMeans(page, 0, 400, [kb - 100, kb - 1, kb + 3, kb + 20]);
      const foot = JSON.stringify({ c, k100, k1, f3, f20 });
      expect(off(k1, k100), foot).toBeLessThan(6);
      expect(off(k1, f3), foot).toBeGreaterThan(10);
      expect(off(f3, c.deep), foot).toBeLessThan(2.5);
      expect(off(f20, c.deep), foot).toBeLessThan(2.5);
    });
  }

  test("on a phone Bakgrunn and Ta kontakt meet with no line between them, and Ta kontakt ends in the footer's colour, at its line", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "devonian"); } catch (e) {} });
    await page.goto(PAGE_URL);
    await page.addStyleTag({ content: ".aurora { visibility: hidden; }" });
    const c = await colours(page);
    for (const edge of ["top", "bottom"]) {
      await page.evaluate((e) => {
        const r = document.getElementById("kontakt").getBoundingClientRect();
        window.scrollTo(0, (e === "top" ? r.top : r.bottom) + scrollY - 400);
      }, edge);
      await page.waitForTimeout(250);
      const y = await page.evaluate((e) => document.getElementById("kontakt").getBoundingClientRect()[e], edge);
      // (at the foot, under the footer's line)
      const [above, below] = await rowMeans(page, 0, 12, [y - 2, edge === "top" ? y + 1 : y + 2]);
      expect(off(above, below), `${edge} ${JSON.stringify({ c, above, below })}`).toBeLessThan(2.5);
    }
    await expect(page.locator("footer")).toHaveCSS("border-top-width", "1px");
  });

  test("on the subpages every other section comes and goes softly, and the page begins in the dusk", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1834, height: 1000 });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "devonian"); } catch (e) {} });
    await page.goto("/geologi.html");
    const c = await colours(page);
    const [first] = await rowMeans(page, 0, 40, [70]);
    expect(off(first, c.top), JSON.stringify({ c, first })).toBeLessThan(3);
    await page.evaluate(() => window.scrollTo(0, document.getElementById("bergarter").getBoundingClientRect().top + scrollY - 300));
    await page.waitForTimeout(250);
    const y = await page.evaluate(() => document.getElementById("bergarter").getBoundingClientRect().top);
    const [above, below, inside] = await rowMeans(page, 0, 40, [y - 2, y + 1, y + 400]);
    const where = JSON.stringify({ c, above, below, inside });
    expect(off(above, below), where).toBeLessThan(1.5);
    expect(off(inside, c.alt), where).toBeLessThan(2);
  });
});

test.describe("No cursor spotlight", () => {
  test("no pool of light follows the mouse pointer (the owner had it taken out)", async ({ page }) => {
    await page.goto(PAGE_URL);
    await page.mouse.move(300, 300);
    await page.mouse.move(420, 360, { steps: 4 });
    await page.waitForTimeout(300);
    expect(await page.locator(".cursor-spot").count()).toBe(0);
  });
});

test.describe("Academic background split into BSc and MSc", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  test("shows BSc and MSc headings", async ({ page }) => {
    await expect(page.locator('[data-i18n-html="background.bsc.title"]')).toHaveText("Bachelor i geologi og geofare – Sogndal 2023–2026");
    await expect(page.locator('[data-i18n-html="background.msc.title"]')).toHaveText("Master i geologi – Trondheim 2026–2028");
    await expect(page.locator('[data-i18n="msc.text"]')).toHaveText("Kommer ...");
  });

  test("BSc course table sits in the BSc block, MSc has its own accordion", async ({ page }) => {
    await expect(page.locator(".degree-row .course-table")).toHaveCount(1);
    await expect(page.locator('summary[data-i18n="msc.accordion.title"]')).toHaveText("Oppnådd faglig kompetanse");
  });

  test("Bakgrunn has no campus photo or caption", async ({ page }) => {
    await expect(page.locator('#bakgrunn img')).toHaveCount(0);
    await expect(page.locator('#bakgrunn figcaption')).toHaveCount(0);
  });

  test("MSc strings switch to English", async ({ page }) => {
    await page.click(".lang-toggle");
    await expect(page.locator('[data-i18n-html="background.bsc.title"]')).toHaveText("Bachelor in Geology and Geohazards – Sogndal 2023–2026");
    await expect(page.locator('[data-i18n-html="background.msc.title"]')).toHaveText("Master in Geology – Trondheim 2026–2028");
  });
});

test.describe("Hero and About cleanup", () => {
  test("scroll hint is plain text, not a link, in spaced capitals that bob gently up and down", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator("#hjem .scroll-hint")).toBeVisible();
    await expect(page.locator("#hjem a.scroll-hint")).toHaveCount(0);
    // in spaced capitals, bobbing gently up and down
    const hint = await page.locator("#hjem .scroll-hint").evaluate((el) => { const cs = getComputedStyle(el); return { tt: cs.textTransform, ls: parseFloat(cs.letterSpacing), anim: cs.animationName, it: cs.animationIterationCount }; });
    expect(hint.tt, JSON.stringify(hint)).toBe("uppercase");
    expect(hint.ls, JSON.stringify(hint)).toBeGreaterThan(0.5);
    expect(hint.anim, JSON.stringify(hint)).toBe("scroll-bounce");
    expect(hint.it, JSON.stringify(hint)).toBe("infinite");
  });

  test("hero photo caption sits bottom left and switches language", async ({ page }) => {
    await page.goto(PAGE_URL);
    const cap = page.locator("#hjem .hero-caption");
    await expect(cap).toHaveText("Fin utsikt over Visdalen på vei opp til Galdhøpiggen");
    const hero = await page.locator("#hjem").boundingBox();
    const box = await cap.boundingBox();
    expect(box.x - hero.x).toBeLessThan(40);
    expect(hero.y + hero.height - (box.y + box.height)).toBeLessThan(40);
    await page.click(".lang-toggle");
    await expect(cap).toHaveText("A fine view over Visdalen on the way up to Galdhøpiggen");
  });

  test("About section has no geology intro button", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator("#om-meg .geo-cta")).toHaveCount(0);
  });

  test("About text no longer repeats the bachelor paragraph, in either language", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator('[data-i18n="about.background.text"]')).toHaveCount(0);
    await expect(page.locator("#om-meg .text-col p")).toHaveCount(2);
    await expect(page.locator("#om-meg")).not.toContainText("treårige bachelorgraden");
    await page.locator(".lang-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#om-meg")).not.toContainText("three-year bachelor");
  });

  test("the profile photo is 220 px wide on desktop, 170 px on phones", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    let box = await page.locator("#om-meg .profile-photo").boundingBox();
    expect(Math.round(box.width)).toBe(220);
    await page.setViewportSize({ width: 390, height: 844 });
    box = await page.locator("#om-meg .profile-photo").boundingBox();
    expect(Math.round(box.width)).toBe(170);
  });
});

test.describe("Nav highlighting follows the section being read", () => {
  async function activeHref(page) {
    await page.waitForTimeout(150);
    return page.locator("nav ul a.nav-active").getAttribute("href");
  }

  test("Kontakt section keeps Bakgrunn highlighted", async ({ page }) => {
    await page.goto(PAGE_URL);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await activeHref(page)).toBe("#bakgrunn");
  });

  test("scrolling back up from the bottom passes through Bakgrunn and Om meg", async ({ page }) => {
    await page.goto(PAGE_URL);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await activeHref(page);
    // Somewhere in the middle of the (tall) Bakgrunn section
    await page.evaluate(() => {
      const bg = document.getElementById("bakgrunn");
      window.scrollTo(0, bg.offsetTop + bg.offsetHeight / 2);
    });
    expect(await activeHref(page)).toBe("#bakgrunn");
    await page.evaluate(() => window.scrollTo(0, document.getElementById("om-meg").offsetTop + 100));
    expect(await activeHref(page)).toBe("#om-meg");
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await activeHref(page)).toBe("#hjem");
  });
});

test.describe("Course tables", () => {
  test("semester 1 lists Matematikk naturfag", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator(".degree-row .course-table")).toContainText("Matematikk naturfag");
    await expect(page.locator(".degree-row .course-table")).not.toContainText("Matematikk for naturfag");
  });

  test("MSc table lists the semester 1 courses and a pending semester 2", async ({ page }) => {
    await page.goto(PAGE_URL);
    const table = page.locator('[data-i18n-html="msc.accordion.content"] .course-table');
    for (const code of ["TPG4175", "TGB4266", "TGB4265", "TPG4255"]) {
      await expect(table).toContainText(code);
    }
    await expect(table).toContainText("Geomekanikk for CO₂-lagring");
    await expect(table.locator(".course-pending")).toHaveText("Kommer snart ...");
    await page.click(".lang-toggle");
    await expect(table).toContainText("Geomechanics for CO₂ Storage");
    await expect(table.locator(".course-pending")).toHaveText("Coming soon ...");
  });
});

// The mountain names only appear after the caption in the picture's corner
// is clicked.
async function showNames(page) {
  const caption = page.locator("#om-meg .scene-caption");
  await toAbout(page);
  await caption.click();
  await expect(caption).toHaveAttribute("aria-expanded", "true");
}

test.describe("Mountain names over the About picture", () => {
  const GROUPS = {
    odle: ["Furchetta", "Sas Rigais", "Odla di Funes", "Campanile di Funes", "Gran Fermeda"],
    trecime: ["Cima Piccola", "Cima Grande", "Cima Ovest"],
    cinque: ["Torre Inglese", "Torre Quarta Alta", "Torre Latina", "Torre Grande"],
  };

  test("the caption in the corner shows the three group names; a group shows its peaks", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(PAGE_URL);
    const caption = page.locator("#om-meg .scene-caption");
    await expect(caption).toHaveJSProperty("tagName", "BUTTON");
    await expect(caption).toHaveAttribute("aria-expanded", "false");
    await expect(caption).toHaveAttribute("aria-label", "Dolomittene, Italia: vis navnene på fjellene");
    // a small hand beside the caption shows it can be clicked
    await expect(caption.locator(".tap-hint")).toBeVisible();
    await expect(caption).toHaveCSS("cursor", "pointer");
    // nothing is named until the caption is clicked
    await expect(page.locator("#om-meg .peak-group-name:visible")).toHaveCount(0);
    await expect(page.locator("#om-meg .peak:visible")).toHaveCount(0);

    await toAbout(page);
    await caption.click();
    await expect(caption).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#om-meg .peak-group-name")).toHaveText(["Geisler Peaks (Odle Group)", "Tre Cime di Lavaredo", "Cinque Torri"]);
    for (const g of Object.keys(GROUPS)) {
      await expect(page.locator(`#om-meg .peak-group[data-group="${g}"] .peak-title`)).toHaveText(GROUPS[g]);
      await expect(page.locator(`#om-meg .peak-group[data-group="${g}"] .peak-group-name`)).toBeVisible();
      await expect(page.locator(`#om-meg .peak-group[data-group="${g}"] .peak`).first()).toBeHidden();
    }
    await expect(page.locator("#om-meg .peak-map")).toHaveCount(0);
    await expect(page.locator('#om-meg a[href*="openstreetmap"]')).toHaveCount(0);
    // the group name itself has no line
    await expect(page.locator("#om-meg .peak-group-name .peak-lead")).toHaveCount(0);

    // a group then shows its peaks; clicking the caption again hides everything
    await page.locator('#om-meg .peak-group[data-group="trecime"] .peak-group-name').click();
    await expect(page.locator('#om-meg .peak-group[data-group="trecime"] .peak').first()).toBeVisible();
    await caption.click();
    await expect(caption).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#om-meg .peak-group-name:visible")).toHaveCount(0);
    await expect(page.locator("#om-meg .peak:visible")).toHaveCount(0);
    await expect(page.locator("#om-meg .peak-outline.is-on")).toHaveCount(0);
    // and showing the names again starts with every group closed
    await caption.click();
    await expect(page.locator('#om-meg .peak-group-name[aria-expanded="true"]')).toHaveCount(0);
  });

  test("peak names have no box, and keyboard focus on a group name draws no box either", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await showNames(page);
    const title = page.locator('#om-meg .peak-group[data-group="odle"] .peak-group-name');
    await title.click();
    await page.keyboard.press("Shift");
    const focus = await title.evaluate((el) => ({ focused: document.activeElement === el, outline: getComputedStyle(el).outlineStyle }));
    expect(focus.focused).toBe(true);
    expect(focus.outline).toBe("none");
    const peak = page.locator('#om-meg .peak-group[data-group="odle"] .peak').first();
    await expect(peak).toBeVisible();
    const look = await peak.evaluate((el) => {
      const cs = getComputedStyle(el), before = getComputedStyle(el, "::before");
      return { bg: cs.backgroundColor, filter: cs.backdropFilter, before: before.content, beforeBg: before.backgroundColor };
    });
    expect(look.bg).toBe("rgba(0, 0, 0, 0)");
    expect(look.filter === "none" || look.filter === "").toBe(true);
    expect(look.before === "none" || look.beforeBg === "rgba(0, 0, 0, 0)").toBe(true);
  });

  // the owner, 2026-12-16: "I like idea 1 for the fonts. Implement it. But
  // I think some of the letters look too thin ... the header, not the
  // subheaders": the names lettered like an old atlas, with the groups'
  // names in the heaviest cut
  test("the names are lettered like an atlas: the groups in bold, spaced small capitals, the peaks and their heights in a serif italic, from the site's own fonts", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await showNames(page);
    await page.locator('#om-meg .peak-group[data-group="trecime"] .peak-group-name').click();
    await expect(page.locator('#om-meg .peak-group[data-group="trecime"] .peak').first()).toBeVisible();
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      const cs = (sel) => getComputedStyle(document.querySelector(sel));
      const g = cs('#om-meg .peak-group[data-group="trecime"] .peak-group-name'), t = cs('#om-meg .peak-group[data-group="trecime"] .peak-title'), a = cs('#om-meg .peak-group[data-group="trecime"] .peak-alt');
      return {
        group: { family: g.fontFamily, weight: g.fontWeight, transform: g.textTransform, spacing: parseFloat(g.letterSpacing) / parseFloat(g.fontSize) },
        peak: { family: t.fontFamily, style: t.fontStyle }, height: { family: a.fontFamily, style: a.fontStyle },
        loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replace(/"/g, "")} ${f.weight} ${f.style}`),
      };
    });
    const where = JSON.stringify(r);
    expect(r.group.family, where).toMatch(/^"?Cormorant SC"?,/);
    expect(r.group.weight, where).toBe("700");
    expect(r.group.transform, where).toBe("none");
    expect(r.group.spacing, where).toBeGreaterThan(0.15);
    expect(r.peak.family, where).toMatch(/^"?EB Garamond"?,/);
    expect(r.peak.style, where).toBe("italic");
    expect(r.height.family, where).toMatch(/^"?EB Garamond"?,/);
    expect(r.height.style, where).toBe("italic");
    expect(r.loaded, where).toContain("Cormorant SC 700 normal");
    expect(r.loaded, where).toContain("EB Garamond 500 italic");
    for (const file of ["cormorant-sc-latin-700.woff2", "eb-garamond-latin-500-italic.woff2"]) {
      const res = await page.request.get(`/assets/fonts/${file}`);
      expect(res.status(), file).toBe(200);
      expect((await res.body()).subarray(0, 4).toString("latin1"), file).toBe("wOF2");
    }
  });

  // the owner, 2026-12-16, of the caption's dark glass card with its thin
  // frame: "remove the border, integrate the text more into the background"
  test("the caption has no box or frame: its words sit on the picture with a soft shadow and stay easy to read", async ({ page }) => {
    for (const theme of ["devonian", "quaternary"]) {
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      await page.setViewportSize({ width: 1834, height: 1000 });
      await page.goto(PAGE_URL);
      const caption = page.locator("#om-meg .scene-caption");
      await toAbout(page);
      await page.mouse.move(2, 2);
      await page.waitForTimeout(400);
      const look = await caption.evaluate((el) => {
        const cs = getComputedStyle(el), b = getComputedStyle(el, "::before"), a = getComputedStyle(el, "::after");
        const r = el.querySelector("span").getBoundingClientRect();
        return { bg: cs.backgroundColor, border: cs.borderTopWidth, filter: cs.backdropFilter, before: b.content, after: a.content, shadow: cs.textShadow, color: cs.color, box: [r.left, r.top, r.width, r.height] };
      });
      const where = `${theme}: ${JSON.stringify(look)}`;
      expect(look.bg, where).toBe("rgba(0, 0, 0, 0)");
      expect(look.border, where).toBe("0px");
      expect(look.filter === "none" || look.filter === "", where).toBe(true);
      expect(["none", "normal"], where).toContain(look.before);
      expect(["none", "normal"], where).toContain(look.after);
      expect(look.shadow, where).not.toBe("none");
      // the words against what lies behind them, pixel by pixel (their
      // shadow, which only helps, left out)
      await caption.evaluate((el) => { el.style.setProperty("transition", "none", "important"); el.style.setProperty("color", "transparent", "important"); el.style.setProperty("text-shadow", "none", "important"); });
      await page.waitForTimeout(100);
      const shot = (await page.screenshot()).toString("base64");
      const worst = await page.evaluate(async ({ shot, look }) => {
        const pic = new Image();
        pic.src = "data:image/png;base64," + shot;
        await pic.decode();
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = pic.width;
        ctx.canvas.height = pic.height;
        ctx.drawImage(pic, 0, 0);
        const c = look.color.match(/[\d.]+/g).map(Number), al = c.length > 3 ? c[3] : 1;
        const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        const [x, y, w, h] = look.box.map(Math.round);
        const d = ctx.getImageData(x, y, w, h).data;
        let min = Infinity;
        for (let i = 0; i < d.length; i += 4) {
          const bg = lum(d[i], d[i + 1], d[i + 2]);
          const tx = lum(al * c[0] + (1 - al) * d[i], al * c[1] + (1 - al) * d[i + 1], al * c[2] + (1 - al) * d[i + 2]);
          min = Math.min(min, (Math.max(tx, bg) + 0.05) / (Math.min(tx, bg) + 0.05));
        }
        return min;
      }, { shot, look });
      expect(worst, where).toBeGreaterThanOrEqual(4.5);
    }
  });

  for (const width of [1920, 1440, 1280]) {
    test(`at ${width}px no line runs in front of a mountain`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(PAGE_URL);
      await showNames(page);
      for (const t of await page.locator("#om-meg .peak-group-name:visible").all()) await t.click();
      await page.mouse.move(2, 2);
      await page.waitForTimeout(900);
      const hits = await page.evaluate(() => {
        const svg = document.querySelector("#om-meg .about-peaks");
        const m = svg.getScreenCTM();
        const lines = [];
        document.querySelectorAll("#om-meg .peak-outline").forEach((path) => {
          const len = path.getTotalLength(), pts = [];
          for (let i = 0; i <= 600; i++) pts.push(path.getPointAtLength((len * i) / 600).matrixTransform(m));
          lines.push(pts);
        });
        const cross = (p1, p2, p3, p4) => {
          const o = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
        };
        const out = [];
        document.querySelectorAll("#om-meg .peak").forEach((li) => {
          if (!li.classList.contains("is-placed")) return;
          const pt = svg.createSVGPoint();
          pt.x = +li.dataset.x; pt.y = +li.dataset.y;
          const top = pt.matrixTransform(m);
          const box = li.getBoundingClientRect();
          const foot = { x: box.left + box.width / 2, y: box.bottom };
          // stop the check a little short of the top the line points at
          const d = Math.hypot(top.x - foot.x, top.y - foot.y);
          const end = { x: top.x - ((top.x - foot.x) * 14) / d, y: top.y - ((top.y - foot.y) * 14) / d };
          for (const pts of lines) {
            for (let i = 1; i < pts.length; i++) {
              if (cross(foot, end, pts[i - 1], pts[i])) { out.push(li.querySelector(".peak-title").textContent); return; }
            }
          }
        });
        return out;
      });
      expect(hits).toEqual([]);
    });
  }

  // Screen position of every summit in a group, worked out from the picture.
  const summits = (page, g) =>
    page.locator(`#om-meg .peak-group[data-group="${g}"] .peak`).evaluateAll((els) => {
      const svg = document.querySelector("#om-meg .about-peaks");
      const m = svg.getScreenCTM();
      return els.map((el) => {
        const pt = svg.createSVGPoint();
        pt.x = +el.dataset.x; pt.y = +el.dataset.y;
        const p = pt.matrixTransform(m);
        return { x: p.x, y: p.y };
      });
    });

  test("several groups stay open at once, each name with its height and a line ending on its top", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(PAGE_URL);
    await showNames(page);
    for (const g of Object.keys(GROUPS)) {
      await page.locator(`#om-meg .peak-group[data-group="${g}"] .peak-group-name`).click();
    }
    await page.mouse.move(2, 2);
    await page.waitForTimeout(900);
    for (const g of Object.keys(GROUPS)) {
      await expect(page.locator(`#om-meg .peak-group[data-group="${g}"] .peak-group-name`)).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator(`#om-meg .peak-outline[data-group="${g}"]`)).toHaveClass(/is-on/);
      await expect(page.locator(`#om-meg .peak-outline[data-group="${g}"]`)).toHaveCSS("opacity", "1");
      const peaks = page.locator(`#om-meg .peak-group[data-group="${g}"] .peak`);
      await expect(peaks).toHaveCount(GROUPS[g].length);
      for (const li of await peaks.all()) await expect(li).toBeVisible();
      await expect(peaks.locator(".peak-alt").first()).toHaveText(/^\d{4} moh\.$/);
      const tops = await summits(page, g);
      const ends = await peaks.evaluateAll((els) => els.map((el) => {
        const lead = el.querySelector(".peak-lead").getBoundingClientRect();
        const box = el.getBoundingClientRect();
        // the line's far end is the corner of its box away from the label
        const endX = Math.abs(lead.left - (box.left + box.width / 2)) < 1 ? lead.right : lead.left;
        return { x: endX, y: lead.bottom, bottom: box.bottom };
      }));
      ends.forEach((e, i) => {
        expect(e.bottom).toBeLessThanOrEqual(tops[i].y);
        expect(Math.abs(e.x - tops[i].x)).toBeLessThan(3);
        expect(Math.abs(e.y - tops[i].y)).toBeLessThan(5);
        // lines stay short: no name floats far above its mountain
        expect(Math.hypot(e.x - tops[i].x, e.y - tops[i].y)).toBeLessThan(140);
      });
    }

    // no two names cover each other, across all open groups
    const boxes = await page.locator("#om-meg .peak:visible").evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom, n: e.querySelector(".peak-title").textContent };
    }));
    expect(boxes.length).toBe(12);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], c = boxes[j];
        const overlap = a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
        expect(overlap, `${a.n} / ${c.n}`).toBe(false);
      }
    }

    // closing one group leaves the others open
    await page.locator('#om-meg .peak-group[data-group="cinque"] .peak-group-name').click();
    await expect(page.locator('#om-meg .peak-group[data-group="cinque"] .peak').first()).toBeHidden();
    await expect(page.locator('#om-meg .peak-group[data-group="trecime"] .peak').first()).toBeVisible();
    await expect(page.locator('#om-meg .peak-group[data-group="odle"] .peak').first()).toBeVisible();
    // Escape closes everything
    await page.keyboard.press("Escape");
    await expect(page.locator("#om-meg .peak:visible")).toHaveCount(0);
    await expect(page.locator('#om-meg .peak-group-name[aria-expanded="true"]')).toHaveCount(0);
  });

  test("group names have no box, sit just above their mountains and lift when opened", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await showNames(page);
    const title = page.locator('#om-meg .peak-group[data-group="trecime"] .peak-group-name');
    const look = await title.evaluate((el) => {
      const cs = getComputedStyle(el), before = getComputedStyle(el, "::before");
      return { bg: cs.backgroundColor, border: cs.borderTopWidth, beforeBg: before.backgroundColor, beforeContent: before.content };
    });
    expect(look.bg).toBe("rgba(0, 0, 0, 0)");
    expect(look.border).toBe("0px");
    expect(look.beforeContent === "none" || look.beforeBg === "rgba(0, 0, 0, 0)").toBe(true);

    const highest = Math.min(...(await summits(page, "trecime")).map((p) => p.y));
    const closed = await title.boundingBox();
    expect(closed.y + closed.height).toBeLessThanOrEqual(highest);
    expect(highest - (closed.y + closed.height)).toBeLessThan(30);

    await title.click();
    await page.mouse.move(2, 2);
    await page.waitForTimeout(900);
    const opened = await title.boundingBox();
    expect(opened.y).toBeLessThan(closed.y - 10);
    const labelsTop = Math.min(...(await page.locator('#om-meg .peak-group[data-group="trecime"] .peak').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top))));
    expect(opened.y + opened.height).toBeLessThanOrEqual(labelsTop);
  });

  for (const width of [1280, 1024, 820, 390]) {
    test(`with every group open at ${width}px no names overlap or leave the screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(PAGE_URL);
      await showNames(page);
      for (const t of await page.locator("#om-meg .peak-group-name:visible").all()) await t.click();
      await page.mouse.move(2, 2);
      await page.waitForTimeout(900);
      const boxes = await page.locator("#om-meg .peak:visible, #om-meg .peak-group-name:visible").evaluateAll((els) => els.map((e) => {
        const r = e.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, n: e.textContent.trim() };
      }));
      expect(boxes.length).toBeGreaterThan(3);
      for (let i = 0; i < boxes.length; i++) {
        expect(boxes[i].l).toBeGreaterThanOrEqual(0);
        expect(boxes[i].r).toBeLessThanOrEqual(width);
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], c = boxes[j];
          const overlap = a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1;
          expect(overlap, `${a.n} / ${c.n}`).toBe(false);
        }
      }
    });
  }

  // On a window taller than the section and the menu bar together the
  // section's top goes to the window's top; the picture is then in view anyway.
  test("Om meg in the menu brings the section's top edge to the top of a very tall window", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(PAGE_URL);
    await page.click('nav a[href="#om-meg"]');
    await expect.poll(() => page.evaluate(() => Math.round(document.getElementById("om-meg").getBoundingClientRect().top)), { timeout: 4000 }).toBe(0);
    // the heading stays clear of the menu bar, and the caption in the corner is on screen
    const r = await page.evaluate(() => ({
      h2: document.querySelector("#om-meg h2").getBoundingClientRect().top,
      nav: document.querySelector("nav").getBoundingClientRect().bottom,
      caption: document.querySelector("#om-meg .scene-caption").getBoundingClientRect().bottom,
    }));
    expect(r.h2).toBeGreaterThan(r.nav + 20);
    expect(r.caption).toBeLessThanOrEqual(1100);
  });

  // A window only a little taller than the section (981 px at 1440 wide):
  // the section's top slides under the menu bar instead of a strip of
  // Bakgrunn showing under the picture.
  test("Om meg in the menu leaves no strip under the picture on a window a little taller than the section", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(PAGE_URL);
    await page.click('nav a[href="#om-meg"]');
    await expect.poll(() => page.evaluate(() => Math.round(document.getElementById("om-meg").getBoundingClientRect().bottom)), { timeout: 4000 }).toBe(1000);
    const r = await page.evaluate(() => ({
      h2: document.querySelector("#om-meg h2").getBoundingClientRect().top,
      nav: document.querySelector("nav").getBoundingClientRect().bottom,
      caption: document.querySelector("#om-meg .scene-caption").getBoundingClientRect().bottom,
    }));
    expect(r.h2).toBeGreaterThan(r.nav + 20);
    expect(r.caption).toBeLessThanOrEqual(1000);
  });

  for (const height of [800, 700]) {
    test(`Om meg in the menu puts the section's bottom at the window's bottom (${height}px tall window)`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height });
      await page.goto(PAGE_URL);
      await page.click('nav a[href="#om-meg"]');
      await expect.poll(() => page.evaluate(() => Math.round(document.getElementById("om-meg").getBoundingClientRect().bottom)), { timeout: 4000 }).toBe(height);
      await expect(page).toHaveURL(/#om-meg$/);
      const cap = await page.locator("#om-meg .scene-caption").boundingBox();
      expect(cap.y + cap.height).toBeLessThanOrEqual(height);
      await expect(page.locator('nav a[href="#om-meg"]')).toHaveAttribute("aria-current", "location");
    });
  }

  test("hand-placed names keep their side: Furchetta and Sas Rigais left of their tops, Torre Latina straight above and higher", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(PAGE_URL);
    await showNames(page);
    for (const t of await page.locator("#om-meg .peak-group-name:visible").all()) await t.click();
    await page.mouse.move(2, 2);
    await page.waitForTimeout(900);
    const offsets = await page.evaluate(() => {
      const svg = document.querySelector("#om-meg .about-peaks");
      const m = svg.getScreenCTM();
      const out = {};
      document.querySelectorAll("#om-meg .peak").forEach((li) => {
        const pt = svg.createSVGPoint();
        pt.x = +li.dataset.x; pt.y = +li.dataset.y;
        const top = pt.matrixTransform(m);
        const box = li.getBoundingClientRect();
        out[li.querySelector(".peak-title").textContent] = { dx: box.left + box.width / 2 - top.x, w: box.width, gap: top.y - box.bottom, bottom: box.bottom };
      });
      return out;
    });
    expect(offsets["Furchetta"].dx).toBeLessThan(-offsets["Furchetta"].w);
    expect(offsets["Sas Rigais"].dx).toBeLessThan(-offsets["Sas Rigais"].w * 0.4);
    expect(Math.abs(offsets["Odla di Funes"].dx)).toBeLessThan(offsets["Odla di Funes"].w * 0.25);
    expect(offsets["Gran Fermeda"].dx).toBeGreaterThan(offsets["Gran Fermeda"].w * 0.5);
    expect(Math.abs(offsets["Torre Latina"].dx)).toBeLessThan(3);
    expect(offsets["Torre Quarta Alta"].dx).toBeLessThan(0);
    for (const name of ["Furchetta", "Sas Rigais", "Odla di Funes"]) expect(offsets[name].gap).toBeLessThan(40);
    // Torre Latina sits a step higher, leaving room for Torre Quarta Alta below it
    expect(offsets["Torre Latina"].bottom).toBeLessThan(offsets["Torre Quarta Alta"].bottom - 10);
  });

  test("Dolomites caption, units and group name switch to English", async ({ page }) => {
    await page.goto(PAGE_URL);
    await showNames(page);
    await expect(page.locator("#om-meg .scene-caption")).toHaveText("Dolomittene, Italia");
    await page.click(".lang-toggle");
    await expect(page.locator("#om-meg .scene-caption")).toHaveText("The Dolomites, Italy");
    await expect(page.locator("#om-meg .scene-caption")).toHaveAttribute("aria-label", "The Dolomites, Italy: show the mountain names");
    await expect(page.locator('#om-meg .peak-group[data-group="odle"] .peak-group-name')).toHaveText("Geisler Peaks (Odle Group)");
    await expect(page.locator('#om-meg .peak-group[data-group="trecime"] .peak-alt').nth(1)).toHaveText("2999 m");
  });

  test("names never cover the profile photo on a phone, even when open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    await showNames(page);
    const title = page.locator('#om-meg .peak-group[data-group="trecime"] .peak-group-name');
    await expect(title).toBeVisible();
    await title.click();
    await page.waitForTimeout(700);
    const photo = await page.locator("#om-meg .media-col img").boundingBox();
    for (const el of await page.locator("#om-meg .peak-group-name:visible, #om-meg .peak:visible").all()) {
      const r = await el.boundingBox();
      expect(r.y).toBeGreaterThanOrEqual(photo.y + photo.height);
    }
  });
});


test.describe("Fixes from the December 2026 bug sweep", () => {
  // WCAG contrast between an element's text and what is painted behind it:
  // its own and its parents' background colours, laid over each other.
  function textContrast(el) {
    const parse = (c) => {
      const p = c.match(/rgba?\(([^)]+)\)/)[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
    const lum = (c) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const layers = [];
    let opacity = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      opacity *= parseFloat(cs.opacity);
      const c = parse(cs.backgroundColor);
      if (c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    const fg = parse(getComputedStyle(el).color);
    const text = over({ r: fg.r, g: fg.g, b: fg.b, a: fg.a * opacity }, bg);
    const [hi, lo] = [lum(text), lum(bg)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
  }

  // Small text in the accent colour on an accent-tinted pill or card
  const PILLS = {
    "/geologi.html": ["nav a.nav-active", ".toc a"],
    "/bacheloroppgave.html": [".callout--key .callout-label", ".age-group--main .age-name"],
  };

  for (const theme of ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"]) {
    test(`small labels on tinted pills are easy to read in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      for (const [path, selectors] of Object.entries(PILLS)) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        for (const sel of selectors) {
          const ratio = await page.locator(sel).first().evaluate(textContrast);
          expect(ratio, `${sel} on ${path}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
    test(`a phone held sideways (${width}x${height}) shows the whole name below the menu bar`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await page.goto(PAGE_URL);
      await expect(page.locator("body")).not.toHaveClass(/no-transition/);
      const r = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        return {
          nav: box("nav").bottom,
          geolog: box("#hjem .hero-geolog").top,
          hint: box("#hjem .scroll-hint").bottom,
          caption: box("#hjem .hero-caption").top,
          captionBottom: box("#hjem .hero-caption").bottom,
          oneLine: box("#hjem h1").height < parseFloat(getComputedStyle(document.querySelector("#hjem h1")).fontSize) * 1.6,
        };
      });
      expect(r.geolog).toBeGreaterThanOrEqual(r.nav);
      expect(r.hint).toBeLessThanOrEqual(r.caption);
      expect(r.captionBottom).toBeLessThanOrEqual(height);
      expect(r.oneLine).toBe(true);
    });
  }

  test("the hero on a computer screen is laid out as before", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(PAGE_URL);
    await expect(page.locator("#hjem")).toHaveCSS("padding-top", "0px");
    await expect(page.locator("#hjem .hero-content")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -40)");
    await expect(page.locator("#hjem h1")).toHaveCSS("font-size", "44.8px");
  });

  test("on a short screen the colour menu scrolls, so the last period can still be picked", async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto(PAGE_URL);
    await page.click("#theme-toggle");
    const menu = page.locator("#theme-menu");
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    const last = page.locator('.theme-option[data-theme-value="quaternary"]');
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await last.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "quaternary");
  });

  test("the contact buttons take on the tone of every dark colour theme", async ({ page }) => {
    await page.goto(PAGE_URL);
    for (const theme of ["hadean", "cambrian", "devonian", "cretaceous"]) {
      await page.evaluate((t) => localStorage.setItem("theme", t), theme);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const bg = await page.locator(".contact-link-btn").first().evaluate((el) => getComputedStyle(el).backgroundColor);
      // see-through white, so the section's own colour shows through
      expect(bg, theme).toMatch(/^rgba\(255, 255, 255, 0\.0\d+\)$/);
    }
  });

  test("the Geologi intro no longer promises the removed part about what a geologist does", async ({ page }) => {
    await page.goto("/geologi.html");
    const intro = page.locator('[data-i18n="geo.intro"]');
    await expect(intro).toContainText("ser ut som de gjør.");
    await expect(intro).not.toContainText("geolog egentlig");
    await page.click(".lang-toggle");
    await expect(intro).toContainText("look the way they do.");
    await expect(intro).not.toContainText("what a geologist");
  });

  test("the front page description says master's student in Trondheim, in both languages", async ({ page }) => {
    await page.goto(PAGE_URL);
    const desc = page.locator('meta[name="description"]');
    await expect(desc).toHaveAttribute("content", /masterstudent i geologi i Trondheim/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /masterstudent i geologi i Trondheim/);
    await page.click(".lang-toggle");
    await expect(desc).toHaveAttribute("content", /master’s student in geology in Trondheim/);
  });

  test("every page describes the link-preview photo as the front page caption does", async ({ page }) => {
    for (const path of [PAGE_URL, BACHELOR_URL, STARSTEER_URL, COP2025_URL, COP2024_URL, "/geologi.html"]) {
      await page.goto(path);
      await expect(page.locator('meta[property="og:image:alt"]'), path).toHaveAttribute("content", "Utsikt over Visdalen på vei opp til Galdhøpiggen");
    }
  });
});

test.describe("Norway map and northern-lights glow in Bakgrunn", () => {
  const THEMES = ["hadean", "cambrian", "devonian", "cretaceous", "quaternary"];

  test("the map sits right of Faglig bakgrunn and never reaches down to Jobberfaring", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await expect(page.locator("#bakgrunn .study-with-map .norway-map")).toHaveCount(1);
    const top = await page.evaluate(() => document.getElementById("bakgrunn").getBoundingClientRect().top + scrollY);
    // walk down the section: the map follows on the side, but stays with the degrees
    for (const dy of [0, 300, 600, 900, 1200, 1500]) {
      await page.evaluate((y) => window.scrollTo(0, y), top + dy);
      const r = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        return {
          map: box(".norway-map"),
          text: box(".study-text"),
          title: box('[data-i18n="background.study.title"]'),
          jobs: box('[data-i18n="background.job.title"]'),
        };
      });
      expect(r.map.left, `scrolled ${dy}`).toBeGreaterThan(r.text.right);
      expect(r.map.top, `scrolled ${dy}`).toBeGreaterThanOrEqual(r.title.top - 1);
      expect(r.map.bottom, `scrolled ${dy}`).toBeLessThanOrEqual(r.jobs.top);
    }
  });

  test("the coast is drawn without stray loops (fjords sealed off by the smoothing)", async ({ page }) => {
    // Closing the fjords had left the inner Boknafjord and Laksefjord as two
    // tiny diamonds beside the coast; only the coast itself is drawn now.
    await page.goto(PAGE_URL);
    const d = await page.locator(".norway-map .map-coast").getAttribute("d");
    expect(d.split("M").filter(Boolean).filter((part) => part.trim().endsWith("Z"))).toEqual([]);
  });

  test("Sogndal and Trondheim each have a dot and a label, in both languages", async ({ page }) => {
    await page.goto(PAGE_URL);
    await expect(page.locator(".norway-map .map-place")).toHaveCount(2);
    await expect(page.locator(".norway-map .map-dot")).toHaveCount(2);
    await expect(page.locator(".map-sogndal .map-name")).toHaveText("Sogndal");
    await expect(page.locator(".map-sogndal .map-what")).toHaveText("Bachelor");
    await expect(page.locator(".map-trondheim .map-name")).toHaveText("Trondheim");
    await expect(page.locator(".map-trondheim .map-what")).toHaveText("Master");
    await expect(page.locator(".norway-map")).toHaveAttribute("aria-label", "Kart over Norge med Sogndal og Trondheim markert");
    await page.click(".lang-toggle");
    await expect(page.locator(".map-sogndal .map-what")).toHaveText("Bachelor’s");
    await expect(page.locator(".map-trondheim .map-what")).toHaveText("Master’s");
    await expect(page.locator(".norway-map")).toHaveAttribute("aria-label", "Map of Norway with Sogndal and Trondheim marked");
  });

  test("Trondheim's dot is north-east of Sogndal's, and both lie inside the coastline", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    const r = await page.evaluate(() => {
      const svg = document.querySelector(".norway-map svg");
      const nums = (d) => d.replace(/[MLZ]/g, " ").trim().split(/\s+/).map(Number);
      const pairs = (a) => { const out = []; for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i], a[i + 1]]); return out; };
      // The coast is drawn as: the south coast (to the Swedish border), the
      // west and north coasts (from the Russian border), then islands. With
      // the land border from Sweden up to Russia it makes Norway's outline.
      const [south, westNorth] = svg.querySelector(".map-coast").getAttribute("d").split("M").filter(Boolean).map(nums);
      const ring = [...pairs(westNorth), ...pairs(south), ...pairs(nums(svg.querySelector(".map-border").getAttribute("d")))];
      const inside = (x, y) => {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
      };
      const toMap = svg.getScreenCTM().inverse();
      const centre = (s) => {
        const d = document.querySelector(s).getBoundingClientRect();
        const p = new DOMPoint(d.left + d.width / 2, d.top + d.height / 2).matrixTransform(toMap);
        return { x: p.x, y: p.y, inside: inside(p.x, p.y) };
      };
      return { sogndal: centre(".map-sogndal .map-dot"), trondheim: centre(".map-trondheim .map-dot"), sea: inside(40, 900) };
    });
    expect(r.sea).toBe(false);
    expect(r.trondheim.x).toBeGreaterThan(r.sogndal.x);
    expect(r.trondheim.y).toBeLessThan(r.sogndal.y);
    expect(r.sogndal.inside).toBe(true);
    expect(r.trondheim.inside).toBe(true);
  });

  test("on a phone the map comes below the degrees, inside the screen", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    const r = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const labels = [...document.querySelectorAll(".map-label")].map((el) => el.getBoundingClientRect().right);
      return {
        map: box(".norway-map"),
        msc: box(".study-text .degree-narrow"),
        jobs: box('[data-i18n="background.job.title"]'),
        labels,
        vw: document.documentElement.clientWidth,
        sw: document.documentElement.scrollWidth,
      };
    });
    expect(r.map.top).toBeGreaterThanOrEqual(r.msc.bottom);
    expect(r.map.bottom).toBeLessThanOrEqual(r.jobs.top);
    expect(r.map.left).toBeGreaterThanOrEqual(0);
    expect(r.map.right).toBeLessThanOrEqual(r.vw);
    for (const right of r.labels) expect(right).toBeLessThanOrEqual(r.vw);
    expect(r.sw).toBe(r.vw);
  });

  test("the town dots hold still: no blinking, ripple or growing, even with the mouse on a degree", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await page.locator(".study-with-map").scrollIntoViewIfNeeded();
    const state = () => page.evaluate(() => {
      const dots = [...document.querySelectorAll(".norway-map .map-dot")];
      return {
        running: document.getAnimations().filter((a) => {
          const t = a.effect && a.effect.target;
          return t && t.closest && t.closest(".norway-map");
        }).length,
        after: dots.map((d) => getComputedStyle(d, "::after").content),
        transform: dots.map((d) => getComputedStyle(d).transform),
        transition: dots.map((d) => getComputedStyle(d).transitionDuration),
      };
    });
    const still = { running: 0, after: ["none", "none"], transform: ["none", "none"], transition: ["0s", "0s"] };
    expect(await state()).toEqual(still);
    // the mouse on the bachelor text, then on the master text, then focus in an accordion
    await page.hover('[data-i18n="study.text"]');
    expect(await state()).toEqual(still);
    await page.hover('[data-i18n-html="background.msc.title"]');
    expect(await state()).toEqual(still);
    await page.locator('#bakgrunn summary[data-i18n="study.accordion.title"]').focus();
    expect(await state()).toEqual(still);
  });

  test("the glow lies behind the text, ignores the pointer and holds still for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(PAGE_URL);
    const aurora = page.locator("#bakgrunn > .aurora");
    await expect(aurora).toHaveAttribute("aria-hidden", "true");
    await expect(aurora).toHaveCSS("pointer-events", "none");
    await expect(aurora).toHaveCSS("z-index", "-1");
    await expect(page.locator("#bakgrunn")).toHaveCSS("isolation", "isolate");
    await expect(aurora.locator("span")).toHaveCount(4);
    await expect.poll(() => aurora.locator("span").evaluateAll((els) => els.map((el) => getComputedStyle(el).transform))).toEqual(["none", "none", "none", "none"]);
  });

  test("the drifting glow is painted small, as one picture without a mask, and drifts on; with less motion the page's own glow stands still", async ({ page }) => {
    await page.goto(PAGE_URL);
    const aurora = page.locator("#bakgrunn > .aurora"), canvas = aurora.locator("canvas");
    await expect(aurora).toHaveClass(/is-painted/);
    await expect(aurora).toHaveCSS("mask-image", "none");
    for (const span of await aurora.locator("span").all()) {
      await expect(span).toHaveCSS("visibility", "hidden");
      await expect(span).toHaveCSS("animation-name", "none");
    }
    await page.locator("#bakgrunn").evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }));
    // (the ground under it is the same all the way across, so what differs
    // within a row is light)
    const read = () => canvas.evaluate((c) => {
      const g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data;
      const row = (y) => { const lo = [255, 255, 255], hi = [0, 0, 0]; for (let x = 0; x < c.width; x++) for (let k = 0; k < 3; k++) { const v = d[(y * c.width + x) * 4 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } return Math.max(...hi.map((v, k) => v - lo[k])); };
      let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * (i % 997);
      return { small: c.width * 3 < c.parentNode.offsetWidth, solid: !g.getContextAttributes().alpha, top: row(0), foot: row(c.height - 1), most: Math.max(...Array.from({ length: c.height }, (_, y) => row(y))), sum };
    });
    const first = await read();
    expect(first.small).toBe(true);
    expect(first.most).toBeGreaterThan(25);
    // no light is cut off at the section's edges
    expect(first.top).toBeLessThan(4);
    expect(first.foot).toBeLessThan(4);
    await expect.poll(async () => (await read()).sum).not.toBe(first.sum);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(aurora).not.toHaveClass(/is-painted/);
    await expect(canvas).toBeHidden();
    await expect(aurora.locator("span").first()).toBeVisible();
  });

  test("in a wide window that picture has the page's own ground in it, so that nothing behind it has to be drawn; in a narrow one it is see-through", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    const canvas = page.locator("#bakgrunn > .aurora canvas");
    const solid = () => canvas.evaluate((c) => !c.getContext("2d").getContextAttributes().alpha);
    expect(await solid()).toBe(true);
    // the page without it, where no light falls: along the section's top and
    // its foot, a few px in from the window's side
    await page.addStyleTag({ content: ".geo-scene, .geo-scene *, .ocean, .geo-basement, .geo-basement *, .geo-pic { visibility: hidden !important; } .no-light .aurora { visibility: hidden !important; }" });
    for (const theme of ["devonian", "quaternary"]) {
      await page.evaluate((t) => { document.documentElement.setAttribute("data-theme", t); document.documentElement.setAttribute("data-mode", t === "quaternary" ? "light" : "dark"); }, theme);
      for (const end of ["top", "bottom"]) {
        const y = await page.locator("#bakgrunn").evaluate((el, e) => { window.scrollTo({ top: el.getBoundingClientRect()[e] + scrollY - 450, behavior: "instant" }); return Math.round(el.getBoundingClientRect()[e]); }, end);
        const clip = { x: 0, y: end === "top" ? y + 1 : y - 61, width: 24, height: 60 };
        await page.waitForTimeout(700);
        const with_ = (await page.screenshot({ clip })).toString("base64");
        await page.evaluate(() => document.body.classList.add("no-light"));
        const without = (await page.screenshot({ clip })).toString("base64");
        await page.evaluate(() => document.body.classList.remove("no-light"));
        const r = await apart(page, without, with_);
        expect(r.mean, `${theme}, ${end}: ${JSON.stringify(r)}`).toBeLessThan(2);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(solid).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(solid).toBe(true);
    await expect(canvas).toHaveCount(1);
  });

  test("each colour theme has its own glow colours", async ({ page }) => {
    await page.goto(PAGE_URL);
    const seen = new Set();
    for (const theme of THEMES) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      const colours = await page.locator("#bakgrunn").evaluate((el) => ["--aurora-1", "--aurora-2", "--aurora-3"].map((v) => getComputedStyle(el).getPropertyValue(v).trim()).join(" "));
      seen.add(colours);
    }
    expect(seen.size).toBe(THEMES.length);
  });

  for (const theme of THEMES) {
    test(`Bakgrunn text stays readable over the glow and the map lines in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      await page.goto(PAGE_URL);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const top = await page.evaluate(() => document.getElementById("bakgrunn").getBoundingClientRect().top + scrollY);
      const height = await page.evaluate(() => document.getElementById("bakgrunn").offsetHeight);
      let worst = { ratio: Infinity, what: "" };
      let measured = 0;
      // hold the drifting light still at three points of its path
      for (const phase of [0, 20, 40]) {
        await page.evaluate((ph) => {
          let st = document.getElementById("hold-glow");
          if (!st) { st = document.createElement("style"); st.id = "hold-glow"; document.head.appendChild(st); }
          st.textContent = `.aurora span { animation-duration: 40s !important; animation-delay: -${ph}s !important; animation-play-state: paused !important; }`;
        }, phase);
        for (let y = top; y < top + height; y += 800) {
          await page.evaluate((yy) => window.scrollTo(0, yy), y);
          await page.waitForTimeout(150);
          // note each text's colour and where it sits, then hide the text and
          // check every pixel behind it
          const info = await page.evaluate(() => {
            const navBottom = document.querySelector("nav").getBoundingClientRect().bottom + 1;
            const items = [];
            document.querySelectorAll("#bakgrunn h2, #bakgrunn h3, #bakgrunn h4, #bakgrunn p, #bakgrunn a, #bakgrunn summary, #bakgrunn .timeline-date, #bakgrunn .map-name, #bakgrunn .map-what").forEach((el) => {
              if (el.closest("details:not([open]) .accordion-content")) return;
              const range = document.createRange();
              range.selectNodeContents(el);
              const boxes = Array.from(range.getClientRects())
                .filter((r) => r.bottom > navBottom + 2 && r.top < innerHeight && r.width > 0)
                .map((r) => { const t = Math.max(r.top, navBottom); return [r.left, t, r.width, r.bottom - t]; });
              if (boxes.length) items.push({ what: el.textContent.trim().slice(0, 30), color: getComputedStyle(el).color, boxes });
            });
            document.querySelectorAll("#bakgrunn *").forEach((el) => {
              el.style.setProperty("transition", "none", "important");
              el.style.setProperty("color", "transparent", "important");
              el.style.setProperty("text-decoration-color", "transparent", "important");
            });
            return items;
          });
          const shot = (await page.screenshot()).toString("base64");
          const result = await page.evaluate(async ({ shot, info }) => {
            const pic = new Image();
            pic.src = "data:image/png;base64," + shot;
            await pic.decode();
            const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
            ctx.canvas.width = pic.width;
            ctx.canvas.height = pic.height;
            const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
            const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            let worst = { ratio: Infinity, what: "" };
            let seen = 0;
            for (const it of info) {
              ctx.fillStyle = it.color;
              ctx.fillRect(0, 0, 1, 1);
              const t = ctx.getImageData(0, 0, 1, 1).data;
              const text = lum(t[0], t[1], t[2]);
              ctx.drawImage(pic, 0, 0);
              for (const [left, top, width, height] of it.boxes) {
                const x = Math.max(0, Math.floor(left));
                const y = Math.max(0, Math.floor(top));
                const w = Math.min(pic.width - x, Math.ceil(width));
                const h = Math.min(pic.height - y, Math.ceil(height));
                if (w < 1 || h < 1) continue;
                const d = ctx.getImageData(x, y, w, h).data;
                for (let i = 0; i < d.length; i += 4) {
                  const bg = lum(d[i], d[i + 1], d[i + 2]);
                  const ratio = (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05);
                  if (ratio < worst.ratio) worst = { ratio, what: it.what };
                  seen++;
                }
              }
            }
            return { worst, seen };
          }, { shot, info });
          await page.evaluate(() => document.querySelectorAll("#bakgrunn *").forEach((el) => {
            el.style.removeProperty("color");
            el.style.removeProperty("transition");
          }));
          measured += result.seen;
          if (result.worst.ratio < worst.ratio) worst = { ratio: result.worst.ratio, what: `${result.worst.what} (glow at ${phase}s)` };
        }
      }
      expect(measured).toBeGreaterThan(100000);
      expect(worst.ratio, worst.what).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe("Sea surface across Jobberfaring", () => {
  // the calm water line lies this far down in the drawing (tools/ocean-line.py)
  const SURFACE = 44;

  test("Jobberfaring starts as far below the courses as Faglig bakgrunn is below the Bakgrunn heading", async ({ page }) => {
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(PAGE_URL);
      const gaps = await page.evaluate(() => {
        const sec = document.getElementById("bakgrunn");
        const bar = sec.querySelector("h2").getBoundingClientRect();
        const study = sec.querySelector('h3[data-i18n="background.study.title"]').getBoundingClientRect();
        const job = sec.querySelector('h3[data-i18n="background.job.title"]');
        const above = job.closest(".background-subsection").previousElementSibling.getBoundingClientRect();
        return { study: study.top - bar.bottom, job: job.getBoundingClientRect().top - above.bottom };
      });
      expect(Math.abs(gaps.job - gaps.study), `${width}px: ${JSON.stringify(gaps)}`).toBeLessThanOrEqual(1);
      expect(gaps.job, `${width}px`).toBeGreaterThanOrEqual(56);
    }
  });

  test("the sea surface crosses the whole page through the first job, behind everything, and holds still", async ({ page }) => {
    for (const width of [1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(PAGE_URL);
      const ocean = page.locator("#bakgrunn .timeline-entry:first-child .ocean");
      await expect(ocean).toHaveCount(1);
      await expect(ocean).toHaveAttribute("aria-hidden", "true");
      await expect(ocean).toHaveCSS("pointer-events", "none");
      await expect(ocean).toHaveCSS("z-index", "-1");
      const r = await page.evaluate(() => {
        const el = document.querySelector("#bakgrunn .ocean");
        const o = el.getBoundingClientRect();
        const p = document.querySelector("#bakgrunn .timeline-entry:first-child .timeline-content p").getBoundingClientRect();
        return {
          left: o.left, right: o.right, top: o.top, pTop: p.top, pBottom: p.bottom,
          page: document.documentElement.clientWidth, wide: document.documentElement.scrollWidth,
          moving: el.getAnimations({ subtree: true }).length,
        };
      });
      expect(r.left, `${width}px`).toBeLessThan(0);
      expect(r.right, `${width}px`).toBeGreaterThan(r.page);
      expect(r.wide, `${width}px: no sideways scrolling`).toBe(r.page);
      // the water line runs through the middle part of the first job's text
      const surface = r.top + SURFACE;
      expect(surface, `${width}px`).toBeGreaterThan(r.pTop + (r.pBottom - r.pTop) * 0.25);
      expect(surface, `${width}px`).toBeLessThan(r.pTop + (r.pBottom - r.pTop) * 0.85);
      expect(r.moving).toBe(0);
    }
  });

  for (const theme of ["cretaceous", "quaternary"]) {
    test(`the sea surface is left out left of the text, and right of it the line comes back, its water fading out into the text (${theme} theme)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
      await page.goto(PAGE_URL);
      await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.waitForTimeout(1300);
      const geo = await page.evaluate(() => {
        // hide the text, so only what is behind it is left
        document.querySelectorAll("#bakgrunn *").forEach((el) => {
          el.style.setProperty("transition", "none", "important");
          el.style.setProperty("color", "transparent", "important");
        });
        const o = document.querySelector("#bakgrunn .ocean").getBoundingClientRect();
        const col = document.querySelector("#bakgrunn .timeline-entry:first-child .timeline-entry-with-slider").getBoundingClientRect();
        return { top: o.top, left: col.left, right: col.right };
      });
      const clip = { x: 0, y: Math.round(geo.top + SURFACE - 18), width: 1440, height: 36 };
      const withSea = (await page.screenshot({ clip })).toString("base64");
      await page.evaluate(() => {
        document.querySelector("#bakgrunn .ocean").style.visibility = "hidden";
        // right of the text the North Sea drawing draws the line
        document.querySelectorAll(".geo-front .geo-sea").forEach((el) => { el.style.visibility = "hidden"; });
      });
      const noLine = (await page.screenshot({ clip })).toString("base64");
      await page.evaluate(() => document.querySelectorAll(".geo-front .geo-sea-water").forEach((el) => { el.style.visibility = "hidden"; }));
      const without = (await page.screenshot({ clip })).toString("base64");
      // how much the sea changes each column of pixels along the water line
      const cols = (pair) => page.evaluate(async ([a, b]) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = ia.width; ctx.canvas.height = ia.height;
        ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, ia.width, ia.height).data;
        ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, ib.width, ib.height).data;
        const out = new Array(ia.width).fill(0);
        for (let i = 0; i < da.length; i += 4) {
          const x = (i / 4) % ia.width;
          const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
          if (d > out[x]) out[x] = d;
        }
        return out;
      }, pair);
      const line = await cols([withSea, noLine]), all = await cols([withSea, without]);
      const band = (diff, x0, x1) => Math.max(...diff.slice(Math.max(0, Math.round(x0)), Math.round(x1)));
      // the line and its water are drawn right of the text ...
      expect(band(all, geo.right + 60, 1440)).toBeGreaterThan(90);
      // ... the line nowhere left of it or where the text is ...
      expect(band(line, 0, geo.right + 6)).toBeLessThanOrEqual(3);
      // ... and the water, which fades out a little way into the text, not
      // under most of it: on the left there is no sea at all
      expect(band(all, 0, geo.right - 130)).toBeLessThanOrEqual(3);
      expect(band(all, geo.right - 40, geo.right)).toBeLessThan(0.5 * band(all, geo.right + 200, 1440));
    });
  }

  test("right of the text the North Sea drawing draws the line on: calm where it begins, at the calm line's height, with small waves soon after that are much alike on both sides of the platform", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => { try { localStorage.setItem("theme", "cretaceous"); } catch (e) {} });
    for (const width of [1440, 1834]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(PAGE_URL);
      await page.waitForFunction(() => { const l = document.querySelector("#geo-sea-line"); return !!(l && l.getAttribute("d")); });
      await page.waitForTimeout(600);
      await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      // leave only the line itself
      const geo = await page.evaluate(() => {
        document.querySelectorAll("#bakgrunn *").forEach((el) => {
          el.style.setProperty("transition", "none", "important");
          el.style.setProperty("color", "transparent", "important");
        });
        document.querySelector(".geo-rock").style.visibility = "hidden";
        document.querySelectorAll(".geo-front > :not(defs, .geo-lit), .geo-lit > :not(.geo-sea), #bakgrunn .ocean").forEach((el) => { el.style.visibility = "hidden"; });
        const svg = document.querySelector(".geo-front").getBoundingClientRect();
        return { top: document.querySelector("#bakgrunn .ocean").getBoundingClientRect().top, from: svg.left + parseFloat(document.querySelector("#geo-sea-fade-g").getAttribute("x2")) };
      });
      const clip = { x: Math.ceil(geo.from) + 4, y: Math.round(geo.top + SURFACE - 22), width: width - Math.ceil(geo.from) - 10, height: 44 };
      const shot = async () => (await page.screenshot({ clip })).toString("base64");
      const scene = await shot();
      await page.evaluate(() => { document.querySelector(".geo-front .geo-sea").style.visibility = "hidden"; });
      const none = await shot();
      const cols = await page.evaluate(async (srcs) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const ims = await Promise.all(srcs.map(load));
        const w = ims[0].width, h = ims[0].height;
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = w; ctx.canvas.height = h;
        const [a, b] = ims.map((im) => { ctx.drawImage(im, 0, 0); return ctx.getImageData(0, 0, w, h).data; });
        // in each column, how strongly the line shows and how far down it lies
        const out = [];
        for (let x = 0; x < w; x++) {
          let sw = 0, sy = 0;
          for (let y = 0; y < h; y++) {
            const i = (y * w + x) * 4;
            const v = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
            sw += v; sy += v * y;
          }
          out.push({ w: sw, y: sw ? sy / sw : NaN });
        }
        return out;
      }, [scene, none]);
      const calm = geo.top + SURFACE - clip.y;
      const shown = cols.filter((c) => c.w >= 200);
      const where = `${width}px`;
      expect(shown.length, where).toBeGreaterThan(cols.length * 0.9);
      const part = (f0, f1) => cols.slice(Math.round(f0 * cols.length), Math.round(f1 * cols.length)).filter((c) => c.w >= 200).map((c) => c.y);
      const spread = (ys) => Math.max(...ys) - Math.min(...ys);
      // where it begins it is straight, at the calm line's height ...
      const first = cols.slice(0, 6).filter((c) => c.w >= 200).map((c) => c.y);
      expect(first.length, where).toBeGreaterThan(3);
      expect(spread(first), `${where}: ${JSON.stringify(first)}`).toBeLessThan(1);
      for (const y of first) expect(Math.abs(y - calm), `${where}: ${y} vs ${calm}`).toBeLessThan(1.2);
      // ... and a little way on small waves are up, as big between the text
      // and the platform as at the page's right-hand edge, but still small ...
      const rig = await page.evaluate(() => document.querySelector(".geo-front .geo-legs").getBoundingClientRect().left);
      const nearRig = (rig - clip.x) / cols.length;
      const left = part(0.3 * nearRig, 0.9 * nearRig), last = part(0.8, 1);
      expect(left.length, `${where}: ${nearRig}`).toBeGreaterThan(60);
      expect(spread(left), `${where}: ${JSON.stringify(left)}`).toBeGreaterThan(2);
      expect(spread(last), `${where}: ${JSON.stringify(last)}`).toBeGreaterThan(2);
      expect(spread(left), where).toBeGreaterThan(0.6 * spread(last));
      expect(spread(left), where).toBeLessThan(1.6 * spread(last));
      expect(spread(last), where).toBeLessThan(10);
      // ... round the calm line
      const all = shown.map((c) => c.y), mean = all.reduce((s, y) => s + y, 0) / all.length;
      expect(Math.abs(mean - calm), `${where}: ${mean} vs ${calm}`).toBeLessThan(1);
    }
  });

  test("the sea surface is a muted blue, deeper in the light theme", async ({ page }) => {
    await page.goto(PAGE_URL);
    const stroke = () => page.locator("#bakgrunn .ocean use.ocean-line").evaluate((el) => getComputedStyle(el).stroke);
    await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "cretaceous"); document.documentElement.setAttribute("data-mode", "dark"); });
    const dark = await stroke();
    await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "quaternary"); document.documentElement.setAttribute("data-mode", "light"); });
    const light = await stroke();
    expect(dark).toBe("rgb(47, 143, 202)");
    expect(light).toBe("rgb(27, 92, 153)");
  });

  test("on a phone the sea surface is left out, as the text fills the width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    await expect(page.locator("#bakgrunn .ocean")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test("the Norway map still follows the reader beside Faglig bakgrunn", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // no fade-in shifting the page
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    // scroll until the Faglig bakgrunn block's top is 50 px from the window's
    // top: on its own the map would sit at 78 px, sticky keeps it at 96 px
    const y = await page.evaluate(() => document.querySelector(".study-with-map").getBoundingClientRect().top + scrollY - 50);
    await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: "instant" }), y);
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      map: document.querySelector(".norway-map").getBoundingClientRect().top,
      nav: getComputedStyle(document.documentElement).getPropertyValue("--nav-height"),
    }));
    expect(Math.round(r.map)).toBe(parseFloat(r.nav) + 40);
  });
});

test.describe("North Sea cross-section under Jobberfaring", () => {
  // open the page with the drawing built and every job shown
  async function openScene(page, { width = 1440, theme, lang, calm = true } = {}) {
    if (calm) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(([t, l]) => {
      try { if (t) localStorage.setItem("theme", t); if (l) localStorage.setItem("lang", l); } catch (e) {}
    }, [theme || "", lang || ""]);
    await page.goto(PAGE_URL);
    await expect(page.locator(".geo-scene")).toBeVisible();
    await page.waitForFunction(() => document.querySelector(".geo-rock .geo-labels text") !== null);
    await page.waitForTimeout(600); // the redraw after the fonts load settles
  }

  // With motion the drawing is shown as finished pictures (scene-paint.js),
  // and what moves then moves in them. With data-live the drawing itself,
  // hidden under them, is kept in step: there a test can read where things are.
  const inStep = (page) => page.evaluate(() => document.querySelector(".geo-scene").setAttribute("data-live", ""));
  async function pictures(page) {
    for (const svg of [".geo-front", ".geo-rock"]) await expect(page.locator(`.geo-scene ${svg}`)).toHaveClass(/is-painted/, { timeout: 20000 });
    await expect(page.locator("#kontakt .geo-basement")).toHaveClass(/is-painted/);
  }
  // the drawing by itself, as in a browser that cannot make the pictures
  const withoutPictures = (page) => page.route("**/scene-paint.js", (route) => route.abort());

  // the owner, 2026-12-28: "the site is still also lagging, find out why ...
  // i think the well drilling is causing some lag", and about the sea and the
  // boat: "can it not be like a forever video instead of being drawn in frame
  // by frame each time?" Every frame was painted anew from thousands of
  // shapes; now each part is painted once and the pictures are moved.
  test("what moves in the drawing moves as finished pictures: while it does, nothing of the drawing itself is painted again", async ({ page }) => {
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    await pictures(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator(".geo-scene")).toHaveClass(/is-visible/);
    const r = await page.evaluate(async () => {
      const cs = (e) => getComputedStyle(e), scene = document.querySelector(".geo-scene");
      const name = (e) => (e.getAttribute("class") || e.tagName);
      const hidden = Array.from(document.querySelectorAll(".geo-rock > g:not(.geo-labels), .geo-front > g:not(.geo-oil-labels), #kontakt .geo-basement .geo-deep"));
      const all = hidden.concat(...hidden.map((g) => Array.from(g.querySelectorAll("*"))));
      // the pictures that move, as they are now
      const live = Array.from(scene.querySelectorAll(".geo-pic")).filter((c) => !c.getContext("2d").getContextAttributes().willReadFrequently);
      const sum = () => live.map((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 40) s = (s * 31 + d[i] + d[i + 3]) % 1000003; return s; });
      let changes = 0;
      const o = new MutationObserver((l) => { changes += l.length; });
      for (const svg of scene.querySelectorAll("svg")) o.observe(svg, { subtree: true, childList: true, attributes: true, characterData: true });
      changes = 0;
      const a = sum();
      await new Promise((ok) => setTimeout(ok, 900));
      changes += o.takeRecords().length;
      const b = sum();
      return {
        showing: all.filter((e) => cs(e).visibility !== "hidden").map(name).slice(0, 5),
        // (an empty group with one of these would still be laid over the page)
        costly: all.filter((e) => { const c = cs(e); return c.maskImage !== "none" || (c.mask && !/^none/.test(c.mask)) || c.clipPath !== "none" || c.filter !== "none" || c.mixBlendMode !== "normal" || c.willChange !== "auto" || c.animationName !== "none"; }).map(name).slice(0, 5),
        names: cs(document.querySelector(".geo-rock .geo-labels text")).visibility,
        still: scene.querySelectorAll(".geo-pic").length - live.length, live: live.length,
        changes, moved: a.filter((v, i) => v !== b[i]).length,
      };
    });
    const where = JSON.stringify(r);
    expect(r.showing, where).toEqual([]);
    expect(r.costly, where).toEqual([]);
    expect(r.names, where).toBe("visible");
    expect(r.still, where).toBeGreaterThan(2);
    expect(r.live, where).toBe(4);
    expect(r.changes, where).toBe(0);
    // (the sea and the boat, at least: the well and the oil may stand still)
    expect(r.moved, where).toBeGreaterThanOrEqual(2);
  });

  test("the pictures look like the drawing they are made from, and are made again for another theme, another language and another window", async ({ page }) => {
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    await page.addStyleTag({ content: ".aurora { visibility: hidden !important; }" });
    const first = page.locator("#bakgrunn .timeline-entry:first-child");
    const compare = async (what) => {
      await pictures(page);
      await first.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.waitForTimeout(700);
      // time stands still, for the pictures and the drawing alike (the flame
      // is left out: it burns on by itself)
      await page.evaluate(() => document.querySelector(".geo-scene").setAttribute("data-live", "hold"));
      await page.waitForTimeout(200);
      const flame = await page.evaluate(() => { const r = document.querySelector(".geo-flare-light").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
      const cover = await page.evaluateHandle(([x, y, w, h]) => { const d = document.createElement("div"); d.style.cssText = `position:fixed;z-index:9999;background:#000;left:${x}px;top:${y}px;width:${w}px;height:${h}px`; document.body.append(d); return d; }, flame);
      const a = (await page.screenshot()).toString("base64");
      await page.evaluate(() => {
        window.painted = Array.from(document.querySelectorAll(".geo-rock, .geo-front, .geo-basement"));
        painted.forEach((el) => el.classList.remove("is-painted"));
        document.querySelectorAll(".geo-pic").forEach((c) => { c.style.visibility = "hidden"; });
      });
      await page.waitForTimeout(300);
      const b = (await page.screenshot()).toString("base64");
      await page.evaluate(() => {
        painted.forEach((el) => el.classList.add("is-painted"));
        document.querySelectorAll(".geo-pic").forEach((c) => { c.style.visibility = ""; });
        document.querySelector(".geo-scene").removeAttribute("data-live");
      });
      await cover.evaluate((d) => d.remove());
      const r = await apart(page, b, a);
      expect(r.mean, `${what}: ${JSON.stringify(r)}`).toBeLessThan(1.2);
      expect(r.far, `${what}: ${JSON.stringify(r)}`).toBeLessThan(0.002);
    };
    await compare("as it opens");
    // (which pictures are shown now: made anew, they are other canvases)
    const now = () => page.evaluate(() => { const c = document.querySelector(".geo-scene .geo-pic"); if (c && !c.id) c.id = "made-" + performance.now(); return c && document.querySelector(".geo-rock.is-painted") ? c.id : null; });
    const anew = async (was) => { await expect.poll(async () => { const id = await now(); return id !== null && id !== was; }, { timeout: 20000 }).toBe(true); };
    let was = await now();
    await page.evaluate(() => document.querySelector('[data-theme-value="quaternary"]').click());
    await anew(was);
    await compare("in the light theme");
    was = await now();
    await page.evaluate(() => document.querySelector(".lang-toggle").click());
    await anew(was);
    await expect(page.locator(".geo-scene text.geo-label", { hasText: "Limestone" })).toBeVisible();
    await compare("in English");
    was = await now();
    await page.setViewportSize({ width: 1180, height: 800 });
    await anew(was);
    await compare("in a narrower window");
  });

  // (else the browser would paint the whole drawing in its new colours only
  // to hide it again a second later: the page stood still that long)
  test("in another theme the pictures that are there stay, and move on, until all the new ones take their place at once", async ({ page }) => {
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    await pictures(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator(".geo-scene")).toHaveClass(/is-visible/);
    const r = await page.evaluate(async () => {
      const all = () => Array.from(document.querySelectorAll(".geo-pic")), seen = (c) => getComputedStyle(c).visibility !== "hidden";
      const was = all(), sea = was.filter((c) => !c.getContext("2d").getContextAttributes().willReadFrequently);
      const sum = () => sea.map((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 40) s = (s * 31 + d[i] + d[i + 3]) % 1000003; return s; }).join();
      const bare = [], mixed = [], looks = new Set();
      // (two in a row: the first one's pictures are never seen)
      for (const theme of ["quaternary", "hadean"]) document.querySelector(`[data-theme-value="${theme}"]`).click();
      const t0 = performance.now();
      for (let n = 0; performance.now() - t0 < 20000; n++) {
        await new Promise(requestAnimationFrame);
        for (const s of [".geo-rock", ".geo-front", "#kontakt .geo-basement"]) if (!document.querySelector(s).classList.contains("is-painted")) bare.push(s);
        const old = all().filter((c) => was.includes(c)).length, fresh = all().filter((c) => !was.includes(c) && seen(c)).length;
        if (old && (old < was.length || fresh)) mixed.push([old, fresh]);
        if (!old) break;
        if (n % 6 === 0) looks.add(sum());
      }
      return { bare: bare.slice(0, 3), mixed: mixed.slice(0, 3), looks: looks.size, was: was.length, now: all().length, seen: all().filter(seen).length, left: all().filter((c) => was.includes(c)).length };
    });
    const where = JSON.stringify(r);
    expect(r.bare, where).toEqual([]);
    expect(r.mixed, where).toEqual([]);
    expect(r.looks, where).toBeGreaterThan(1);
    expect(r.left, where).toBe(0);
    expect(r.now, where).toBe(r.was);
    expect(r.seen, where).toBe(r.was);
  });

  test("where the pictures cannot be made the drawing itself is shown, and moves", async ({ page }) => {
    await withoutPictures(page);
    await openScene(page, { width: 1440, calm: false });
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator(".geo-front .geo-rig").first()).toHaveCSS("visibility", "visible");
    await expect(page.locator(".geo-pic")).toHaveCount(0);
    const line = () => page.evaluate(() => document.querySelector("#geo-sea-line").getAttribute("d"));
    let was = await line();
    await expect.poll(line).not.toBe(was);
    expect(await page.evaluate(() => document.querySelector(".geo-flame").getAnimations().filter((a) => a.playState === "running").length)).toBeGreaterThan(0);
    // and where they were made, but cannot be made again for another theme
    await page.unroute("**/scene-paint.js");
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    await pictures(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.evaluate(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (...a) { return this.isConnected ? get.apply(this, a) : null; };
      document.querySelector('[data-theme-value="quaternary"]').click();
    });
    await expect(page.locator(".geo-pic")).toHaveCount(0, { timeout: 20000 });
    await expect(page.locator(".geo-front .geo-rig").first()).toHaveCSS("visibility", "visible");
    await expect(page.locator(".geo-rock .geo-u-nordland").first()).toHaveCSS("visibility", "visible");
    was = await line();
    await expect.poll(line).not.toBe(was);
  });

  test("the seabed runs through the first Read more button and the platform stands right of the text", async ({ page }) => {
    for (const width of [1024, 1440, 1920]) {
      await openScene(page, { width });
      const r = await page.evaluate(() => {
        const btn = document.querySelector("#bakgrunn .timeline-entry:first-child .reveal-slider-tab").getBoundingClientRect();
        const svg = document.querySelector(".geo-rock").getBoundingClientRect();
        const sea = document.querySelector(".geo-rock .geo-seabed");
        const x = (btn.left + btn.right) / 2 - svg.left;
        let best = null;
        for (let l = 0, n = sea.getTotalLength(); l <= n; l += 2) {
          const p = sea.getPointAtLength(l);
          if (!best || Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
        }
        const rig = document.querySelector(".geo-front .geo-rig").getBoundingClientRect();
        let textRight = 0;
        document.querySelectorAll("#bakgrunn .work-experience .timeline-content").forEach((c) => { textRight = Math.max(textRight, c.getBoundingClientRect().right); });
        return {
          seabed: best.y + svg.top, button: (btn.top + btn.bottom) / 2, rigLeft: rig.left, rigRight: rig.right, textRight,
          page: document.documentElement.clientWidth, wide: document.documentElement.scrollWidth,
        };
      });
      expect(Math.abs(r.seabed - r.button), `${width}px: ${JSON.stringify(r)}`).toBeLessThanOrEqual(4);
      expect(r.rigLeft, `${width}px`).toBeGreaterThan(r.textRight + 20);
      expect(r.rigRight, `${width}px`).toBeLessThan(r.page);
      expect(r.wide, `${width}px: no sideways scrolling`).toBe(r.page);
    }
  });

  test("under the layers the basement is rifted into tilted blocks of banded gneiss, which run on behind Get in touch", async ({ page }) => {
    for (const width of [1024, 1440, 1920]) {
      await openScene(page, { width });
      const r = await page.evaluate(() => {
        const k = document.getElementById("kontakt");
        const kb = k.getBoundingClientRect();
        // the top of the basement blocks, sampled across the page
        const svg = document.querySelector(".geo-rock").getBoundingClientRect();
        const line = document.querySelector(".geo-rock .geo-line.is-base");
        const pts = [];
        for (let l = 0, n = line.getTotalLength(); l <= n; l += 4) { const p = line.getPointAtLength(l); pts.push({ x: p.x + svg.left, y: p.y + svg.top }); }
        const salt = document.querySelector(".geo-rock .geo-u-salt").getBoundingClientRect();
        const count = (root, sel) => root.querySelectorAll(sel).length;
        const subpaths = (el) => (el.getAttribute("d").match(/M/g) || []).length;
        const g = document.querySelector("#kontakt .geo-basement");
        const gb = g.getBoundingClientRect();
        const label = g.querySelector("text.geo-label");
        const lb = label.getBoundingClientRect();
        // the top of the basement over the label's width
        const over = pts.filter((p) => p.x >= lb.left - 2 && p.x <= lb.right + 2).map((p) => p.y);
        return {
          pts,
          kTop: kb.top, kHeight: kb.height, saltTop: salt.top, edgeTop: Math.max(...over),
          xs: [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))],
          highest: Math.min(...pts.map((p) => p.y)), lowest: Math.max(...pts.map((p) => p.y)),
          faults: subpaths(document.querySelector(".geo-rock .geo-rift")),
          // each fault from its top down: where it starts and which way it dips
          rift: document.querySelector(".geo-rock .geo-rift").getAttribute("d").split("M").filter(Boolean).map((sp) => {
            const p = sp.trim().split(/\s*L\s*/).map((q) => q.split(",").map(Number));
            return { x: p[0][0] + svg.left, dx: p[p.length - 1][0] - p[0][0] };
          }).sort((a, b) => a.x - b.x),
          rock: { red: count(document, ".geo-rock .geo-u-rotliegend"), bands: count(document, ".geo-rock [class^='geo-gn-']") },
          sceneBottom: document.querySelector(".geo-scene").getBoundingClientRect().bottom,
          basement: { shown: getComputedStyle(g).display, top: gb.top, left: gb.left, width: gb.width, height: gb.height, z: getComputedStyle(g).zIndex,
            red: count(g, ".geo-u-rotliegend"), gneiss: count(g, ".geo-gn"), bands: count(g, "[class^='geo-gn-']"), faults: count(g, ".geo-rift") },
          page: document.documentElement.clientWidth, labelTop: lb.top, labelRight: lb.right, labelHeight: lb.height,
        };
      });
      const pts = r.pts;
      delete r.pts;
      const where = `${width}px: ${JSON.stringify(r)}`;
      // the blocks' tops run right across the page, under the salt, and rise
      // and fall from one block to the next
      expect(r.xs[0], where).toBeLessThanOrEqual(0);
      expect(r.xs[1], where).toBeGreaterThanOrEqual(r.page);
      expect(r.highest, where).toBeGreaterThan(r.saltTop);
      expect(r.lowest - r.highest, where).toBeGreaterThan(40);
      // three faults bound the blocks, and the red Rotliegend fills the hollows
      expect(r.faults, where).toBeGreaterThanOrEqual(3);
      // from the left: two half-grabens, their faults dipping the same way,
      // then a graben whose far side is a fault dipping back the other way,
      // and beyond it a high block
      expect(r.rift.map((f) => Math.sign(f.dx)), where).toEqual([1, 1, -1]);
      const topAt = (x0, x1) => { const ys = pts.filter((p) => p.x > x0 && p.x < x1).map((p) => p.y); return ys.reduce((a, b) => a + b, 0) / ys.length; };
      expect(topAt(r.rift[1].x + 30, r.rift[2].x - 30), where).toBeGreaterThan(topAt(r.rift[2].x + 30, r.page) + 15);
      expect(r.rock.red, where).toBe(1);
      // the gneiss is banded
      expect(r.rock.bands, where).toBeGreaterThanOrEqual(3);
      expect(r.sceneBottom).toBeLessThanOrEqual(r.kTop + 4);
      // behind Ta kontakt the blocks go on in their own drawing, behind the words
      expect(r.basement.shown, where).toBe("block");
      expect(r.basement.z).toBe("-1");
      expect(Math.abs(r.basement.top - r.kTop), where).toBeLessThanOrEqual(1);
      expect(r.basement.left).toBe(0);
      expect(Math.abs(r.basement.width - r.page), where).toBeLessThanOrEqual(1);
      expect(Math.abs(r.basement.height - r.kHeight), where).toBeLessThanOrEqual(1);
      expect(r.basement.gneiss, where).toBe(1);
      expect(r.basement.bands, where).toBeGreaterThanOrEqual(3);
      expect(r.basement.faults, where).toBe(1);
      // its name stands at the top right of Ta kontakt, in the gneiss under
      // the top of the block there
      expect(r.labelHeight).toBeGreaterThan(0);
      expect(r.labelTop).toBeGreaterThan(r.kTop);
      expect(r.labelTop).toBeLessThan(r.kTop + 60);
      expect(r.labelTop, where).toBeGreaterThan(r.edgeTop + 4);
      expect(r.labelRight).toBeGreaterThan(r.page - 40);
    }
  });

  test("behind the text the drawing only fades in a little way under the ends of its lines and under its last lines, as if the edge of a hole round it had been blurred: the rest of the text stays clear", async ({ page }) => {
    for (const width of [1440, 1920]) {
      await openScene(page, { width });
      const box = await page.evaluate(() => {
        let l = Infinity, r = 0, t = Infinity, b = 0;
        document.querySelectorAll("#bakgrunn .work-experience > h3, #bakgrunn .work-experience .timeline-content, #bakgrunn .work-experience .timeline-date").forEach((el) => {
          const q = el.getBoundingClientRect();
          l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top + scrollY); b = Math.max(b, q.bottom + scrollY);
        });
        const sea = document.querySelector(".geo-rock .geo-seabed").getBoundingClientRect();
        // from Jobberfaring's heading, under the sky, past the sea and the
        // platform's light, down through the layers to the last job's end,
        // and on past the text's right edge and under it
        return { x: Math.floor(l), y: Math.ceil(t), width: Math.floor(r - l), height: Math.floor(b - t), seabed: sea.top + scrollY };
      });
      const clip = { x: box.x, y: box.y, width: box.width + 240, height: box.height + 200 };
      const shot = async () => (await page.screenshot({ fullPage: true, clip })).toString("base64");
      const withScene = await shot();
      await page.evaluate(() => { document.querySelector(".geo-scene").style.visibility = "hidden"; });
      const without = await shot();
      await page.evaluate(() => { document.querySelector(".geo-scene").style.visibility = ""; });
      const r = await page.evaluate(async ([a, b, bw, bh, sb]) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const w = ia.width, h = ia.height;
        ctx.canvas.width = w; ctx.canvas.height = h;
        ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, w, h).data;
        ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, w, h).data;
        const d = (x, y) => { const i = 4 * (y * w + x); return Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); };
        // (the most anywhere in a box, and the mean in each column or row of it)
        const most = (x0, y0, x1, y1) => { let m = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m = Math.max(m, d(x, y)); return m; };
        const cols = (x0, x1, y0, y1) => { const o = []; for (let x = x0; x < x1; x++) { let t = 0; for (let y = y0; y < y1; y++) t += d(x, y); o.push(t / (y1 - y0)); } return o; };
        const rows = (y0, y1, x0, x1) => { const o = []; for (let y = y0; y < y1; y++) { let t = 0; for (let x = x0; x < x1; x++) t += d(x, y); o.push(t / (x1 - x0)); } return o; };
        const ys = Math.max(0, Math.round(sb + 40)), ye = Math.min(bh - 30, ys + 400);
        return {
          // the text, up to a little way in from its right edge and from its foot
          clear: most(0, 0, bw - 135, bh - 26),
          // across its right edge, in the layers: from inside it out past it
          across: cols(bw - 200, bw + 220, ys, ye),
          // down across its foot, under the middle of its lines
          down: rows(bh - 60, bh + 190, Math.round(bw * 0.3), Math.round(bw * 0.55)),
        };
      }, [withScene, without, box.width, box.height, box.seabed - box.y]);
      const where = `${width}px: ${JSON.stringify(box)}`;
      expect(box.height, where).toBeGreaterThan(300);
      // most of the text stays clear of the drawing
      expect(r.clear, where).toBeLessThanOrEqual(3);
      // across its right edge the layers come in slowly, faint at the edge,
      // full only well right of it, never going back down on the way
      const at = (prof, k) => prof[Math.max(0, Math.min(prof.length - 1, k))];
      const full = Math.max(...r.across);
      expect(full, where).toBeGreaterThan(20);
      expect(at(r.across, 0) / full, where).toBeLessThan(0.03);
      expect(at(r.across, 200) / full, where).toBeGreaterThan(0.12);
      expect(at(r.across, 200) / full, where).toBeLessThan(0.6);
      expect(at(r.across, 120) / full, where).toBeLessThan(at(r.across, 200) / full);
      expect(at(r.across, 380) / full, where).toBeGreaterThan(0.8);
      let ups = 0;
      for (let k = 10; k < r.across.length; k += 10) if (r.across[k] > r.across[k - 10] - 0.04 * full) ups++;
      expect(ups, where + JSON.stringify(r.across.filter((v, k) => k % 20 === 0).map((v) => Math.round(v)))).toBeGreaterThanOrEqual(38);
      // and under the middle of its last lines they come in softly, well
      // down under its foot: under the owner's line, which runs down from
      // under the last job towards the page's left edge (see "left of the
      // text the rocks are cleared away over the owner's line")
      const fullD = Math.max(...r.down);
      expect(at(r.down, 0) / fullD, where).toBeLessThan(0.03);
      expect(fullD, where).toBeGreaterThan(20);
      const downs = where + JSON.stringify(r.down.filter((v, k) => k % 10 === 0).map((v) => Math.round(v)));
      expect(r.down.findIndex((v) => v > 0.1 * fullD) - 60, downs).toBeGreaterThan(60);
      const between = r.down.filter((v) => v > 0.1 * fullD && v < 0.85 * fullD).length;
      expect(between, downs).toBeGreaterThanOrEqual(40);
    }
  });

  test("every layer is named from top to bottom, on the right-hand side, and no name touches the text", async ({ page }) => {
    const order = ["NORDLAND GP", "HORDALAND GP", "Balder Fm", "Sele Fm", "Lista Fm", "Våle Fm", "Ekofisk Fm", "Tight zone", "Tor Fm", "Hod Fm",
      "CROMER KNOLL GP", "TYNE GP", "Smith Bank Fm", "Salt", "Limestone", "ROTLIEGEND GP"];
    for (const width of [1920, 1440, 1024, 820]) {
      await openScene(page, { width, lang: "en" });
      const r = await page.evaluate(() => {
        const text = [];
        document.querySelectorAll("#bakgrunn .work-experience .timeline-content, #bakgrunn .work-experience .timeline-date").forEach((el) => text.push(el.getBoundingClientRect()));
        const labels = Array.from(document.querySelectorAll(".geo-scene text.geo-label")).map((t) => {
          const b = t.getBoundingClientRect();
          return { text: t.textContent, l: b.left, r: b.right, t: b.top, b: b.bottom, y: (b.top + b.bottom) / 2 };
        });
        const hits = [];
        labels.forEach((L) => text.forEach((T) => {
          if (L.l < T.right + 4 && L.r > T.left - 4 && L.t < T.bottom + 2 && L.b > T.top - 2) hits.push(L.text);
        }));
        const textRight = Math.max(...text.map((T) => T.right));
        return { labels, hits, textRight, page: document.documentElement.clientWidth };
      });
      expect(r.hits, `${width}px`).toEqual([]);
      // the legend is always right of the text
      for (const L of r.labels) expect(L.l, `${L.text} at ${width}px`).toBeGreaterThan(r.textRight + 8);
      const ys = order.map((name) => (r.labels.find((L) => L.text === name) || {}).y);
      expect(ys.every((y) => y !== undefined), `${width}px: ${r.labels.map((L) => L.text).join(", ")}`).toBe(true);
      for (let i = 1; i < ys.length; i++) expect(ys[i], `${order[i]} under ${order[i - 1]} at ${width}px`).toBeGreaterThan(ys[i - 1]);
      for (const L of r.labels) {
        expect(L.l, `${L.text} at ${width}px`).toBeGreaterThanOrEqual(0);
        expect(L.r, `${L.text} at ${width}px`).toBeLessThanOrEqual(r.page);
      }
    }
  });

  test("Ta kontakt stands on a pane of frosted glass in a thin earth-gold frame, its words sharp on it, with the gneiss running on behind it, blurred", async ({ page }) => {
    const read = () => page.evaluate(() => {
      const rgb = (c) => {
        let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
        if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
        m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?/.exec(c);
        return m ? [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]] : null;
      };
      const pane = document.querySelector("#kontakt .section-inner"), cs = getComputedStyle(pane), b = pane.getBoundingClientRect();
      const frame = getComputedStyle(pane, "::before");
      const words = Array.from(pane.querySelectorAll("h2, p, .contact-link-btn")).map((el) => {
        let q = el.getBoundingClientRect();
        if (el.tagName !== "A") { const rg = document.createRange(); rg.selectNodeContents(el); q = rg.getBoundingClientRect(); }
        return { l: q.left, r: q.right, t: q.top, b: q.bottom };
      });
      const deep = document.querySelector("#kontakt .geo-basement .geo-deep");
      return {
        page: document.documentElement.clientWidth, box: { l: b.left, r: b.right, t: b.top, b: b.bottom },
        blur: (/blur\(([\d.]+)px\)/.exec(cs.backdropFilter || cs.webkitBackdropFilter || "") || [0, 0])[1] * 1,
        glass: rgb(cs.backgroundColor), radius: parseFloat(cs.borderTopLeftRadius), border: parseFloat(cs.borderTopWidth),
        edge: (frame.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) || []).map(rgb),
        words, mask: deep ? deep.getAttribute("mask") : "none", hole: !!document.getElementById("geo-mask-k"),
      };
    });
    for (const theme of ["devonian", "quaternary"]) {
      await openScene(page, { width: 1834, theme });
      const r = await read(), where = `${theme}: ${JSON.stringify(r)}`;
      // a pane of glass that blurs what lies behind it, tinted, see-through
      expect(r.blur, where).toBeGreaterThanOrEqual(10);
      expect(r.glass[3], where).toBeGreaterThan(0.3);
      expect(r.glass[3], where).toBeLessThan(0.8);
      const L = (c) => (c[0] + c[1] + c[2]) / 3;
      if (theme === "devonian") expect(L(r.glass), where).toBeLessThan(60);
      else expect(L(r.glass), where).toBeGreaterThan(200);
      // rounded, in a thin frame of earth gold, lighter at its top and foot
      expect(r.radius, where).toBeGreaterThanOrEqual(12);
      expect(r.border, where).toBeGreaterThanOrEqual(1.5);
      expect(r.border, where).toBeLessThanOrEqual(3);
      expect(r.edge.length, where).toBeGreaterThanOrEqual(2);
      for (const c of r.edge) {
        expect(c[0] > c[1] && c[1] > c[2], `${theme} ${c}`).toBe(true);
        expect(c[0] - c[2], `${theme} ${c}`).toBeGreaterThanOrEqual(50);
      }
      expect(L(r.edge[0]), where).toBeGreaterThan(L(r.edge[1]) + 20);
      // in the middle of the page, round its words, with room inside
      expect(Math.abs((r.box.l + r.box.r) / 2 - r.page / 2), where).toBeLessThanOrEqual(2);
      for (const w of r.words) {
        expect(w.l - r.box.l, where).toBeGreaterThanOrEqual(18);
        expect(r.box.r - w.r, where).toBeGreaterThanOrEqual(18);
        expect(w.t - r.box.t, where).toBeGreaterThanOrEqual(18);
        expect(r.box.b - w.b, where).toBeGreaterThanOrEqual(18);
      }
      // and the gneiss runs on behind it, with no hole cut for the words
      expect(r.mask, where).toBeNull();
      expect(r.hole, where).toBe(false);
    }
    // on a phone the pane fits the page
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    const p = await read();
    expect(p.box.l, JSON.stringify(p)).toBeGreaterThanOrEqual(8);
    expect(p.box.r, JSON.stringify(p)).toBeLessThanOrEqual(p.page - 8);
    for (const w of p.words) expect(w.r, JSON.stringify(p)).toBeLessThanOrEqual(p.box.r - 12);
  });

  test("the Ekofisk Fm is red, the Tor Fm blue and the salt in the mauve greys of the owner's colour picture, its cap light, paler in the light theme, and no oil colour in it", async ({ page }) => {
    const lum = {};
    for (const [theme, unit] of [["devonian", "rgb(132, 119, 109)"], ["quaternary", "rgb(181, 173, 167)"]]) {
      await openScene(page, { theme });
      const r = await page.evaluate(() => {
        const rgb = (c) => {
          let m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c);
          if (m) return [+m[1], +m[2], +m[3]];
          m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(c);
          return m ? [m[1] * 255, m[2] * 255, m[3] * 255] : null;
        };
        const shapes = Array.from(document.querySelectorAll(".geo-rock .geo-zs path"));
        const unit = document.querySelector(".geo-rock .geo-u-salt"), vb = document.querySelector(".geo-rock").viewBox.baseVal;
        // the dome's crest, and the shape on top just under it
        let crest = null;
        for (let x = 0.55 * vb.width; x < 0.9 * vb.width; x += 2) for (let y = 0; y < vb.height; y += 1) if (unit.isPointInFill(new DOMPoint(x, y))) { if (!crest || y < crest.y) crest = { x, y }; break; }
        const under = new DOMPoint(crest.x, crest.y + 6);
        const cap = shapes.filter((e) => e.isPointInFill(under)).pop();
        return {
          units: ["ekofisk", "tor", "salt"].map((id) => getComputedStyle(document.querySelector(".geo-u-" + id)).fill),
          fills: shapes.map((e) => rgb(getComputedStyle(e).fill)), cap: cap ? rgb(getComputedStyle(cap).fill) : null,
        };
      });
      expect(r.units, theme).toEqual(["rgb(255, 79, 63)", "rgb(63, 140, 255)", unit]);
      expect(r.fills.length, theme).toBeGreaterThanOrEqual(100);
      const L = (c) => (c[0] + c[1] + c[2]) / 3;
      for (const c of r.fills) {
        expect(c, theme).not.toBeNull();
        // muted mauve greys, the fault marks a deep mauve: never the
        // picture's red-brown oil colour (117, 85, 70)
        expect(Math.max(...c) - Math.min(...c), `${theme} ${c}`).toBeLessThanOrEqual(32);
        expect(Math.hypot(c[0] - 117, c[1] - 85, c[2] - 70), `${theme} ${c}`).toBeGreaterThan(20);
      }
      // its cap is one of the lightest colours in it
      expect(r.cap, theme).not.toBeNull();
      const ls = r.fills.map(L).sort((a, b) => a - b);
      expect(L(r.cap), `${theme} cap ${r.cap}`).toBeGreaterThanOrEqual(ls[Math.floor(ls.length * 0.75)]);
      lum[theme] = ls.reduce((a, b) => a + b, 0) / ls.length;
    }
    expect(lum.quaternary, JSON.stringify(lum)).toBeGreaterThan(lum.devonian + 30);
  });

  test("the layers hold no fossils at all", async ({ page }) => {
    // the owner had them all taken out (2026-12-12): no shells, no line
    // drawings, no skeletons, and nothing left behind for them
    for (const theme of ["cretaceous", "quaternary"]) {
      await openScene(page, { width: 1440, theme });
      const r = await page.evaluate(() => ({
        any: document.querySelectorAll(".geo-scene [class*='geo-fos'], .geo-scene [class*='geo-lfos'], .geo-scene .geo-fossils, .geo-scene .geo-bones").length,
        filters: document.querySelectorAll(".geo-scene #geo-fos-blur, .geo-scene #geo-fos-shade").length,
      }));
      expect(r.any, theme).toBe(0);
      expect(r.filters, theme).toBe(0);
    }
  });

  test("with reduced motion the well is already drilled and nothing moves", async ({ page }) => {
    await openScene(page, { width: 1440 });
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await expect(page.locator(".geo-scene")).toHaveClass(/is-done/);
    const w = await page.evaluate(() => ({
      holes: Array.from(document.querySelectorAll(".geo-hole")).map((h) => parseFloat(h.style.strokeDashoffset)),
      pipes: Array.from(document.querySelectorAll(".geo-pipe")).map((p) => p.classList.contains("is-set") && parseFloat(getComputedStyle(p.querySelector(".geo-pipe-wall")).strokeDashoffset) === 0),
      bit: getComputedStyle(document.querySelector(".geo-bit")).opacity,
    }));
    expect(w.holes).toHaveLength(3);
    for (const o of w.holes) expect(o).toBeLessThanOrEqual(2.1);
    // the casing strings and the liner are all in
    expect(w.pipes).toEqual([true, true, true, true]);
    expect(w.bit).toBe("1");
    const snap = () => page.evaluate(() => Array.from(document.querySelectorAll(".geo-fish, .geo-fish-turn, .geo-crab, .geo-bit, .geo-bit-wheel, .geo-ship-pose")).map((e) => e.getAttribute("transform")).join("|") +
      document.querySelector("#geo-sea-line").getAttribute("d") + document.querySelector(".geo-flare-light").style.opacity + document.querySelector(".geo-halo").style.opacity);
    const before = await snap();
    await page.waitForTimeout(800);
    expect(await snap()).toBe(before);
    // the flame holds still too, and no waves come in, so no spray flies
    const moving = await page.evaluate(() => Array.from(document.querySelectorAll(".geo-flame, .geo-flame-core, .geo-flare-glow")).reduce((n, e) => n + e.getAnimations().length, 0));
    expect(moving).toBe(0);
    expect(await page.locator(".geo-drop").count()).toBe(0);
  });

  test("the well is drilled as the reader scrolls down, in one continuous drill that stops only out of sight under the window, the cones turning, and then stays drilled", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    const scene = page.locator(".geo-scene");
    await page.waitForFunction(() => document.querySelectorAll(".geo-pipe").length === 4);
    await inStep(page);
    await page.waitForTimeout(600);
    const state = () => page.evaluate(() => {
      const bit = document.querySelector(".geo-bit .geo-bit-wheel").getBoundingClientRect();
      return {
        set: Array.from(document.querySelectorAll(".geo-pipe")).map((p) => p.classList.contains("is-set")),
        hole: parseFloat(document.querySelector(".geo-hole.h3").style.strokeDashoffset),
        glow: parseFloat(document.querySelector(".geo-wglow.is-2").style.strokeDashoffset),
        bit: document.querySelector(".geo-bit").getAttribute("transform"),
        bitY: (bit.top + bit.bottom) / 2,
        wheels: Array.from(document.querySelectorAll(".geo-bit-wheel")).map((w) => w.getAttribute("transform")).join("|"),
      };
    });
    // at the top of the page nothing has been drilled yet: only the conductor is in
    await expect(scene).not.toHaveClass(/is-drilling|is-done/);
    const before = await state();
    expect(before.set).toEqual([true, false, false, false]);
    expect(before.hole).toBeGreaterThan(10);
    // (and the well's warm glow is drawn in behind the bit, so none of it yet)
    expect(before.glow).toBeGreaterThan(100);
    // scroll until the seabed is 350 px above the foot of the window
    const seabed = await page.evaluate(() => document.querySelector(".geo-front .geo-legs").getBoundingClientRect().bottom + scrollY);
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), seabed + 350 - 900);
    await expect(scene).toHaveClass(/is-drilling/, { timeout: 3000 });
    await expect(page.locator(".geo-bit")).toHaveCSS("opacity", "1", { timeout: 2000 });
    // the bit's cones turn as it cuts
    await expect.poll(async () => (await state()).wheels !== before.wheels, { timeout: 3000 }).toBe(true);
    // one continuous drill: while it can be seen it cuts on steadily, never
    // stopping or slowing to a crawl, down through the window...
    const path = [];
    const t0 = Date.now();
    for (let k = 0; k < 120; k++) {
      const a = await state();
      path.push({ t: (Date.now() - t0) / 1000, y: a.bitY });
      if (a.bitY > 900 + 20) break;
      await page.waitForTimeout(100);
    }
    const inView = path.filter((p, k) => k && p.t > 1.2 && path[k - 1].y < 880);
    const speeds = inView.map((p) => { const k = path.indexOf(p); return (p.y - path[k - 1].y) / (p.t - path[k - 1].t); });
    expect(speeds.length, JSON.stringify(path)).toBeGreaterThan(3);
    expect(Math.min(...speeds), JSON.stringify(path)).toBeGreaterThan(30);
    // ...and stops only once it is out of sight under the window's foot (the
    // taskbar), and not far under it
    const stopped = async () => { const a = await state(); await page.waitForTimeout(400); return a.bit === (await state()).bit; };
    await expect.poll(stopped, { timeout: 15000 }).toBe(true);
    const held = await state();
    expect(held.bitY, JSON.stringify(held)).toBeGreaterThan(900 + 20);
    expect(held.bitY, JSON.stringify(held)).toBeLessThan(900 + 110);
    expect(held.set[3]).toBe(false);
    await expect(scene).not.toHaveClass(/is-done/);
    // scrolling on, it drills on again, and stops again out of sight (short
    // of the end of the well, which lies a little further down)
    const room = await page.evaluate(() => document.querySelector(".geo-scene .geo-td").getBoundingClientRect().top - innerHeight);
    expect(room).toBeGreaterThan(200);
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "instant" }), Math.min(250, room - 150));
    await expect.poll(async () => (await state()).bit !== held.bit, { timeout: 3000 }).toBe(true);
    await expect.poll(stopped, { timeout: 15000 }).toBe(true);
    const held2 = await state();
    expect(held2.bitY, JSON.stringify(held2)).toBeGreaterThan(900 + 20);
    expect(held2.bitY, JSON.stringify(held2)).toBeLessThan(900 + 110);
    await expect(scene).not.toHaveClass(/is-done/);
    // on down the page: the casing goes in, the oil shows and the well is finished
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect.poll(async () => (await state()).set[1], { timeout: 8000 }).toBe(true);
    await expect(scene).toHaveClass(/is-oil/, { timeout: 15000 });
    await expect(scene).toHaveClass(/is-done/, { timeout: 10000 });
    const after = await state();
    expect(after.set).toEqual([true, true, true, true]);
    expect(after.hole).toBeLessThanOrEqual(2.1);
    // the glow runs the whole way down into the trap, where it glows at the foot
    expect(after.glow).toBeLessThanOrEqual(2.1);
    await expect(page.locator(".geo-scene .geo-oil-labels")).toHaveCSS("opacity", "1", { timeout: 3000 });
    await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".geo-scene .geo-td")).opacity)), { timeout: 3000 }).toBeGreaterThan(0.4);
    // back up the page it stays drilled
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(500);
    await expect(scene).toHaveClass(/is-done/);
    expect((await state()).set).toEqual([true, true, true, true]);
  });

  test("behind the bit the tools from the owner's picture, a motor, a stabilizer and a reamer, each with some length and no wider than the bit; chips of rock big enough to see fly off it while it cuts, out to its sides and back up the hole", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await page.waitForFunction(() => document.querySelectorAll(".geo-pipe").length === 4);
    await inStep(page);
    await page.waitForTimeout(600);
    // the tools, from the bit up, as in the owner's picture: a motor, a
    // stabilizer and a reamer (no tubular, no fishing tool); each a good
    // length of steel (not crammed together), its body a little over half
    // as wide as the bit, the stabilizer's blades and the reamer's cutters
    // out nearly as wide as the bit but never wider; all of them together
    // about six times the bit's height
    const tools = await page.evaluate(() => {
      const bb = (e) => e.getBBox();
      const bit = bb(document.querySelector(".geo-bit .geo-bit-size"));
      return {
        bitW: bit.width, bitH: bit.height,
        parts: Array.from(document.querySelectorAll(".geo-scene .geo-bha-part")).map((e) => ({ name: e.getAttribute("class").replace(/.*is-/, ""), off: parseFloat(e.getAttribute("data-off")), l: parseFloat(e.getAttribute("data-l")), w: bb(e).width })),
      };
    });
    const where = JSON.stringify(tools);
    expect(tools.parts.map((p) => p.name), where).toEqual(["motor", "stab", "reamer"]);
    for (let k = 0; k < tools.parts.length; k++) {
      const pt = tools.parts[k];
      expect(pt.w, where).toBeLessThanOrEqual(tools.bitW + 0.5);
      expect(pt.w, where).toBeGreaterThan(0.55 * tools.bitW);
      expect(pt.l, where).toBeGreaterThan(2.2 * tools.bitW);
      if (k) expect(pt.off, where).toBeCloseTo(tools.parts[k - 1].off + tools.parts[k - 1].l, 1);
    }
    expect(tools.parts[1].w, where).toBeGreaterThan(0.85 * tools.bitW);
    expect(tools.parts[2].w, where).toBeGreaterThan(0.85 * tools.bitW);
    const top = tools.parts[2].off + tools.parts[2].l;
    expect(top, where).toBeGreaterThan(5 * tools.bitH);
    expect(top, where).toBeLessThan(7.5 * tools.bitH);
    // the bit cuts down into the rock: chips of it fly out to its sides and
    // back up the hole behind it, beside the well, some in front of the
    // tools and some behind them; grey fragments of stone (not the rock's
    // bright yellow), big enough to be seen on the page
    const seabed = await page.evaluate(() => document.querySelector(".geo-front .geo-legs").getBoundingClientRect().bottom + scrollY);
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), seabed + 400 - 0.62 * 900);
    const chips = () => page.evaluate(() => {
      const bitG = document.querySelector(".geo-bit"), m = /translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/.exec(bitG.getAttribute("transform"));
      const bx = +m[1], by = +m[2], an = +m[3] * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an);
      const bw = document.querySelector(".geo-bit .geo-bit-size").getBBox().width * parseFloat(/scale\(([\d.]+)/.exec(document.querySelector(".geo-bit .geo-bit-size").getAttribute("transform"))[1]);
      const on = Array.from(document.querySelectorAll(".geo-scene .geo-chip")).filter((c) => c.style.display !== "none");
      // each chip in the bit's frame: across the well, and up it (-y)
      const at = on.map((c) => {
        const t = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(c.getAttribute("transform")), dx = +t[1] - bx, dy = +t[2] - by;
        return { x: (dx * ca + dy * sa) / bw, y: (-dx * sa + dy * ca) / bw };
      });
      const rgb = on.map((c) => getComputedStyle(c).fill.match(/[\d.]+/g).slice(0, 3).map(Number)).map((v) => (v.every((x) => x <= 1) ? v.map((x) => x * 255) : v));
      return {
        n: on.length, back: on.filter((c) => c.parentNode.classList.contains("is-back")).length,
        size: on.length ? on.map((c) => c.getBoundingClientRect().width).sort((p, q) => p - q)[Math.floor(on.length / 2)] : 0,
        wide: Math.max(0, ...at.map((p) => Math.abs(p.x))), below: Math.max(-9, ...at.map((p) => p.y)), up: Math.min(9, ...at.map((p) => p.y)),
        sat: Math.max(0, ...rgb.map((v) => (Math.max(...v) - Math.min(...v)) / Math.max(1, Math.max(...v)))),
      };
    });
    await expect.poll(async () => (await chips()).n, { timeout: 5000 }).toBeGreaterThan(6);
    let seen = { back: 0, up: 0 };
    for (let k = 0; k < 6; k++) {
      const flying = await chips(), w2 = JSON.stringify(flying);
      // beside the well (never far out to the side), never ahead of the bit
      expect(flying.wide, w2).toBeLessThan(1.6);
      expect(flying.below, w2).toBeLessThan(0.4);
      expect(flying.sat, w2).toBeLessThan(0.25);
      // (most of them a couple of pixels across or more)
      if (flying.n > 4) expect(flying.size, w2).toBeGreaterThan(1.8);
      seen = { back: Math.max(seen.back, flying.back), up: Math.min(seen.up, flying.up) };
      await page.waitForTimeout(150);
    }
    // some behind the tools, and some carried well back up the hole
    expect(seen.back, JSON.stringify(seen)).toBeGreaterThan(0);
    expect(seen.up, JSON.stringify(seen)).toBeLessThan(-1.5);
    // once it stops the chips settle and are gone, and the tools have gone
    // down the hole behind it, all of them under the seabed now
    await expect.poll(async () => (await chips()).n, { timeout: 15000 }).toBe(0);
    expect(await page.evaluate(() => Array.from(document.querySelectorAll(".geo-scene .geo-bha-part")).every((e) => e.style.display !== "none"))).toBe(true);
  });

  test("the bit's cones are gold, as before, and only they: its body stays steel and its buttons white", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await page.waitForFunction(() => document.querySelectorAll(".geo-scene .geo-bit-cone").length === 3);
    const fills = await page.evaluate(() => {
      const fill = (s) => Array.from(document.querySelectorAll(".geo-scene .geo-bit " + s)).map((e) => getComputedStyle(e).fill);
      return { cones: fill(".geo-bit-cone"), buttons: fill(".geo-bit-teeth").concat(fill(".geo-bit-row")), steel: fill(".geo-bit-steel") };
    });
    for (const f of fills.cones) expect(f).toBe("rgb(199, 154, 69)");
    for (const f of fills.buttons) expect(f).not.toBe("rgb(199, 154, 69)");
    for (const f of fills.steel) expect(f).not.toBe("rgb(199, 154, 69)");
  });

  test("below the conductor the well keeps one size all the way down into the reservoir: no step in its width at the casing points in the Hordaland Gp or above the Balder Fm, nor in the bit's", async ({ page }) => {
    await page.setViewportSize({ width: 1834, height: 1000 });
    await page.goto(PAGE_URL);
    await page.waitForFunction(() => document.querySelectorAll(".geo-pipe").length === 4);
    const r = await page.evaluate(() => {
      const w = (s) => parseFloat(document.querySelector(s).getAttribute("stroke-width"));
      return { p1: w(".geo-pipe.p1 .geo-pipe-wall"), p2: w(".geo-pipe.p2 .geo-pipe-wall"), p3: w(".geo-pipe.p3 .geo-pipe-wall"), h1: w(".geo-hole.h1"), h2: w(".geo-hole.h2"), h3: w(".geo-hole.h3") };
    });
    const where = JSON.stringify(r);
    // the casing, the liner and the open hole (and so the bit that drills
    // it, which is as wide as the hole) the same size in every section
    expect(r.p2, where).toBe(r.p1);
    expect(r.p3, where).toBe(r.p1);
    expect(r.h2, where).toBe(r.h1);
    expect(r.h3, where).toBe(r.h1);
  });

  // where the boat lies, where the water line is under it, how deep its hull
  // goes and where its drawing ends
  const readBoat = (page) => page.evaluate(() => {
    const svg = document.querySelector(".geo-front").getBoundingClientRect();
    const pts = document.querySelector("#geo-sea-line").getAttribute("d").replace(/^M/, "").split("L").map((p) => p.trim().split(",").map(Number));
    const lineAt = (x) => {
      for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / ((x1 - x0) || 1); }
      return NaN;
    };
    const pose = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)\s*rotate\(([-\d.]+)\)/.exec(document.querySelector(".geo-ship-pose").getAttribute("transform")).slice(1).map(Number);
    const ship = document.querySelector(".geo-front .geo-ship:not(.is-wet)").getBoundingClientRect();
    const keel = document.querySelector(".geo-front .geo-ship.is-wet .geo-boat-hull").getBoundingClientRect();
    const rig = document.querySelector(".geo-front .geo-rig").getBoundingClientRect();
    return {
      x: pose[0] + svg.left, y: pose[1] + svg.top, turn: pose[2], water: lineAt(pose[0]) + svg.top,
      keel: keel.bottom, ship: { l: ship.left, r: ship.right, t: ship.top, b: ship.bottom },
      rig: { l: rig.left, r: rig.right, mid: (rig.left + rig.right) / 2 },
      page: document.documentElement.clientWidth,
    };
  });

  test("a red and yellow supply boat, drawn after the reference, floats beside the platform with its bow towards it, rocking on the water from bow to stern, and the flare burns", async ({ page }) => {
    await openScene(page, { width: 1440, calm: false });
    await inStep(page);
    await pictures(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator(".geo-scene")).toHaveClass(/is-visible/);
    const r = await readBoat(page);
    const look = await page.evaluate(async () => {
      const img = document.querySelector(".geo-front .geo-ship:not(.is-wet) image.geo-boat-art");
      const res = await fetch(img.getAttribute("href"));
      const text = await res.text();
      return {
        ok: res.ok, svg: /<svg[\s>]/.test(text), href: img.getAttribute("href"), t: img.getAttribute("transform"),
      };
    });
    const where = JSON.stringify([r, look]);
    // the drawing as drawn, not mirrored: its bow points left, towards the
    // platform
    expect(look.href, where).toMatch(/assets\/img\/north-sea\/boat\.svg$/);
    expect(look.ok && look.svg, where).toBe(true);
    expect(look.t, where).toMatch(/^scale\(0?\.\d+ 0?\.\d+\)/);
    // right of the platform, and on the page
    expect(r.ship.l, where).toBeGreaterThan(r.rig.mid);
    expect(r.ship.r, where).toBeLessThan(r.page);
    // a red hull and a yellow deckhouse, as drawn
    const box = { x: Math.round(r.ship.l), y: Math.round(r.ship.t), width: Math.round(r.ship.r - r.ship.l), height: Math.round(r.water - r.ship.t) };
    const shot = (await page.screenshot({ clip: box })).toString("base64");
    const share = await page.evaluate(async (src) => {
      const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode();
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = im.width; ctx.canvas.height = im.height; ctx.drawImage(im, 0, 0);
      const d = ctx.getImageData(0, 0, im.width, im.height).data;
      let red = 0, yellow = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 110 && d[i] > 1.8 * d[i + 1] && d[i] > 1.8 * d[i + 2]) red++;
        if (d[i] > 150 && d[i + 1] > 110 && d[i + 2] < 0.6 * d[i + 1]) yellow++;
      }
      return { red: red / (d.length / 4), yellow: yellow / (d.length / 4) };
    }, shot);
    expect(share.red, JSON.stringify(share)).toBeGreaterThan(0.1);
    expect(share.yellow, JSON.stringify(share)).toBeGreaterThan(0.03);
    // the flame flickers
    const fire = await page.evaluate(() => { const b = document.querySelector(".geo-flame").getBoundingClientRect(); return { x: Math.floor(b.left) - 3, y: Math.floor(b.top) - 3, width: Math.ceil(b.width) + 6, height: Math.ceil(b.height) + 6 }; });
    const burning = new Set();
    for (let k = 0; k < 4; k++) { burning.add((await page.screenshot({ clip: fire })).toString("base64")); await page.waitForTimeout(170); }
    expect(burning.size, JSON.stringify(fire)).toBeGreaterThan(1);
    // the boat rocks on the water: its bow and its stern rise and fall at
    // different times, not the whole boat up and down at once; it tilts a
    // few degrees at most, and all the while it lies in the water
    const seen = [r];
    for (let i = 0; i < 24; i++) { await page.waitForTimeout(220); seen.push(await readBoat(page)); }
    const half = (r.ship.r - r.ship.l) * 0.42;
    const ends = seen.map((q) => { const a = q.turn * Math.PI / 180; return { bow: q.y - Math.sin(a) * half, stern: q.y + Math.sin(a) * half }; });
    const turns = seen.map((q) => q.turn), spread = (a) => Math.max(...a) - Math.min(...a);
    const tilt = spread(ends.map((e) => e.stern - e.bow)), heave = spread(seen.map((q) => q.y));
    expect(spread(turns), JSON.stringify(turns)).toBeGreaterThan(0.8);
    expect(tilt, JSON.stringify(ends)).toBeGreaterThan(1.5);
    expect(tilt, JSON.stringify([tilt, heave])).toBeGreaterThan(heave);
    for (const q of seen) {
      expect(Math.abs(q.turn), JSON.stringify(q)).toBeLessThan(3.2);
      expect(q.ship.t, JSON.stringify(q)).toBeLessThan(q.water - 20);
      expect(q.keel, JSON.stringify(q)).toBeGreaterThan(q.water + 2);
      expect(Math.abs(q.water - q.y), JSON.stringify(q)).toBeLessThan(3.5);
    }
  });

  test("the boat floats on the water line at any width or zoom, its hull down in the water and its drawing ending at the line", async ({ page }) => {
    // 1834 px is a laptop's window at 100 %, 1667 px the same window at 110 %
    const at = {};
    for (const width of [1024, 1280, 1667, 1834, 2560]) {
      await openScene(page, { width });
      const r = await readBoat(page);
      const art = await page.evaluate(() => {
        // the drawing's lowest painted row: its waterline
        const b = document.querySelector(".geo-front .geo-ship:not(.is-wet) image.geo-boat-art").getBoundingClientRect();
        return { t: b.top, b: b.bottom };
      });
      const where = `${width}px: ${JSON.stringify([r, art])}`;
      // it lies where the water is, at the boat
      expect(Math.abs(r.water - r.y), where).toBeLessThan(1.5);
      // the drawing stands on the line (its corners reach a little lower, as
      // it is levelled on its waterline), and the hull under it goes a little
      // way down into the water
      expect(Math.abs(art.b - r.water), where).toBeLessThan(4.5);
      expect(r.keel - r.water, where).toBeGreaterThan(3);
      expect(r.keel - r.water, where).toBeLessThan(12);
      expect(r.water - r.ship.t, where).toBeGreaterThan(4 * (r.keel - r.water));
      // tilted at most a little, with the water
      expect(Math.abs(r.turn), where).toBeLessThan(3);
      // beside the platform, and on the page
      expect(r.ship.l, where).toBeGreaterThan(r.rig.mid);
      expect(r.ship.r, where).toBeLessThan(r.page - 4);
      at[width] = r;
    }
    // zooming in or out keeps it at the same place along the water
    expect(Math.abs(at[1834].x / 1834 - at[1667].x / 1667), JSON.stringify([at[1834], at[1667]])).toBeLessThan(0.004);
  });

  test("small waves run along the line from left to right, as big left of the platform as right of it, and the rows of the far sea drift the same way", async ({ page }) => {
    await openScene(page, { width: 1440, calm: false });
    await inStep(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator(".geo-scene")).toHaveClass(/is-visible/);
    const read = () => page.evaluate(() => ({
      line: document.querySelector("#geo-sea-line").getAttribute("d").replace(/^M/, "").split("L").map((p) => p.trim().split(",").map(Number)),
      // (how far each row has drifted now)
      rows: Array.from(document.querySelectorAll(".geo-front .geo-swell")).map((el) => new DOMMatrix(getComputedStyle(el).transform).e),
    }));
    const a = await read();
    await page.waitForTimeout(350);
    const b = await read();
    const n = a.line.length, ys = (q) => q.line.map((p) => p[1]);
    const spread = (arr) => Math.max(...arr) - Math.min(...arr);
    // calm where it shows first after the text; then waves, much alike left
    // of the platform and at the right-hand end
    const g = await page.evaluate(() => {
      const svg = document.querySelector(".geo-front").getBoundingClientRect();
      return { from: parseFloat(document.querySelector("#geo-sea-fade-g").getAttribute("x2")), rig: document.querySelector(".geo-front .geo-legs").getBoundingClientRect().left - svg.left };
    });
    const idx = (x) => a.line.findIndex((p) => p[0] >= x);
    const i1 = idx(g.from), iR = idx(g.rig);
    expect(i1, JSON.stringify(g)).toBeGreaterThan(0);
    expect(spread(ys(a).slice(0, i1 + 2)), JSON.stringify(g)).toBeLessThan(0.5);
    const leftOfRig = spread(ys(a).slice(Math.round(i1 + 0.35 * (iR - i1)), iR)), rightEnd = spread(ys(a).slice(Math.round(n * 0.85)));
    expect(rightEnd).toBeGreaterThan(1.5);
    expect(leftOfRig, `${leftOfRig} vs ${rightEnd}`).toBeGreaterThan(0.6 * rightEnd);
    // the waves at the right-hand end have moved on to the right: the line
    // now matches the earlier one shifted right
    const xs = a.line.map((p) => p[0]), step = xs[1] - xs[0], i0 = Math.round(n * 0.7);
    const fit = (shift) => { let e = 0; for (let i = i0; i < n - 12; i++) { const j = i - shift; e += (b.line[i][1] - a.line[j][1]) ** 2; } return e; };
    let best = 0;
    for (let k = -12; k <= 12; k++) if (fit(k) < fit(best)) best = k;
    expect(best * step, `best shift ${best * step}px`).toBeGreaterThan(0);
    expect(best * step).toBeLessThan(20);
    // and so have the rows of the far sea, the near ones the faster
    expect(a.rows.length).toBeGreaterThanOrEqual(5);
    const moved = a.rows.map((x, k) => b.rows[k] - x);
    expect(moved.filter((d) => d > 0).length, JSON.stringify(moved)).toBeGreaterThanOrEqual(a.rows.length - 1);
    expect(moved[moved.length - 1], JSON.stringify(moved)).toBeGreaterThan(moved[0]);
  });

  // the owner, 2026-12-27: "the website is kinda laggy when i scroll, optimize
  // for fps and make it smooth". What held it back were effects the browser
  // had to work out again for every frame: a blur in the mountains' drawing,
  // masks as large as the whole North Sea drawing and light blended with it.
  // (the drawing itself, where it is shown; the pictures have none of these)
  test("nothing on the way down the page has the browser put a whole drawing together again for every frame", async ({ page }) => {
    await withoutPictures(page);
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    const r = await page.evaluate(() => {
      const cs = (e) => getComputedStyle(e), scene = document.querySelector(".geo-scene"), H = scene.getBoundingClientRect().height;
      const name = (e) => e.getAttribute("class") || e.tagName;
      const front = Array.from(scene.querySelectorAll(".geo-front *"));
      return {
        blurs: Array.from(document.querySelectorAll("#om-meg .about-scene *")).filter((e) => cs(e).filter !== "none").map(name),
        // (blended light only inside the small group of the platform)
        blends: front.filter((e) => cs(e).mixBlendMode !== "normal" && !e.closest(".geo-lit")).map(name),
        group: cs(scene.querySelector(".geo-lit")).isolation,
        tall: front.filter((e) => e.hasAttribute("mask") && !e.closest("defs")).filter((e) => {
          const m = document.querySelector(e.getAttribute("mask").slice(4, -1));
          return parseFloat(m.getAttribute("height")) > 0.6 * H;
        }).map(name),
      };
    });
    expect(r).toEqual({ blurs: [], blends: [], group: "isolate", tall: [] });
  });

  test("nothing under a mask is drawn on a layer of its own, so its mask can never be missing for a frame (the owner saw the rocks' lines flash right across the page while scrolling)", async ({ page }) => {
    await withoutPictures(page);
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.getDocument", { depth: -1 });
    let layers = null;
    cdp.on("LayerTree.layerTreeDidChange", (e) => { if (e.layers) layers = e.layers; });
    await cdp.send("LayerTree.enable");
    // the sea and the first job, then the rocks down by the last job
    for (const at of ["first", "last"]) {
      await page.locator(`#bakgrunn .timeline-entry:${at}-child`).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.waitForTimeout(700);
      await expect.poll(() => layers !== null).toBe(true);
      // the browser's layers, each by the element it begins with: every
      // group under a mask must be drawn in one piece with its mask (in
      // one layer, or in the layer of what lies round it)
      const per = {};
      for (const l of layers) {
        if (!l.drawsContent || !l.backendNodeId) continue;
        const res = await cdp.send("DOM.resolveNode", { backendNodeId: l.backendNodeId }).catch(() => null);
        if (!res || !res.object || !res.object.objectId) continue;
        const { result } = await cdp.send("Runtime.callFunctionOn", {
          objectId: res.object.objectId, returnByValue: true,
          functionDeclaration: "function () { var s = document.querySelector('.geo-scene'), all = Array.prototype.slice.call(s.querySelectorAll('[mask]')), out = []; if (!s.contains(this)) return out; for (var e = this; e && e !== s; e = e.parentElement) if (e.hasAttribute && e.hasAttribute('mask')) out.push(all.indexOf(e) + ': ' + (e.getAttribute('class') || '') + ' ' + e.getAttribute('mask')); return out; }",
        });
        for (const k of result.value || []) per[k] = (per[k] || 0) + 1;
      }
      for (const [k, n] of Object.entries(per)) expect(n, `${at} job: layers for the masked group ${k}`).toBeLessThanOrEqual(1);
    }
    // and nothing under a mask or a clip moves by a CSS animation or is
    // marked to get a layer of its own
    const r = await page.evaluate(() => {
      const s = document.querySelector(".geo-scene");
      return {
        anims: document.getAnimations().filter((a) => a instanceof CSSAnimation && a.effect && a.effect.target && s.contains(a.effect.target) && a.effect.target.matches("[mask] *, [clip-path] *")).map((a) => a.animationName),
        willChange: Array.from(s.querySelectorAll("[mask] *, [clip-path] *")).filter((e) => getComputedStyle(e).willChange !== "auto").map((e) => e.getAttribute("class")),
      };
    });
    expect(r.anims).toEqual([]);
    expect(r.willChange).toEqual([]);
  });

  test("in the dark the platform's lights light up the sea round it, and the flare's light flickers", async ({ page }) => {
    await openScene(page, { width: 1440, theme: "devonian" });
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await page.evaluate(() => {
      const rig = document.querySelector(".geo-front .geo-rig").getBoundingClientRect();
      const legs = document.querySelector(".geo-front .geo-legs").getBoundingClientRect();
      return { x: Math.round(rig.left - 40), y: Math.round(rig.top - 20), width: Math.round(rig.width + 80), height: Math.round(legs.bottom - rig.top + 20) };
    });
    const shot = async () => (await page.screenshot({ clip: box })).toString("base64");
    const lit = await shot();
    await page.evaluate(() => document.querySelectorAll(".geo-glow-back, .geo-front .geo-lights, .geo-front .geo-underlight").forEach((el) => {
      el.style.setProperty("transition", "none", "important");
      el.style.visibility = "hidden";
    }));
    const unlit = await shot();
    const r = await page.evaluate(async ([a, b]) => {
      const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = ia.width; ctx.canvas.height = ia.height;
      ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, ia.width, ia.height).data;
      ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, ib.width, ib.height).data;
      const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      let brighter = 0, most = 0;
      for (let i = 0; i < da.length; i += 4) { const v = lum(da, i) - lum(db, i); if (v > 4) brighter++; most = Math.max(most, v); }
      return { brighter: brighter / (da.length / 4), most };
    }, [lit, unlit]);
    // a soft glow over a good part of the platform and the water under it,
    // and bright lamps
    expect(r.brighter, JSON.stringify(r)).toBeGreaterThan(0.08);
    expect(r.most, JSON.stringify(r)).toBeGreaterThan(100);
    // the light gives way to the dark: none of it behind the text
    const textRight = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll("#bakgrunn .work-experience .timeline-content")).map((c) => c.getBoundingClientRect().right)));
    const glow = await page.evaluate(() => ["halo", "flare-light circle"].map((c) => document.querySelector(".geo-" + c).getBoundingClientRect().left));
    for (const l of glow) expect(l).toBeGreaterThan(textRight + 20);
    // with motion, the flare's light flickers
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openScene(page, { width: 1440, theme: "devonian", calm: false });
    await inStep(page);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const seen = new Set();
    for (let i = 0; i < 8; i++) { seen.add(await page.evaluate(() => document.querySelector(".geo-flare-light").style.opacity)); await page.waitForTimeout(120); }
    expect(seen.size).toBeGreaterThan(3);
  });

  test("the oil is brown, under a small cap of gas, thins out towards the tight zone and is richest in the Tor Fm", async ({ page }) => {
    await openScene(page, { width: 1440 });
    const r = await page.evaluate(() => {
      const get = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { op: parseFloat(getComputedStyle(el).fillOpacity), fill: getComputedStyle(el).fill, top: b.top, bottom: b.bottom }; };
      return { gas: get(".geo-gas"), e1: get(".geo-oil-fill.is-1"), e2: get(".geo-oil-fill.is-2"), e3: get(".geo-oil-fill.is-3"), tz: get(".geo-oil-fill.is-tz"), tor: get(".geo-oil-fill.is-tor") };
    });
    for (const k of Object.keys(r)) expect(r[k], k).not.toBeNull();
    // brown: red over green over blue, and not grey
    const [cr, cg, cb] = r.e1.fill.match(/\d+/g).map(Number);
    expect(cr).toBeGreaterThan(cg);
    expect(cg).toBeGreaterThan(cb);
    expect(cr - cb).toBeGreaterThan(50);
    // the gas sits on top, and only a little of it
    expect(r.gas.top).toBeLessThan(r.e1.top + 1);
    expect(r.gas.bottom - r.gas.top).toBeLessThan(14);
    // less oil down through the Ekofisk Fm, little in the tight zone, most in the Tor Fm
    expect(r.e1.op).toBeGreaterThan(r.e2.op);
    expect(r.e2.op).toBeGreaterThan(r.e3.op);
    expect(r.e3.op).toBeGreaterThan(r.tz.op);
    expect(r.tor.op).toBeGreaterThan(r.e1.op);
    expect(r.tz.top).toBeGreaterThan(r.e1.top);
    expect(r.tor.top).toBeGreaterThan(r.tz.top);
  });

  test("the faults offset the layers, the rock is shaded along them, and a pair of small half-arrows beside each shows how it moved", async ({ page }) => {
    await openScene(page, { width: 1440 });
    const r = await page.evaluate(() => {
      const subs = (el) => (el && el.getAttribute("d") ? el.getAttribute("d").match(/M/g) || [] : []).length;
      const parts = (el) => el.getAttribute("d").split("M").filter(Boolean).map((sp) => sp.trim().split(/\s*L\s*/).map((q) => q.split(",").map(Number)));
      return {
        faults: subs(document.querySelector(".geo-front .geo-fault")),
        fractures: subs(document.querySelector(".geo-front .geo-frac")),
        markers: document.querySelectorAll(".geo-scene marker, .geo-scene [marker-start], .geo-scene [marker-mid], .geo-scene [marker-end]").length,
        breakParts: Array.from(document.querySelectorAll(".geo-breaks *")).map((e) => e.getAttribute("class")),
        arrows: parts(document.querySelector(".geo-front .geo-shear")),
        shade: document.querySelectorAll(".geo-rock .geo-fshade:not(.is-rift)").length ? subs(document.querySelector(".geo-rock .geo-fshade:not(.is-rift)")) : 0,
        lit: subs(document.querySelector(".geo-rock .geo-flit")),
        // the faults down through the basement have theirs too, shown in the
        // rock's drawing or the one behind Ta kontakt
        riftArrows: subs(document.querySelector(".geo-rock .geo-shear.is-rift")) + subs(document.querySelector("#kontakt .geo-shear.is-rift")),
        rifts: (document.querySelector(".geo-rock .geo-rift").getAttribute("d").match(/M/g) || []).length,
      };
    });
    expect(r.faults).toBeGreaterThanOrEqual(2);
    expect(r.faults).toBeLessThanOrEqual(4);
    expect(r.fractures).toBeGreaterThan(10);
    expect(r.markers).toBe(0);
    expect(r.breakParts).toEqual(["geo-fault", "geo-frac", "geo-shear"]);
    // two arrows by each fault, side by side and pointing opposite ways, each
    // a short shaft with a half head
    expect(r.arrows).toHaveLength(2 * r.faults);
    for (let i = 0; i < r.arrows.length; i += 2) {
      const [a, b] = [r.arrows[i], r.arrows[i + 1]];
      expect(a).toHaveLength(3);
      expect(b).toHaveLength(3);
      const va = [a[1][0] - a[0][0], a[1][1] - a[0][1]], vb = [b[1][0] - b[0][0], b[1][1] - b[0][1]];
      expect(va[0] * vb[0] + va[1] * vb[1]).toBeLessThan(0);
      expect(Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1])).toBeLessThan(40);
    }
    // a strip of shade on each fault's hanging wall (in three soft steps),
    // and a lit one on its footwall
    expect(r.shade).toBe(3 * r.faults);
    expect(r.lit).toBe(r.faults);
    expect(r.riftArrows).toBeGreaterThanOrEqual(2 * (r.rifts - 1));
  });

  test("over the sea the sky is the page's own colour, a little warmer round the platform, with no sun or clouds; the sea's surface runs back to a horizon in rows of full waves; under the line teal water darkens to navy over a seabed with pipelines and life, and the only light in it is the platform's", async ({ page }) => {
    for (const theme of ["cretaceous", "devonian", "quaternary"]) {
      await openScene(page, { width: 1834, theme });
      const r = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).map(Number);
        const stops = (id) => Array.from(document.querySelectorAll("#" + id + " stop")).map((st) => { const cs = getComputedStyle(st); return { c: rgb(cs.stopColor), a: parseFloat(cs.stopOpacity) }; });
        const subs = (el) => (el && el.getAttribute("d") ? el.getAttribute("d").match(/M/g) || [] : []).length;
        const count = (sel) => document.querySelectorAll(sel).length;
        const rect = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        const line = document.querySelector('.geo-front .geo-sea use.geo-sea-ln[href="#geo-sea-line"]').getBoundingClientRect();
        const seabed = document.querySelector(".geo-rock .geo-seabed").getBoundingClientRect();
        return {
          skyFill: getComputedStyle(document.querySelector(".geo-rock .geo-sky")).fill, sky: stops("geo-sky-glow"), skyBox: rect(document.querySelector(".geo-rock .geo-sky")),
          water: stops("geo-sea-depth"),
          gone: count(".geo-sun, .geo-cloud, .geo-godray, .geo-glitter, .geo-sub, .geo-box.is-sub, .geo-umbilical"),
          horizon: rect(document.querySelector(".geo-front .geo-horizon")), surf: count(".geo-front .geo-surf-far"),
          rows: Array.from(document.querySelectorAll(".geo-front .geo-swell")).map((g) => ({
            strokes: ["lit", "mid", "glint", "foam", "dk"].reduce((n, k) => n + Array.from(g.querySelectorAll(".geo-swell-" + k)).reduce((m, e) => m + subs(e), 0), 0),
            // (where its light and foam lie)
            lit: Array.from(g.querySelectorAll(".geo-swell-lit, .geo-swell-glint, .geo-swell-foam")).filter((e) => e.getAttribute("d")).map(rect)
              .reduce((u, q) => ({ l: Math.min(u.l, q.l), r: Math.max(u.r, q.r), t: Math.min(u.t, q.t), b: Math.max(u.b, q.b) }), { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity }),
            foam: subs(g.querySelector(".geo-swell-foam")),
          })),
          line: { t: line.top, b: line.bottom }, seabed: seabed.bottom,
          textRight: Math.max(...Array.from(document.querySelectorAll("#bakgrunn .work-experience .timeline-content")).map((e) => e.getBoundingClientRect().right)),
          rig: rect(document.querySelector(".geo-front .geo-rig")),
          light: Array.from(document.querySelectorAll(".geo-front .geo-underlight ellipse")).map(rect),
          crest: count(".geo-front .geo-crest use"),
          pipes: subs(document.querySelector(".geo-front .geo-pipe-sub")),
          life: subs(document.querySelector(".geo-front .geo-star")) + subs(document.querySelector(".geo-front .geo-anem")) + subs(document.querySelector(".geo-front .geo-weed")),
          scene: (() => { const b = document.querySelector(".geo-scene").getBoundingClientRect(); return { r: b.right, t: b.top + scrollY }; })(),
        };
      });
      // the sky is the page itself: only a faint warm glow round the platform,
      // fading out to nothing
      expect(r.skyFill, theme).toContain("url(");
      expect(r.sky.length, theme).toBeGreaterThanOrEqual(2);
      expect(r.sky[0].a, theme).toBeGreaterThan(0.05);
      expect(r.sky[0].a, theme).toBeLessThanOrEqual(0.25);
      expect(r.sky[r.sky.length - 1].a, theme).toBe(0);
      for (const st of r.sky) expect(st.c[0], theme).toBeGreaterThan(st.c[2] + 60);
      const glowMid = (r.skyBox.l + r.skyBox.r) / 2;
      expect(glowMid, theme).toBeGreaterThan(r.rig.l);
      expect(glowMid, theme).toBeLessThan(r.rig.r);
      // far from the platform, at the top of the drawing, it is the page's colour
      const corner = { x: Math.round(r.scene.r - 12), y: Math.round(r.scene.t + 4), width: 8, height: 8 };
      const grab = async () => (await page.screenshot({ fullPage: true, clip: corner })).toString("base64");
      const withScene = await grab();
      await page.evaluate(() => { document.querySelector(".geo-scene").style.visibility = "hidden"; });
      const without = await grab();
      await page.evaluate(() => { document.querySelector(".geo-scene").style.visibility = ""; });
      const most = await page.evaluate(async ([a, b]) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = ia.width; ctx.canvas.height = ia.height;
        ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, ia.width, ia.height).data;
        ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, ib.width, ib.height).data;
        let m = 0; for (let i = 0; i < da.length; i += 4) m = Math.max(m, Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]));
        return m;
      }, [withScene, without]);
      expect(most, theme).toBeLessThanOrEqual(6);
      // no sun, no clouds, no sunbeams, no glitter, and no subsea kit
      expect(r.gone, theme).toBe(0);
      // the sea's far surface: back to a horizon well above the line, in
      // rows of whole waves, each painted in many strokes: light on the faces
      // under their crests, darker lower down, and foam on the nearer ones
      expect(r.surf, theme).toBe(1);
      expect(r.horizon.t, theme).toBeLessThan(r.line.t - 18);
      // (it reaches only a little way in under the text's last words, where
      // it fades out into the text like the water and the rocks)
      expect(r.horizon.l, theme).toBeGreaterThan(r.textRight - 180);
      expect(r.rows.length, theme).toBeGreaterThanOrEqual(5);
      for (const w of r.rows) expect(w.strokes, theme).toBeGreaterThan(8);
      expect(r.rows.reduce((n, w) => n + w.strokes, 0), theme).toBeGreaterThan(200);
      expect(r.rows.reduce((n, w) => n + w.foam, 0), theme).toBeGreaterThan(5);
      for (const w of r.rows) {
        expect(w.lit.t, theme).toBeGreaterThanOrEqual(r.horizon.t - 2);
        expect(w.lit.b, theme).toBeLessThan(r.line.b + 4);
      }
      // a light crest along the water line
      expect(r.crest, theme).toBeGreaterThanOrEqual(1);
      // the water: bright teal under its surface, navy at the seabed
      const w0 = r.water[0].c, w1 = r.water[r.water.length - 1].c;
      expect(w0[1] + w0[2], theme).toBeGreaterThan(w1[1] + w1[2] + 120);
      expect(w0[1], theme).toBeGreaterThan(w0[0] + 40);
      expect(w1[2], theme).toBeGreaterThan(w1[0]);
      // the light in the water is the platform's own: round and under it,
      // fading well before the seabed
      expect(r.light.length, theme).toBeGreaterThanOrEqual(4);
      for (const e of r.light) {
        expect(e.l, theme).toBeGreaterThan(r.rig.l - 40);
        expect(e.r, theme).toBeLessThan(r.rig.r + 40);
        expect(e.b, theme).toBeLessThan(r.line.b + 0.75 * (r.seabed - r.line.b));
      }
      // on the seabed: pipelines and small life
      expect(r.pipes, theme).toBeGreaterThanOrEqual(3);
      expect(r.life, theme).toBeGreaterThanOrEqual(4);
    }
  });

  test("left of the text the rocks are cleared away over the owner's line and come in softly under it, and the Tyne Gp, the Smith Bank Fm, the salt and the limestone stop at an upright line just left of the last job's first word, fading out towards it; no sea is drawn over them", async ({ page }) => {
    // (two widths, each with a dozen full-page shots: it takes about 30 s
    // on its own, right at the usual limit)
    test.setTimeout(75000);
    for (const width of [1440, 1834]) {
      await openScene(page, { width, theme: "cretaceous" });
      const g = await page.evaluate(() => {
        const svgEl = document.querySelector(".geo-rock"), svg = svgEl.getBoundingClientRect();
        const we = document.querySelector("#bakgrunn .work-experience");
        const left = Math.min(...Array.from(we.querySelectorAll(".timeline-date")).map((e) => e.getBoundingClientRect().left)) - 14;
        const cols = Array.from(we.querySelectorAll(".timeline-content")).map((e) => e.getBoundingClientRect());
        const cl = Math.min(...cols.map((c) => c.left)), cr = Math.max(...cols.map((c) => c.right));
        const lastText = Math.max(...cols.map((c) => c.bottom));
        // (where the last job's words begin: the left edge of its first word)
        const entries = we.querySelectorAll(".timeline-entry"), words = entries[entries.length - 1].querySelector(".timeline-content p");
        const tn = document.createTreeWalker(words, NodeFilter.SHOW_TEXT).nextNode();
        const rg = document.createRange(); rg.setStart(tn, 0); rg.setEnd(tn, 1);
        // the top of the Rotliegend at x (page px)
        const red = document.querySelector(".geo-rock .geo-u-rotliegend");
        const topAt = (x) => { for (let y = 0; y < svg.height; y += 0.5) if (red.isPointInFill(new DOMPoint(x - svg.left, y))) return y + svg.top + scrollY; return NaN; };
        const tops = {};
        for (let x = 0; x <= Math.ceil(cr); x += 4) tops[x] = topAt(x);
        return { left, cl, cr, word: rg.getBoundingClientRect().left, lastText: lastText + scrollY, top: svg.top + scrollY, kTop: document.querySelector("#kontakt").getBoundingClientRect().top + scrollY, tops };
      });
      const where = `${width}px: ${JSON.stringify({ ...g, tops: undefined })}`;
      // (the Rotliegend's top over a column, at its highest)
      const redTop = (x0, x1) => Math.min(...Object.keys(g.tops).map(Number).filter((x) => x >= x0 - 4 && x <= x1 + 4).map((x) => g.tops[x]));
      // the upright line: straight down from just left of the last job's
      // first word; the fade towards it is 80 to 150 px wide
      const XS = g.word - 4, FADE = 150, FADE_MIN = 80;
      // (the owner's line's right end: two thirds of the way across the words)
      const x1 = g.cl + 0.66 * (g.cr - g.cl);
      const y0 = Math.round(g.lastText - 40);
      // the columns where the owner's line still shows, right of the fade
      // (under the last job's words), and the columns left of the upright line
      const xs = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(XS + FADE + 16 + f * (0.97 * x1 - XS - FADE - 16)));
      const xl = [XS - 8, XS - 40, Math.round(XS / 2), 14];
      const grab = async (clip) => (await page.screenshot({ fullPage: true, clip })).toString("base64");
      const parts = [
        // (one narrow column at each x, from just over the last job's foot
        // down to a little over the Rotliegend)
        ...xs.map((x) => ({ x: x - 3, y: y0, width: 6, height: Math.floor(redTop(x - 3, x + 3) - 20 - y0) })),
        // (and left of the upright line down to just over the Rotliegend)
        ...xl.map((x) => ({ x: x - 3, y: y0, width: 6, height: Math.floor(redTop(x - 3, x + 3) - 3 - y0) })),
        // (the whole width left of the dates, from the drawing's top down to
        // 40 px over the last job's foot)
        { x: 0, y: Math.ceil(g.top + 4), width: Math.floor(g.left - 3), height: Math.floor(y0 - g.top - 4) },
        // (the Rotliegend and the basement under it, left of the text)
        { x: 10, y: Math.ceil(redTop(10, g.left - 30) + 12), width: Math.floor(g.left - 40), height: Math.floor(g.kTop - redTop(10, g.left - 30) - 16) },
        // (the fade: a row of narrow columns across it, over the units that
        // stop, from the line to just past the fade)
        ...[0.15 * FADE_MIN, 0.5 * FADE_MIN, 0.85 * FADE_MIN, FADE + 10].map((d) => { const x = Math.round(XS + d); const b = redTop(x - 2, x + 2); return { x: x - 2, y: Math.round(b - 90), width: 4, height: 84 }; }),
      ];
      const NX = xs.length, NL = xl.length, NF = 4, FIRST_FADE = NX + NL + 2;
      const on = await Promise.all(parts.map(grab));
      const hide = (v) => page.evaluate((v) => { for (const s of [".geo-rock", ".geo-front"]) document.querySelector(s).style.visibility = v; }, v);
      await hide("hidden");
      const off = await Promise.all(parts.map(grab));
      await hide("");
      // (and the columns once more with the rocks drawn whole: the fades live
      // in the masks over their fills and lines, so that the two together
      // tell how much of the rock shows on each row, whatever its colour)
      await page.evaluate(() => document.querySelectorAll('.geo-scene [mask="url(#geo-mask-fill)"], .geo-scene [mask="url(#geo-mask-line)"]').forEach((el) => {
        el.dataset.mask = el.getAttribute("mask"); el.removeAttribute("mask");
      }));
      const whole = await Promise.all(parts.map(grab));
      await page.evaluate(() => document.querySelectorAll(".geo-scene [data-mask]").forEach((el) => { el.setAttribute("mask", el.dataset.mask); delete el.dataset.mask; }));
      const r = await page.evaluate(async ([a, b, c]) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const pixels = async (src, w, h) => { const im = await load(src); ctx.canvas.width = w; ctx.canvas.height = h; ctx.drawImage(im, 0, 0); return ctx.getImageData(0, 0, w, h).data; };
        const out = [];
        for (let k = 0; k < a.length; k++) {
          const ia = await load(a[k]), w = ia.width, h = ia.height;
          const da = await pixels(a[k], w, h), db = await pixels(b[k], w, h), dc = await pixels(c[k], w, h);
          let most = 0, changed = 0, sOn = 0, sWhole = 0;
          const rows = new Array(h).fill(0), whole = new Array(h).fill(0);
          const diff = (p, q, i) => Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
          for (let i = 0; i < da.length; i += 4) {
            const d = diff(da, db, i), e = diff(dc, db, i), y = Math.floor(i / 4 / w);
            most = Math.max(most, d); if (d > 6) changed++;
            rows[y] += d / w; whole[y] += e / w; sOn += d; sWhole += e;
          }
          out.push({ most, changed: changed / (da.length / 4), rows, whole, share: sWhole > 0 ? sOn / sWhole : null });
        }
        return out;
      }, [on, off, whole]);
      const show = (q) => JSON.stringify({ most: q.most, changed: q.changed, share: q.share });
      // in each column: how much of the rock shows on each row (over seven
      // rows at a time, where the rock is not the page's own colour), where
      // it begins to show (a tenth of it), where it is all there (85 %), and
      // how strong the rocks are under the line
      const cols = xs.map((x, k) => {
        const a = r[k].rows, b = r[k].whole, n = a.length;
        const p = a.map((_, y) => {
          let s = 0, t = 0;
          for (let i = Math.max(0, y - 3); i <= Math.min(n - 1, y + 3); i++) { s += a[i]; t += b[i]; }
          return t >= 21 ? s / t : null;
        });
        const first = p.findIndex((v) => v !== null && v > 0.1);
        const full = p.findIndex((v, y) => y >= first && v !== null && v > 0.85);
        const after = p.slice(full + 10).filter((v) => v !== null);
        const low = a.slice(n - 80).slice().sort((u, v) => u - v)[Math.floor(0.85 * 80)];
        return { x, low: Math.round(low), start: y0 + first, full: y0 + full, band: full - first, after: Math.round(100 * Math.min(...after)) / 100 };
      });
      const info = where + JSON.stringify(cols);
      // nothing of the drawing at all over the line left of the dates: no
      // layers, no sea and no sky ...
      expect(r[NX + NL].most, info + show(r[NX + NL])).toBeLessThanOrEqual(2);
      // ... while the Rotliegend and the basement go on under it
      expect(r[NX + NL + 1].changed, info + show(r[NX + NL + 1])).toBeGreaterThan(0.9);
      // left of the upright line nothing of the rocks over the Rotliegend
      // shows (not the Tyne Gp, the Smith Bank Fm, the salt nor the
      // limestone, and nothing over them) ...
      for (let k = 0; k < NL; k++) {
        expect(r[k + NX].whole.some((v) => v > 8), `${info} ${xl[k]} (drawn whole) ${show(r[k + NX])}`).toBe(true);
        expect(r[k + NX].most, `${info} left of the line at ${xl[k]}: ${show(r[k + NX])}`).toBeLessThanOrEqual(2);
      }
      // ... and towards it they fade out: more and more of them is gone
      // nearer the line, and past the fade they are all there
      const fade = [0, 1, 2, 3].map((k) => r[FIRST_FADE + k].share);
      const finfo = info + JSON.stringify(fade);
      expect(fade[0], finfo).toBeLessThan(0.25);
      expect(fade[1], finfo).toBeGreaterThan(fade[0] + 0.05);
      expect(fade[2], finfo).toBeGreaterThan(fade[1] + 0.05);
      expect(fade[2], finfo).toBeLessThan(0.97);
      expect(fade[3], finfo).toBeGreaterThan(0.93);
      // where the owner's line still shows (under the last job's words) the
      // rocks are cleared over it and come in softly under it ...
      for (const c of cols) {
        expect(c.low, info).toBeGreaterThan(8);
        expect(c.start, info).toBeGreaterThan(y0);
        expect(c.band, info).toBeGreaterThanOrEqual(14);
        expect(c.band, info).toBeLessThanOrEqual(200);
        expect(c.after, info).toBeGreaterThan(0.8);
      }
      // ... and it runs down from right to left, from just under the last
      // job's words
      for (let k = 1; k < cols.length; k++) expect(cols[k].start, info).toBeLessThanOrEqual(cols[k - 1].start + 2);
      expect(cols[0].start - cols[cols.length - 1].start, info).toBeGreaterThan(40);
      expect(cols[cols.length - 1].start, info).toBeGreaterThan(g.lastText - 10);
      expect(cols[cols.length - 1].start, info).toBeLessThan(g.lastText + 80);
    }
  });

  test("the platform is a big, detailed model: a lattice derrick and crane, a glowing flare, warm deck lights and braced legs down to the seabed, where the sediment is pushed up a little round their feet", async ({ page }) => {
    await openScene(page, { width: 1834 });
    const r = await page.evaluate(() => {
      const subs = (el) => (el && el.getAttribute("d") ? el.getAttribute("d").match(/M/g) || [] : []).length;
      const svg = document.querySelector(".geo-rock").getBoundingClientRect();
      const sea = document.querySelector(".geo-rock .geo-seabed");
      const seabedAt = (x) => { let best = null; for (let l = 0, n = sea.getTotalLength(); l <= n; l += 2) { const p = sea.getPointAtLength(l); if (!best || Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; } return best.y + svg.top; };
      // the sediment round the legs' feet: the low mounds behind them, each
      // how high over its own foot beside each leg; and the hump of the cut
      // in front of each, how high over the seabed's edge, and whether it
      // hides the leg's foot
      const front = document.querySelector(".geo-front"), m = front.getScreenCTM().inverse();
      const user = (x, y) => new DOMPoint(x, y).matrixTransform(m);
      const before = Array.from(document.querySelectorAll(".geo-front .geo-heaps.is-back .geo-heap")), after = document.querySelector(".geo-front .geo-hump-shape");
      const wet = document.querySelector(".geo-front .geo-legs.is-wet"), humps = document.querySelector(".geo-front .geo-humps"), haze = document.querySelector(".geo-front .geo-haze");
      const inAny = (paths, x, y) => paths.some((p) => p.isPointInFill(user(x, y)));
      const own = (x, floor) => {
        let t = null, b = null;
        for (let y = floor - 40; y < floor + 10; y += 0.25) { const inn = inAny(before, x, y); if (inn && t === null) t = y; if (t !== null && !inn) { b = y; break; } }
        return t === null ? 0 : b - t;
      };
      const topOf = (path, x, floor) => { for (let y = floor - 40; y < floor + 10; y += 0.25) if (path.isPointInFill(user(x, y))) return floor - y; return 0; };
      const legs = Array.from(document.querySelectorAll(".geo-front .geo-legs.is-wet .geo-leg:not(.is-far) .geo-leg-body")).map((e) => {
        const b = e.getBoundingClientRect(), x = (b.left + b.right) / 2, floor = seabedAt(x - svg.left);
        return {
          bottom: b.bottom, floor, w: b.width, x,
          heaps: { left: own(b.left - 4, floor), right: own(b.right + 4, floor), front: topOf(after, x, floor), foot: after.isPointInFill(user(x, b.bottom - 1)) },
        };
      });
      return {
        w: document.querySelector(".geo-front .geo-rig").getBoundingClientRect().width, page: document.documentElement.clientWidth,
        art: document.querySelectorAll(".geo-front .geo-rig image").length,
        derrick: subs(document.querySelector(".geo-front .geo-derrick:not(.is-far)")),
        crane: subs(document.querySelector(".geo-front .geo-crane:not(.is-thin)")),
        deck: document.querySelectorAll(".geo-front .geo-lampglow.is-deck").length,
        braces: subs(document.querySelector(".geo-front .geo-legs.is-wet .geo-brace:not(.is-far)")),
        flame: document.querySelector(".geo-front .geo-flame").getBoundingClientRect().height,
        // years of use: rust run down from the decks and modules, grime at their
        // feet, the cladding in panels, and handrails
        rust: subs(document.querySelector(".geo-front .geo-rig .geo-rust")),
        clad: subs(document.querySelector(".geo-front .geo-rig .geo-clad")),
        grime: subs(document.querySelector(".geo-front .geo-rig .geo-grime")),
        hand: subs(document.querySelector(".geo-front .geo-rig .geo-hand")),
        legRust: document.querySelectorAll(".geo-front .geo-legs .geo-leg .geo-rust").length,
        legs,
        order: { back: !!(wet.compareDocumentPosition(before[0]) & Node.DOCUMENT_POSITION_PRECEDING), front: !!(haze.compareDocumentPosition(humps) & Node.DOCUMENT_POSITION_FOLLOWING) },
      };
    });
    const where = JSON.stringify(r);
    // drawn in the page, not a picture
    expect(r.art, where).toBe(0);
    expect(r.w / r.page, where).toBeGreaterThan(0.1);
    // the derrick's lattice: its legs, a girt and two braces in each bay
    expect(r.derrick, where).toBeGreaterThanOrEqual(30);
    // the crane's boom: two chords and the web between them
    expect(r.crane, where).toBeGreaterThanOrEqual(14);
    expect(r.deck, where).toBeGreaterThanOrEqual(12);
    expect(r.flame, where).toBeGreaterThan(20);
    expect(r.rust, where).toBeGreaterThanOrEqual(30);
    expect(r.clad, where).toBeGreaterThanOrEqual(10);
    expect(r.grime, where).toBeGreaterThanOrEqual(4);
    expect(r.hand, where).toBeGreaterThanOrEqual(20);
    expect(r.legRust, where).toBeGreaterThanOrEqual(4);
    // under the water the legs are braced, and stand on the seabed
    expect(r.braces, where).toBeGreaterThanOrEqual(5);
    expect(r.legs, where).toHaveLength(2);
    for (const lg of r.legs) expect(lg.bottom, JSON.stringify(lg)).toBeGreaterThan(lg.floor - 1);
    // the sediment pushed up a little round each foot: low mounds behind on
    // both sides, and in front the cut humped up over the leg's foot (drawn
    // over the leg, and clear of the water's haze, like the cut under it)
    expect(r.order, where).toEqual({ back: true, front: true });
    for (const lg of r.legs) {
      const h = lg.heaps, where2 = JSON.stringify(lg);
      expect(h.foot, where2).toBe(true);
      for (const side of ["left", "right"]) {
        expect(h[side], `${side} ${where2}`).toBeGreaterThan(0.15 * lg.w);
        expect(h[side], `${side} ${where2}`).toBeLessThan(0.6 * lg.w);
      }
      expect(h.front, where2).toBeGreaterThan(0.12 * lg.w);
      expect(h.front, where2).toBeLessThan(0.5 * lg.w);
    }
    // and the humps run into the sediment under them: the same colour above
    // the seabed's edge as under it, and no line or step anywhere down
    // through them
    for (const theme of ["cretaceous", "quaternary"]) {
      await openScene(page, { width: 1834, theme });
      await page.evaluate(() => {
        const b = document.querySelector(".geo-front .geo-legs.is-wet .geo-leg-body").getBoundingClientRect();
        window.scrollTo({ top: b.bottom + scrollY - 450, behavior: "instant" });
      });
      const feet = await page.evaluate(() => {
        const svg = document.querySelector(".geo-rock").getBoundingClientRect(), sea = document.querySelector(".geo-rock .geo-seabed");
        return Array.from(document.querySelectorAll(".geo-front .geo-legs.is-wet .geo-leg:not(.is-far) .geo-leg-body")).map((e) => {
          const b = e.getBoundingClientRect(), x = (b.left + b.right) / 2;
          let best = null;
          for (let l = 0, n = sea.getTotalLength(); l <= n; l += 2) { const p = sea.getPointAtLength(l); if (!best || Math.abs(p.x + svg.left - x) < Math.abs(best.x + svg.left - x)) best = p; }
          return { x, floor: best.y + svg.top, w: b.width };
        });
      });
      for (const lg of feet) {
        const top = Math.round(lg.floor - 0.12 * lg.w);
        const shot = (await page.screenshot({ clip: { x: Math.round(lg.x) - 2, y: top, width: 5, height: 16 } })).toString("base64");
        const col = await page.evaluate(async (src) => {
          const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode();
          const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
          ctx.canvas.width = im.width; ctx.canvas.height = im.height; ctx.drawImage(im, 0, 0);
          const d = ctx.getImageData(0, 0, im.width, im.height).data, out = [];
          for (let y = 0; y < im.height; y++) { const i = (y * im.width + 2) * 4; out.push([d[i], d[i + 1], d[i + 2]]); }
          return out;
        }, shot);
        const where3 = `${theme} ${JSON.stringify(col)}`;
        const diff = (a, b) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));
        // (from just under the hump's top, past the edge, to well under it)
        expect(diff(col[0], col[col.length - 1]), where3).toBeLessThan(10);
        for (let k = 1; k < col.length; k++) expect(diff(col[k], col[k - 1]), where3).toBeLessThan(4);
      }
    }
  });

  test("the salt's top is a smooth line, with no grey rim or fractures: its drawing fills it right up to the layer over it", async ({ page }) => {
    await page.setViewportSize({ width: 1834, height: 1000 });
    await page.goto(PAGE_URL);
    await page.waitForFunction(() => document.querySelector(".geo-rock .geo-zs path") !== null);
    const r = await page.evaluate(() => {
      // the outline of its top, as the drawing gives it: how sharply it
      // turns from one point to the next
      const t = window.GEO_ZECHSTEIN.top, turns = [];
      for (let i = 2; i + 3 < t.length; i += 2) {
        const a1 = Math.atan2(t[i + 1] - t[i - 1], t[i] - t[i - 2]), a2 = Math.atan2(t[i + 3] - t[i + 1], t[i + 2] - t[i]);
        let d = Math.abs(a2 - a1) * 180 / Math.PI;
        turns.push(d > 180 ? 360 - d : d);
      }
      // down through the salt from its top, a little way: its drawing there
      // everywhere, no gap in it showing the unit under it
      const unit = document.querySelector(".geo-rock .geo-u-salt"), shapes = Array.from(document.querySelectorAll(".geo-rock .geo-zs path"));
      const vb = document.querySelector(".geo-rock").viewBox.baseVal, P = (x, y) => new DOMPoint(x, y), gaps = [];
      let n = 0;
      for (let x = Math.round(vb.width * 0.55); x <= vb.width * 0.97; x += 4) {
        let top = null;
        for (let y = 0; y < vb.height; y += 0.5) if (unit.isPointInFill(P(x, y))) { top = y; break; }
        if (top === null) continue;
        let bot = top;
        while (bot < vb.height && unit.isPointInFill(P(x, bot + 0.5))) bot += 0.5;
        n++;
        for (const dy of [1.5, 4]) if (bot - top > dy + 1 && !shapes.some((sh) => sh.isPointInFill(P(x, top + dy)))) gaps.push([x, dy]);
      }
      return { turns, max: Math.max(...turns), sharp: turns.filter((d) => d > 15).length, n, gaps };
    });
    const where = JSON.stringify({ max: r.max, sharp: r.sharp, n: r.n, gaps: r.gaps.slice(0, 10) });
    expect(r.turns.length, where).toBeGreaterThan(60);
    expect(r.max, where).toBeLessThan(30);
    expect(r.sharp, where).toBeLessThanOrEqual(6);
    expect(r.n, where).toBeGreaterThan(100);
    // (a hair of the unit's own salt colour can show at a place or two; that
    // hangs on the height of the text above, to the pixel)
    expect(r.gaps.filter(([, dy]) => dy > 2), where).toEqual([]);
    expect(r.gaps.length, where).toBeLessThanOrEqual(2);
  });

  test("the layers are shaded through their thickness and finely striated, sparsely under the chalk, the salt is the owner's drawing of a steep-sided dome, the basement is faceted, and the names' side is kept calm", async ({ page }) => {
    for (const theme of ["cretaceous", "quaternary"]) {
      await openScene(page, { width: 1440, theme });
      const r = await page.evaluate(() => {
        const subs = (el) => (el && el.getAttribute("d") ? el.getAttribute("d").match(/M/g) || [] : []).length;
        const all = (sel) => Array.from(document.querySelectorAll(sel));
        const veils = document.querySelectorAll(".geo-scene .geo-veil, #kontakt .geo-veil").length;
        const label = getComputedStyle(document.querySelector(".geo-rock .geo-labels text"));
        return {
          grads: new Set(all(".geo-rock .geo-grad").map((e) => e.getAttribute("class"))).size,
          gradBands: all(".geo-rock .geo-grad").length,
          stris: all(".geo-rock .geo-stri").reduce((n, e) => n + subs(e), 0),
          striUnits: new Set(all(".geo-rock .geo-stri").map((e) => e.getAttribute("class").split(" ")[1])).size,
          striStroke: getComputedStyle(document.querySelector(".geo-rock .geo-stri")).strokeWidth,
          striBy: Object.fromEntries(["nordland", "hordaland", "hod", "cromer", "tyne", "smith"].map((id) => [id, all(".geo-rock .geo-stri.geo-p-" + id).reduce((n, e) => n + subs(e), 0)])),
          saltFacets: all(".geo-rock .geo-salt-facets path").length,
          salt: (() => {
            // the owner's drawing of the salt, in many flat shapes, clipped to
            // the salt's unit; and how thick that is (px, down through it) at
            // a few places
            const shapes = all(".geo-rock .geo-zs path"), unit = document.querySelector(".geo-rock .geo-u-salt");
            const vb = document.querySelector(".geo-rock").viewBox.baseVal;
            const thick = (f) => { let n = 0; for (let y = 0; y < vb.height; y++) if (unit.isPointInFill(new DOMPoint(f * vb.width, y))) n++; return n; };
            return {
              n: shapes.length, fills: shapes.map((b) => getComputedStyle(b).fill),
              clip: shapes.length ? shapes[0].parentNode.getAttribute("clip-path") : null,
              at: Object.fromEntries([0.3, 0.62, 0.7, 0.745, 0.83, 0.92].map((f) => [f, thick(f)])),
            };
          })(),
          rockFacets: all(".geo-rock .geo-bfacet").reduce((n, e) => n + subs(e), 0),
          kFacets: all("#kontakt .geo-bfacet").reduce((n, e) => n + subs(e), 0),
          veils,
          halo: { order: label.paintOrder, width: parseFloat(label.strokeWidth) },
        };
      });
      // each unit in steps from light at its top to dark at its foot
      expect(r.grads, theme).toBe(5);
      expect(r.gradBands, theme).toBeGreaterThanOrEqual(5 * 12);
      // fine striations in most units, thin
      expect(r.striUnits, theme).toBeGreaterThanOrEqual(10);
      expect(r.stris, theme).toBeGreaterThanOrEqual(20);
      expect(parseFloat(r.striStroke), theme).toBeLessThanOrEqual(1);
      // as far apart under the chalk as in the thick mud over it: a few in
      // each of the Hod Fm, Cromer Knoll Gp, Tyne Gp and Smith Bank Fm
      expect(r.striBy.nordland, theme).toBeGreaterThanOrEqual(4);
      for (const id of ["hod", "cromer", "tyne", "smith"]) {
        expect(r.striBy[id], `${theme} ${id}`).toBeGreaterThanOrEqual(1);
        expect(r.striBy[id], `${theme} ${id}`).toBeLessThanOrEqual(3);
      }
      // the salt: the owner's drawing, in flat colours (no facets or
      // gradients), kept inside the salt's own unit
      expect(r.saltFacets, theme).toBe(0);
      expect(r.salt.n, theme).toBeGreaterThanOrEqual(100);
      for (const f of r.salt.fills) expect(f, theme).not.toContain("url(");
      expect(r.salt.clip, theme).toBe("url(#geo-salt-clip)");
      // thin on its flanks and a steep-sided dome under the oil field
      const t = r.salt.at, peak = Math.max(t[0.7], t[0.745]);
      expect(peak, JSON.stringify(t)).toBeGreaterThan(110);
      expect(peak, JSON.stringify(t)).toBeGreaterThan(6 * t[0.3]);
      expect(peak, JSON.stringify(t)).toBeGreaterThan(5 * t[0.92]);
      expect(t[0.7], JSON.stringify(t)).toBeGreaterThan(2.2 * t[0.62]);
      expect(t[0.745], JSON.stringify(t)).toBeGreaterThan(2.2 * t[0.83]);
      expect(Math.min(t[0.3], t[0.92]), JSON.stringify(t)).toBeGreaterThan(4);
      // low-poly facets in the basement's blocks, on down behind Ta kontakt
      expect(r.rockFacets, theme).toBeGreaterThan(30);
      expect(r.kFacets, theme).toBeGreaterThan(30);
      // nothing veils the names' side (a veil showed as a pale box round the
      // basement's name): each name has a soft halo of its own instead
      expect(r.veils, theme).toBe(0);
      expect(r.halo.order, theme).toContain("stroke");
      expect(r.halo.width, theme).toBeGreaterThan(1);
    }
  });

  test("the fine lines in the layers break here and there, each in its own places, so no seam of breaks runs down through the layers", async ({ page }) => {
    // (they once shared one dash pattern, so their breaks lined up one under
    // the other into seams the owner saw running down the page)
    for (const width of [1834, 1440]) {
      await openScene(page, { width, theme: "devonian" });
      const r = await page.evaluate(() => {
        const W = document.querySelector(".geo-rock").viewBox.baseVal.width;
        const lines = Array.from(document.querySelectorAll(".geo-rock .geo-stri")).map((el) => {
          const L = el.getTotalLength(), da = getComputedStyle(el).strokeDasharray.split(/[ ,]+/).map(parseFloat).filter((v) => !isNaN(v));
          // where it is broken, across the page
          const gaps = [];
          let s = 0;
          for (let i = 0; i + 1 < da.length && s < L; i += 2) {
            s += da[i];
            if (s < L && da[i + 1] > 0) {
              const a = el.getPointAtLength(s), b = el.getPointAtLength(Math.min(L, s + da[i + 1]));
              gaps.push([Math.min(a.x, b.x), Math.max(a.x, b.x)]);
            }
            s += da[i + 1];
          }
          // and how high it runs, every 4 px across
          const ys = new Map();
          for (let t = 0; t <= L; t += 2) { const q = el.getPointAtLength(t), c = Math.round(q.x / 4); if (!ys.has(c)) ys.set(c, q.y); }
          return { subpaths: (el.getAttribute("d").match(/M/g) || []).length, gaps, ys };
        });
        // at each place across, the lines there from the top down: the
        // longest run of them, one under the other, all broken there
        let worst = 0, at = null;
        for (let c = 0; c <= W / 4; c++) {
          const x = c * 4, col = [];
          for (const l of lines) if (l.ys.has(c)) col.push([l.ys.get(c), l.gaps.some((g) => x >= g[0] - 3 && x <= g[1] + 3)]);
          col.sort((a, b) => a[0] - b[0]);
          let run = 0;
          for (const e of col) { run = e[1] ? run + 1 : 0; if (run > worst) { worst = run; at = [x, Math.round(e[0])]; } }
        }
        return { n: lines.length, single: lines.every((l) => l.subpaths === 1), broken: lines.filter((l) => l.gaps.length >= 3).length, worst, at };
      });
      expect(r.n, String(width)).toBeGreaterThanOrEqual(20);
      expect(r.single, String(width)).toBe(true);
      // every line is broken a few times along the page ...
      expect(r.broken, String(width)).toBe(r.n);
      // ... and never right under a break in the line over it
      expect(r.worst, `${width} ${JSON.stringify(r.at)}`).toBeLessThanOrEqual(1);
    }
  });

  test("the rock has the texture of the owner's pictures: laminae, grit, bricks, speckles, lines where the units meet, cross-bedding in the Rotliegend and grains in the gneiss, no mud cracks, and none of it in the salt", async ({ page }) => {
    // (pictures 3 and 4 of 2026-12-13; the salt is the owner's own drawing
    // and stays as it is)
    for (const theme of ["devonian", "quaternary"]) {
      await openScene(page, { width: 1834, theme });
      const r = await page.evaluate(() => {
        const all = (sel) => Array.from(document.querySelectorAll(sel));
        const subs = (sel) => all(sel).reduce((n, e) => n + ((e.getAttribute("d") || "").match(/M/g) || []).length, 0);
        const unit = (id) => document.querySelector(".geo-rock .geo-u-" + id);
        // whether a point lies well inside a unit (2 px in from its edges)
        const deepIn = (el, x, y) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dy]) => el.isPointInFill(new DOMPoint(x + dx, y + dy)));
        const salt = unit("salt");
        const tex = all(".geo-rock .geo-tex path, .geo-rock path.geo-contact");
        let n = 0, inSalt = 0;
        for (const el of tex) {
          const L = el.getTotalLength();
          for (let k = 0; k < 300; k++) { const p = el.getPointAtLength((k + 0.5) / 300 * L); n++; if (deepIn(salt, p.x, p.y)) inSalt++; }
        }
        // the joints between bricks: in the Våle Fm, the Tor Fm and the Zechstein limestone
        const joints = document.querySelector(".geo-rock .geo-brick-joint"), byUnit = { vale: 0, tor: 0, zkalk: 0 };
        if (joints) {
          (joints.getAttribute("d").match(/M[^M]+/g) || []).forEach((sp) => {
            const v = sp.match(/-?[\d.]+/g).map(Number), x = (v[0] + v[2]) / 2, y = (v[1] + v[3]) / 2;
            for (const id of Object.keys(byUnit)) if (unit(id).isPointInFill(new DOMPoint(x, y))) byUnit[id]++;
          });
        }
        const pat = (sel) => all(sel).map((e) => e.getAttribute("fill"));
        return {
          lam: subs(".geo-rock .geo-lam"), lamDark: subs(".geo-rock .geo-lam.is-d, .geo-rock .geo-lam.is-d2"), lamPale: subs(".geo-rock .geo-lam.is-l"),
          grit: subs(".geo-rock .geo-grit"), streaks: subs(".geo-rock .geo-grit-streak"),
          joints: byUnit, beds: subs(".geo-rock .geo-brick-bed"), tones: subs(".geo-rock .geo-brick"),
          cracks: subs(".geo-rock .geo-crack"),
          contact: subs(".geo-rock .geo-contact"),
          spk: pat(".geo-rock .geo-spk"),
          xbRock: subs(".geo-rock .geo-xb"), xbK: subs("#kontakt .geo-xb"),
          grain: [pat(".geo-rock .geo-gn-grain"), pat("#kontakt .geo-gn-grain")],
          strokes: Object.fromEntries(["geo-lam.is-d", "geo-contact", "geo-brick-joint"].map((c) => {
            const el = document.querySelector(".geo-rock ." + c);
            return [c, el ? parseFloat(getComputedStyle(el).strokeWidth) : null];
          })),
          n, inSalt,
        };
      });
      const where = `${theme}: ${JSON.stringify(r)}`;
      // fine laminae, dark and pale
      expect(r.lamDark, where).toBeGreaterThan(200);
      expect(r.lamPale, where).toBeGreaterThan(80);
      // stringers of grit, with their pale streaks
      expect(r.grit, where).toBeGreaterThan(500);
      expect(r.streaks, where).toBeGreaterThan(5);
      // bricks in the marl, the chalk and the limestone, with beds between
      // their rows and a few of them a little paler or darker
      for (const id of ["vale", "tor", "zkalk"]) expect(r.joints[id], `${id} ${where}`).toBeGreaterThan(20);
      expect(r.beds, where).toBeGreaterThan(8);
      expect(r.tones, where).toBeGreaterThan(40);
      // no mud cracks: the owner first found them too many, then asked for
      // none (2026-12-16: "Remove the black lines here that are going
      // vertical ... Please remove them entirely")
      expect(r.cracks, where).toBe(0);
      // a line where each unit meets the next
      expect(r.contact, where).toBeGreaterThan(12);
      // speckles from tiles of grains
      expect(r.spk.length, where).toBeGreaterThanOrEqual(6);
      for (const f of r.spk) expect(f, where).toMatch(/^url\(#geo-spk-/);
      // the Rotliegend's cross-bedding, over Ta kontakt and behind it, and
      // the gneiss's grains, in both drawings
      expect(r.xbRock, where).toBeGreaterThan(50);
      expect(r.xbK, where).toBeGreaterThan(50);
      expect(r.grain[0].length, where).toBeGreaterThan(2);
      expect(r.grain[1].length, where).toBeGreaterThan(2);
      for (const f of r.grain[1]) expect(f, where).toBe("url(#geo-grain-k)");
      // fine lines, all of it
      for (const [c, w] of Object.entries(r.strokes)) expect(w, `${c} ${where}`).toBeLessThanOrEqual(1.2);
      // and none of it in the salt
      expect(r.n, where).toBeGreaterThan(1000);
      expect(r.inSalt, where).toBe(0);
    }
  });

  // the owner, 2026-12-16, of the hollow under the salt's west overhang:
  // "a weird gap here with no detail ... the layers are like going slightly
  // up and cutting, and it's getting cut by the salt. Like in ...
  // unconformity. But yeah, I still want to retain some of this bend"; and
  // later that day: "you should also do this on the right side ... They are
  // like ... bending in the middle of the salt, which makes no sense at all"
  test("on both flanks of the salt dome the Smith Bank Fm's beds rise gently into the salt and end against it, none running down along its walls", async ({ page }) => {
    for (const theme of ["devonian", "quaternary"]) {
      await openScene(page, { width: 1834, theme });
      const r = await page.evaluate(() => {
        const unit = (id) => document.querySelector(".geo-rock .geo-u-" + id), salt = unit("salt"), smith = unit("smith");
        const vb = document.querySelector(".geo-rock").viewBox.baseVal;
        const inSalt = (x, y) => salt.isPointInFill(new DOMPoint(x, y));
        // the crest: where the salt's top stands highest
        let crest = 0, top = Infinity;
        for (let x = 0.4 * vb.width; x < 0.95 * vb.width; x += 2) {
          for (let y = 0.6 * vb.height; y < vb.height; y++) if (inSalt(x, y)) { if (y < top) { top = y; crest = x; } break; }
        }
        // the ends of the Smith Bank Fm's laminae that lie against the salt
        // (within 2.5 px of it), and how steeply each line rises towards it
        const near = (x, y) => [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [1.8, 1.8], [1.8, -1.8], [-1.8, 1.8], [-1.8, -1.8]].some(([dx, dy]) => inSalt(x + dx, y + dy));
        const ends = [], hug = [];
        document.querySelectorAll(".geo-rock .geo-lam").forEach((el) => {
          ((el.getAttribute("d") || "").match(/M[^M]+/g) || []).forEach((sp) => {
            const v = sp.slice(1).split(/[ L,]+/).filter(Boolean).map(Number), n = v.length / 2;
            if (n < 2) return;
            [[0, 1], [n - 1, -1]].forEach(([a, step]) => {
              const x = v[2 * a], y = v[2 * a + 1];
              if (!smith.isPointInFill(new DOMPoint(x, y)) || !near(x, y)) return;
              let k = a + step;
              while (k > 0 && k < n - 1 && Math.hypot(v[2 * k] - x, v[2 * k + 1] - y) < 8) k += step;
              ends.push({ x: Math.round(x), y: Math.round(y), west: x < crest, rise: Math.atan2(v[2 * k + 1] - y, Math.abs(x - v[2 * k])) * 180 / Math.PI });
            });
            // stretches of the beds that run steeply along the salt, within
            // 6 px of it, as where they hugged its east wall and bent out at
            // the overhang
            for (let q = 1; q < n; q++) {
              const x0 = v[2 * q - 2], y0 = v[2 * q - 1], x1 = v[2 * q], y1 = v[2 * q + 1], mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
              if (Math.hypot(x1 - x0, y1 - y0) < 1.5 || !smith.isPointInFill(new DOMPoint(mx, my))) continue;
              const by = [[6, 0], [-6, 0], [0, 6], [0, -6], [4.2, 4.2], [4.2, -4.2], [-4.2, 4.2], [-4.2, -4.2]].some(([dx, dy]) => inSalt(mx + dx, my + dy));
              if (by && Math.abs(Math.atan2(y1 - y0, Math.abs(x1 - x0))) * 180 / Math.PI >= 45) hug.push([Math.round(mx), Math.round(my)]);
            }
          });
        });
        return { crest, ends, hug };
      });
      const where = `${theme}: ${JSON.stringify(r)}`;
      // on each side of the crest the salt cuts beds off: they run into its
      // wall rising gently, none climbing it steeply into the hollow under
      // its overhang as they did, nor bending down its flank
      for (const side of [true, false]) {
        const ends = r.ends.filter((e) => e.west === side && Math.abs(e.x - r.crest) > 60);
        expect(ends.length, where).toBeGreaterThanOrEqual(3);
        expect(ends.filter((e) => e.rise > 5 && e.rise < 35).length, where).toBeGreaterThanOrEqual(1);
      }
      for (const e of r.ends) expect(e.rise, where).toBeLessThan(45);
      // and nowhere do they run down along its walls and bend out halfway
      // down it ("bending in the middle of the salt, which makes no sense")
      expect(r.hug, where).toEqual([]);
    }
  });

  test("the drawing holds still when the page is zoomed: across the page it is a share of its width", async ({ page }) => {
    // 1834 px is a laptop's window at 100 %, 1667 px the same window at 110 %
    const read = async (width) => {
      await openScene(page, { width });
      return page.evaluate(() => {
        const W = document.documentElement.clientWidth;
        const svg = document.querySelector(".geo-rock").getBoundingClientRect();
        // the top of the Ekofisk Fm: the upper edge of its fill
        const fill = document.querySelector(".geo-rock .geo-u-ekofisk");
        let crest = null;
        const pts = [];
        for (let l = 0, n = fill.getTotalLength(); l <= n; l += 2) { const p = fill.getPointAtLength(l); pts.push(p); if (!crest || p.y < crest.y) crest = p; }
        const yAt = (x) => Math.min(...pts.filter((p) => Math.abs(p.x - x) < 3).map((p) => p.y));
        const rig = document.querySelector(".geo-front .geo-rig").getBoundingClientRect();
        return { W, crest: (crest.x + svg.left) / W, lift: (yAt(0.5 * W) - crest.y) / W, rig: ((rig.left + rig.right) / 2) / W, rigW: rig.width / W };
      });
    };
    const a = await read(1834);
    const b = await read(1667);
    expect(Math.abs(a.crest - b.crest), JSON.stringify([a, b])).toBeLessThan(0.006);
    expect(Math.abs(a.rig - b.rig), JSON.stringify([a, b])).toBeLessThan(0.004);
    expect(Math.abs(a.rigW - b.rigW) / a.rigW, JSON.stringify([a, b])).toBeLessThan(0.04);
    expect(Math.abs(a.lift - b.lift) / a.lift, JSON.stringify([a, b])).toBeLessThan(0.06);
  });

  test("fish swim in the water and crabs walk on the seabed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE_URL);
    await page.waitForFunction(() => document.querySelectorAll(".geo-fish").length > 0);
    await inStep(page);
    await page.waitForTimeout(600);
    await page.locator("#bakgrunn .timeline-entry:first-child").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    const read = () => page.evaluate(() => {
      const svg = document.querySelector(".geo-front").getBoundingClientRect();
      const sea = document.querySelector(".geo-rock .geo-seabed");
      const pts = [];
      for (let l = 0, n = sea.getTotalLength(); l <= n; l += 3) pts.push(sea.getPointAtLength(l));
      const seabedAt = (x) => pts.reduce((a, p) => (Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a)).y + svg.top;
      const surface = document.querySelector("#bakgrunn .ocean").getBoundingClientRect().top + 44;
      return {
        fish: Array.from(document.querySelectorAll(".geo-fish")).map((f) => { const b = f.getBoundingClientRect(); const x = (b.left + b.right) / 2; return { x, top: b.top, bottom: b.bottom, floor: seabedAt(x), surface }; }),
        crabs: Array.from(document.querySelectorAll(".geo-crab")).map((c) => { const b = c.getBoundingClientRect(); const x = (b.left + b.right) / 2; return { x, bottom: b.bottom, floor: seabedAt(x) }; }),
      };
    });
    const a = await read();
    await page.waitForTimeout(1200);
    const b = await read();
    expect(a.fish.length).toBeGreaterThanOrEqual(6);
    expect(a.crabs.length).toBeGreaterThanOrEqual(1);
    const moved = a.fish.filter((f, i) => Math.abs(f.x - b.fish[i].x) > 2).length;
    expect(moved, "fish that swam").toBeGreaterThanOrEqual(a.fish.length - 1);
    for (const f of b.fish) {
      expect(f.top, "under the surface").toBeGreaterThan(f.surface);
      expect(f.bottom, "over the seabed").toBeLessThan(f.floor + 2);
    }
    for (const c of b.crabs) expect(Math.abs(c.bottom - c.floor), "crab on the seabed").toBeLessThanOrEqual(4);
    // a crab pauses now and then, but within a few seconds one has walked
    await expect.poll(async () => {
      const c = await read();
      return c.crabs.some((cr, i) => Math.abs(cr.x - a.crabs[i].x) > 3);
    }, { timeout: 8000 }).toBe(true);
  });

  test("the names follow the language", async ({ page }) => {
    await openScene(page, { width: 1440, lang: "nb" });
    const names = () => page.evaluate(() => Array.from(document.querySelectorAll(".geo-scene text.geo-label, #kontakt .geo-basement text")).map((t) => t.textContent));
    const nb = await names();
    for (const n of ["Havbunn", "Kalkstein", "Tett sone", "Gass", "Olje", "Olje–vann-kontakt", "GRUNNFJELL", "ROGALAND GP"]) expect(nb).toContain(n);
    await page.click(".lang-toggle");
    await expect.poll(names).toContain("Seabed");
    const en = await names();
    for (const n of ["Limestone", "Tight zone", "Gas", "Oil", "Oil–water contact", "BASEMENT"]) expect(en).toContain(n);
    await expect(page.locator(".geo-scene")).toHaveAttribute("aria-label", /North Sea/);
  });

  test("the drawing is redrawn to fit when the window changes size", async ({ page }) => {
    await openScene(page, { width: 1440 });
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect.poll(() => page.evaluate(() => parseFloat(document.querySelector(".geo-scene").style.width))).toBe(1100);
    const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth, page: document.documentElement.clientWidth }));
    expect(r.wide).toBe(r.page);
  });

  test("on a phone the drawing is left out and Bakgrunn ends as before", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE_URL);
    await expect(page.locator(".geo-scene")).toBeHidden();
    await expect(page.locator("#kontakt .geo-basement")).toBeHidden();
    const r = await page.evaluate(() => ({
      pad: getComputedStyle(document.getElementById("bakgrunn")).paddingBottom,
      wide: document.documentElement.scrollWidth,
    }));
    expect(r.pad).not.toBe("420px");
    expect(r.wide).toBe(390);
  });
});

test.describe("The owner's sketches beside Jobberfaring", () => {
  const MASKS = {
    ".ws-map": "ekofisk-map.webp", ".ws-core": "core-sample.webp", ".ws-ammonite": "ammonite.webp", ".ws-bit": "pdc-bit.webp",
    ".ws-logs": "well-logs.webp", ".ws-logs-blue": "well-logs-blue.webp", ".ws-check": "check.svg",
  };
  const LABELS = ["Ekofisk Field", "Petrel.exe", "Kjerneprøve / Core Sample #4", "Ammonitt (Index Fossil)", "Borekrone 12¼\" PDC bit",
    "Petrofysiske logger / CPI", "Gamma Ray", "Resistivity", "RHOB", "Clean sandstone", "Shaly sandstone"];
  // how much lower than in the owner's own file they stand (px), at the
  // owner's ask (2026-12-18): their top, the Ekofisk Field's name, level
  // with the first job's title
  const DOWN = 60;
  // where the owner put each drawing in their own file (a 1920 px window):
  // its box from the top left of the timeline (Jobberfaring's jobs), DOWN
  // lower. (The core sample: 12 px lower and further left, and the sandstone
  // note's check: made smaller with the note, about the note's middle, both
  // at the owner's ask.)
  const PLACED = {
    ".ws-map": { x: -335.7, y: 50.1 + DOWN, w: 243.1, h: 464.9 }, ".ws-core": { x: -84.5, y: 246.5 + DOWN, w: 120.7, h: 180.6 },
    ".ws-bit": { x: -324.6, y: 575 + DOWN, w: 125.1, h: 139.3 }, ".ws-logs": { x: -218.4, y: 726.8 + DOWN, w: 221.5, h: 199.2 },
    ".ws-check": { x: -123.4, y: 1094.3, w: 15.7, h: 13.5 },
  };

  async function open(page, { width, theme = "devonian", height = 1000 } = {}) {
    await page.setViewportSize({ width, height });
    await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch (e) {} }, theme);
    await page.goto(PAGE_URL);
    await page.evaluate(() => document.fonts.ready);
  }

  // every drawing and label, as the page lays them out
  const layout = (page) => page.evaluate((masks) => {
    const we = document.querySelector("#bakgrunn .work-experience").getBoundingClientRect();
    const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    const probe = document.createElement("span");
    document.getElementById("bakgrunn").appendChild(probe);
    const ink = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
    const inks = { ink: ink("--sketch-ink"), blue: ink("--sketch-blue"), red: ink("--sketch-red"), green: ink("--sketch-green") };
    probe.remove();
    const sk = document.querySelector(".work-sketches");
    // (how far a thing is turned, in degrees)
    const turn = (el) => { const t = getComputedStyle(el).transform; if (!t || t === "none") return 0; const m = new DOMMatrix(t); return Math.atan2(m.b, m.a) * 180 / Math.PI; };
    const strike = sk.querySelector(".ws-strike"), scs = getComputedStyle(strike);
    const amm = sk.querySelector(".ws-amm");
    return {
      we: { x: we.left, y: we.top }, inks, skTop: sk.getBoundingClientRect().top,
      // (the first job's title)
      title: box(document.querySelector("#bakgrunn .work-experience .timeline-entry .job-title")),
      // (the dates' words, and the timeline's line through its rings)
      dates: Array.from(document.querySelectorAll("#bakgrunn .work-experience .timeline-date")).map((e) => {
        const rg = document.createRange(); rg.selectNodeContents(e); return box(rg);
      }),
      line: Math.min(...Array.from(document.querySelectorAll("#bakgrunn .work-experience .timeline-marker")).map((e) => e.getBoundingClientRect().left)),
      lastText: Math.max(...Array.from(document.querySelectorAll("#bakgrunn .work-experience .timeline-content")).map((e) => e.getBoundingClientRect().bottom)),
      sk: { display: getComputedStyle(sk).display, hidden: sk.getAttribute("aria-hidden"), events: getComputedStyle(sk).pointerEvents },
      masks: Object.keys(masks).map((sel) => {
        const el = sk.querySelector(sel), cs = getComputedStyle(el);
        return { sel, box: box(el), image: cs.maskImage || cs.webkitMaskImage, bg: cs.backgroundColor };
      }),
      strikes: sk.querySelectorAll(".ws-strike").length,
      strike: { box: box(strike), bg: scs.backgroundColor, opacity: parseFloat(scs.opacity), image: scs.maskImage || scs.webkitMaskImage || "none" },
      ammTurn: turn(amm) + turn(amm.querySelector(".ws-t")),
      labels: Array.from(sk.querySelectorAll(".ws-t")).map((el) => {
        const cs = getComputedStyle(el);
        return { text: el.innerText.replace(/\s+/g, " ").trim(), box: box(el), font: cs.fontFamily, style: cs.fontStyle, weight: cs.fontWeight, size: parseFloat(cs.fontSize), color: cs.color };
      }),
      wide: document.documentElement.scrollWidth, page: document.documentElement.clientWidth,
    };
  }, MASKS);

  // the gap between two boxes (0 where they touch or overlap)
  const gap = (a, b) => Math.max(0, a.x - b.r, b.x - a.r, a.y - b.b, b.y - a.b);
  // a drawing or label stays left of the timeline's line, clear of the
  // dates' words, and inside the window
  const clear = (b, L, what) => {
    expect(b.r, what).toBeLessThan(L.line - 6);
    expect(b.x, what).toBeGreaterThanOrEqual(0);
    for (const d of L.dates) expect(gap(b, d), `${what} and the date ${JSON.stringify(d)}`).toBeGreaterThan(2);
  };

  test("on a wide window the owner's sketches stand left of the timeline where they put them, their top level with the first job's title, each one their own drawing in the period's ink, every label in the one hand", async ({ page }) => {
    await open(page, { width: 1920 });
    const L = await layout(page);
    const info = JSON.stringify(L);
    expect(L.sk.display, info).not.toBe("none");
    expect(L.sk.hidden).toBe("true");
    expect(L.sk.events).toBe("none");
    expect(L.wide, "no sideways scrolling").toBe(L.page);
    // all of them lower than in the owner's file, their top (the Ekofisk
    // Field's name) level with the first job's title, and nothing of them
    // over it
    expect(Math.abs(L.skTop - L.we.y - DOWN), info).toBeLessThan(0.6);
    const topName = L.labels.find((l) => l.text === "Ekofisk Field").box;
    expect(topName.y, info).toBeGreaterThanOrEqual(L.title.y - 2);
    expect(topName.y, info).toBeLessThanOrEqual(L.title.b);
    for (const b of [...L.masks.map((m) => m.box), ...L.labels.map((l) => l.box)]) expect(b.y, info).toBeGreaterThanOrEqual(topName.y - 1);
    // each drawing is a mask made from the owner's own picture, and loads
    for (const m of L.masks) expect(m.image, m.sel).toContain(MASKS[m.sel]);
    const loaded = await page.evaluate(async (files) => Promise.all(files.map(async (f) => {
      const res = await fetch("assets/img/sketches/" + f);
      const im = new Image(); im.src = "assets/img/sketches/" + f; await im.decode();
      return { f, ok: res.ok, w: im.naturalWidth };
    })), Object.values(MASKS));
    for (const l of loaded) { expect(l.ok, l.f).toBe(true); expect(l.w, l.f).toBeGreaterThan(10); }
    // ... where the owner put it, left of the timeline, clear of the dates
    // and inside the window
    for (const m of L.masks) {
      clear(m.box, L, m.sel);
      const p = PLACED[m.sel];
      if (!p) continue;
      const at = { x: m.box.x - L.we.x, y: m.box.y - L.we.y, w: m.box.w, h: m.box.h };
      for (const k of ["x", "y", "w", "h"]) expect(Math.abs(at[k] - p[k]), `${m.sel} ${k}: ${JSON.stringify(at)}`).toBeLessThanOrEqual(6);
    }
    // in the period's ink, the blue log curves blue and the check green
    const want = { ".ws-logs-blue": "blue", ".ws-check": "green" };
    for (const m of L.masks) expect(m.bg, m.sel).toBe(L.inks[want[m.sel] || "ink"]);
    // the labels: the owner's words, in one hand (Kalam) and ink
    expect(L.labels.map((l) => l.text)).toEqual(LABELS);
    for (const l of L.labels) {
      expect(l.font, l.text).toMatch(/^"?Kalam"?,/);
      expect(l.style, l.text).toBe("normal");
      expect(l.weight, l.text).toBe("400");
      expect(l.color, l.text).toBe(L.inks.ink);
      clear(l.box, L, l.text);
    }
    expect(await page.evaluate(() => document.fonts.check('400 20px "Kalam"'))).toBe(true);
    expect(await page.evaluate(() => Array.from(document.fonts).some((f) => f.family.replace(/"/g, "") === "Kalam" && f.status === "loaded"))).toBe(true);
    // the ammonite's name lies at only about 10 degrees, under it
    expect(Math.abs(L.ammTurn - 10), info).toBeLessThan(1);
    const label = (t) => L.labels.find((l) => l.text === t);
    const ammName = label("Ammonitt (Index Fossil)").box, ammShell = L.masks.find((m) => m.sel === ".ws-ammonite").box;
    expect(ammName.y + ammName.h / 2, info).toBeGreaterThan(ammShell.y + ammShell.h / 2);
    // the core sample's name keeps well clear of the date 2024 beside it
    const core = label("Kjerneprøve / Core Sample #4").box;
    for (const d of L.dates) expect(gap(core, d), `the core's name and ${JSON.stringify(d)}`).toBeGreaterThan(20);
    // the sandstone note, small (a little over half its first size):
    // "Clean sandstone" struck through with one thick red line that the
    // words show through, "Shaly sandstone" ticked, under the well logs
    const clean = label("Clean sandstone").box, shaly = label("Shaly sandstone").box;
    for (const t of ["Clean sandstone", "Shaly sandstone"]) {
      expect(label(t).size, t).toBeGreaterThan(22);
      expect(label(t).size, t).toBeLessThan(25);
      expect(label(t).size, t).toBeLessThan(label("Ekofisk Field").size);
    }
    const strike = L.strike.box, check = L.masks.find((m) => m.sel === ".ws-check").box;
    expect(L.strikes).toBe(1);
    expect(L.strike.image, "a plain line, no pencil strokes").toBe("none");
    expect(L.strike.bg).toBe(L.inks.red);
    expect(L.strike.opacity, "see-through").toBeLessThan(0.8);
    expect(L.strike.opacity).toBeGreaterThan(0.3);
    expect(strike.h, "thick").toBeGreaterThanOrEqual(3.5);
    expect(strike.h).toBeLessThan(0.4 * clean.h);
    clear(strike, L, "the strike");
    expect(Math.min(strike.r, clean.r) - Math.max(strike.x, clean.x), "the strike runs across the words").toBeGreaterThan(0.9 * clean.w);
    expect(strike.y + strike.h / 2).toBeGreaterThan(clean.y + 0.25 * clean.h);
    expect(strike.y + strike.h / 2).toBeLessThan(clean.y + 0.75 * clean.h);
    expect(check.x, "the check follows the words").toBeGreaterThan(shaly.r - 4);
    expect(check.x).toBeLessThan(shaly.r + 24);
    expect(check.y + check.h / 2).toBeGreaterThan(shaly.y);
    expect(check.y + check.h / 2).toBeLessThan(shaly.b);
    const logs = L.masks.find((m) => m.sel === ".ws-logs").box;
    expect(clean.y, "under the well logs").toBeGreaterThan(logs.b);
    expect(clean.y - logs.b).toBeLessThan(140);
    // each drawing shows its lines, not a block of colour: some of its box
    // is inked, most of it is not
    // (each in view in turn, with and without the sketches)
    const inked = [];
    for (const m of L.masks) {
      const top = await page.evaluate((sel) => { const b = document.querySelector(".work-sketches " + sel).getBoundingClientRect(); return b.top + scrollY; }, m.sel);
      await page.evaluate((y) => window.scrollTo(0, y), top - 100);
      const b = await page.evaluate((sel) => { const r = document.querySelector(".work-sketches " + sel).getBoundingClientRect(); return { x: Math.floor(r.left), y: Math.floor(r.top), width: Math.ceil(r.width), height: Math.ceil(r.height) }; }, m.sel);
      const a = (await page.screenshot({ clip: b })).toString("base64");
      await page.evaluate(() => { document.querySelector(".work-sketches").style.visibility = "hidden"; });
      const z = (await page.screenshot({ clip: b })).toString("base64");
      await page.evaluate(() => { document.querySelector(".work-sketches").style.visibility = ""; });
      const d = await page.evaluate(async ([p, q]) => {
        const load = async (src) => { const im = new Image(); im.src = "data:image/png;base64," + src; await im.decode(); return im; };
        const [ia, ib] = await Promise.all([load(p), load(q)]);
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        ctx.canvas.width = ia.width; ctx.canvas.height = ia.height;
        ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, ia.width, ia.height).data;
        ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, ia.width, ia.height).data;
        let n = 0, most = 0;
        for (let i = 0; i < da.length; i += 4) {
          const v = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
          most = Math.max(most, v); if (v > 24) n++;
        }
        return { inked: n / (da.length / 4), most };
      }, [a, z]);
      inked.push({ sel: m.sel, ...d });
    }
    for (const d of inked) {
      expect(d.most, JSON.stringify(inked)).toBeGreaterThan(60);
      expect(d.inked, JSON.stringify(inked)).toBeGreaterThan(0.01);
      expect(d.inked, JSON.stringify(inked)).toBeLessThan(0.6);
    }
  });

  test("on a narrower window the sketches are drawn smaller towards the timeline, each label kept by its drawing; under 1600 px and on a phone they are left out", async ({ page }) => {
    const pairs = [["Ekofisk Field", ".ws-map"], ["Petrel.exe", ".ws-map"], ["Kjerneprøve / Core Sample #4", ".ws-core"], ["Ammonitt (Index Fossil)", ".ws-ammonite"],
      ["Borekrone 12¼\" PDC bit", ".ws-bit"], ["Petrofysiske logger / CPI", ".ws-logs"], ["Gamma Ray", ".ws-logs"], ["Resistivity", ".ws-logs"], ["RHOB", ".ws-logs"]];
    const sizes = {};
    for (const width of [1600, 1760, 1920, 2560]) {
      await open(page, { width });
      const L = await layout(page);
      const info = `${width}px: ${JSON.stringify(L)}`;
      expect(L.sk.display, info).not.toBe("none");
      expect(L.wide, info).toBe(L.page);
      for (const m of L.masks) clear(m.box, L, `${width}px ${m.sel}`);
      for (const l of L.labels) clear(l.box, L, `${width}px ${l.text}`);
      // (each label beside its drawing, never drifting off from it)
      for (const [t, sel] of pairs) {
        const l = L.labels.find((q) => q.text === t).box, m = L.masks.find((q) => q.sel === sel).box;
        expect(gap(l, m), `${width}px: ${t}`).toBeLessThanOrEqual(4);
      }
      sizes[width] = L.masks.find((m) => m.sel === ".ws-map").box.w;
    }
    expect(sizes[1600]).toBeLessThan(sizes[1760]);
    expect(sizes[1760]).toBeLessThan(sizes[1920]);
    expect(sizes[2560]).toBeLessThanOrEqual(244);
    for (const width of [1599, 1440, 1024, 390]) {
      await open(page, { width });
      await expect(page.locator(".work-sketches"), `${width}px`).toBeHidden();
    }
  });

  test("the sketches are inked in a light hand in the dark periods and a dark hand in the light one, plain to see on the page", async ({ page }) => {
    for (const theme of ["devonian", "cretaceous", "hadean", "cambrian", "quaternary"]) {
      await open(page, { width: 1920, theme });
      const r = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
        const lum = (c) => { const v = rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const el = document.querySelector(".work-sketches .ws-t"), cs = getComputedStyle(el);
        const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg-primary").trim();
        const probe = document.createElement("span"); probe.style.color = bg; document.body.appendChild(probe);
        const back = getComputedStyle(probe).color; probe.remove();
        const a = parseFloat(cs.opacity), ink = rgb(cs.color), page = rgb(back);
        const seen = `rgb(${ink.map((v, i) => Math.round(a * v + (1 - a) * page[i])).join(",")})`;
        const L1 = lum(seen), L2 = lum(back);
        return { mode: document.documentElement.dataset.mode, ink: cs.color, back, seen, contrast: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), inkDarker: L1 < L2 };
      });
      expect(r.inkDarker, `${theme}: ${JSON.stringify(r)}`).toBe(r.mode === "light");
      expect(r.contrast, `${theme}: ${JSON.stringify(r)}`).toBeGreaterThan(4.5);
    }
  });
});

test.describe("Bacheloroppgave and Geologi: the text in the middle of the page", () => {
  for (const page_ of ["bacheloroppgave.html", "geologi.html"]) {
    for (const width of [390, 1000, 1440, 1920]) {
      test(`${page_} at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 810 });
        await page.goto(page_);
        const off = await page.evaluate(() => {
          const middle = document.documentElement.clientWidth / 2;
          return [...document.querySelectorAll(".page-inner > :not(.back-link)")]
            .map((el) => ({ el: el.className, box: el.getBoundingClientRect() }))
            .filter(({ box }) => box.width && Math.abs((box.left + box.right) / 2 - middle) > 1)
            .map(({ el }) => el);
        });
        expect(off).toEqual([]);
        const lefts = await page.evaluate(() =>
          [".back-link", ".prose", ".geo-timeline h3"]
            .map((s) => document.querySelector(s))
            .filter(Boolean)
            .map((el) => el.getBoundingClientRect().left));
        // Norway's story only lines up where there is room beside the text
        const same = width >= 1200 || width < 769 ? lefts : lefts.slice(0, 2);
        for (const left of same) expect(Math.abs(left - lefts[0])).toBeLessThanOrEqual(1);
      });
    }
  }
});
