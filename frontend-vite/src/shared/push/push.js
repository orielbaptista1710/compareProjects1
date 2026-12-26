// Browser notifications: permission, this browser's Firebase token, and which
// account the backend sends to it. Needs VITE_FIREBASE_VAPID_KEY; without it, or
// in a browser that can't (iPhone Safari unless added to the Home Screen),
// everything here does nothing.
import API from "../../api/api";
import { readStoredCity } from "../../contexts/CityContext";

export const ANONYMOUS_DEVICES = "/api/devices"; // no account: offers only
export const CUSTOMER_DEVICES = "/api/customers/devices";
export const DEVELOPER_DEVICES = "/api/auth/devices";
export const devicesUrlFor = (notificationsUrl) => notificationsUrl.replace(/notifications$/, "devices");

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;
const STORAGE_KEY = "pushDevice"; // { token, linkedTo, at, city }
const UNLINKING = "unlinking"; // logged out, but the server may not know yet
const RESYNC_MS = 24 * 60 * 60 * 1000;

const read = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
};
const save = (value) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* registers again next visit */ }
};

const isSupported = () =>
  Boolean(VAPID_KEY) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** "unsupported" | "blocked" (in the browser's settings) | "on" | "off" */
export const pushStatus = () => {
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && read()?.token ? "on" : "off";
};

// Firebase messaging is only downloaded by people who turn notifications on
const loadMessaging = async () => {
  const [messaging, { default: app }] = await Promise.all([
    import("firebase/messaging"),
    import("../../config/firebase"),
  ]);
  return { ...messaging, instance: messaging.getMessaging(app) };
};

const register = async (devicesUrl) => {
  // The worker reports taps on an alert, and has no other way to know the API's address
  await navigator.serviceWorker.register(`/push-sw.js?api=${encodeURIComponent(API.defaults?.baseURL ?? "")}`);
  const serviceWorkerRegistration = await navigator.serviceWorker.ready;
  const { getToken, instance } = await loadMessaging();
  const token = await getToken(instance, { vapidKey: VAPID_KEY, serviceWorkerRegistration });
  const city = readStoredCity();
  await API.post(devicesUrl, { token, platform: "web", city });
  save({ token, linkedTo: devicesUrl, at: Date.now(), city });
};

/** After choosing another city: admins can send a message to one city only. */
export const updatePushCity = async () => {
  const stored = read();
  const city = readStoredCity();
  if (!stored?.token || stored.linkedTo === UNLINKING || (stored.city ?? null) === city) return;
  try {
    await API.post(stored.linkedTo, { token: stored.token, platform: "web", city });
    // Someone may have logged in or out while this was on its way
    if (read()?.linkedTo === stored.linkedTo) save({ ...read(), city });
  } catch (err) {
    console.error("Push city update failed:", err.response?.status || err.code || err.message);
  }
};

/** Asks for permission; call only from a click. Returns the new pushStatus(). */
export const enablePush = async (devicesUrl) => {
  if ((await Notification.requestPermission()) === "granted") await register(devicesUrl);
  return pushStatus();
};

/** What to tell the user when enablePush throws. */
export const pushErrorText = (err) => {
  // The browser refused before our server was asked. Brave does this by default.
  if (err.name === "AbortError") {
    return navigator.brave
      ? 'Brave is blocking alerts. In Brave\'s settings, search for "push messaging", turn on "Use Google services for push messaging", restart Brave and try again.'
      : "Your browser is blocking alerts. Check its privacy settings, or try another browser.";
  }
  return "Couldn't change alerts. Please try again.";
};

/** Links this browser to the account that is logged in now, if it allowed notifications. */
export const syncPush = async (devicesUrl) => {
  if (!isSupported() || Notification.permission !== "granted") return;
  const stored = read();
  if (stored?.linkedTo === devicesUrl && Date.now() - stored.at < RESYNC_MS) return;
  try {
    await register(devicesUrl);
  } catch (err) {
    console.error("Push sync failed:", err.response?.status || err.code || err.message);
  }
};

/**
 * After logout: personal messages must stop, offers may continue. Marked first, so
 * if the request fails it is repeated on the next visit or by the next login.
 */
export const unlinkPush = async (devicesUrl) => {
  const stored = read();
  if (!stored?.token || ![devicesUrl, UNLINKING].includes(stored.linkedTo)) return;
  save({ ...stored, linkedTo: UNLINKING });
  try {
    await API.post(ANONYMOUS_DEVICES, { token: stored.token, platform: "web" });
    // Someone may have logged in while this was on its way
    if (read()?.linkedTo === UNLINKING) save({ ...stored, linkedTo: ANONYMOUS_DEVICES, at: Date.now() });
  } catch (err) {
    console.error("Push unlink failed:", err.response?.status || err.code || err.message);
  }
};
