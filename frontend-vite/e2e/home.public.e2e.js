// Proves the E2E harness (dev server + browser) and the axe wiring. Not a
// feature test.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("home page loads", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/.+/);
  await expect(page.locator("#root")).not.toBeEmpty();
});

test("axe runs on the login page (reports, does not yet gate)", async ({ page }, testInfo) => {
  await page.goto("/login");
  await expect(page.getByLabel("Username")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  // Attach the full report so a human can read it, then only fail on the
  // worst class. Tighten to serious once the existing issues are fixed.
  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  expect(results.violations.filter((v) => v.impact === "critical")).toEqual([]);
});
