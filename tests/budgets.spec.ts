import { statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import list from "../src/flight/assets.json";

/**
 * The loading budgets (src/flight/assets.json), measured on the production
 * build: what a visitor downloads before the journey can start, and each
 * world's files. The desktop project loads the computer copies; the phone
 * project, the phone copies.
 */
type Tier = keyof typeof list.budgets.start;
const tierOf = (isMobile: boolean): Tier => (isMobile ? "phone" : "computer");
const extensions: Record<string, string> = list.extensions;
const MB = (bytes: number) => `${(bytes / 1e6).toFixed(2)} MB`;

test("before the journey can start, the download stays within budget", async ({ page, isMobile }) => {
  const tier = tierOf(isMobile);
  const sizes = new Map<string, number>();
  page.on("requestfinished", async (request) => {
    // Worlds load in the background and have budgets of their own.
    if (request.url().includes("/worlds/")) return;
    sizes.set(request.url(), (await request.sizes()).responseBodySize);
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-flight-ready", "");
  await page.waitForLoadState("networkidle");
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);
  console.log(`start (${tier}): ${MB(total)} of ${MB(list.budgets.start[tier])}`);
  expect(total).toBeLessThanOrEqual(list.budgets.start[tier]);
});

for (const [world, entries] of Object.entries(list.worlds)) {
  test(`${world}'s files stay within the world budget`, async ({ isMobile }) => {
    const tier = tierOf(isMobile);
    const total = entries.reduce((sum, e) => {
      const file = list.files.replace("{world}", world).replace("{name}", e.name).replace("{tier}", tier).replace("{ext}", extensions[e.kind] ?? extensions.other);
      return sum + statSync(`out${file}`).size;
    }, 0);
    console.log(`${world} (${tier}): ${MB(total)} of ${MB(list.budgets.world[tier])}`);
    expect(total).toBeLessThanOrEqual(list.budgets.world[tier]);
  });
}
