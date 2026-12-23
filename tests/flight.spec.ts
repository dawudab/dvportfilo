import { expect, test, type Page } from "@playwright/test";
import { journey } from "../src/content/journey";
import { projects } from "../src/content/projects";
import { contact } from "../src/content/site";

const STOPS = journey();
/** Every page address: home, each planet and project, and the bio. */
const ROUTES = [...new Set(STOPS.map((s) => s.href.split("#")[0]))];
const MPK = projects.find((p) => p.slug === "mpk-fitness-club")!;
const MPK_PATH = STOPS.find((s) => s.key === MPK.slug)!.href;

/** Fail the test on any console error or uncaught exception. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** A visitor who has already seen the launch this visit: scrolling on the title just flies. */
async function launched(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("dv-launched", "1"));
}

/** Waits until the flight has started on the page. */
async function flightReady(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("data-flight-ready", "");
}

/** On phones the keys sit on the main screen, reached by looking down with Dash. */
async function reachKeys(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  await page.getByRole("button", { name: "Dash" }).click();
  await expect(page.getByRole("navigation", { name: "Cockpit" }).getByRole("link", { name: "Home" })).toBeVisible();
}

/** The opacity the flight gives a stop's text. */
function textOpacity(page: Page, key: string) {
  return page.locator(`#${key} [data-glass]`).evaluate((el) => Number(getComputedStyle(el).opacity));
}

/** Scrolls to a stop's dwell and waits for the flight to settle there. */
/** Flying the whole route passes every world, and software rendering compiles each one's shaders on the way. */
const ACROSS = { timeout: 15000 };

async function scrollToStop(page: Page, key: string) {
  await page.locator(`#${key}`).evaluate((el) => window.scrollTo(0, (el as HTMLElement).offsetTop + 20));
  await expect.poll(() => textOpacity(page, key), ACROSS).toBeGreaterThan(0.9);
}

test.describe("Text version: without JavaScript every page is complete", () => {
  test.use({ javaScriptEnabled: false });

  test("a project's details follow its window text", async ({ page }) => {
    await page.goto(MPK_PATH);
    await expect(page.getByText(MPK.problem!)).toBeVisible();
    for (const c of MPK.capabilities!) await expect(page.getByText(c, { exact: true })).toBeVisible();
    // Reading the details is a flight control; here they are already in the page.
    await expect(page.getByRole("button", { name: "Details" })).toBeHidden();
  });

  for (const route of ROUTES) {
    test(`${route} shows its stop, the destinations and contact`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("h1")).toBeVisible();
      // Only this page's stop shows; the others are in the page but not shown or read twice.
      await expect(page.locator("[data-stop]:visible")).toHaveCount(1);
      const map = page.getByRole("navigation", { name: "Star map" });
      await expect(map).toBeVisible();
      for (const stop of STOPS.filter((s) => s.scene !== "blackhole")) {
        await expect(map.getByRole("link", { name: stop.label, exact: true })).toHaveAttribute("href", stop.href);
      }
      await expect(page.locator(`a[href="mailto:${contact.email}"]:visible`).first()).toBeVisible();
      // Flight-only controls are absent.
      await expect(page.getByRole("button", { name: /Motion/ })).toBeHidden();
    });
  }

  test("home says who Derrick is and links to MPK", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("DV Labs");
    await expect(page.getByText("Derrick Parker Jr., founder of DV Labs").first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Star map" }).getByRole("link", { name: MPK.title })).toBeVisible();
  });

  test("MPK's case study link opens the real page", async ({ page }) => {
    await page.goto("/client-systems/mpk-fitness-club/");
    await expect(page.locator("h1")).toHaveText(MPK.title);
    await expect(page.getByRole("link", { name: /Read case study/ })).toHaveAttribute("href", MPK.cta.href);
  });

  test("the bio and contact are on /about/", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator("h1")).toHaveText("Derrick Parker Jr.");
    await expect(page.getByText("Work with DV Labs")).toBeVisible();
    await expect(page.locator(`#derrick a[href="mailto:${contact.email}"]`)).toBeVisible();
    await expect(page.locator(`#derrick a[href="${contact.phoneHref}"]`)).toBeVisible();
  });
});

test.describe("Retired addresses", () => {
  test("/tour/ and /projects/ send the visitor home", async ({ page }) => {
    for (const old of ["/tour/", "/projects/"]) {
      await page.goto(old);
      await expect(page).toHaveURL(/\/$/);
      expect(new URL(page.url()).pathname).toBe("/");
    }
  });

  test("old /tour/#stop links land on their stop", async ({ page }) => {
    await page.goto("/tour/#mpk-fitness-club");
    await expect(page).toHaveURL(/\/client-systems\/mpk-fitness-club\/$/);
    await page.goto("/tour/#derrick");
    await expect(page).toHaveURL(/\/about\/$/);
  });
});

