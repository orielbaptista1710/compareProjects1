# Home page: developer handoff

Welcome! This doc has everything you need to build Home page sections on your own:
setup, how to ship, the rules, and your first two tasks. If something here is wrong
or unclear, note it in your PR so we can fix the doc.

---

## 1. Getting started (once)

You'll get from Oriel, privately (never commit these, never paste them in chat):
- `backend/.env`: staging Mongo + staging Firebase. Fake data only, never production.
- `frontend-vite/.env` values: the staging Firebase web config.
- A test customer login (or sign up yourself at `/customer-signup` locally).

```powershell
git clone https://github.com/orielbaptista1710/compareProjects1.git
cd compareProjects1

# Backend (terminal 1)
cd backend
# put the backend .env you were given here
npm ci
npx prisma generate
npm start                      # http://localhost:5000

# Frontend (terminal 2)
cd frontend-vite
copy .env.example .env         # then fill in the values you were given
npm ci
npm run dev                    # http://localhost:5173
```

In `frontend-vite/.env`, leave `VITE_API_BASE_URL` empty (Vite forwards `/api` to the
backend on port 5000) and set `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA`
(Cloudflare's always-pass test key).

**If something doesn't work**

| Symptom | Fix |
|---|---|
| Pages load but no properties, `/api` errors in the console | Backend isn't running, or `backend/.env` is missing |
| Blank page, Firebase error in the console | A `VITE_FIREBASE_*` value is missing in `frontend-vite/.env` |
| CORS error | Use `http://localhost:5173` exactly (not `127.0.0.1`) |

---

## 2. Daily workflow

1. Start from fresh master: `git switch master && git pull`
2. Branch: `git switch -c feat/home-<thing>` (e.g. `feat/home-browse-by-type`)
3. Commit and push as often as you like. Pushing a branch never affects the staging site.
4. Before opening a PR, in `frontend-vite/`:
   ```
   npm run lint && npm test && npm run build
   ```
5. Open a PR into `master` using the template. Add mobile + desktop screenshots.
6. **When CI is green, merge it yourself** (squash merge). No review needed for Home work.
7. Merging to `master` deploys to the staging site on Render automatically. Everyone
   (you, Oriel, and anyone testing) works from `master`, so a broken `master` blocks
   all of us: check the staging site after a few minutes.

**If GitHub says "Review required from code owners"**, your PR changed a file outside
your area (see section 3). Undo that change, or ask Oriel if you really need it.

**If something you merged breaks the staging site**: open the merged PR on GitHub, click
**Revert**, and merge the revert PR. Then tell Oriel.

---

## 3. Your area and the rules

**You can change (merge on your own once CI is green):**
- The UI: `frontend-vite/src/pages/`, `components/`, `features/`, `layouts/`, `shared/`,
  `styles/` (including `tokens.css`), `assests/` and the top-level `*.css` files.
- Still reviewed by Oriel: `api/`, `contexts/`, `config/`, `hooks/`, `App.jsx`,
  `constants/roles.js`, the `Protected*Route.jsx` guards, `package.json`, `backend/`.
  `.github/CODEOWNERS` is the source of truth.

**You can import and use, but not edit:**

| What | From | Gives you |
|---|---|---|
| `PROPERTY_TYPE_CONFIG` | `src/assests/constants/propertyTypeConfig.js` | Property types, labels, icons |
| `CustomerActivityContext` | `src/contexts/CustomerActivityContext.jsx` | `heartProperties`, `heartPagination`, `loading` |
| `PropertyCard` | `src/features/properties/components/PropertyCard/PropertyCard.jsx` | The standard property card |
| `SectionErrorBoundary` | `src/shared/SectionErrorBoundary/SectionErrorBoundary.jsx` | Safety wrapper for sections |
| `Link` | `react-router-dom` | Links between pages |

**Don't:**
- Add npm packages.
- Call the API (no `fetch`, no `api.js`). Read data from the contexts above.
- Edit the reviewed files listed above without asking Oriel first.
- Change `HomeHero` while Oriel's hero PR is open (it causes merge conflicts).
- Use `dangerouslySetInnerHTML`.

**Do:**
- Wrap every new section in `Home.jsx` like this (see the comment there):
  ```jsx
  <SectionErrorBoundary name="browse-by-type">
    <section><BrowseByType /></section>
  </SectionErrorBoundary>
  ```
  If your section crashes, only it disappears; the rest of Home stays up.
- **CSS: design tokens only.** Use `var(--…)` from `src/styles/tokens.css` for colours,
  font sizes, weights, spacing, radius and shadows. No hex/rgb colours, no `px` font sizes
  (CI fails on these in your files). The only colours are brand (`--color-primary`), ink
  (`--color-ink`) and white (`--color-surface`), plus their existing tints.
  Fonts: `--font-heading` (Poppins) for headings, `--font-body` (Inter) for text.
- **Prefix every class name** with the section, e.g. `home-bbt__tile`, `home-shortlist__row`.
  CSS in this app is global: a plain `.tile` would restyle other pages.
- Mobile first: most users are on phones. Check at 360px width.
- Render nothing while data is loading or empty, so the page doesn't jump.
- Accessible: real `<a>`/`<Link>`/`<button>` elements, `aria-hidden="true"` on decorative icons,
  visible focus styles.

---

## 4. Your tasks

One PR per task, in this order. Keep each PR under ~400 changed lines.

### Task 1: Browse by type

**What:** tiles for every property type. Clicking a tile opens the Properties page
filtered to that type.

- File names: `HomePageComponents/BrowseByType.jsx` and `BrowseByType.css`
  (exactly these; CI's strict style check is set up for these names).
- Data: `PROPERTY_TYPE_CONFIG`, only the groups where `target === "propertyType"`
  (Residential: 3, Commercial: 5, so 8 tiles). Skip the BHK group.
- Show the group name ("Residential", "Commercial") as a small heading above its tiles.
- Each tile: icon (`<item.icon size={24} aria-hidden="true" />`) + `item.label`.
- Link: `` `/properties?propertyType=${encodeURIComponent(item.value)}` ``
  (values contain `/` and spaces, so encode them).
- Placement in `Home.jsx`: below the hero/compare bar, above Featured Projects.
- Layout: grid, 4 per row on desktop, 2 per row on mobile.

**Done when:** all 8 tiles show; each opens `/properties` with the right type already
filtered; it looks right on mobile and desktop; the test passes.

### Task 2: Your shortlist row (logged-in customers)

**What:** a row of the customer's saved (hearted) properties.

- File names: `HomePageComponents/HomeShortlist.jsx` and `HomeShortlist.css`.
- Data: `const { heartProperties, heartPagination, loading } = useContext(CustomerActivityContext);`
  - This is already loaded when a customer logs in. Don't fetch anything.
  - For guests it's an empty list, so you don't need to check login yourself.
- Show nothing if `loading` is true or `heartProperties` is empty.
- Otherwise: heading "Your shortlist", the first 8 as
  `<PropertyCard property={p} showCompareBtn={false} />`, and a
  "View all (`heartPagination.total`)" link to `/customer-profile?tab=shortlist`.
- Layout: one horizontal scroll row (scroll-snap) on mobile, grid on desktop.
- Placement in `Home.jsx`: directly under the hero/compare bar, above Browse by type.

**Done when:** a guest sees nothing; a logged-in customer with saved properties sees
them; un-hearting a card removes it; "View all" opens the dashboard Shortlist tab;
the test passes.

---

## 5. Tests

Put tests in `HomePageComponents/__tests__/` (see `HomeLoanBanner.test.jsx` there).
Run one file while you work: `npx vitest run src/pages/Home`.

**Task 1 example:**
```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BrowseByType from "../BrowseByType";

describe("BrowseByType", () => {
  it("links each type to the filtered Properties page", () => {
    render(<MemoryRouter><BrowseByType /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /villa/i }))
      .toHaveAttribute("href", "/properties?propertyType=Villa");
    expect(screen.getAllByRole("link")).toHaveLength(8);
  });
});
```

**Task 2:** give the component fake context data instead of logging in, and stub the
card (same approach as
`src/features/customer-dashboard/CustomerProfileDashComponents/tabs/__tests__/ShortlistTab.test.jsx`):
```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HomeShortlist from "../HomeShortlist";
import { CustomerActivityContext } from "../../../../contexts/CustomerActivityContext";

vi.mock("../../../../features/properties/components/PropertyCard/PropertyCard", () => ({
  default: ({ property }) => <div data-testid="card">{property.title}</div>,
}));

const renderWith = (value) =>
  render(
    <MemoryRouter>
      <CustomerActivityContext.Provider
        value={{ heartProperties: [], heartPagination: { total: 0 }, loading: false, ...value }}
      >
        <HomeShortlist />
      </CustomerActivityContext.Provider>
    </MemoryRouter>
  );

describe("HomeShortlist", () => {
  it("renders nothing when there are no saved properties", () => {
    const { container } = renderWith({});
    expect(container).toBeEmptyDOMElement();
  });
  // add: renders nothing while loading; shows at most 8 cards; View all link + count
});
```

Cover: empty, loading, has data, the 8-card cap, and the "View all" link.

---

## 6. PR checklist

- [ ] Only UI files changed (see section 3)
- [ ] `npm run lint && npm test && npm run build` pass
- [ ] Tokens only, class names prefixed
- [ ] New section wrapped in `<SectionErrorBoundary>`
- [ ] Checked on mobile (360px) and desktop, screenshots in the PR
- [ ] Checked by clicking around the app (Home → Properties → back to Home), not just
      refreshing: this catches CSS that leaks onto other pages
- [ ] Nothing jumps while loading; guests see no empty boxes

---

## 7. When to contact Oriel

- Login, `.env` or database problems
- You need a change to a reviewed file, a new package, or new data from the API
- CI fails on something you didn't touch

Everything else (layout, wording, spacing, test details): use your judgment and
mention your choice in the PR description.

---

## Owner setup (Oriel, once)

**Collaborator:** Settings → Collaborators → add Simran with the **Write** role.

**Ruleset:** Settings → Rules → Rulesets → New branch ruleset:
- Name: `master protection`. Enforcement: **Active**. Target: the default branch (`master`).
- Bypass list: add **Repository admin** (so your own PRs still merge).
- Turn on:
  - Restrict deletions
  - Block force pushes
  - Require a pull request before merging, with:
    - Required approvals: **0**
    - **Require review from Code Owners**: on
  - Require status checks to pass: add the frontend and backend jobs from the CI
    workflow (they appear in the search box after CI has run once).

Result: PRs that touch only the open UI paths merge once CI is green;
anything else needs your approval (see `.github/CODEOWNERS`).
