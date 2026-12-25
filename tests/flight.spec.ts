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

/** On phones, turns the pilot to a side of the console. On desktop all of it is in view. */
async function look(page: Page, isMobile: boolean, side: "left" | "right") {
  if (!isMobile) return;
  await page.getByRole("button", { name: `Look ${side}:` }).click();
  await expect(page.locator("[data-facing]")).toHaveAttribute("data-facing", side);
}

/** A key on the console. */
const consoleKey = (page: Page, name: RegExp | string) => page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name });

/** The opacity the flight gives a stop's text. */
function textOpacity(page: Page, key: string) {
  return page.locator(`#${key} [data-card]`).evaluate((el) => Number(getComputedStyle(el).opacity));
}

/** Scrolls to a stop's dwell and waits for the flight to settle there. */
/** Flying the whole route passes every world, and software rendering compiles each one's shaders on the way. */
const ACROSS = { timeout: 15000 };

/** One finger drawn across the screen. */
async function swipe(page: Page, [x0, y0]: number[], [x1, y1]: number[]) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", [{ x: x0, y: y0 }]);
  for (let i = 1; i <= 10; i++) await touch("touchMove", [{ x: x0 + ((x1 - x0) * i) / 10, y: y0 + ((y1 - y0) * i) / 10 }]);
  await touch("touchEnd", []);
}

async function scrollToStop(page: Page, key: string) {
  await page.locator(`#${key}`).evaluate((el) => window.scrollTo(0, (el as HTMLElement).offsetTop + 20));
  await expect.poll(() => textOpacity(page, key), ACROSS).toBeGreaterThan(0.9);
}