test.describe("The flight", () => {
  test("a direct link opens the flight at its stop, without the title or launch", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/client-systems/mpk-fitness-club/");
    await flightReady(page);
    await expect(page.locator("canvas")).toBeAttached();
    await expect.poll(() => textOpacity(page, "mpk-fitness-club")).toBeGreaterThan(0.9);
    expect(await textOpacity(page, "launch")).toBe(0);
    await expect(page.getByRole("link", { name: /Read case study/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Begin plays the launch once, can be skipped, and ends drifting with a scroll cue", async ({ page }) => {
    await page.goto("/");
    await flightReady(page);
    await page.getByRole("link", { name: /Begin the journey/ }).click();
    await page.waitForTimeout(1200);
    await page.keyboard.press("Space");
    // The key only skips: the ship ends drifting near the start, at /.
    await expect(page.locator("#scroll-cue")).toHaveAttribute("data-show", "", { timeout: 4000 });
    expect(await page.evaluate(() => sessionStorage.getItem("dv-launched"))).toBe("1");
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("scrolling moves the URL with the ship, without adding history", async ({ page }) => {
    await launched(page);
    await page.goto("/");
    await flightReady(page);
    const before = await page.evaluate(() => history.length);
    await scrollToStop(page, "client-systems");
    await expect(page).toHaveURL(/\/client-systems\/$/);
    await scrollToStop(page, "mpk-fitness-club");
    await expect(page).toHaveURL(/\/mpk-fitness-club\/$/);
    await expect(page).toHaveTitle(new RegExp(MPK.title));
    expect(await page.evaluate(() => history.length)).toBe(before);
  });

  test("choosing a destination adds history; back, forward and refresh restore the place", async ({ page, isMobile }) => {
    // Three flights across the whole route.
    test.setTimeout(60000);
    await launched(page);
    await page.goto("/");
    await flightReady(page);
    await reachKeys(page, isMobile);
    await page.getByRole("button", { name: "Star map" }).click();
    // On a phone the map runs to several screen pages; choosing by keyboard turns to the right one.
    await page.getByRole("navigation", { name: "Star map" }).getByRole("link", { name: "About Derrick" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/about\/$/);
    await expect.poll(() => textOpacity(page, "derrick"), ACROSS).toBeGreaterThan(0.9);
    await page.goBack();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/");
    await expect.poll(() => textOpacity(page, "launch"), ACROSS).toBeGreaterThan(0.9);
    await page.goForward();
    await expect.poll(() => textOpacity(page, "derrick"), ACROSS).toBeGreaterThan(0.9);
    await page.reload();
    await flightReady(page);
    await expect.poll(() => textOpacity(page, "derrick")).toBeGreaterThan(0.9);
  });

  test("falling through the black hole wakes at the start", async ({ page }) => {
    await page.goto("/about/#black-hole");
    await flightReady(page);
    await page.getByRole("link", { name: /Fall through/ }).click();
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).hash, ACROSS).toBe("/");
    await expect.poll(() => page.evaluate(() => scrollY), ACROSS).toBe(0);
    await expect.poll(() => textOpacity(page, "launch"), ACROSS).toBeGreaterThan(0.9);
  });

  test("Home is always available and flies home", async ({ page, isMobile }) => {
    await launched(page);
    await page.goto("/client-systems/");
    await flightReady(page);
    await reachKeys(page, isMobile);
    await page.getByRole("navigation", { name: "Cockpit" }).getByRole("link", { name: "Home" }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/");
    await expect.poll(() => textOpacity(page, "launch"), { timeout: 8000 }).toBeGreaterThan(0.9);
  });

  test("sound starts off, makes nothing until turned on, and is remembered", async ({ page, isMobile }) => {
    await page.addInitScript(() => {
      const Real = window.AudioContext;
      (window as unknown as { made: number }).made = 0;
      window.AudioContext = class extends Real {
        constructor(options?: AudioContextOptions) {
          super(options);
          (window as unknown as { made: number }).made++;
        }
      };
    });
    await launched(page);
    await page.goto("/");
    await flightReady(page);
    const made = () => page.evaluate(() => (window as unknown as { made: number }).made);
    const sound = page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: /^Sound/, includeHidden: true });
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    expect(await made()).toBe(0);
    await reachKeys(page, isMobile);
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    expect(await made()).toBe(1);
    await page.reload();
    await flightReady(page);
    await expect(sound).toHaveAttribute("aria-pressed", "true");
  });

  test("Contact opens on the main screen, takes focus, and Escape hands it back", async ({ page, isMobile }) => {
    await page.goto("/");
    await flightReady(page);
    await reachKeys(page, isMobile);
    // On phones the open page takes the key's place on the screen.
    const key = page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: "Contact", includeHidden: true });
    await key.click();
    await expect(key).toHaveAttribute("aria-expanded", "true");
    const screen = page.getByRole("region", { name: "Contact" });
    await expect(screen).toBeFocused();
    await expect(screen.locator(`a[href="mailto:${contact.email}"]`)).toBeVisible();
    await expect(screen.locator(`a[href="${contact.phoneHref}"]`)).toBeVisible();
    // Leaned in, the screen's text is at least 16px tall.
    await expect.poll(() => screen.locator("a").first().evaluate((a) => a.getBoundingClientRect().height), { timeout: 4000 }).toBeGreaterThan(16);
    await page.keyboard.press("Escape");
    await expect(screen).toBeHidden();
    // On phones the key went with the menu, so focus returns to Dash.
    await expect(isMobile ? page.getByRole("button", { name: "Dash" }) : key).toBeFocused();
    await expect(key).toHaveAttribute("aria-expanded", "false");
  });

  test("pressing a page's key again closes it, and so does flying on", async ({ page, isMobile }) => {
    test.skip(isMobile, "On phones the page replaces its key on the screen; Dash closes it (tested below)");
    await launched(page);
    await page.goto("/client-systems/");
    await flightReady(page);
    const key = page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: "Contact" });
    const screen = page.getByRole("region", { name: "Contact" });
    await key.click();
    await expect(screen).toBeVisible();
    await key.click();
    await expect(screen).toBeHidden();
    await key.click();
    await expect(screen).toBeVisible();
    await page.mouse.wheel(0, 600);
    await expect(screen).toBeHidden();
  });

  test("arriving at a project, the main screen shows its details; Details leans in to read them", async ({ page }) => {
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    const details = page.locator(`#details-${MPK.slug}`);
    await expect(details).toBeVisible(ACROSS);
    const open = page.locator(`#${MPK.slug}`).getByRole("button", { name: "Details" });
    await open.click();
    await expect(details).toBeFocused();
    // Leaned in, its text reads at 16px or more.
    await expect.poll(() => details.getByText(MPK.problem!).evaluate((el) => el.getBoundingClientRect().height / el.getClientRects().length), ACROSS).toBeGreaterThan(16);
    // Longer than the screen: Next and Back, never a scroll inside it.
    const next = details.getByRole("button", { name: "Next" });
    await expect(details.getByRole("button", { name: "Back" })).toBeDisabled();
    await next.click();
    await expect(details.getByRole("button", { name: "Back" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
  });

  test("the keys sit on the dashboard, below the window, in their order", async ({ page, isMobile }) => {
    test.skip(isMobile, "Phones: see the Dash tests");
    await page.goto("/");
    await flightReady(page);
    const items = page.getByRole("navigation", { name: "Cockpit" }).getByRole("listitem");
    await expect(items).toHaveCount(7);
    // Placed once the cockpit has drawn.
    await expect.poll(() => items.first().evaluate((li) => li.getBoundingClientRect().height), ACROSS).toBeGreaterThan(0);
    const boxes = await items.evaluateAll((all) => all.map((li) => li.getBoundingClientRect().toJSON()));
    for (const [i, box] of boxes.entries()) {
      expect(box.top).toBeGreaterThan(900 * 0.6);
      expect(box.bottom).toBeLessThan(900);
      expect(box.height).toBeGreaterThanOrEqual(12);
      if (i) expect(box.left).toBeGreaterThan(boxes[i - 1].right - 1);
    }
  });

  test("phones: Dash looks down at the keys, every one 44px or more; Dash again or scrolling looks back up", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop has no Dash key");
    await launched(page);
    await page.goto("/client-systems/");
    await flightReady(page);
    const dash = page.getByRole("button", { name: "Dash" });
    const nav = page.getByRole("navigation", { name: "Cockpit" });
    // At rest only Dash can be reached.
    await expect(nav.getByRole("link", { name: "Home" })).toBeHidden();
    await expect.poll(() => dash.evaluate((b) => b.getBoundingClientRect().height), ACROSS).toBeGreaterThan(0);
    await dash.click();
    await expect(dash).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", { name: "Home" })).toBeFocused();
    // Measured looking down, once the lean has settled.
    const sizes = () => nav.getByRole("listitem").filter({ hasNot: dash }).evaluateAll((all) => all.map((li) => li.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
    await expect.poll(async () => Math.min(...(await sizes())), ACROSS).toBeGreaterThanOrEqual(44);
    // Dash's own touch area reaches past its small face.
    const touch = await dash.evaluate((b) => {
      const r = b.getBoundingClientRect();
      const s = getComputedStyle(b, "::before");
      return r.height - parseFloat(s.top) - parseFloat(s.bottom);
    });
    expect(touch).toBeGreaterThanOrEqual(44);
    await dash.click();
    await expect(nav.getByRole("link", { name: "Home" })).toBeHidden();
    await dash.click();
    await expect(nav.getByRole("link", { name: "Home" })).toBeVisible();
    await page.mouse.wheel(0, 600);
    await expect(nav.getByRole("link", { name: "Home" })).toBeHidden();
    await expect(dash).toHaveAttribute("aria-expanded", "false");
  });

  test("only approved projects are published", async ({ page }) => {
    await page.goto("/");
    const slugs = await page.locator("[data-stop][data-scene=project]").evaluateAll((els) => els.map((e) => e.id));
    const approved = projects.filter((p) => p.ownerApproval).map((p) => p.slug);
    expect(slugs.length).toBeGreaterThan(0);
    for (const s of slugs) expect(approved).toContain(s);
  });
});

test.describe("Motion off", () => {
  test("follows the system setting and still reaches every stop", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await flightReady(page);
    // No launch: Begin goes straight to the first planet.
    await page.getByRole("link", { name: /Begin the journey/ }).click();
    await expect(page).toHaveURL(/\/client-systems\/$/);
    await expect.poll(() => textOpacity(page, "client-systems"), { timeout: 4000 }).toBe(1);
    await ctx.close();
  });

  test("opening a page leans in at once", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto("/client-systems/");
    await flightReady(page);
    // Once the world has drawn (software rendering stalls while it first compiles).
    await expect.poll(() => textOpacity(page, "client-systems"), ACROSS).toBe(1);
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Contact" }).click();
    const link = page.getByRole("region", { name: "Contact" }).locator("a").first();
    // Full size (about 36px here) within 300ms. With motion on, the lean takes about 0.6s to come this close.
    await expect.poll(() => link.evaluate((a) => a.getBoundingClientRect().height), { timeout: 300, intervals: [50] }).toBeGreaterThan(34);
    await ctx.close();
  });

  test("the Motion control switches it and the choice is remembered", async ({ page, isMobile }) => {
    await page.goto("/");
    await flightReady(page);
    await reachKeys(page, isMobile);
    await page.getByRole("button", { name: /Motion/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  });
});

test.describe("Keyboard and screen readers", () => {
  test("the star map opens, takes focus, and Escape returns it", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard path checked on desktop");
    await page.goto("/");
    await flightReady(page);
    const button = page.getByRole("button", { name: "Star map" });
    await button.focus();
    await page.keyboard.press("Enter");
    const map = page.getByRole("navigation", { name: "Star map" });
    await expect(map).toBeVisible();
    await expect(map).toBeFocused();
    await expect(map.getByRole("link", { name: "Home" }).locator("[aria-current=location]")).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(map).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("keyboard alone reaches MPK and its case study", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard path checked on desktop");
    await launched(page);
    await page.goto("/");
    await flightReady(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveText("Skip to content");
    await page.getByRole("button", { name: "Star map" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("navigation", { name: "Star map" }).getByRole("link", { name: MPK.title }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/mpk-fitness-club\/$/);
    // Focus follows the ship to the stop's heading, and the case study is the next stop for Tab.
    await expect(page.locator("#mpk-fitness-club").getByRole("heading", { name: MPK.title })).toBeFocused({ timeout: 8000 });
    let found = false;
    for (let i = 0; i < 10 && !found; i++) {
      await page.keyboard.press("Tab");
      found = (await page.evaluate(() => document.activeElement?.textContent ?? "")).includes("Read case study");
    }
    expect(found).toBe(true);
  });

  test("only the current stop is exposed to screen readers", async ({ page }) => {
    await page.goto("/client-systems/mpk-fitness-club/");
    await flightReady(page);
    await expect(page.locator("[aria-hidden=true] canvas")).toBeAttached();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Client Systems" })).toHaveCount(0);
  });

  test("graphics unavailable: the text version shows, with no errors", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    const errors = watchErrors(page);
    await page.goto("/client-systems/");
    await expect(page.locator("html")).not.toHaveAttribute("data-flight", "on");
    await expect(page.locator("h1")).toHaveText("Client Systems");
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("Layout", () => {
  for (const width of [390, 768, 1440, 1920]) {
    test(`no sideways scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ROUTES) {
        await page.goto(route);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
      }
    });
  }
});

test.describe("Links and pages", () => {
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

  test("case study and client site are live", async ({ request }) => {
    for (const url of [MPK.cta.href, MPK.launchURL!]) {
      const res = await request.get(url);
      expect(res.ok(), url).toBe(true);
    }
  });
});
