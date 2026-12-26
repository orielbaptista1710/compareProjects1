# Notifications plan: app + web

Status: plan agreed 24 Dec 2026. **Phases 1, 2 and 3 are built (24 Dec 2026).** Phases 2 and 3 still need the Web Push key (owner task) and a test with real Firebase. The iPhone "Get our app" banner waits for the App Store link. The backend half of Phases 4 and 5 is built too. Next: the app, with [NOTIFICATIONS_APP_PROMPT.md](NOTIFICATIONS_APP_PROMPT.md).

## Goal

1. **Broadcast:** an admin sends one message from the web admin panel to all Android, iPhone and web users.
2. **Personal:** one person gets a message about their own account, such as "Your listing was approved", on every device they use.

Customers, agents and developers all receive notifications.

## Facts this plan relies on

- The app is built with Expo. The app backend and this web backend are separate.
- App and website use the same Firebase project ID (checked by the owner). Still to confirm: that the app uses Firebase for **login** (see "Owner tasks").
- Customers and agents are `Customer` documents (Firebase login). Developers and admins are `User` documents (cookie login). A recipient is therefore always an ID **plus** a model, like `userId` + `ownerModel` on listings.

## Design

```
Expo app ──┐                         ┌─ Expo Push → Android, iPhone
           ├─ devices ─ Web backend ─┤
Website  ──┘             + bell      └─ FCM       → browsers
```

- The web backend owns the device list and all sending. The app calls it directly to register a device; the app backend does not change.
- Mobile uses Expo Push (`expo-server-sdk`). Web uses FCM through the `firebase-admin` package already installed. Expo Push does not cover browsers.
- No Redis or queue at the current scale. Broadcasts are sent in batches with saved progress.

### Data (MongoDB)

| Collection | Holds |
|---|---|
| `Notification` | One personal message: recipient ID and model, type, title, text, link, read time, hidden time, created time; for audit, the admin and listings it is about |
| `Device` | Push token (unique), type (`expo` / `web`), platform (`android` / `ios` / `web`), `offers` on/off, recipient ID and model (empty when logged out), last seen |
| `Broadcast` | One admin message: title, text, link, audience, sender, status, progress, sent and failed counts |

The bell shows personal notifications and broadcasts together. Broadcasts are not copied per user.

### Rules

- Every feature sends through one `notify()` function in `backend/services/notificationService.js`.
- A failed notification is logged and never fails the approval or enquiry that caused it.
- Never trust a user ID or email sent by a client. A device is linked only through a verified login.
- Logout unlinks the device, so the next person on it does not get someone else's messages.
- No phone numbers, names of enquirers or enquiry text in a push: it shows on the lock screen.
- Broadcasts go only to devices with `offers` on. Service messages do not need it.
- Links are paths inside our own site or app, never an outside address.
- Notifications are never deleted. Clearing the bell only hides them (`hiddenAt`), and the bell shows the last 90 days. Admins keep the full record.
- Delete tokens that Expo or FCM reports as no longer registered.

## Phase 1: base and bell icon (this repo)

- `Notification` model, `notify()`, and tests.
- List, unread count and mark-as-read APIs, scoped to the logged-in recipient:
  - Customers and agents: `/api/customers/notifications` (`protectCustomer`)
  - Developers: `/api/auth/notifications` (`protect`). It must sit under `/api/auth/`, `/api/properties/` or `/api/admin/`, or the frontend treats it as a customer request.
- Bell icon with unread count in the site header (`frontend-vite/src/shared/Header/`) and the developer dashboard.

