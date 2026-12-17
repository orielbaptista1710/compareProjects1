// Starts logged in as a developer via the saved storageState (no login here).
import { test, expect } from "@playwright/test";

test("saved login reaches the developer dashboard", async ({ page }) => {
  test.skip(
    !process.env.E2E_DEV_USERNAME || !process.env.E2E_DEV_PASSWORD,
    "E2E_DEV_USERNAME / E2E_DEV_PASSWORD not set"
  );
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard/);
});
