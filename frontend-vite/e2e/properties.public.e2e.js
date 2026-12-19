// /properties — the critical shopper path, plus an axe scan of the page.
//
// The API is mocked with page.route, so this needs no backend or database:
// it tests what the browser does with the responses (URL → request → cards →
// property page), not the backend (covered by the backend fakeTests).
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const CARD = {
  _id: "64b000000000000000000001",
  title: "Sea View Heights",
  projectName: "Sea View Heights",
  developerName: "Test Developer",
  listedBy: "developer",
  city: "Pune",
  locality: "Baner",
  propertyType: "Apartment",
  possessionStatus: "Ready to Move",
  minPrice: 8_500_000,
  maxPrice: 8_500_000,
  bhkList: [2],
  units: [{ _id: "64b000000000000000000001", bhk: 2, price: 8_500_000, area: { value: 950, unit: "sqft" } }],
  metadata: { analytics: { popularityScore: 0 } },
};

async function mockApi(page) {
  const listRequests = [];
  await page.route(/\/api\/properties\/filters/, (route) =>
    route.fulfill({ json: { cities: ["Pune"], propertyTypeOptions: ["Apartment"], amenitiesOptions: [] } })
  );
  await page.route(/\/api\/properties\/localities\//, (route) =>
    route.fulfill({ json: { localities: ["Baner"] } })
  );
  await page.route(/\/api\/properties\?/, (route) => {
    listRequests.push(new URL(route.request().url()));
    return route.fulfill({
      json: { data: [CARD], totalProperties: 1, totalProjects: 1, page: 1, totalPages: 1 },
    });
  });
  // The property page is a different flow; only the navigation matters here.
  await page.route(new RegExp(`/api/properties/(${CARD._id}|related|project-units)`), (route) =>
    route.fulfill({ json: {} })
  );
  return listRequests;
}

test("shopper opens a shared city link, sees listings, and opens one", async ({ page }) => {
  const listRequests = await mockApi(page);

  await page.goto("/properties?city=Pune");

  const card = page.getByRole("button", { name: `Property: ${CARD.title}` });
  await expect(card).toBeVisible();
  expect(listRequests.at(-1).searchParams.get("city")).toBe("Pune");
  expect(listRequests.at(-1).searchParams.get("page")).toBe("1");

  await card.getByRole("heading", { name: CARD.title }).click();
  await expect(page).toHaveURL(new RegExp(`/property/${CARD._id}$`));
});

test("axe: /properties has no critical accessibility violations", async ({ page }, testInfo) => {
  await mockApi(page);
  await page.goto("/properties");
  await expect(page.getByRole("button", { name: `Property: ${CARD.title}` })).toBeVisible();
  // The contact form is lazy-loaded; wait for it so axe always scans it
  // (otherwise the result depends on load timing). It pulls in MUI, which the
  // dev server compiles on first request, hence the longer wait.
  await expect(page.locator(".contact-and-sideview").getByText("Get Expert Help")).toBeVisible({ timeout: 30_000 });

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  // Same gate as home.public.e2e.js: critical fails, the rest is reported.
  expect(results.violations.filter((v) => v.impact === "critical")).toEqual([]);
});
