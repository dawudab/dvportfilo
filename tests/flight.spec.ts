import { expect, test, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { contact } from "../src/content/site";

const ROUTES = ["/", "/projects/", "/client-systems/", "/client-systems/mpk-fitness-club/", "/about/", "/tour/"];
const MPK = projects.find((p) => p.slug === "mpk-fitness-club")!;

/** Fail the test on any console error or uncaught exception. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function inViewport(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.top < window.innerHeight && r.bottom > 0;
  });
}

test.describe("Pass/fail: founder, a real example and contact without the flight", () => {
  test("landing shows who runs DV Labs, a project link and contact", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Derrick Parker Jr.");
    await expect(page.locator("h1")).toContainText("DV Labs");
    expect(await inViewport(page, "h1")).toBe(true);
    await expect(page.locator("main").getByRole("link", { name: MPK.title })).toHaveAttribute("href", "/client-systems/mpk-fitness-club/");
    await expect(page.getByRole("link", { name: "Browse projects" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Launch the tour/ })).toBeVisible();
    await expect(page.locator(`main a[href="mailto:${contact.email}"]`)).toHaveCount(1);
    await expect(page.locator(`main a[href="${contact.phoneHref}"]`)).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Contact", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("One registry, two views", () => {
  test("MPK appears in the index and the tour with the same data", async ({ page }) => {
    await page.goto("/projects/");
    const fromIndex = await page.locator("article", { hasText: MPK.title }).first().innerText();
    await page.goto("/tour/");
    const fromTour = await page.locator(`#${MPK.slug} article`).innerText();
    expect(fromTour).toBe(fromIndex);
    expect(fromIndex).toContain(MPK.whatBuilt);
  });

  test("only approved projects are published", async ({ page }) => {
    await page.goto("/projects/");
    await expect(page.locator("main article")).toHaveCount(projects.filter((p) => p.ownerApproval).length);
  });

  test("Read case study opens the real page", async ({ page }) => {
    await page.goto("/client-systems/mpk-fitness-club/");
    const cta = page.getByRole("link", { name: /Read case study/ });
    await expect(cta).toHaveCount(1);
    await expect(cta).toHaveAttribute("href", "https://dvlabs.app/case-studies/mpk-fitness-club");
  });
});

test.describe("Instruments on every stop", () => {
  for (const route of ROUTES) {
    test(`star map, Home, About Derrick and motion toggle on ${route}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(route);
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /About/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Motion/ })).toBeVisible();
      await page.locator("summary", { hasText: "Star map" }).click();
      const map = page.getByRole("navigation", { name: "Star map" });
      await expect(map).toBeVisible();
      await expect(map.getByRole("link", { name: /MPK Fitness Club/ })).toBeVisible();
      await expect(map.getByRole("link", { name: /About Derrick/ })).toBeVisible();
      await expect(map.getByRole("link", { name: /Mission Control/ })).toHaveAttribute("href", "/");
      expect(errors).toEqual([]);
    });
  }

  test("star map marks the current location", async ({ page }) => {
    await page.goto("/client-systems/mpk-fitness-club/");
    await page.locator("summary", { hasText: "Star map" }).click();
    await expect(page.locator('[aria-current="location"]')).toContainText("MPK Fitness Club");
  });

  test("motion choice is remembered", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: /Motion/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await expect(page.getByRole("button", { name: /Motion/ })).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("Routes are the source of truth", () => {
  test("refresh, back and forward at the MPK and bio URLs", async ({ page }) => {
    await page.goto("/");
    await page.locator("main").getByRole("link", { name: MPK.title }).click();
    await expect(page).toHaveURL(/\/client-systems\/mpk-fitness-club\/$/);
    await expect(page.locator("h1")).toHaveText(MPK.title);
    await page.reload();
    await expect(page.locator("h1")).toHaveText(MPK.title);

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /About/ }).click();
    await expect(page).toHaveURL(/\/about\/$/);
    await expect(page.locator("h1")).toHaveText("Derrick Parker Jr.");
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Derrick Parker Jr.");

    await page.goBack();
    await expect(page.locator("h1")).toHaveText(MPK.title);
    await page.goForward();
    await expect(page.locator("h1")).toHaveText("Derrick Parker Jr.");
  });

  test("a direct link to a tour stop lands on that stop", async ({ page }) => {
    await page.goto("/tour/#derrick");
    await page.waitForTimeout(800);
    expect(await inViewport(page, "#derrick h2")).toBe(true);
    await expect(page).toHaveURL(/#derrick$/);
  });

  test("scrolling the tour updates the URL without adding history", async ({ page }) => {
    await page.goto("/");
    await page.goto("/tour/");
    await page.locator(`#${MPK.slug}`).scrollIntoViewIfNeeded();
    await page.evaluate((id) => document.getElementById(id)!.scrollIntoView(), MPK.slug);
    await expect(page).toHaveURL(new RegExp(`#${MPK.slug}$`));
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("Layout", () => {
  for (const width of [320, 390, 768, 1440]) {
    test(`no sideways scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ROUTES) {
        await page.goto(route);
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(sw, route).toBeLessThanOrEqual(width);
      }
    });
  }
});

test.describe("Accessibility fallbacks", () => {
  test("reduced motion: motion starts off, all content stays", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/tour/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await expect(page.locator("[data-stop]")).toHaveCount(5);
    await expect(page.getByRole("link", { name: /Read case study/ })).toBeVisible();
    await ctx.close();
  });

  test("no JavaScript: content, links and star map still work", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page.locator("h1")).not.toBeEmpty();
      await expect(page.locator(`a[href="mailto:${contact.email}"]`).first()).toBeAttached();
    }
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Motion/ })).toBeHidden();
    await page.locator("summary", { hasText: "Star map" }).click();
    await expect(page.getByRole("navigation", { name: "Star map" })).toBeVisible();
    await ctx.close();
  });

  test("graphics unavailable: canvas fails, page is unchanged", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Derrick Parker Jr.");
    await page.locator("main").getByRole("link", { name: MPK.title }).click();
    await expect(page.locator("h1")).toHaveText(MPK.title);
    expect(errors).toEqual([]);
  });

  test("keyboard only: skip link, then the journey to the case study", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard path checked on desktop");
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveText("Skip to content");
    // Star map → MPK → Read case study, by keyboard alone.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      if ((await page.locator(":focus").textContent())?.includes("Star map")) break;
    }
    await page.keyboard.press("Enter");
    await page.getByRole("navigation", { name: "Star map" }).getByRole("link", { name: /MPK/ }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("h1")).toHaveText(MPK.title);
    let found = false;
    for (let i = 0; i < 30 && !found; i++) {
      await page.keyboard.press("Tab");
      found = ((await page.locator(":focus").textContent()) ?? "").includes("Read case study");
    }
    expect(found).toBe(true);
  });

  test("decorative scene is hidden from screen readers", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("[data-scene-window]")).toHaveAttribute("aria-hidden", "true");
  });
});

test.describe("Links and claims", () => {
  test("every internal link resolves", async ({ page, request }) => {
    const seen = new Set<string>();
    for (const route of ROUTES) {
      await page.goto(route);
      const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
      for (const h of hrefs) seen.add(h.split("#")[0] || "/");
    }
    for (const h of seen) {
      const res = await request.get(h);
      expect(res.status(), h).toBe(200);
    }
  });

  test("each page has its own title, description and social image", async ({ page }) => {
    const titles = new Set<string>();
    for (const route of ROUTES) {
      await page.goto(route);
      titles.add(await page.title());
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.{40,}/);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
    }
    expect(titles.size).toBe(ROUTES.length);
  });

  test("lists the remaining [NEEDS CONTENT] markers", async ({ page }) => {
    const markers = new Set<string>();
    for (const route of ROUTES) {
      await page.goto(route);
      for (const t of await page.locator(".needs-content").allTextContents()) markers.add(t);
    }
    console.log("NEEDS CONTENT:", [...markers]);
    expect([...markers].sort()).toEqual(["[NEEDS CONTENT: Derrick’s approved full bio]", "[NEEDS CONTENT: portrait of Derrick]"]);
  });
});

test.describe("External proof links", () => {
  test("case study and client site are live", async ({ request }) => {
    for (const url of [MPK.proofURL, MPK.launchURL!]) {
      const res = await request.get(url);
      expect(res.ok(), url).toBe(true);
    }
  });
});
