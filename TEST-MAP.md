# TEST-MAP

Reference for test planning. Stack as found in the repo (not the stack in the request):
- Frontend: React 19 + Vite 6 in `frontend-vite/` (not `frontend/`). Hosting: Render static per `CLAUDE.md`. No `vercel.json` in the repo.
- Backend: Express 5 in `backend/`, Render. Data: MongoDB via Mongoose (properties, users, customers). Postgres via Prisma (`@prisma/client` 7, `pg`) for CRM leads and enquiries only.
- Two user types: customers (Firebase) and developers/admins (JWT cookie). Each has its own table (see Auth model).

`MISSING` = not present in the code.

---

## Endpoints

Auth column: `none` = no auth middleware. Mount points are in `backend/server.js`.

| METHOD | path | file:line | auth required? | which role? | input source | tables touched | writes? |
|---|---|---|---|---|---|---|---|
| GET | /api/health | routes/healthRoutes.js:77 | no | public | — | Mongo ping | no |
| GET | /api/health/deep | routes/healthRoutes.js:82 | no (publicLimiter) | public | — | Mongo + Postgres ping | no |
| POST | /api/customers/firebase-signup | routes/customerRoutes.js:27 | Firebase token in body, verified at :50 | customer | body (token, name), header X-Client: mobile sets Customer.source | Customer | yes |
| POST | /api/customers/firebase-login | routes/customerRoutes.js:130 | Firebase token in body, verified at :136 | customer | body (token) | Customer | yes |
| GET | /api/customers/me | routes/customerRoutes.js:174 | protectCustomer | customer | — | Customer | no |
| PUT | /api/customers/me | routes/customerRoutes.js:212 | protectCustomer | customer | body (customerName, customerPhone) | Customer | yes |
| GET | /api/customers/enquiries | routes/customerRoutes.js:224 | protectCustomer | customer | query (page, limit) | Postgres Enquiry (where listerId = req.customer._id) | no |
| POST | /api/customers/leads | routes/customerRoutes.js:292 | requireFirebaseUser (no customer profile needed; leadLimiter, leadPhoneLimiter) | any signed-in app user | body | Postgres Lead, Enquiry | yes |
| POST | /api/customers/agent-application | routes/customerRoutes.js:290 | protectCustomer | customer | body (agentApplicationSchema) | Customer | yes |
| GET | /api/customers/listings | routes/customerListingRoutes.js:29 | protectCustomer + customerListingOwner (**only if `ENABLE_CUSTOMER_LISTINGS=true`**, server.js:63) | owner / approved agent | — | Property (ownerFilter) | no |
| POST | /api/customers/listings | routes/customerListingRoutes.js:30 | + customerCanPost | owner / approved agent | body | Property | yes |
| POST | /api/customers/listings/media/sign | routes/customerListingRoutes.js:32 | + customerCanPost | owner / approved agent | body | none (storage signing) | no |
| PUT | /api/customers/listings/:id | routes/customerListingRoutes.js:33 | + customerCanPost | owner / approved agent | params, body | Property (ownerFilter) | yes |
| DELETE | /api/customers/listings/:id | routes/customerListingRoutes.js:34 | protectCustomer + customerListingOwner (no customerCanPost) | owner / approved agent | params | Property (ownerFilter) | yes |
| GET | /api/customerActivity/my-activity | routes/customerActivityRoutes.js:40 | protectCustomer | customer | query (heartPage, heartLimit) | Customer, Property (populate) | no |
| POST | /api/customerActivity/toggle-heart/:propertyId | routes/customerActivityRoutes.js:103 | protectCustomer | customer | params | Customer | yes |
| PUT | /api/customerActivity/compare | routes/customerActivityRoutes.js:159 | protectCustomer | customer | body (propertyIds, max 4) | Customer | yes |
| GET | /api/auth/me | routes/authRoutes.js:9 | protect (JWT) | any User role | cookie | User | no |
| GET | /api/customers/notifications | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | — | Notification (where recipientId = req.customer._id) | no |
| GET | /api/customers/notifications/unread-count | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | — | Notification (where recipientId = req.customer._id) | no |
| PUT | /api/customers/notifications/read-all | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | — | Notification (where recipientId = req.customer._id) | yes |
| PUT | /api/customers/notifications/hide-all | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | body (before) | Notification (where recipientId = req.customer._id) | yes |
| PUT | /api/customers/notifications/:id/read | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | params | Notification (where recipientId = req.customer._id) | yes |
| PUT | /api/customers/notifications/:id/hide | routes/notificationRoutes.js (mounted in customerRoutes.js) | protectCustomer | customer | params | Notification (where recipientId = req.customer._id) | yes |
| GET | /api/auth/notifications | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | — | Notification (where recipientId = req.user._id) | no |
| GET | /api/auth/notifications/unread-count | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | — | Notification (where recipientId = req.user._id) | no |
| PUT | /api/auth/notifications/read-all | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | — | Notification (where recipientId = req.user._id) | yes |
| PUT | /api/auth/notifications/hide-all | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | body (before) | Notification (where recipientId = req.user._id) | yes |
| PUT | /api/auth/notifications/:id/read | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | params | Notification (where recipientId = req.user._id) | yes |
| PUT | /api/auth/notifications/:id/hide | routes/notificationRoutes.js (mounted in authRoutes.js) | protect (JWT) | any User role | params | Notification (where recipientId = req.user._id) | yes |
| POST | /api/devices | routes/deviceRoutes.js | no (deviceLimiter) | public | body (token, platform, city) | Device (unlinked) | yes |
| POST | /api/devices/messages | routes/deviceRoutes.js | no (deviceLimiter) | public, by token | body (token) | Broadcast, Device (read) | no |
| POST | /api/devices/opened/:broadcastId/:deviceId | routes/deviceRoutes.js | no (deviceLimiter) | public | — | BroadcastOpen, Broadcast (openedCount) | yes |
| DELETE | /api/devices | routes/deviceRoutes.js | no (deviceLimiter) | public, by token | body (token) | Device | yes |
| POST | /api/customers/devices | routes/customerRoutes.js | protectCustomer | customer | body (token, platform) | Device (recipientId = req.customer._id) | yes |
| POST | /api/auth/devices | routes/authRoutes.js | protect (JWT) | any User role | body (token, platform) | Device (recipientId = req.user._id) | yes |
| POST | /api/auth/login | routes/authRoutes.js:10 | no (authLimiter, loginUsernameLimiter) | public | body (username, password) | User (findOne, authController.js:56) | no (sets cookie) |
| POST | /api/auth/logout | routes/authRoutes.js:11 | no | public | — | none | no (clears cookie) |
| GET | /api/properties | routes/propertyRoutes.js:57 | no (readLimiter) | public | query (filters, page) | Property (approved only, find :318) | no |
| GET | /api/properties/filters | routes/propertyRoutes.js:37 | no | public | — | Property | no |
| GET | /api/properties/developers | routes/propertyRoutes.js | no (publicLimiter) | public | query (q) | Property | fakeTests/propertyMoreFilters.test.js |
| GET | /api/properties/localities-by-type | routes/propertyRoutes.js:38 | no | public | — | Property | no |
| GET | /api/properties/featured | routes/propertyRoutes.js:42 | no | public | query (city) | Property | no |
| GET | /api/properties/recent | routes/propertyRoutes.js:43 | no | public | query | Property | no |
| GET | /api/properties/search | routes/propertyRoutes.js:44 | no (searchLimiter) | public | query (query, limit) | Property (via searchService) | no |
| GET | /api/properties/localities/:city | routes/propertyRoutes.js:58 | no | public | params | Property | no |
| GET | /api/properties/related/:id | routes/propertyRoutes.js:59 | no | public | params | Property (status approved, find :381) | no |
| GET | /api/properties/project-units/:id | routes/propertyRoutes.js:60 | no | public | params | Property (status approved, :375/:425/:435) | no |
| GET | /api/properties/:id | routes/propertyRoutes.js:61 | no | public | params | Property (findOne status approved, :754) | no |
| POST | /api/properties/add | routes/propertyRoutes.js:49 | protect + isDeveloper + developerListingOwner | developer (+ legacy `user`) | body | Property (create :992) | yes |
| POST | /api/properties/media/sign | routes/propertyRoutes.js:50 | protect + isDeveloper + developerListingOwner | developer | body | none (storage signing) | no |
| GET | /api/properties/my-properties | routes/propertyRoutes.js:51 | protect + isDeveloper + developerListingOwner | developer | — | Property (ownerFilter, :1028) | no |
| PUT | /api/properties/update/:id | routes/propertyRoutes.js:52 | protect + isDeveloper + developerListingOwner | developer | params, body | Property (ownerFilter findOne :1068, save :1183) | yes |
| DELETE | /api/properties/delete/:id | routes/propertyRoutes.js:53 | protect + isDeveloper + developerListingOwner | developer | params | Property (ownerFilter findOneAndDelete :1206) | yes |
| GET | /api/admin/properties | routes/adminRoutes.js:14 | protect + isAdmin | admin | query | Property | no |
| GET | /api/admin/properties/counts | routes/adminRoutes.js:17 | protect + isAdmin | admin | — | Property | no |
| GET | /api/admin/cities | routes/adminRoutes.js:19 | protect + isAdmin | admin | — | Property | no |
| GET | /api/admin/localities | routes/adminRoutes.js:20 | protect + isAdmin | admin | query | Property | no |
| GET | /api/admin/property/:id | routes/adminRoutes.js:23 | protect + isAdmin | admin | params | Property (fetchPropertyById, propertyAdminService.js:236), User (populate) | no |
| PUT | /api/admin/approve/:id | routes/adminRoutes.js:26 | protect + isAdmin | admin | params, body (version) | Property (findOneAndUpdate, propertyAdminService.js:350) | yes |
| PUT | /api/admin/verify/:id | routes/adminRoutes.js:33 | protect + isAdmin | admin | params, body (verified, version) | Property (metadata.moderation.verifiedAt; live listings only) | yes |
| PUT | /api/admin/reject/:id | routes/adminRoutes.js:29 | protect + isAdmin | admin | params, body (rejectionReason, version) | Property | yes |
| PUT | /api/admin/bulk-approve | routes/adminRoutes.js:32 | protect + isAdmin | admin | body (ids, versions) | Property | yes |
| PUT | /api/admin/bulk-reject | routes/adminRoutes.js:33 | protect + isAdmin | admin | body | Property | yes |
| GET | /api/admin/agents | routes/adminRoutes.js:36 | protect + isAdmin | admin | query | Customer | no |
| PUT | /api/admin/agents/:id/:action | routes/adminRoutes.js:37 | protect + isAdmin | admin | params, body (rejectionReason) | Customer (findOneAndUpdate, agentAdminService.js:68) | yes |
| GET | /api/admin/developers | routes/adminRoutes.js:45 | protect + isAdmin | admin | query (status, search, page, limit) | User | no |
| POST | /api/admin/developers | routes/adminRoutes.js:46 | protect + isAdmin | admin | body (displayName, username, companyName, email, phone) | User; the password is only in this answer | yes |
| POST | /api/admin/developers/:id/password | routes/adminRoutes.js:47 | protect + isAdmin | admin | params | User (signs them out everywhere) | yes |
| PUT | /api/admin/developers/:id/active | routes/adminRoutes.js:48 | protect + isAdmin | admin | params, body (active) | User, Property (hides or restores their live listings) | yes |
| GET | /api/admin/broadcasts | routes/adminRoutes.js | protect + isAdmin | admin | query (page) | Broadcast, User (populate) | no |
| GET | /api/admin/broadcasts/audience | routes/adminRoutes.js | protect + isAdmin | admin | query (city, at) | Device (counts, cities), Broadcast (same day) | no |
| POST | /api/admin/broadcasts | routes/adminRoutes.js | protect + isAdmin | admin | body (title, body, link, audience, city, sendAt, showPhoto, requestId) | Broadcast, Device, Property (photo); sends push now or at sendAt | yes |
| PUT | /api/admin/broadcasts/:id/cancel | routes/adminRoutes.js | protect + isAdmin | admin | — (only while scheduled) | Broadcast | yes |
| POST | /api/admin/broadcasts/test | routes/adminRoutes.js | protect + isAdmin | admin | body (title, body, link, showPhoto) | Device (own), Property (photo); sends push | no |
| GET | /api/admin/notifications | routes/adminRoutes.js | protect + isAdmin | admin | query (page) | Notification, User + Customer (names) | no |
| POST | /api/leads/customer | routes/leadRoutes.js:16 | no (verifyTurnstile, leadLimiter, leadPhoneLimiter) | public | body | Postgres Lead, Enquiry, ZoneArea (leadIngestService.js:65–103) | yes |
| POST | /api/leads/developer | routes/leadRoutes.js:17 | no (same) | public | body | Postgres Lead, Enquiry | yes |
| POST | /api/password-reset-requests | routes/passwordResetRequestRoutes.js:7 | no (passwordResetRequestLimiter) | public | body | Mongo PasswordResetRequest (controllers/passwordResetRequestController.js:18) | yes |
| GET | /api/discover/localities | routes/discoverRoutes.js:16 | no (readLimiter) | public | — | Property (aggregate) | no |
| GET | /api/discover/stages | routes/discoverRoutes.js:20 | no (readLimiter) | public | — | Property (aggregate) | yes |
| GET | /api/locations/search | routes/locationRoutes.js:10 | no (locationSuggestLimiter) | public | query (q) | MISSING: not verified (locationSearchService) | unknown |
| GET | /api/locations/from-text | routes/locationRoutes.js | no (locationSuggestLimiter) | public | query (q) | Property | fakeTests/placeFromText.test.js |
| GET | /api/price-trends | routes/priceTrendRoutes.js:9 | no (readLimiter) | public | — | PriceTrend (aggregate) | yes |
| GET | /api/news/real-estate | routes/newsRoutes.js:8 | no (publicLimiter) | public | — | external feed (not verified) | no |
| GET | /api/geocode/reverse | routes/geocodeRoutes.js:7 | no (geocodeLimiter) | public | query (lat, lon) | OpenStreetMap Nominatim (external) | yes |

