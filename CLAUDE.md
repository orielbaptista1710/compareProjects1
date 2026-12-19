# CLAUDE.md

CompareProjects: MERN real-estate comparison platform for India (search/filter/compare listings, developer dashboard, admin approval). Features and env vars: `README.md`. Detailed architecture (auth, roles, request flow, search, frontend layout): `docs/ARCHITECTURE.md`. Read the relevant section before touching that area.

Monorepo, no root workspace. Work from inside the app directory:
- `backend/`: Express API (Render web service). `npm test` (vitest, all), `npm run test:unit`, `npm run test:integration` (`*.int.test.js`), `npm run lint`, `npm start`.
- `frontend-vite/`: React 19 + Vite SPA (Render static site). `npm run dev|build|lint|test`; E2E `npm run test:e2e` (Playwright, `e2e/`).
- `property-validator/`: standalone Zod script, not wired into the app.

CI: `.github/workflows/ci-cd.yml` runs on push/PR to `master` (frontend install → lint → test → build; backend install → `prisma generate` → lint → test). `tests.yml` gives fast feedback on every push to other branches (backend lint → unit → integration; frontend lint → unit → build). All must be green; mirror locally before pushing. Playwright is not in CI; run it locally, and against a live URL only with `--project=public` (the `developer` project logs in).

Testing: `TEST-MAP.md` (endpoints, auth, existing tests) and `TESTING-PLAN.md` (per-flow plan, prompt template, checklist). `.env.test.example` lists the test env vars (no real secrets needed). Run vitest from an uppercase `C:/` path on Windows, or every file fails with "failed to find the runner".

## Session hygiene (token efficiency)

- **Tell the user when the session is getting long.** After roughly 40 tool calls, after a large multi-file change, or when the topic switches to an unrelated task, say in one line: "This session is getting long, consider `/compact` or a fresh session for the next task." Say it once per milestone, not every turn.
- Before starting a new unrelated task in a long session, suggest `/clear` first. Never clear or compact yourself.
- Search first (Grep/Glob), then read only the needed line range. Don't read whole large files or re-read a file just edited.
- Run tests, lint and builds narrowly (single file or `--silent`/tail the output), not the full suite, unless verifying before a commit.
- Delegate wide fan-out searches (many files, "where is X used") to an Explore agent so the file dumps stay out of the main context.
- Don't paste large outputs (diffs, logs) back to the user; summarize and link to files.
- Never trade correctness for brevity: always read what you need before editing, and always run the relevant test before calling work done.

## Hard rules

**Auth: two non-interchangeable systems.** Customers = Firebase (`protectCustomer` → `req.customer`). Developers/Admins = self-issued JWT cookie (`protect` → `req.user`, plus `isAdmin` / `isDeveloper`). Pick the middleware that matches the route's user type. `'user'` is the legacy alias of `'developer'`; `isDeveloper` and frontend `DEVELOPER_ROLES` accept both.

**Listings.**
- `userId`, `ownerModel`, `listedBy` and `status` are set server-side only. Never add them to `validators/propertyInputValidator.js`.
- All ownership goes through `backend/middleware/listingOwner.js`; queries must use `ownerFilter(req.listingOwner)` (matches userId AND ownerModel).
- Owner is not an account (any Firebase customer can post). Agent is only created at `/agent-signup`; admin approves (verified email required); no posting until approved. A `'none'` customer can never become an agent.
- Owner/agent listings hide their exact spot (address, pincode, landmarks) on public and customer endpoints unless `showExactLocation` is true. Any endpoint returning listings must pass them through `withoutExactSpotForIndividuals` (`backend/constants/propertyProjections.js`) and select `showExactLocation`.
- Customer-facing endpoints must live under `/api/customers/` (the frontend only attaches the Firebase token outside `/api/properties/`, `/api/auth/`, `/api/admin/`).
- Import role/status strings from `backend/constants/roles.js` / `frontend-vite/src/constants/roles.js` (keep in sync); don't hand-type them.
- Only developer listings get a `projectKey`.

**Data and CRM.** Two databases: Mongo (properties, customers, users) and Postgres via Prisma (leads/CRM). CRM staff auth lives only in `compare-crm`; there is no `/api/crm/*` in this repo. No FK between Postgres `Lead.propertyId` and Mongo properties (plain text id, no cascade).

**The CRM now lives in its own repo (`compare-crm`) and is separate from this one.** That repo owns the Postgres schema and ALL migrations. This repo only writes `Lead`/`Enquiry` through `services/leadIngestService.js`, and keeps a copy of `prisma/schema.prisma` so Prisma Client works. The old CRM code (`/api/crm/*`, `controllers/crm`, `routes/crm`, `openapi/crm.yaml`) has been removed from this repo: build CRM features in `compare-crm`. **Never run `prisma migrate dev`, `migrate reset` or `db push` from this repo.** It knows fewer migrations than the shared database, so Prisma would offer to wipe it. Schema changes are made and migrated in `compare-crm`, then the schema copy here is synced. Local dev uses the shared Neon dev database `compare_dev` (fake data only, localhost only).

**Search.** Don't bypass `buildSearchIntent` / `sanitiseQuery` in `backend/services/searchService.js`; extend them.

**Frontend.** Do not add `manualChunks` to `vite.config.js` (causes circular-chunk init errors). Frontend build/test needs `VITE_FIREBASE_*` env vars (dummy values are fine).

## Engineering guardrails

Design for Phase 0/1 scale (1,000–10,000 users): a single backend instance on Render, no Redis until 2+ instances, no new infrastructure without a clear reason. Keep code stateless so scaling out is a config change.

- Backend security/performance rules: `backend/CLAUDE.md`. Frontend performance rules: `frontend-vite/CLAUDE.md`.
- Don't copy open findings or audit results into CLAUDE.md; it holds durable rules only.

## Git workflow

- `master` is the only long-lived branch. Branch off it (`feature/...`). PRs target `master`, capped at ~400 lines of diff, with a what + why description and a reviewer (self-merge OK when solo).
- CI must be green. Never commit with failing tests; flag a broken pre-existing test instead of skipping it.
