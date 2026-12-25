/**
 * Captures the 3D view at each stop for the social preview images, into
 * src/og/scenes/<stop>.jpg. The window is wider than the image, which keeps
 * its left part: the console stands to the right, clear of the image's words.
 * Run against a served build, in a visible Chrome so the real graphics card
 * renders it:
 *
 *   npm run build && npx serve out -l 4173
 *   node scripts/capture-social.mjs [http://localhost:4173]
 */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:4173";
const out = new URL("../src/og/scenes/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 1720, height: 630 } });
await page.addInitScript(() => sessionStorage.setItem("dv-launched", "1"));

// Every stop with a page of its own, read from the built home page.
await page.goto(base + "/");
const pages = await page.$$eval('nav[aria-label="Star map"] a[data-fly]', (links) =>
  links.filter((a) => !a.getAttribute("href").includes("#")).map((a) => ({ key: a.dataset.fly, href: a.getAttribute("href") })),
);
for (const { key, href } of pages) {
  await page.goto(base + href);
  await page.waitForSelector("html[data-flight-ready]", { timeout: 30000 });
  await page.addStyleTag({ content: 'html { scrollbar-width: none; }' });
  // Arrived (after any wait in the clouds while the world's files load), then settled.
  await page.waitForFunction((k) => Number(getComputedStyle(document.querySelector(`#${k} [data-card]`)).opacity) > 0.9, key, { timeout: 90000 });
  // A planet shows its real maps once its world's files are in.
  await page.waitForLoadState("networkidle");
  // Decoding and fading the maps in takes a few seconds more.
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}${key}.jpg`, type: "jpeg", quality: 82, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log(key, href);
}
await browser.close();