Notes:
- Media signing for customers and developers both call `controllers/mediaController.js:39` (`signUploads`). Whether the signed upload is bound to a listing id: MISSING in the code I read (see Unknowns).

---

## Frontend routes & key components

Routes: `frontend-vite/src/App.jsx`. Guards: `ProtectedRoute` (developer/admin) and `ProtectedCustomerRoute`. The API client is `frontend-vite/src/api/api.js` (`withCredentials: true` at :9; attaches the Firebase token only to URLs **outside** `/api/auth/`, `/api/properties/`, `/api/admin/` at :16–18).

| route / component | file | endpoints it calls | holds auth state? |
|---|---|---|---|
| `/` Home | App.jsx:139; pages/Home/HomePageComponents/DiscoverFeaturedProjects.jsx:45, RecentlyAdded.jsx:29; shared/Footer/Footer.jsx:68 | GET /api/properties/featured, /recent, /api/discover/localities, /api/discover/stages, /api/price-trends | no |
| `/properties` | App.jsx:140; pages/Properties/Properties.jsx:120,154 | GET /api/properties/filters, GET /api/properties | no |
| `/compare` | App.jsx:147; features/compare/hooks/useCompareRecommendations.js:7 | GET /api/properties/related/:id; PUT /api/customerActivity/compare (via CustomerActivityContext.jsx:136) | no (reads CustomerActivityContext) |
| `/property/:id` | App.jsx:155; hooks/useProperty.js:5, hooks/useProjectUnits.js:6; features/property-details/.../RelatedProperties.jsx:19; SmartContactForm.jsx:260; ContactFormm.jsx:136; QuickLinks.jsx:206 | GET /api/properties/:id, /related/:id, /project-units/:id; POST /api/leads/customer | no |
| `/supportHelp`, `/interior`, `/apnaloan`, `/property-guide`, `/privacy-policy`, `/terms` | App.jsx:158–165; PropertyGuide.jsx:48 | GET /api/news/real-estate (property-guide only) | no |
| `/login` (developer/admin) | App.jsx:168; pages/Auth/DeveloperAdminAuth/LoginPage.jsx:44 | POST /api/auth/login | no (redirects on `data.user.role`) |
| `/customer-signup`, `/agent-signup` | App.jsx:169,172; pages/Auth/CustomerAuth/CustomerSignupPage.jsx:120 | POST /api/customers/firebase-signup | via AuthContext |
| `/customer-login`, `/agent-login` | App.jsx:170,173; pages/Auth/CustomerAuth/CustomerLoginPage.jsx:71 | POST /api/customers/firebase-login | via AuthContext |
| `/post-property` | App.jsx:176 (lazy, :63); features/listings/media/uploadMedia.js:12 | POST /api/properties/media/sign or /api/customers/listings/media/sign (by role); create via useMyListings.js:17,27 | no route guard (MISSING: confirm whether PostProperty itself checks login) |
| `/dashboard` (developer) | App.jsx:179 `ProtectedRoute roles=DEVELOPER_ROLES`; pages/DeveloperDashboard/Dashboard.jsx:32,49; components/ProtectedRoute.jsx:17 | GET /api/auth/me, POST /api/auth/logout; /api/properties/my-properties, add, update/:id, delete/:id (useMyListings.js:16–19) | **yes** (ProtectedRoute, local fetch of /api/auth/me) |
| `/admin` | App.jsx:184 `ProtectedRoute roles=[ADMIN]`; pages/Admin/AdminDashboard.jsx:28,42; features/admin/listings/AdminListings.jsx:42,52,57,62,67,251,261,375; features/admin/hooks/useAdminStatusCounts.js:18; features/admin/agents/AgentApplications.jsx:59,66; features/admin/developers/DeveloperAccounts.jsx | /api/auth/me, /api/auth/logout, /api/admin/* | **yes** (ProtectedRoute) |
| `/customer-profile` | App.jsx:189 `ProtectedCustomerRoute`; components/ProtectedCustomerRoute.jsx:9 | GET /api/customers/me (AuthContext.jsx:69,171); GET /api/customerActivity/my-activity, POST toggle-heart, PUT compare (CustomerActivityContext.jsx:56,88,119,136); GET /api/customers/enquiries (useMyEnquiries.js:15); customer listings (useMyListings.js:26–29) | **yes** (AuthContext: `currentUser`, `loading`, `syncingProfile`) |
| `*` ErrorPage | App.jsx:196 | none | no |

Auth-state holders:
- `frontend-vite/src/contexts/AuthContext.jsx`: customer Firebase state (`onAuthStateChanged` at :33; `getIdToken(true)` at :59).
- `frontend-vite/src/components/ProtectedRoute.jsx`: developer/admin state, fetched per mount from `/api/auth/me`.

---

## Auth model

**Two separate tables, not one table with a role column for everyone.**

`backend/models/User.js:46–50` (developer and admin accounts, JWT cookie):
```js
role: {
  type: String,
  enum: Object.values(USER_ROLES),
  // Switch to USER_ROLES.DEVELOPER once migrateRoles.js has run in production.
  default: USER_ROLES.LEGACY_DEVELOPER,
},
```
`backend/constants/roles.js:11–15`: `USER_ROLES = { DEVELOPER: 'developer', ADMIN: 'admin', LEGACY_DEVELOPER: 'user' }`. `'user'` is the legacy developer value.

`backend/models/Customer.js` (customers, Firebase): **no `role` field**. Agent status is `agent.status` (Customer.js:50), values in `roles.js` `AGENT_STATUS` (none / pending / approved / rejected / suspended). Identity: `firebaseUid`.

**Where the role is checked (backend):**

| middleware | file | what it checks | used by (routes) |
|---|---|---|---|
| `protect` | backend/middleware/protect.js:25 (jwt.verify, HS256), :36 (`User.findById`), :43 (`isActive`) | valid JWT cookie or Bearer; user exists; active. **Does not check role.** | authRoutes.js:9; propertyRoutes.js:49–53; adminRoutes.js:14–37 |
| `isDeveloper` | backend/middleware/isDeveloper.js | `role` in `['developer','user']`. Admin is excluded on purpose. | propertyRoutes.js:49–53 |
| `isAdmin` | backend/middleware/isAdmin.js | `role === 'admin'` | adminRoutes.js:14–37 (every route) |
| `protectCustomer` | backend/middleware/protectCustomer.js | Firebase `verifyIdToken`; Customer found by firebaseUid; `isActive === false` → 403; syncs `emailVerified` | customerRoutes.js:174,224,290; customerActivityRoutes.js:40,103,159; customerListingRoutes.js:27 |
| `customerListingOwner` | backend/middleware/listingOwner.js | sets `req.listingOwner` (owner or approved agent) from Customer. Never from body. | customerListingRoutes.js:27 |
| `customerCanPost` | backend/middleware/listingOwner.js | `emailVerified` true; agent not suspended/pending/rejected | customerListingRoutes.js:30,32,33 |
| `developerListingOwner` | backend/middleware/listingOwner.js | sets `req.listingOwner` = developer User | propertyRoutes.js:49–53 |
| `ownerFilter` | backend/middleware/listingOwner.js | Mongo filter `{userId, ownerModel}` (legacy docs without ownerModel match User) | propertyController.js:1028, 1068, 1206, 933 |

**Routes that touch developer-owned Property data with NO role check:** none found. All developer write routes and "my listings" routes run `protect + isDeveloper + developerListingOwner`. Public property routes return `status: 'approved'` only.

**Routes with `protect` only (no role check):** `GET /api/auth/me` (authRoutes.js:9). It returns the caller's own record only.

**Admin-by-id reads and writes without an owner filter:** all are behind `protect + isAdmin` (admin-only by design): propertyAdminService.js:236, 340, 350, 362; agentAdminService.js:68, 86.

**Flagged, not a role bug:** `POST /api/customerActivity/toggle-heart/:propertyId` (customerActivityRoutes.js:103–125) validates the ObjectId format only. It does **not** check the property exists or is approved, so any valid ObjectId can be added to `heartProperties`. Also `PUT /api/customerActivity/compare` (:159) does not check existence before storing `compareProperties`. See Unknowns.

---

## Data ownership

| table (collection / schema) | owner column | queries that filter by owner | owner-less lookups (by _id only) |
|---|---|---|---|
| Property (Mongo) `models/Property.js` | `userId` (:16), `ownerModel` (:26), `listedBy` (:51), `status` (:34) | ownerFilter at propertyController.js:933, 1028, 1068, 1206 | propertyController.js:375, 381, 425, 435, 754 (all `status: 'approved'`, public by design). propertyAdminService.js:236, 340, 350, 362 (admin only). |
| Customer (Mongo) `models/Customer.js` | self (`_id`); `firebaseUid` | `_id: req.customer._id` at customerActivityRoutes.js:51, 112, 121, 171; customerRoutes.js:305 (agent-application) | agentAdminService.js:68, 86 by `customerId` (admin only) |
| User (Mongo) `models/User.js` | self (`_id`) | `User.findById(decoded.id)` protect.js:36 (id from JWT, fine) | authController.js:56 by username |
| Enquiry (Postgres, Prisma) | `listerId` + `listerType` | `listerId: String(req.customer._id)` at customerRoutes.js:228–231 | leadIngestService.js:65 (dedupe by phone, internal) |
| Lead (Postgres, Prisma) | none | — | keyed by `phone` (leadIngestService.js:90, 99). No FK to Mongo `Property` (plain text id, per CLAUDE.md). |
| PasswordResetRequest (Mongo) | none (public write) | — | — |

**Flags (fetch or update by ID alone with no ownership check):**
- None on developer or customer write paths. All of them use `ownerFilter` or `req.customer._id`.
- Admin-only by-id access: fine by role, not by owner. Listed above.
- `toggle-heart` / `compare` store unverified property IDs (see Auth model).
- `PUT /api/customers/listings/:id` and `DELETE` use `ownerFilter` (customerListingRoutes.js:33–34 → propertyController.js:1068, 1206). These are behind `customerListingOwner`, which is mounted only when `ENABLE_CUSTOMER_LISTINGS=true`.

---

## Existing tests

**Backend** (`backend/`)
- Runner: Vitest. `backend/package.json:7` `"test": "vitest run"`. No vitest config file; default include picks up `*.test.js`.
- Lint: ESLint (`backend/eslint.config.js`, `npm run lint`).
- Files: `backend/fakeTests/*.test.js` (48 files, incl. `*.int.test.js`). The folder name is `fakeTests` but the tests use real modules with an in-memory Mongo (`fakeTests/helpers/db.js:3, 8`, `mongodb-memory-server`).
- Helper Express apps: `fakeTests/helpers/testApp.js`, `roleSystemApp.js`, `customerRoutesApp.js`, `customerActivityApp.js`.
- Coverage by area:
  - Developer/admin auth: `auth.test.js`, `adminAuth.test.js`, `loginHardening.test.js`, `authRateLimit.test.js`, `propertyDeveloperAuth.test.js`, `developerAuth.int.test.js`, `ownerFilter.test.js`
  - Customer auth: `customerAuth.int.test.js`, `customerAuthRateLimit.int.test.js`, `customerSignupValidator.test.js`
  - Harness self-check: `harness.int.test.js`
  - Listings: `listingRules.test.js`, `listingSubmission.test.js`, `listingEditGuards.test.js`, `listingType.test.js`, `listingMedia.test.js`, `customerListings.test.js`, `propertyInputRules.test.js`, `propertyPublicFields.test.js`, `reviewVersion.test.js`
  - Admin: `adminApproval.test.js`, `adminReviewQueue.test.js`
  - Customers: `customerEnquiries.test.js`, `customerProfileFields.test.js`, `customerRateLimit.test.js`, `customerActivityHeart.test.js`, `customerActivityCompare.test.js`, `agentApplication.test.js`
  - Leads: `leadIntake.test.js`, `turnstile.test.js`
  - Search and browse: `search.test.js`, `searchEdgeCases.test.js`, `listingSearch.test.js`, `propertyFilters.test.js`, `propertyGrouping.test.js`, `propertyProjectUnits.test.js`, `propertyListedByFilter.test.js`, `locationSearch.test.js`, `discoverLocalities.test.js`, `discoverStages.test.js`
  - Other: `originCheck.test.js`, `health.test.js`, `smoke.test.js`, `validateEnv.test.js`, `errorLogging.test.js`, `gracefulShutdown.test.js`, `newsFallback.test.js`, `passwordResetRequest.test.js`, `plainText.test.js`

**Frontend** (`frontend-vite/`)
- Runner: Vitest with jsdom (`frontend-vite/vite.config.js:35–38`), setup at `src/test/setup.js`.
- 114 test files under `src/` (`*.test.*` and `__tests__/`).
- Auth and guards: `src/contexts/__tests__/AuthContext.test.jsx`, `src/components/__tests__/ProtectedRoute.test.jsx`, `src/components/__tests__/ProtectedCustomerRoute.test.jsx`, `src/api/api.test.js`, `src/constants/__tests__/roles.test.js`.
- Admin: `src/features/admin/**/__tests__/*` (AdminListings, RejectListingDialog, AgentApplications, etc.).
- Customer dashboard: `src/features/customer-dashboard/**/__tests__/*`.
- Developer form: `src/features/developer-dashboard/property-form/**/__tests__/*`; `src/components/DevDashboardPageComponents/SellPropertyFormComponents/__tests__/propertySchema.rules.test.js`.
- Compare: `src/features/compare/**/__tests__/*`, `src/contexts/__tests__/CompareContext.integration.test.jsx`.

**CI:** `.github/workflows/ci-cd.yml` (per CLAUDE.md, lint → test → build for both apps).

**E2E:** Playwright, `frontend-vite/playwright.config.js`, specs in `frontend-vite/e2e/*.e2e.js`; run with `npm run test:e2e`. Projects by file name: `*.setup.e2e.js` (developer login setup), `*.public.e2e.js` (no login), `*.developer.e2e.js` (logged-in developer). Target is `E2E_BASE_URL`, or a local dev server started by the config. `@axe-core/playwright` is installed for accessibility checks.
- Specs: `home.public`, `customerAuth.public`, `developerAuth.public`, `developer.setup`, `dashboard.developer`.
- **Not run in CI**: `ci-cd.yml` has no E2E step. Run them locally before a release.

---

## Unknowns

1. **Stack mismatch.** The request says `frontend/` on Vercel, Express + `pg`. The repo has `frontend-vite/` on Render, and Mongo is the main database (Prisma/Postgres is used only for leads and enquiries). This map follows the repo. Confirm.
2. **`/api/geocode/reverse`.** Resolved 25 Dec 2026: mounted, used by the header's location button.
3. **`ENABLE_CUSTOMER_LISTINGS` flag.** All `/api/customers/listings/*` routes exist only when this env var is `'true'` (server.js:63). Should the map treat them as in scope for tests now?
4. **Heart and compare IDs.** Should `toggle-heart` and `compare` reject IDs that are not real, approved properties? The code does not check today. Intended behaviour?
5. **Media signing.** `controllers/mediaController.js:39` (`signUploads`) does not appear to bind the signed upload to a listing id. I did not read `signBodySchema` in full. Is that intended?
6. **`/post-property`.** It has no route guard (App.jsx:176). Does `PostProperty` itself require login? I did not confirm.
7. **Locations and news.** `routes/locationRoutes.js:10` and `routes/newsRoutes.js:8` call services I did not read in full (external calls, caching). Do you want them traced?
8. **Admin list endpoints.** The "tables touched" for the admin GET routes are from the route names and service file names. I did not read every admin controller line by line.
9. **Test folder name.** Backend tests live in `backend/fakeTests/` but use real code and an in-memory Mongo. Rename, or leave as is?
10. **E2E.** Answered: Playwright is set up (see Existing tests). Open: it is not in CI.
