// Developer auth: the one critical path, plus an accessibility check of /login.
//
// "public" project: starts logged out, so it exercises the real login form.
// The critical path needs a backend on :5000 and E2E_DEV_USERNAME /
// E2E_DEV_PASSWORD (a developer account, not an admin); without them it skips.
// The axe check needs only the Vite dev server.
//
// Note: authLimiter allows 10 logins per IP per 15 min and counts successful
// ones, so running this repeatedly against one backend will start to 429.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const username = process.env.E2E_DEV_USERNAME;
const password = process.env.E2E_DEV_PASSWORD;

test("developer signs in, sees their listings, signs out, and the session is gone", async ({ page }) => {
  test.skip(!username || !password, "E2E_DEV_USERNAME / E2E_DEV_PASSWORD not set");

  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.locator("#devlogin-password").fill(password);

  const myListings = page.waitForResponse((r) => r.url().includes("/api/properties/my-properties"));
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await myListings).status()).toBe(200);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  // The cookie is really cleared: the guard sends us back to /login
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("the developer login page has no WCAG 2.1 A/AA violations", async ({ page }) => {
  // TODO(fix #F6): known-broken. axe reports label-content-name-mismatch
  // (serious) on the site-wide disclaimer banner's "OK, Got it" button
  // (shared/Documents/Disclaimer.jsx:48, aria-label="Dismiss disclaimer").
  // Remove this line once that's fixed.
  test.fail();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Developer sign in" })).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  // Readable failure: rule id, impact, and the first offending selector
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes[0]?.target.join(" ")}`);
  expect(summary).toEqual([]);
});
