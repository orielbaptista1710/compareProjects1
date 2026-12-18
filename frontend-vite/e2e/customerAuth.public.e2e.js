// Customer auth E2E.
//
// 1. Accessibility: axe on /customer-login (the main page of this flow). Runs
//    on the dev server alone, no backend needed.
// 2. Critical path: sign up -> profile -> fresh browser -> log in -> profile.
//    Needs the real login path: the Firebase Auth emulator + a local backend
//    (decision 6). Skips itself until E2E_FIREBASE_EMULATOR=1 is set.
//
//    TODO: the app is not wired to the emulator yet (no connectAuthEmulator in
//    src/config/firebase.js, no FIREBASE_AUTH_EMULATOR_HOST for the backend).
//    Until it is, this test cannot pass. Either way, blockRealFirebase() makes
//    sure it can never create an account in a real Firebase project, even
//    when E2E_BASE_URL points at staging or production.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

// Real Firebase Auth hosts. The emulator serves the same paths from localhost,
// so matching on the hostname blocks only the real service.
const REAL_FIREBASE_AUTH = new Set(["identitytoolkit.googleapis.com", "securetoken.googleapis.com"]);

// Aborts every request to real Firebase Auth in this browser context and
// returns the list of blocked URLs, so the test can fail with a clear reason.
async function blockRealFirebase(context) {
  const blocked = [];
  await context.route(
    (url) => REAL_FIREBASE_AUTH.has(url.hostname),
    (route) => {
      blocked.push(route.request().url().split("?")[0]); // drop ?key=...
      return route.abort();
    }
  );
  return blocked;
}

function expectNoRealFirebase(blocked) {
  expect(blocked, "The app called real Firebase Auth. Start it against the Auth emulator.").toEqual([]);
}

test("customer login page has no critical or serious axe violations", async ({ page }, testInfo) => {
  await page.goto("/customer-login");
  await expect(page.getByLabel("Email Address")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });

  const blocking = results.violations
    .filter((v) => v.impact === "critical" || v.impact === "serious")
    .map((v) => `${v.impact}: ${v.id} (${v.nodes.length} nodes) ${v.help}`);
  expect(blocking).toEqual([]);
});

test.describe("critical path (Firebase emulator)", () => {
  test.skip(!process.env.E2E_FIREBASE_EMULATOR, "set E2E_FIREBASE_EMULATOR=1 with the Auth emulator and backend running");

  test("a new customer signs up, lands on their profile, and can log in again", async ({ page, browser }) => {
    const id = Date.now();
    const email = `e2e-customer-${id}@example.com`;
    // Random per run: a throwaway emulator account, so nothing fixed lives in the code.
    const password = `E2e-${randomUUID()}`;
    const name = `E2E Customer ${id}`;
    const blocked = await blockRealFirebase(page.context());

    // Sign up
    await page.goto("/customer-signup");
    await page.getByLabel("Full Name").fill(name);
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("WhatsApp Number").fill(String(9000000000 + (id % 999999999)).slice(0, 10));
    // exact: a substring match would also hit the "Show ... password" buttons.
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm Password", { exact: true }).fill(password);
    await page.getByLabel(/individual property owner/i).check();
    await page.getByRole("button", { name: /^sign up$/i }).click();

    // A blocked request makes signup hang, so check the guard first: the
    // reason is then "called real Firebase", not a 60s URL timeout.
    await page.waitForTimeout(2_000);
    expectNoRealFirebase(blocked);

    // Generous timeout: the first request may hit a cold backend.
    await expect(page).toHaveURL(/\/customer-profile/, { timeout: 60_000 });
    await expect(page.getByText(name).first()).toBeVisible();

    // Fresh browser (no Firebase session): log in with the same account
    const context = await browser.newContext();
    try {
      const freshBlocked = await blockRealFirebase(context);
      const fresh = await context.newPage();
      await fresh.goto("/customer-login");
      await fresh.getByLabel("Email Address").fill(email);
      // exact: a substring match would also hit the "Show password" button.
      await fresh.getByLabel("Password", { exact: true }).fill(password);
      await fresh.getByRole("button", { name: /^login$/i }).click();

      await expect(fresh).toHaveURL(/\/customer-profile/, { timeout: 60_000 });
      await expect(fresh.getByText(name).first()).toBeVisible();
      expectNoRealFirebase(freshBlocked);
    } finally {
      await context.close();
    }
  });
});