| Event | Goes to | Hook |
|---|---|---|
| Listing approved or rejected | Listing owner | `updatePropertyStatus` in `services/propertyAdminService.js` |
| Same, in bulk | Each owner | `bulkUpdatePropertyStatus` in the same file |
| Agent approved, rejected or suspended | The agent | `reviewAgent` in `services/agentAdminService.js` |
| New enquiry on a listing | Listing owner, only if an owner or agent (developers don't receive enquiries) | `controllers/leadController.js`, after `ingestEnquiry` returns `created` (not `duplicate`) |

Notes: older listings have no `ownerModel`; treat them as developer listings. `ingestEnquiry` returns only an ID today, so the hook also needs the listing's owner. Use the approved listing from the database, never client input.

**Done when:** each event above shows in the right person's bell, and nobody can read another person's notifications.

## Phase 2: web push (this repo)

- `Device` model. Register and remove a device: `/api/devices` when logged out (rate limited, token format checked), and login-checked routes under `/api/customers/` and `/api/auth/` that link it to the person.
- Firebase messaging service worker, and FCM sending inside `notify()`.
- Ask for permission after a useful action (for example shortlisting), never on page load.
- iPhone browsers get web push only when the site is added to the Home Screen. Show those visitors a "Get our app" banner instead.

**Done when:** a developer or customer gets an alert with the site closed, and stops getting personal ones after logout.

## Phase 3: admin "Send notification" page (this repo)

- New **Notifications** tab in `pages/Admin/AdminDashboard.jsx`, beside Listings and Agents.
- Title, message, link, audience (All / Android / iPhone / Web), preview, test send, a confirm step with the device count, and history. Also a view of personal notifications for audit.
- Admin-only API (`protect`, `isAdmin`). Save the broadcast, reply, then send in batches (500 for FCM, 100 for Expo). Save progress after each batch so a restart continues without sending twice.

**Done when:** an admin can reach all web devices, and sees sent and failed counts.

## Phase 4: Expo app (app repo + this repo)

- App: `expo-notifications`, permission, `getExpoPushTokenAsync()`, register the device, open the right screen on tap.
- App: an "Offers and updates" question and a settings switch. Apple requires opt-in and a way to turn off promotional pushes (guideline 4.5.4).
- This repo: send with `expo-server-sdk`, check receipts later, delete tokens marked `DeviceNotRegistered`.
- Needs an EAS development build and real phones. Remote push does not work in Expo Go on Android.

**Done when:** a broadcast reaches an Android phone and an iPhone.

## Phase 5: personal notifications in the app (app repo + small change here)

- The app sends its Firebase login token when registering the device; `protectCustomer` verifies it and the device is linked.
- Decide what happens to people who signed up only in the app: they may have no `Customer` document, so the web backend answers "Customer not found". Either create the profile on first login or link it later.
- If the app turns out to have its own login: the app backend tells this backend, with a secret key, which **verified email** owns the device. Never match by phone, because the website does not verify phone numbers yet.

**Done when:** "Your listing was approved" reaches the owner's phone and browser.

## Owner tasks

| Before | Task |
|---|---|
| Phase 1 | Nothing |
| Phase 2 | Firebase Console > Project settings > Cloud Messaging > Web Push certificates: generate a key pair and set the public key as `VITE_FIREBASE_VAPID_KEY` in `frontend-vite/.env`. Test on `localhost` or HTTPS; web push does not work on `http://192.168.x.x` |
| Phase 3 | Decide which admins may send (built as: every admin) |
| Phase 4 | EAS account. FCM V1 service account key uploaded to EAS. Apple Developer account ($99/year; start early). Expo push security token in `backend/.env`. An Android phone and an iPhone for testing |
| Phase 5 | Create a test account in the app and check that it appears in Firebase > Authentication > Users |
| Going live | Mention device tokens and notifications in the privacy policy, and that notification records are kept after a user clears them, and for how long. Release a new app version |

Never commit service account keys or tokens, or paste them into chat.

## Limits to expect

- "All users" means people who allowed notifications.
- Push is not guaranteed. Consider email or WhatsApp for new enquiries later.

## Later, not in this plan

Price-drop alerts, saved-search alerts, per-type preferences, scheduled broadcasts, email and WhatsApp.
