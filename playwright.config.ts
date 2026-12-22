import { defineConfig } from "@playwright/test";

/**
 * End-to-end checks for the flight and its text version. Runs against the static build.
 *   npm run build && npm test
 * Uses the installed Google Chrome, so no browser download is needed.
 */
export default defineConfig({
  testDir: "tests",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4174",
    channel: "chrome",
  },
  webServer: {
    command: "python3 -m http.server 4174 --directory out",
    url: "http://localhost:4174/",
    reuseExistingServer: true,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
