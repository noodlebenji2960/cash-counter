import { defineConfig, devices } from "@playwright/test";

// The tests run against the production build, served under the same path as on GitHub
// Pages when BASE_PATH says so (CI does), and at the root otherwise.
const basePath = process.env.BASE_PATH ?? "/";
// E2E_PREBUILT=1: test the build already in dist/ (the one about to be published) instead of
// making one for the tests. That build may have no analytics, so only the tests tagged
// @smoke, which do not depend on it, are meant to run against it.
const prebuilt = process.env.E2E_PREBUILT === "1";
const port = 4173;
const baseURL = `http://localhost:${port}${basePath}`;

// The phones it is used on get every test, and so does one computer. Firefox, on a computer
// only, gets the quick checks: enough to catch a break in that engine without running every
// test a fourth time. Safari's engine is covered by the iPhone. E2E_ENGINES narrows the list
// on a machine that cannot run them all (WebKit needs system libraries): "chromium,firefox".
const engines = (process.env.E2E_ENGINES ?? "chromium,firefox,webkit").split(",");
const projects = [
  { name: "chromium", engine: "chromium", use: devices["Desktop Chrome"] },
  { name: "firefox", engine: "firefox", use: devices["Desktop Firefox"], grep: /@smoke/ },
  { name: "android", engine: "chromium", use: devices["Pixel 7"] },
  { name: "iphone", engine: "webkit", use: devices["iPhone 14"] },
].filter((project) => engines.includes(project.engine));

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    locale: "en-GB",
    trace: "on-first-retry",
  },
  // CI machines have four cores: four tests at a time.
  workers: process.env.CI ? 4 : undefined,
  projects: projects.map(({ name, use, grep }) => ({ name, use, grep })),
  webServer: {
    command: `${prebuilt ? "" : "npm run build && "}npm run preview -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      BASE_PATH: basePath,
      // A made-up id switches the analytics code on; e2e/fixtures.ts keeps every request to
      // Google inside the test, so nothing is ever reported.
      ...(prebuilt ? {} : { VITE_GA_MEASUREMENT_ID: "G-E2E0000000" }),
    },
  },
});
