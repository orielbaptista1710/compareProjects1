// Finds the visitor's address: browser permission -> position -> our backend
// (OpenStreetMap Nominatim, the same service the mobile app uses) -> city.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import API from "../../../api/api";
import { useCity, readStoredCity } from "../../../contexts/CityContext";
import { matchCity } from "../../../utils/matchCity";

const ASKED_KEY = "locationAsked";
const REFRESH_EVERY_MS = 10 * 60 * 1000; // same as the app

const GOOD_FIX_M = 40; // same as the app
const SHARPEN_MS = 6000;
const ROUGH_FIX_M = 2000; // beyond this the area name would be a guess

// The first reading is often a rough one and sharpens over a few seconds, so
// watch and keep the best. The wait starts at the first reading: before that
// the visitor may still be answering the browser's question.
const getPosition = () =>
  new Promise((resolve, reject) => {
    let best = null;
    let timer;
    const finish = () => {
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best) resolve(best);
    };
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        if (!best) timer = setTimeout(finish, SHARPEN_MS);
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (best.coords.accuracy <= GOOD_FIX_M) finish();
      },
      (error) => {
        if (best) return; // keep the reading we have
        finish();
        reject(error);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  });

// GeolocationPositionError.code
const DENIED = 1;
const NO_POSITION = 2;
const TIMED_OUT = 3;

// The city of the internet connection, from the service the app falls back to.
// City only: this position can be many km off, too far for "nearest first".
const cityFromConnection = async () => {
  try {
    const res = await fetch("https://ipwho.is/?fields=success,city,region", { signal: AbortSignal.timeout(6000) });
    const { city, region } = await res.json();
    return matchCity([city, region].filter(Boolean));
  } catch {
    return null;
  }
};

// "granted" | "denied" | "prompt" (also when the browser can't tell)
const permissionState = async () => {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "prompt";
  }
};

const alreadyAsked = () => {
  try {
    const asked = localStorage.getItem(ASKED_KEY) !== null;
    localStorage.setItem(ASKED_KEY, "1");
    return asked;
  } catch {
    return true; // can't remember the answer, so don't ask on every visit
  }
};

/**
 * `onCity(city)` applies the detected city. `autoStart`: on the first visit offer
 * it once, later refresh a detected address quietly. `dialog` is the popup to
 * show: "ask", "blocked" or null.
 */
export function useDetectLocation({ onCity, autoStart }) {
  const { place, setPlace } = useCity();
  const [detecting, setDetecting] = useState(false);
  const [dialog, setDialog] = useState(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const run = useRef(0);

  // Drops an answer that is still on its way, e.g. after picking a city by hand
  const cancel = useCallback(() => {
    run.current += 1;
    setDetecting(false);
  }, []);

  const detect = useCallback(async ({ quiet = false } = {}) => {
    const fail = (message) => { if (!quiet) toast.error(message, { id: "location" }); };
    setDialog(null);
    if (!navigator.geolocation || !window.isSecureContext) {
      fail("Location isn't available on this page. Please choose a city.");
      return;
    }
    const id = ++run.current;
    setDetecting(true);
    try {
      const { coords } = await getPosition();
      // ~10 m for the name: rounding more names the wrong area near a border
      const { data } = await API.get("/api/geocode/reverse", {
        params: { lat: coords.latitude.toFixed(4), lon: coords.longitude.toFixed(4) },
      });
      if (id !== run.current) return;

      const city = matchCity(data.areas);
      if (!city) {
        fail(`We don't have listings near ${data.title || "you"} yet. Please choose a city.`);
        return;
      }
      const accuracy = Math.round(coords.accuracy);
      if (accuracy > ROUGH_FIX_M) {
        if (quiet) return;
        setPlace(null);
        onCity(city);
        toast(`Your device shared only a rough location (within ${Math.round(accuracy / 1000)} km). Showing ${city}.`, { id: "location" });
        return;
      }
      setPlace({ title: data.title || city, address: data.address, city, accuracy, near: `${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`, at: Date.now() });
      onCity(city);
    } catch (error) {
      if (id !== run.current) return;
      if (quiet) return;
      if (error?.code === DENIED) {
        setDialog("blocked");
        return;
      }
      // Allowed, but the device has no position (e.g. Windows location service off)
      if (error?.code === NO_POSITION || error?.code === TIMED_OUT) {
        const city = await cityFromConnection();
        if (id !== run.current) return;
        if (city) {
          setPlace(null);
          onCity(city);
          toast(`Your device didn't share an exact location. Showing ${city}, based on your internet connection.`, { id: "location" });
          return;
        }
      }
      fail("Couldn't find your location. Please try again or choose a city.");
    } finally {
      if (id === run.current) setDetecting(false);
    }
  }, [onCity, setPlace]);

  useEffect(() => {
    if (!autoStart || !navigator.geolocation || !window.isSecureContext) return;
    if (place) {
      if (Date.now() - place.at < REFRESH_EVERY_MS) return;
      permissionState().then((state) => { if (state === "granted") detect({ quiet: true }); });
    } else if (!readStoredCity() && !alreadyAsked()) {
      // The browser asks only after a click in our popup: a "Block" there is
      // hard to undo, and some browsers hide the question without a click
      permissionState().then((state) => {
        if (state === "granted") detect({ quiet: true });
        else if (state === "prompt") setDialog("ask");
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the site opens

  return { detect, detecting, cancel, dialog, closeDialog };
}
