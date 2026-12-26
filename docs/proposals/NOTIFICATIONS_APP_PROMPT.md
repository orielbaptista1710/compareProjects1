# Prompt: notifications in the Expo app (Phases 4 and 5)

Copy everything below the line into Claude Code, opened in the **app** repo. Replace `<WEB_BACKEND_URL>` first.

---

Add push notifications to this Expo app. The sending side already exists in a separate web backend. Your work is only in this app: ask permission, register the phone with that backend, and open the right screen when a notification is tapped.

First read this repo: the Expo SDK version, `app.json`/`app.config.*`, the navigation setup, the login code, how API calls are made, and any existing notification code. Then show me a short plan and wait for my OK before changing files. Follow the repo's existing patterns. Check the Expo docs for the SDK version installed here instead of relying on memory.

## Web backend API

Base URL: `<WEB_BACKEND_URL>` (put it in the app's existing env/config system, for example `EXPO_PUBLIC_WEB_API_URL`). It is **not** this app's own backend.

| Call | When | Headers |
|---|---|---|
| `POST /api/devices` | Nobody is logged in, and right after logout (this unlinks the phone from the account) | none |
| `POST /api/customers/devices` | Logged in (links the phone to the account) | `Authorization: Bearer <Firebase ID token>` |
| `DELETE /api/devices` | The user turns all notifications off in the app | none |

Body for both POST calls, as JSON:

```json
{ "token": "ExponentPushToken[...]", "platform": "android", "offers": false }
```

- `platform` is `"android"` or `"ios"`. `offers` is required and must be a boolean.
- Body for DELETE: `{ "token": "ExponentPushToken[...]" }`.
- Success is `200 { "success": true }`. `400` means an invalid body, `401` a missing or invalid login or no website profile for this Firebase user, `403` a suspended account, `429` too many requests (limit is 60 per minute).
- The same token can be sent again at any time. Each POST replaces the previous state, so always send the current `offers` value.

## What a notification contains

`title`, `body`, and `data.link`: a path on the website. Android channel ID: `default`. Map the links to this app's screens:

| `data.link` | Open |
|---|---|
| `/customer-profile?tab=listings` | My listings |
| `/customer-profile?tab=enquiries` | Enquiries |
| `/customer-profile` | Profile |
| `/properties` (may have query filters) | Property list or search |
| `/property/<id>` | That property |
| `/compare` | Compare |
| `/` or anything unknown | Home |

If a screen does not exist in this app, open the closest one and tell me. Accept only links that start with a single `/`. Never open an outside address from a notification.

## Requirements

1. **Setup:** install `expo-notifications` (and `expo-device`, `expo-constants` if missing) with `npx expo install`. Add the config plugin. Get the token with `getExpoPushTokenAsync({ projectId })`, using the EAS project ID from the config.
2. **Android:** create the `default` channel before asking for permission or a token. Android 13 and later need the runtime permission.
3. **Permission:** never ask at app launch. First show our own short screen or sheet after a useful action (for example saving a property, or after login), then the system question. If the user refuses, don't ask again automatically; show a way to open the phone's settings.
4. **Offers are a separate choice (Apple guideline 4.5.4):** a clear "Offers and updates" question, **off by default**, plus a switch in the app's settings. Changing the switch sends the POST again with the new `offers` value. Personal messages (listing approved, new enquiry) work with offers off.
5. **When to register:** after permission is granted, after login, after logout, when the offers switch changes, when the push token changes (`addPushTokenListener`), and on app start if the last success was more than 24 hours ago. Remember the last success locally.
6. **Login:** check that this app logs users in with **Firebase Auth**. If it does, send a fresh Firebase ID token (`getIdToken()`). If the app has its own login instead, stop and tell me: the linking then needs a different design. Never send a user ID, email or phone number to identify the user.
7. **`401` on the linking call:** some people signed up only in the app and have no website profile yet. Register the phone with `POST /api/devices` instead, so offers still work, and don't show an error. Try linking again on the next app start.
8. **Logout:** call `POST /api/devices` so the next person on this phone doesn't get the previous person's messages. Logout must succeed even if this call fails. In that case remember it and repeat it on the next start, or replace it with the linking call if someone else logs in first.
9. **Receiving:** show notifications while the app is open too. Handle taps when the app is open, in the background, and fully closed (cold start), and wait until navigation is ready before opening the screen. Don't handle the same tap twice.
10. **Failures:** a registration failure must never block or crash the app. Don't log push tokens or Firebase tokens.
11. **Simulators and Expo Go:** skip registration quietly on simulators. Remote push doesn't work in Expo Go on Android, so use an EAS development build.

## Tests

Add tests in this repo's existing test setup for: the link-to-screen mapping (including unknown and outside links), which endpoint is called for logged in / logged out / after logout, the `401` fallback, and that `offers` starts as `false`. If the repo has no test setup, tell me instead of adding one.

## Things only I can do

Give me exact steps for each of these when it is needed, and don't try to do them yourself:

- EAS login and `eas init`, if the project has no project ID.
- Android: create the FCM V1 service account key and upload it to EAS (`eas credentials`).
- iPhone: the paid Apple Developer account and the APNs key through EAS.
- Install the development build on a real Android phone and a real iPhone.

Never commit service account keys, `.p8` files or tokens, and never ask me to paste them into the chat.

## Finish with

1. The files you changed, and anything you could not test.
2. A manual test list for a real phone: permission, a test message from https://expo.dev/notifications with `data` set to `{"link": "/properties"}`, a tap from the closed app, offers on and off, logout, and login as another user.
3. Whether the app uses Firebase login, and whether app-only users have a website profile. The web backend team needs both answers.
