# CompareProjects

**A real estate comparison platform for the Indian market.**

CompareProjects is a full-stack web app (MERN: MongoDB, Express, React, Node.js, plus Postgres for leads/CRM). Homebuyers can search, filter and compare residential and commercial projects across cities, with detailed project pages, media galleries, location maps and a contact-to-developer flow.

Registered developers log in to list their projects; after admin review the listings go live for customers. A comparison module evaluates the listed properties side by side and surfaces recommendations based on buyer preferences.

User types:

- **Customers** (homebuyers and owners): sign in with Firebase; browse, shortlist and compare properties, and post their own property (owner listings).
- **Agents**: sign up separately at `/agent-signup` (same Firebase login); can post listings once an admin approves them.
- **Developers / Admins**: sign in with our own JWT system (no public signup, accounts are created with `npm run create-user`). Developers manage project listings; admins approve listings and agents.

**Startup checks:** the backend refuses to start when its configuration is unsafe: missing `MONGO_URI` / `DATABASE_URL` / `JWT_SECRET`, `JWT_SECRET` shorter than 32 chars, `NODE_ENV` not `production` on Render, or (in production) a missing `FIREBASE_SERVICE_ACCOUNT` or a non-https `REACT_APP_FRONTEND_URL`.

---

## Tech Stack

| Layer | Technology | Notes |
|:---|:---|:---|
| Frontend | React 19 + Vite 6, MUI 9, React Router 7, TanStack Query 5 | Render static site |
| Backend | Node.js 20+ + Express 5 | Render web service |
| Database (properties, customers, users) | MongoDB Atlas via Mongoose | Production cluster in Mumbai |
| Database (leads / CRM) | PostgreSQL (Neon) via Prisma 7 | Migrations in `backend/prisma/migrations` |
| Auth (customers) | Firebase Auth | Email/password; profile stored in Mongo |
| Auth (developers/admins) | JWT in HTTP-only cookie | Role-based, our own system |
| Media | Cloudflare R2 (photos, brochure; signed direct uploads, off unless `ENABLE_MEDIA_UPLOAD=true`), YouTube (video) | Older listings still use Cloudinary URLs |
| Maps / location | Google Maps embed, OpenStreetMap Nominatim + Overpass via backend proxy | Responses cached |
| Logging | Winston | Sentry is planned, not integrated |
| Tests | Vitest (backend and frontend; frontend also jsdom + React Testing Library) | |

---

## Features

### Property Listings
- Listings from MongoDB in a responsive card layout; only `approved` properties are public
- Filters: property type, BHK, furnishing, budget range, and location (State → City → Locality)
- Each card shows key highlights: price, images, project summary

### Smart Search & Compare
- `MainSearchBar` with property type, city, locality, price and room count
- Search pipeline: MongoDB text search → anchored regex → Fuse.js fuzzy fallback (`backend/services/searchService.js`)
- Side-by-side comparison of properties

### Property Detail Pages
- Media gallery (images, brochure, video / virtual tour)
- Google Maps embed with nearby landmarks (fetched via Overpass, cached in MongoDB)
- Enquiry / contact-developer flow, stored as leads in Postgres

### Developer Dashboard
- JWT auth (HTTP-only cookie, role-based)
- Create, edit and delete listings
- Listing status: `pending → approved | rejected`

### Customer Accounts
- Firebase email/password login, profile and email verification
- Shortlist favourites and keep a compare list across devices
- Owners and approved agents can post and manage their own listings (behind `ENABLE_CUSTOMER_LISTINGS`)

### Admin Controls
- Approve or reject listings (single and bulk), feature properties
- Review and approve/reject agent applications (verified email required)
- Handle developer/admin password-reset requests

### CRM (moved to a separate repo)
- The CRM now lives in its own repo, `compare-crm`, which owns the Postgres schema and migrations. This repo only handles public lead intake at `/api/leads` (writes `Lead`/`Enquiry`) and keeps a copy of the schema. Never run `prisma migrate dev`, `migrate reset` or `db push` here.
- The older internal CRM code (`/api/crm/*`, `backend/openapi/crm.yaml`) has been removed from this repo.

---

## Project Structure

```
backend/
├── config/        Firebase Admin, Mongo, Prisma setup
├── constants/     role/status strings, listing rules, media limits
├── controllers/   request handlers
├── fakeTests/     the real backend tests (misleading folder name)
├── middleware/    auth (protect, protectCustomer, isAdmin, ...), rate limiters, errors
├── models/        Mongoose models
├── prisma/        Postgres schema and migrations
├── routes/        one router per domain
├── scripts/       one-off admin/maintenance scripts (create-user, delete-customer, ...)
├── services/      business logic (search, media storage, lead ingest, ...)
├── utils/, validators/
└── server.js

frontend-vite/src/
├── features/      admin, compare, customer-dashboard, developer-dashboard,
│                  listings, properties, property-details, property-filters, search
├── pages/         route-level components
├── shared/        cross-feature UI (Header, Footer, popups, skeletons, ...)
├── contexts/      Auth, City, Compare, CustomerActivity
├── api/, config/, constants/, hooks/, styles/ (tokens.css), utils/
└── App.jsx, main.jsx
```

---

## Documentation

The repo is public, so several of these files are gitignored and not in your clone (root `CLAUDE.md`, most of `docs/`, `PRODUCTION_READINESS_AUDIT.md`, `backend/API_CONTRACT.md`). Ask the project owner for them.

