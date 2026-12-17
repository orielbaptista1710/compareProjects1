// frontend-vite/playwright.config.js
//
// E2E against a local Vite dev server. Files are named *.e2e.js so Vitest
// (which matches *.spec.*) never tries to run them.
//
// Projects:
//   setup      logs in once as a developer and saves the cookie to e2e/.auth/developer.json
//   public     no login; runs on its own
//   developer  starts from that saved login (storageState), so no test re-logs in
//
// The developer login needs a backend on :5000 (Vite proxies /api to it) and
// E2E_DEV_USERNAME / E2E_DEV_PASSWORD. Without them, `setup` and the developer
// tests skip; the public tests still run.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 5173);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;
const DEVELOPER_STATE = "e2e/.auth/developer.json";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.js",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "setup", testMatch: "**/*.setup.e2e.js" },
    {
      name: "public",
      testMatch: "**/*.public.e2e.js",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "developer",
      testMatch: "**/*.developer.e2e.js",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: DEVELOPER_STATE },
    },
  ],
  // Skipped when E2E_BASE_URL points at an already-running site.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Dummy Firebase values are enough to boot the SPA; real ones override.
        env: {
          VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY || "dummy-api-key",
          VITE_FIREBASE_AUTH_DOMAIN: process.env.VITE_FIREBASE_AUTH_DOMAIN || "dummy.firebaseapp.com",
          VITE_FIREBASE_PROJECT_ID: process.env.VITE_FIREBASE_PROJECT_ID || "dummy-project",
          VITE_FIREBASE_STORAGE_BUCKET: process.env.VITE_FIREBASE_STORAGE_BUCKET || "dummy.appspot.com",
          VITE_FIREBASE_MESSAGING_SENDER_ID: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
          VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID || "1:000000000000:web:dummy",
        },
      },
});
