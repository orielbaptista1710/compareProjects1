# TESTING-PLAN

Plan for making Properties, MainSearchBar and Compare production-ready through tests. Reference: `TEST-MAP.md` (endpoints, auth model, existing tests). Auth (developer + customer) is already tested and merged; do not retest it.

Use: paste the **Prompt template** below into a fresh session, replacing `[FLOW]` and `[SCOPE]` with one row from the **Flow scopes** table.

## Order

1. Properties first. **Done (2026-12-19):** privacy #93, location opt-in #94/#95, page states #96, perf #97 (default-view cache, `status + listingType` index, readLimiter 300), single list request on load #98. Checked live on staging (API smoke, real-browser flow, Atlas index present).
   - Left over: non-perf backend tests in `backend/fakeTests/propertiesPage.int.test.js` on local branch `feat/properties-tests` (happy path, invalid input, injection, error leaks, `/filters`) were not brought over. Bring them in a small tests PR or drop them, then delete that branch.
2. MainSearchBar and Compare next. Independent of each other once Properties is merged; can run in parallel in separate worktrees (user creates them: sibling `<name>-wt`, `feat/` branch from origin/master).
3. Each flow ships as three separate PRs, each within ~400 lines of diff: (a) risk list (doc only), (b) tests, (c) fixes.

## Flow scopes