| File | What it covers |
|:---|:---|
| `CLAUDE.md`, `backend/CLAUDE.md`, `frontend-vite/CLAUDE.md` | Hard rules for working in the repo |
| `docs/ARCHITECTURE.md` | Auth systems, roles/listings, request flow, search, frontend layout |
| `backend/API_CONTRACT.md` | Account, listing and agent-approval endpoint shapes and error codes |
| `docs/RUNBOOK.md` | What to do when production breaks (health checks, rollback, migrations, leaked secrets) |
| `docs/SYSTEM_DESIGN.md`, `docs/HOSTING_OPTIONS.md`, `docs/cost-model/` | Scale phases, hosting and cost |
| `docs/SECURITY_PLAN.md`, `PRODUCTION_READINESS_AUDIT.md`, `docs/review/` | Security plan and dated audits (open items are ticked off as they are fixed) |
| `TEST-MAP.md`, `TESTING-PLAN.md`, `.env.test.example` | Endpoint/auth/test map, per-flow test plan, and the env vars tests need (no real secrets) |
| `docs/MANUAL_QA.md` | Manual test checklist |
| `docs/MOBILE_READINESS_PLAN.md` | Plan for a mobile app sharing this backend |

---

## Environment Variables

Copy `backend/.env.example` and `frontend-vite/.env.example` and fill in the values. Never commit real `.env` files.

### Frontend (`frontend-vite/.env`)

| Variable | Description |
|:---|:---|
| `VITE_API_BASE_URL` | Backend API URL (`http://localhost:5000` in dev) |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID` | Firebase web config (public by design). Build and tests need these set; dummy values are fine |
| `VITE_GOOGLE_MAPS_API_KEY` | Google Maps Embed API key |
| `VITE_ENABLE_CUSTOMER_LISTINGS` / `VITE_ENABLE_MEDIA_UPLOAD` | Feature flags, mirror the backend ones |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key (bot check on the enquiry forms). Needed at build time; the forms can't submit without it |

### Backend (`backend/.env`)

| Variable | Description |
|:---|:---|
| `PORT` | Server port (default `5000`) |
| `NODE_ENV` | `development` \| `test` \| `production` |
| `MONGO_URI` | MongoDB Atlas connection string |
| `DATABASE_URL` | Postgres (Neon) pooled connection string, used by the app for CRM/leads |
| `DIRECT_URL` | Postgres direct (non-pooled) connection string, used by the Prisma CLI. **Required even for `npm ci`** (the `prisma generate` postinstall reads it); any placeholder works for install/lint/test |
| `REACT_APP_FRONTEND_URL` | Comma-separated allowed frontend origins (CORS + origin check). In production must be `https` and not localhost |
| `JWT_SECRET` | Secret for signing developer/admin JWTs (min 32 chars) |
| `FIREBASE_SERVICE_ACCOUNT` | JSON string of Firebase Admin SDK credentials |
| `ENABLE_CUSTOMER_LISTINGS` | `true` mounts `/api/customers/listings` (owner/agent posting) |
| `ENABLE_MEDIA_UPLOAD` | `true` enables signed direct uploads; needs every `R2_*` variable below |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` | Cloudflare R2 media storage |
| `NEWS_API_KEY` | GNews key for the news feed |
| `APP_NAME`, `CONTACT_EMAIL` | Identify the app to Nominatim/Overpass (their usage policy requires it) |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret; required in production. The lead endpoints refuse requests without it |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Legacy: listed in `.env.example` for old scraper listings; the code does not read them |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME` | Used only by `npm run create-user` |

---

## Development Workflow

Never work directly on `master`. Branch off it:

```bash
git checkout master && git pull origin master
git checkout -b feature/your-feature-name
# commit regularly, then
git push origin feature/your-feature-name   # open a PR to master
```

### Before every commit

```bash
# frontend-vite/
npm run lint && npm test && npm run build

# backend/
npm run lint && npm test
```

CI (`.github/workflows/ci-cd.yml`) runs on push/PR to `master`: secret scan; frontend install → audit → lint → test → build; backend install → audit → `prisma generate` / `validate` → replay migrations on a throwaway Postgres and check for schema drift → lint → test. `.github/workflows/tests.yml` runs lint, unit, integration tests and the frontend build on every push to other branches. Playwright E2E (`frontend-vite/e2e/`, `npm run test:e2e`) is not in CI; run it locally, and against a live URL only with `--project=public`.

### Pull request rules

- Every PR needs a description: what changed and why
- At least one reviewer (tag the lead developer); self-merge is allowed when solo
- CI must be green before merging
- Keep PRs under about 400 lines of diff; split large features
- PRs touching `.github/CODEOWNERS` paths always request the owner's review

> **Rule:** Never commit code with failing tests. If a test is broken and you did not break it, flag it. Do not skip it.

See `docs/RUNBOOK.md` for the review process and production procedures.

---

## Recommended VS Code Extensions

- **ESLint**: inline lint errors
- **Prettier**: format on save
- **Stylelint**: CSS token rules (see `frontend-vite/CLAUDE.md`)
- **GitLens**: inline blame and history

---

## Roadmap

- [ ] Sentry error tracking in production
- [x] Cloudflare Turnstile on the enquiry forms (`/api/leads/*`); password-reset and login still open (`docs/SECURITY_PLAN.md`)
- [ ] Admin analytics dashboard (user and developer metrics)
- [ ] Atlas Search migration for full-text search
- [ ] Google Analytics (GA4) / Meta Pixel
- [ ] RERA compliance metadata on listings
