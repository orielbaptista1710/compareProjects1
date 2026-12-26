//frontend/src/contexts/CityContext.jsx

/* eslint-disable react-refresh/only-export-components */
import { useCallback, useMemo, useState } from "react";
import { TOP_SELECTOR_CITIES } from "../database/citySelectorData";

import { createContext, useContext } from "react";
export const CityContext = createContext();

export const useCity = () => {
  const ctx = useContext(CityContext);
  if (!ctx) {
    throw new Error("useCity must be used inside CityProvider");
  }
  return ctx;
};


// City shown/applied when the visitor has not chosen one yet.
export const DEFAULT_CITY = "Mumbai";

const STORAGE_KEY = "selectedCity";

// localStorage can throw (Safari private mode, blocked site data, full quota).
// This provider wraps the whole app, so storage problems must never crash it.
// Only a city the selector actually offers is trusted: anything else in storage
// (edited by hand, left by an old version) falls back to the default.
// null while the visitor has not chosen one: the default is never stored, because
// notifications for one city go by what is stored (shared/push/push.js).
export const readStoredCity = () => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return TOP_SELECTOR_CITIES.some(({ name }) => name === stored) ? stored : null;
  } catch {
    return null;
  }
};

// The detected address: { title, address, city, near: "lat,lng", at }.
const PLACE_KEY = "detectedPlace";
const readStoredPlace = () => {
  try {
    const place = JSON.parse(localStorage.getItem(PLACE_KEY));
    return typeof place?.near === "string" && typeof place.title === "string" ? place : null;
  } catch {
    return null;
  }
};

export const CityProvider = ({ children }) => {
  const [city, setCityState] = useState(() => readStoredCity() || DEFAULT_CITY);

  const setCity = useCallback((next) => {
    setCityState(next);
    try {
      if (next) {
        localStorage.setItem(STORAGE_KEY, next);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore: the city still works for this visit, it just isn't remembered
    }
  }, []);

  const [storedPlace, setStoredPlace] = useState(readStoredPlace);
  const setPlace = useCallback((next) => {
    setStoredPlace(next);
    try {
      if (next) localStorage.setItem(PLACE_KEY, JSON.stringify(next));
      else localStorage.removeItem(PLACE_KEY);
    } catch {
      // ignore: the address still works for this visit
    }
  }, []);
  // Only counts while its own city is selected (a link can switch the city)
  const place = storedPlace?.city === city ? storedPlace : null;

  // Stable value so consumers only re-render when the city actually changes.
  const value = useMemo(() => ({ city, setCity, place, setPlace }), [city, setCity, place, setPlace]);

  return (
    <CityContext.Provider value={value}>
      {children}
    </CityContext.Provider>
  );
}; 


