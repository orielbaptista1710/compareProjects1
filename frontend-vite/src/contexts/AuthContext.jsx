/* eslint-disable react-refresh/only-export-components */

import { useEffect, useRef, useState } from "react";
import { createContext } from "react";
import { signOut } from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";

import { CustomerAuth } from "../config/firebase";
import API from "../api/api";
import { clearListingDrafts } from "../features/listings/draftStorage";
import { CUSTOMER_DEVICES, unlinkPush } from "../shared/push/push";

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncingProfile, setSyncingProfile] = useState(false);
  // Signed in with Firebase, but our server couldn't return the profile (cold
  // start, network). Lets the profile page offer "Try again" instead of a blank.
  const [profileError, setProfileError] = useState(false);

  // Used to invalidate older async auth/profile requests.
  const authRequestIdRef = useRef(0);

  // Prevent state updates after the provider unmounts.
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;

    const unsubscribe = CustomerAuth.onAuthStateChanged(
      async (firebaseUser) => {
        // Every auth event gets a unique request ID.
        // Any older async operation becomes stale.
        const requestId = ++authRequestIdRef.current;

        if (!firebaseUser) {
          if (!mountedRef.current) return;

          setCurrentUser(null);
          setProfileError(false);
          setSyncingProfile(false);
          setLoading(false);
          // Signed out without going through logout() (session expired, signed
          // out in another tab): the cached listings must not outlive the account.
          queryClient.clear();
          // Nor may its notifications keep coming to this browser
          unlinkPush(CUSTOMER_DEVICES);

          return;
        }

        if (!mountedRef.current) return;

        setSyncingProfile(true);
        setProfileError(false);

        try {
          // Refresh/validate the Firebase token.
          await firebaseUser.getIdToken(true);

          // Check whether this auth request is still current.
          if (
            !mountedRef.current ||
            requestId !== authRequestIdRef.current
          ) {
            return;
          }

          const { data } = await API.get("/api/customers/me");

          // Ignore stale responses.
          if (
            !mountedRef.current ||
            requestId !== authRequestIdRef.current
          ) {
            return;
          }

          setCurrentUser(data?.customer ?? null);
        } catch (error) {
          // Ignore errors from stale requests.
          if (
            !mountedRef.current ||
            requestId !== authRequestIdRef.current
          ) {
            return;
          }

          // Status/code only: the axios error's config holds the Firebase ID token.
          console.error("AuthContext /me error:", error.response?.status || error.code || error.message);

          setCurrentUser(null);
          setProfileError(true);
        } finally {
          // Only the latest request may update loading state.
          if (
            mountedRef.current &&
            requestId === authRequestIdRef.current
          ) {
            setSyncingProfile(false);
            setLoading(false);
          }
        }
      }
    );

    return () => {
      mountedRef.current = false;

      // Invalidate any in-flight async auth request.
      authRequestIdRef.current += 1;

      unsubscribe();
    };
  }, [queryClient]); // queryClient never changes, so this still runs once

  const logout = async () => {
    // Invalidate any in-flight profile request before logout.
    authRequestIdRef.current += 1;

    setSyncingProfile(false);
    setProfileError(false);
    setCurrentUser(null);

    // The contact-form draft holds name/phone/email in plain text; don't leave
    // it for the next person on this browser (AUTH-16). The compare list is
    // cleared by CompareSync on the same logout.
    try {
      localStorage.removeItem("contactFormDraft");
    } catch {
      // storage unavailable (private mode) — nothing to clear
    }
    // Same for unfinished listings (address, description): wiped for everyone
    // on this browser, so the next person on a shared computer doesn't get them.
    clearListingDrafts();
    // Cached server data (My listings, shortlist…) is keyed without the user, so
    // the next account to log in here would see it until the refetch lands.
    queryClient.clear();

    try {
      await signOut(CustomerAuth);
    } catch (error) {
      console.error("Logout error:", error);
      throw error;
    }
  };

  const refreshUser = async () => {
    const user = CustomerAuth.currentUser;

    if (!user) {
      setCurrentUser(null);
      setProfileError(false);
      return;
    }

    const requestId = ++authRequestIdRef.current;

    try {
      setSyncingProfile(true);
      setProfileError(false);

      await user.getIdToken(true);

      if (
        !mountedRef.current ||
        requestId !== authRequestIdRef.current
      ) {
        return;
      }

      const { data } = await API.get("/api/customers/me");

      if (
        !mountedRef.current ||
        requestId !== authRequestIdRef.current
      ) {
        return;
      }

      setCurrentUser(data?.customer ?? null);
    } catch (error) {
      if (
        !mountedRef.current ||
        requestId !== authRequestIdRef.current
      ) {
        return;
      }

      console.error("refreshUser error:", error.response?.status || error.code || error.message);
      // The profile we already had is kept. profileError only matters to the
      // page when there is no profile (currentUser is null).
      setProfileError(true);
    } finally {
      if (
        mountedRef.current &&
        requestId === authRequestIdRef.current
      ) {
        setSyncingProfile(false);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        syncingProfile,
        profileError,
        logout,
        refreshUser,
        // After a save: the profile the server returned, unless they signed out meanwhile.
        updateProfile: (customer) => setCurrentUser((prev) => (prev?._id === customer._id ? customer : prev)),
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
}