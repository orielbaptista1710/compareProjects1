// Home page search bar → /properties: the critical path for the MainSearchBar
// flow, plus an axe scan of the search card with the location list open.
//
// The API is mocked with page.route, as in properties.public.e2e.js, so this
// needs no backend or database.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { skipFirstVisitPopups } from "./popups.js";

const BANER = { type: "locality", label: "Baner, Pune", city: "Pune", localities: ["Baner"] };

async function mockApi(page) {
  await skipFirstVisitPopups(page);
  const listRequests = [];
  // Anything else the pages load (featured, recent, news…) gets an empty
  // answer. Matched on the path so Vite's own /src/api/*.js files pass through.
  await page.route((url) => url.pathname.startsWith("/api/"), (route) => route.fulfill({ json: [] }));
  await page.route(/\/api\/locations\/search/, (route) => route.fulfill({ json: { results: [BANER] } }));
  await page.route(/\/api\/properties\/filters/, (route) =>
    route.fulfill({ json: { cities: ["Pune"], propertyTypeOptions: [], amenitiesOptions: [] } })
  );
  await page.route(/\/api\/properties\/localities\//, (route) =>
    route.fulfill({ json: { localities: ["Baner"] } })
  );
  await page.route(/\/api\/properties\?/, (route) => {
    listRequests.push(new URL(route.request().url()));
    return route.fulfill({ json: { data: [], totalProperties: 0, totalProjects: 0, page: 1, totalPages: 1 } });
  });
  return listRequests;
}

const locationBox = (page) => page.getByRole("combobox", { name: "Search location" });

test("shopper picks a locality and BHK on the home page and lands on matching listings", async ({ page }) => {
  const listRequests = await mockApi(page);
  await page.goto("/");

  await locationBox(page).fill("ban");
  await page.getByRole("option", { name: /Baner/ }).click();
  await page.getByRole("button", { name: /Property type/ }).click();
  await page.getByRole("button", { name: "BHK", exact: true }).click();
  await page.getByRole("button", { name: "2 BHK", exact: true }).click();
  await page.locator(".mainsearch-row").getByRole("button", { name: "Search", exact: true }).click();

  await expect(page).toHaveURL(/\/properties\?/);
  // "Buy" is the tab that is on by default
  const expected = { intent: "buy", city: "Pune", locality: "Baner", bhk: "2" };
  const pageParams = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries(expected)) expect(pageParams.get(key), key).toBe(value);

  // The listings page asked the API for the same filters. Polled: Home's gallery
  // calls the same endpoint first.
  await expect.poll(() => Object.fromEntries(listRequests.at(-1)?.searchParams ?? [])).toMatchObject(expected);
});

test("axe: home search has no critical accessibility violations", async ({ page }, testInfo) => {
  await mockApi(page);
  await page.goto("/");
  await locationBox(page).fill("ban");
  await expect(page.getByRole("option", { name: /Baner/ })).toBeVisible();

  const results = await new AxeBuilder({ page })
    .include(".mainsearch-bar")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();

  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  // Same gate as the other specs: critical fails, the rest is reported.
  expect(results.violations.filter((v) => v.impact === "critical")).toEqual([]);
});