| Flow | Frontend | Backend routes | Data |
|---|---|---|---|
| Properties | `frontend-vite/src/pages/Properties/Properties.jsx`, `features/properties/`, `features/property-filters/` | `GET /api/properties`, `/filters`, `/localities-by-type`, `/featured`, `/recent`, `/localities/:city`, `/:id` | Mongo, public |
| MainSearchBar | `features/search/` (MainSearchBar, LocationSearchBar, ExpandableSearch, PropertyTypePills) and the `/properties?...` URL it builds | `GET /api/properties/search`, `GET /api/locations/search` (`/location-options` removed in #101); `backend/services/searchService.js` (`buildSearchIntent`, `sanitiseQuery`) | Mongo, public |
| Compare | `features/compare/`, `contexts/CompareContext.jsx`, `contexts/CustomerActivityContext.jsx` (compare parts) | `PUT /api/customerActivity/compare` (Firebase auth), `GET /api/properties/related/:id` | Mongo, customer |

Ownership rules (avoid double work):
- Properties and MainSearchBar share `propertyRoutes.js` and `searchService.js`. Each edits only the routes in its own row.
- Only the **Properties** session may edit shared test files: `frontend-vite/src/test/msw/handlers.js`, `compareTestUtils.jsx`, `setup.js`, `backend/fakeTests/helpers/*`, `playwright.config.js`. Other sessions read them, and add new helpers in their own folder, or rebase after the Properties merge.
- Known open item for Compare: `PUT /api/customerActivity/compare` and `toggle-heart` store property IDs without checking they exist or are approved (TEST-MAP, Unknowns #4). Ask the user whether this is intended before treating it as a bug.
- Existing backend tests to extend, not duplicate: `search.test.js`, `searchEdgeCases.test.js`, `listingSearch.test.js`, `propertyFilters.test.js`, `propertyGrouping.test.js`, `propertyListedByFilter.test.js`, `locationSearch.test.js`, `customerActivityCompare.test.js`, `discoverLocalities.test.js`.

## Prompt template

```
Read TEST-MAP.md and TESTING-PLAN.md. Work on ONE flow only: [FLOW].
Scope: [SCOPE] (use the matching row in TESTING-PLAN.md "Flow scopes").

Scope rules:
- Do not edit files outside this flow's scope.
- You MAY read (not edit) the shared harness: frontend-vite/src/test/, backend/fakeTests/helpers/, playwright.config.js. Put new helpers in your own flow's folder.
- Stack is Mongo (Mongoose) for this flow, not SQL. Postgres is only leads/enquiries and is out of scope.
- Auth is already covered and merged. Do not retest it. Skip any checklist item that does not apply to this flow and say so in one line.
- Branch from origin/master as feat/<flow>-tests. Run vitest from C:/ (drive-letter quirk). Do not commit or push unless I ask.

Step 0: trace the flow and list the chain first:
component -> fetch (frontend-vite/src/api/api.js) -> CORS -> route -> middleware (rate limiter / auth if any) -> validation -> Mongo query -> response -> render

Then work in these stages. STOP at the end of each stage and wait for my go-ahead.

STAGE 1: RISK LIST (no code)
List what can actually break, ranked. For each: the symptom a user reports, the root cause with file:line, and severity. Check, where applicable:
- Wrong-role / missing-auth access (only where the route has auth, e.g. Compare)
- Mass assignment (request body setting fields it shouldn't)
- Missing or unvalidated input (query params, body; zod or equivalent)
- Mongo injection: operator objects ($ne, $gt) or unescaped regex from query params; bypassing buildSearchIntent / sanitiseQuery
- Unbounded queries: find() with no limit/page cap, missing indexes for the filters/sorts used, N+1 populate
- Error responses leaking stack traces or internals
- Missing rate limiting on anything abusable (readLimiter, searchLimiter, etc.)
- Frontend: loading, error and empty states; what the user sees when the backend cold-starts for ~50 seconds; stale/duplicate requests on rapid input
- Frontend accessibility basics (labels, keyboard, focus) for this flow's main page
Anything ambiguous (intended behaviour vs bug): STOP and ask me. Do not guess.

STAGE 2: TESTS
- Backend integration (Vitest + Supertest, in-memory Mongo, in backend/fakeTests/, following the existing helpers): every endpoint in scope: happy path, invalid input, exact status codes and response shapes; plus wrong-role / missing-auth where auth exists.
- Frontend (Vitest + Testing Library + MSW): component behaviour incl. loading, error, empty and cold-start states.
- Unit tests: only for real pure logic (validators, URL builders, formatters). Skip if none; no padding.
- E2E (Playwright, one new spec in frontend-vite/e2e/): ONE critical-path test plus ONE axe accessibility check on the main page.
- Every security/robustness risk from Stage 1 gets a test written to FAIL today and pass once fixed. Mark with it.fails(...) (or a TODO comment) so CI stays green and the known-broken tests are visible. Reuse the existing tests listed in TESTING-PLAN.md instead of duplicating them.
- Run the tests and show real output. Never claim a test passes without running it.

STAGE 3: FIX LIST
Ordered, smallest first, with the actual diff for each. Separate "must fix before launch" from "can wait". Respect CLAUDE.md hard rules (e.g. extend buildSearchIntent/sanitiseQuery, never bypass; no new infrastructure). Do not apply fixes until I approve each group.

Target scale: 1,000-10,000 users on a single Render instance. Do not suggest Redis, microservices, sharding or horizontal scaling. Do flag anything that breaks at that scale: missing indexes, N+1 queries, unbounded result sets, connection pool limits.
```

## Per-flow checklist

Tick as each stage merges. Never delete rows.

| Flow | Risk list (PR a) | Tests (PR b) | Fixes (PR c) | Notes |
|---|---|---|---|---|
| Properties | [ ] | [ ] | [x] | goes first; owns shared harness edits; split into privacy / page-states / perf PRs (see Order). Fixes merged #93–#98, checked on staging 2026-12-19. Non-perf backend tests still on local `feat/properties-tests` (see Order) |
| MainSearchBar | [ ] | [x] | [x] | after Properties; test the `/properties?...` URL shape. Risk list done in-session, no doc PR. Tests #100. Fixes #101: dropdown follows Projects/Buy/Rent tab, `/location-options` removed, location-box error/Enter, cold-start message. Verified on staging 2026-12-19 (API checks + 7-step browser check) |
| Compare | [ ] | [ ] | [ ] | after Properties; resolve TEST-MAP Unknowns #4 with the user first |

## Before launch (cross-flow, after all three)

- [ ] Run full `npm test`, `npm run lint`, `npm run build` in both apps from a clean tree (dummy `VITE_FIREBASE_*`).
- [ ] CI green on `master`.
- [x] Update `TEST-MAP.md` "Existing tests" (E2E section and test counts, 2026-12-18).
- [ ] Decide whether to add the Playwright E2E run to CI (today it runs only locally).