test.describe("Text version: without JavaScript every page is complete", () => {
  test.use({ javaScriptEnabled: false });

  test("a project's details follow its card", async ({ page }) => {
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
    await expect(page.getByRole("heading", { name: "Work with DV Labs" })).toBeVisible();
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
    // It waits in the clouds until the world's files are in, then comes down.
    await expect.poll(() => textOpacity(page, "mpk-fitness-club"), ACROSS).toBeGreaterThan(0.9);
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

  test("choosing a destination adds history; back, forward and refresh restore the place", async ({ page }) => {
    // Three flights across the whole route.
    test.setTimeout(60000);
    await launched(page);
    await page.goto("/");
    await flightReady(page);
    await page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: "Star map" }).click();
    // On desktop the map runs to several screen pages; choosing by keyboard turns to the right one.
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

  test("Home is always available and flies home", async ({ page }) => {
    await launched(page);
    await page.goto("/client-systems/");
    await flightReady(page);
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
    const key = page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: /^Sound/, includeHidden: true });
    await expect(key).toHaveAttribute("aria-pressed", "false");
    expect(await made()).toBe(0);
    const sound = consoleKey(page, /^Sound/);
    await look(page, isMobile, "left");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    expect(await made()).toBe(1);
    await page.reload();
    await flightReady(page);
    await expect(key).toHaveAttribute("aria-pressed", "true");
  });

  test("Contact opens on the main screen, takes focus, and Escape hands it back", async ({ page }) => {
    await page.goto("/");
    await flightReady(page);
    const key = page.getByRole("navigation", { name: "Cockpit", includeHidden: true }).getByRole("button", { name: "Contact", includeHidden: true });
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
    await expect(key).toBeFocused();
    await expect(key).toHaveAttribute("aria-expanded", "false");
  });

  test("pressing a page's key again closes it, and so does flying on", async ({ page, isMobile }) => {
    test.skip(isMobile, "Phones have no wheel; Close and Back are tested below");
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

  test("Details opens over the stop's card on the main display, and leans in", async ({ page, isMobile }) => {
    test.skip(isMobile, "Phones: see the display test");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    const details = page.locator(`#details-${MPK.slug}`);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    await expect(details).toBeHidden();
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
    test.skip(isMobile, "Phones: see the console tests");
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

  test("the course slider shows where the ship is, and flies it where it is set", async ({ page, isMobile }) => {
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const course = page.getByRole("slider", { name: "Course" });
    await expect(course).toHaveAttribute("aria-valuetext", MPK.title);
    // By key, one stop at a time.
    await course.focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => textOpacity(page, "client-systems"), ACROSS).toBeGreaterThan(0.9);
    await expect(page).toHaveURL(/\/client-systems\/$/);
    // By hand: held over a stop it names it, and the ship leaves once it is let go.
    const box = (await course.boundingBox())!;
    if (isMobile) expect(box.height).toBeGreaterThanOrEqual(44);
    const last = STOPS.length - 1;
    const x = (stop: number) => box.x + 11 + ((box.width - 22) * stop) / last;
    const y = box.y + box.height / 2;
    await page.mouse.move(x(1), y);
    await page.mouse.down();
    await page.mouse.move(x(last - 1), y, { steps: 5 });
    await expect(course).toHaveAttribute("aria-valuetext", "About Derrick");
    await expect(page).toHaveURL(/\/client-systems\/$/);
    await page.mouse.up();
    await expect.poll(() => textOpacity(page, "derrick"), ACROSS).toBeGreaterThan(0.9);
  });

  test("the throttle starts at Cruise, and the choice is remembered", async ({ page }) => {
    await page.goto("/about/");
    await flightReady(page);
    const throttle = page.getByRole("slider", { name: "Flight speed" });
    await expect(throttle).toHaveAttribute("aria-valuetext", "Cruise");
    await throttle.focus();
    await page.keyboard.press("ArrowUp");
    await expect(throttle).toHaveAttribute("aria-valuetext", "Fast");
    await page.reload();
    await flightReady(page);
    await expect(throttle).toHaveAttribute("aria-valuetext", "Fast");
  });

  test("choosing a stop on the star-map dial flies there", async ({ page, isMobile }) => {
    await launched(page);
    await page.goto("/about/");
    await flightReady(page);
    await look(page, isMobile, "right");
    const stop = page.locator(`[data-surface=dial] a[data-fly="${MPK.slug}"]`);
    await stop.click();
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
  });

  test("phones: each part of the console shows its own keys, 44px or more, with labels 12px or more", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop shows every key at once");
    await launched(page);
    await page.goto("/client-systems/");
    await flightReady(page);
    const inView = async () => {
      const keys = await page.getByRole("navigation", { name: "Cockpit" }).getByRole("listitem").evaluateAll((all) =>
        all.map((li) => {
          const r = li.getBoundingClientRect();
          return { name: li.textContent!, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, font: parseFloat(getComputedStyle(li.querySelector("a, button")!).fontSize) };
        }),
      );
      return keys.filter((k) => k.w > 0 && k.left >= 0 && k.right <= 390 && k.top >= 0 && k.bottom <= 844);
    };
    const shows = async (names: RegExp[]) => {
      // Part-way through a turn, keys of two parts may be in view.
      await expect.poll(async () => (await inView()).map((k) => k.name), ACROSS).toEqual(names.map((name) => expect.stringMatching(name)));
      for (const k of await inView()) {
        expect(Math.min(k.w, k.h), k.name).toBeGreaterThanOrEqual(44);
        expect(k.font, k.name).toBeGreaterThanOrEqual(12);
      }
    };
    await shows([/Home/, /Star map/, /Contact/]);
    await look(page, isMobile, "left");
    await shows([/^Motion/, /^Gyro/, /^Sound/]);
    await page.getByRole("button", { name: "Look right:" }).click();
    await look(page, isMobile, "right");
    await shows([/About/, /Credits/]);
  });

  test("phones: a sideways swipe looks around, and an upward one flies", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop shows the whole console");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const facing = page.locator("[data-facing]");
    const y = () => page.evaluate(() => scrollY);
    const before = await y();
    await swipe(page, [300, 200], [90, 206]);
    await expect(facing).toHaveAttribute("data-facing", "right");
    await swipe(page, [90, 120], [300, 126]);
    await expect(facing).toHaveAttribute("data-facing", "center");
    await swipe(page, [90, 120], [300, 126]);
    await expect(facing).toHaveAttribute("data-facing", "left");
    expect(await y()).toBe(before);
    await swipe(page, [200, 300], [206, 120]);
    await expect.poll(y).toBeGreaterThan(before);
  });

  test("phones: turning the phone looks around, a small shake does not, and Motion off stops it", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop shows the whole console");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const cdp = await page.context().newCDPSession(page);
    const hold = (alpha: number, beta = 50) => cdp.send("DeviceOrientation.setDeviceOrientationOverride", { alpha, beta, gamma: 0 });
    const facing = page.locator("[data-facing]");
    const card = () => page.locator(`#${MPK.slug} [data-card]`).evaluate((el) => el.getBoundingClientRect().left);
    await hold(100);
    await page.waitForTimeout(500);
    const still = await card();
    await hold(103, 52);
    await page.waitForTimeout(500);
    expect(Math.abs((await card()) - still)).toBeLessThan(12);
    // To the left, and back.
    await hold(130);
    await expect(facing).toHaveAttribute("data-facing", "left");
    await hold(100);
    await expect(facing).toHaveAttribute("data-facing", "center");
    await page.getByRole("button", { name: "Look left:" }).click();
    await expect(facing).toHaveAttribute("data-facing", "left");
    await consoleKey(page, /^Motion/).click();
    await page.getByRole("button", { name: "Look right:" }).click();
    await expect(facing).toHaveAttribute("data-facing", "center");
    await hold(160);
    await page.waitForTimeout(500);
    await expect(facing).toHaveAttribute("data-facing", "center");
  });

  test("phones: the Gyro key turns tilting off and on, and is remembered; swiping still looks around", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop has no Gyro key");
    await launched(page);
    await page.goto("/about/");
    await flightReady(page);
    const cdp = await page.context().newCDPSession(page);
    const hold = (alpha: number) => cdp.send("DeviceOrientation.setDeviceOrientationOverride", { alpha, beta: 50, gamma: 0 });
    const facing = page.locator("[data-facing]");
    const gyro = consoleKey(page, /^Gyro/);
    await hold(100);
    await look(page, isMobile, "left");
    await expect(gyro).toHaveText("Gyro on");
    await gyro.click();
    await expect(gyro).toHaveText("Gyro off");
    // Motion is a setting of its own.
    await expect(consoleKey(page, /^Motion/)).toHaveText("Motion on");
    await page.reload();
    await flightReady(page);
    await expect(gyro).toHaveText("Gyro off");
    await hold(100);
    await page.waitForTimeout(300);
    await hold(140);
    await page.waitForTimeout(700);
    await expect(facing).toHaveAttribute("data-facing", "center");
    await swipe(page, [90, 120], [300, 126]);
    await expect(facing).toHaveAttribute("data-facing", "left");
    // On again: however the phone is held now is straight ahead.
    await gyro.click();
    await expect(gyro).toHaveText("Gyro on");
    await expect(facing).toHaveAttribute("data-facing", "left");
    await hold(110);
    await expect(facing).toHaveAttribute("data-facing", "center");
  });

  test("phones: an iPhone asks once, on a tap; declined, the Gyro key shows off, and turning it on asks again", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop has no Gyro key");
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number; answer: string };
      Object.assign(w, { asked: 0, answer: "denied" });
      Object.assign(DeviceOrientationEvent, { requestPermission: async () => (w.asked++, w.answer) });
    });
    await launched(page);
    await page.goto("/about/");
    await flightReady(page);
    const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
    const gyro = consoleKey(page, /^Gyro/);
    expect(await asked()).toBe(0);
    await look(page, isMobile, "left");
    await expect(gyro).toHaveText("Gyro off");
    expect(await asked()).toBe(1);
    await page.evaluate(() => ((window as unknown as { answer: string }).answer = "granted"));
    await gyro.click();
    await expect(gyro).toHaveText("Gyro on");
    expect(await asked()).toBe(2);
    await page.getByRole("button", { name: "Look right:" }).click();
    expect(await asked()).toBe(2);
  });

  test("phones: turning the phone sideways and back keeps the ship at its stop, or on its way", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phones turn");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    for (const [width, height, layout] of [[844, 390, "sideways"], [390, 844, "upright"]] as const) {
      await page.setViewportSize({ width, height });
      await expect(page.locator("html")).toHaveAttribute("data-layout", layout);
      await page.waitForTimeout(600);
      expect(await textOpacity(page, MPK.slug)).toBe(1);
      await expect(page).toHaveURL(new RegExp(`${MPK_PATH}$`));
    }
    // Turned mid-flight, it still arrives.
    await look(page, isMobile, "right");
    await page.locator('[data-surface=dial] a[data-fly="derrick"]').click();
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => textOpacity(page, "derrick"), ACROSS).toBeGreaterThan(0.9);
    await expect(page).toHaveURL(/\/about\/$/);
  });

  test("phones: a page opens on the display; Close and Back each close it without moving the ship", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop: see the key tests");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const y = await page.evaluate(() => scrollY);
    const key = consoleKey(page, "Star map");
    const map = page.getByRole("navigation", { name: "Star map" });
    await key.click();
    await expect(map).toBeFocused();
    // On the console's display: the window above and the keys below stay in view.
    const box = (await page.locator("[data-page]").filter({ has: map }).boundingBox())!;
    expect(box.y).toBeGreaterThan(844 * 0.35);
    expect(box.y + box.height).toBeLessThan((await key.boundingBox())!.y);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(map).toBeHidden();
    await expect(key).toBeFocused();
    await key.click();
    await expect(map).toBeVisible();
    await page.goBack();
    await expect(map).toBeHidden();
    expect(new URL(page.url()).pathname).toBe(MPK_PATH.split("#")[0]);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  });

  test("phones: Details puts the whole story on the display", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Desktop: see the main display test");
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const details = page.locator(`#details-${MPK.slug}`);
    await expect(details).toBeHidden();
    await page.locator(`#${MPK.slug}`).getByRole("button", { name: "Details" }).click();
    await expect(details).toBeFocused();
    // Read by scrolling the display.
    await expect(details.getByText(MPK.problem!)).toBeVisible();
    await details.getByRole("link", { name: /Visit the live site/ }).scrollIntoViewIfNeeded();
    await expect(details.getByRole("link", { name: /Visit the live site/ })).toBeInViewport();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(details).toBeHidden();
  });

  for (const [name, viewport] of [
    ["upright 360×640", { width: 360, height: 640 }],
    ["upright in Safari 390×664", { width: 390, height: 664 }],
    ["upright 430×932", { width: 430, height: 932 }],
    ["upright tablet 768×1024", { width: 768, height: 1024 }],
    ["sideways 844×390", { width: 844, height: 390 }],
  ] as const) {
    test(`phones, ${name}: every stop's text fits the display, and the console fits the screen`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "Phone layouts");
      test.setTimeout(90000);
      await page.setViewportSize(viewport);
      await launched(page);
      for (const { key, href } of STOPS) {
        await page.goto(href);
        await flightReady(page);
        await expect.poll(() => textOpacity(page, key), ACROSS).toBeGreaterThan(0.9);
        const contact = page.locator("[data-surface=key-contact]");
        await expect.poll(() => contact.evaluate((n) => n.getBoundingClientRect().height), ACROSS).toBeGreaterThan(0);
        const keys = await contact.evaluate((n) => n.getBoundingClientRect().toJSON());
        expect(keys.right, key).toBeLessThanOrEqual(viewport.width);
        expect(keys.bottom, key).toBeLessThanOrEqual(viewport.height);
        const card = await page.locator(`#${key} [data-card]`).evaluate((el) => {
          const texts = [...el.querySelectorAll<HTMLElement>("h1, h2, p, a, button")].filter((e) => e.getClientRects().length);
          // In the card's own flat pixels, before the console's lean.
          return {
            ...el.getBoundingClientRect().toJSON(),
            over: Math.max(el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth),
            clipped: texts.filter((e) => getComputedStyle(e).overflow === "hidden" && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
          };
        });
        expect(card.over, `${key} needs no scrolling`).toBeLessThanOrEqual(1);
        expect(card.clipped, `${key} shows its text in full`).toEqual([]);
        expect(card.left, key).toBeGreaterThanOrEqual(0);
        expect(card.right, key).toBeLessThanOrEqual(viewport.width);
        expect(card.bottom, `${key} clear of the keys`).toBeLessThanOrEqual(keys.top + 1);
      }
    });
  }

  test("a small laptop, 1280×720: every stop's text stays on screen, clear of the dashboard keys, with no sideways scroll", async ({ page, isMobile }) => {
    test.skip(isMobile, "The desktop cockpit");
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await launched(page);
    for (const stop of STOPS) {
      await page.goto(stop.href);
      await flightReady(page);
      await expect.poll(() => textOpacity(page, stop.key), ACROSS).toBeGreaterThan(0.9);
      // The keys have no size until the cockpit has placed them.
      const key = page.locator("[data-surface=key-home]");
      await expect.poll(() => key.evaluate((n) => n.getBoundingClientRect().height), ACROSS).toBeGreaterThan(0);
      const keys = await key.evaluate((n) => n.getBoundingClientRect().toJSON());
      const box = await page.locator(`#${stop.key} [data-card]`).evaluate((el) => el.getBoundingClientRect().toJSON());
      // The card holds all of its text and buttons.
      expect(await page.locator(`#${stop.key} [data-card]`).evaluate((el) => {
        const c = el.getBoundingClientRect();
        return [...el.querySelectorAll("h1, h2, p, a, button")].filter((e) => e.getClientRects().length).every((e) => {
          const r = e.getBoundingClientRect();
          return r.top >= c.top - 2 && r.bottom <= c.bottom + 2 && r.left >= c.left - 12 && r.right <= c.right + 12;
        });
      }), `${stop.key} fits its card`).toBe(true);
      expect(await page.locator(`#${stop.key} [data-card] :is(h1, h2)`).evaluate((h) => h.scrollWidth - h.clientWidth), `${stop.key}'s title fits its column`).toBeLessThanOrEqual(1);
      expect(box.left, stop.key).toBeGreaterThanOrEqual(0);
      expect(box.top, stop.key).toBeGreaterThanOrEqual(0);
      expect(box.right, stop.key).toBeLessThanOrEqual(1280);
      expect(box.bottom, `${stop.key} clear of the keys`).toBeLessThanOrEqual(keys.top + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), stop.key).toBeLessThanOrEqual(1280);
    }
  });

  test("phones: a world's files load before arrival, are freed once the ship leaves, and load again on return", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Computers keep the worlds they load");
    test.setTimeout(90000);
    const errors = watchErrors(page);
    let fetched = 0;
    page.on("request", (r) => r.url().includes("/worlds/client-systems/towers.phone.") && fetched++);
    await launched(page);
    await page.goto(MPK_PATH);
    await flightReady(page);
    await expect.poll(() => textOpacity(page, MPK.slug), ACROSS).toBeGreaterThan(0.9);
    const fly = async (label: string, key: string) => {
      await page.getByRole("navigation", { name: "Cockpit" }).getByRole("button", { name: "Star map" }).click();
      await page.getByRole("navigation", { name: "Star map" }).getByRole("link", { name: label, exact: true }).click();
      await expect.poll(() => textOpacity(page, key), ACROSS).toBeGreaterThan(0.9);
    };
    await fly("About Derrick", "derrick");
    await fly(MPK.title, MPK.slug);
    expect(fetched).toBe(2);
    expect(errors).toEqual([]);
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
    // At the sun, where no world's files are loading and building (which stalls a frame or two once).
    await page.goto("/about/");
    await flightReady(page);
    await expect.poll(() => textOpacity(page, "derrick"), ACROSS).toBe(1);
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
    await look(page, isMobile, "left");
    await consoleKey(page, /^Motion/).click();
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
    // (After any wait in the clouds while the world's files load.)
    await expect(page.locator("#mpk-fitness-club").getByRole("heading", { name: MPK.title })).toBeFocused(ACROSS);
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
    // Once the ship has arrived: like any flight, a wait in the clouds shows no stop.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1, ACROSS);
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
