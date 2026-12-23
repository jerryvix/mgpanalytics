/**
 * Onboarding tests (D-143): the web app in public/app, at iPhone size, with Supabase faked in the
 * browser (e2e/fake-supabase.ts). Run with `npm run e2e`. They run on every pull request too.
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = 5810;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    baseURL: `http://localhost:${PORT}`,
    colorScheme: "dark",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
  },
  webServer: { command: `node e2e/serve.mjs ${PORT}`, port: PORT, reuseExistingServer: !process.env.CI },
});
