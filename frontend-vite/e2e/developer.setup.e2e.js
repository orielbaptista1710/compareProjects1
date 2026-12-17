// Logs in once as a developer and saves the session (the JWT cookie) so the
// "developer" project's tests start already logged in.
import { test as setup, expect } from "@playwright/test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const STATE = "e2e/.auth/developer.json";

setup("log in as developer", async ({ page }) => {
  const username = process.env.E2E_DEV_USERNAME;
  const password = process.env.E2E_DEV_PASSWORD;
  mkdirSync("e2e/.auth", { recursive: true });
  // Never reuse a session from an earlier run: if this login fails, no old
  // cookie should be left behind for a later run to pick up.
  rmSync(STATE, { force: true });
  if (!username || !password) {
    // The developer project loads this file, so it must exist even when we skip.
    writeFileSync(STATE, JSON.stringify({ cookies: [], origins: [] }));
    setup.skip(true, "E2E_DEV_USERNAME / E2E_DEV_PASSWORD not set");
  }

  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.locator("#devlogin-password").fill(password);
  await page.getByRole("button", { name: /log ?in|sign ?in/i }).click();
  await expect(page).toHaveURL(/\/(dashboard|admin)/);

  await page.context().storageState({ path: STATE });
});
