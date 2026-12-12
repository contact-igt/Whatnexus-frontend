"use client";

import { useCallback, useEffect } from "react";
import { useDispatch } from "react-redux";
import { useAuth } from "@/redux/selectors/auth/authSelector";
import { setSessionInitialized } from "@/redux/slices/auth/authSlice";
import { initializeAuthSession, markAuthSessionRecoveryPending } from "@/helper/axios";
import { getTokenExpiryMs, TOKEN_REFRESH_SKEW_MS, tokenNeedsRefresh } from "@/lib/authSessionUtils";

export const AuthSessionGate = ({ children }: { children: React.ReactNode }) => {
  const dispatch = useDispatch();
  const { token, refreshToken, sessionInitialized } = useAuth();

  const recoverSession = useCallback(async (forceRefresh = false) => {
    const result = await initializeAuthSession(forceRefresh);
    if (result !== "deferred") dispatch(setSessionInitialized(true));
    return result;
  }, [dispatch]);

  useEffect(() => {
    let mounted = true;
    dispatch(setSessionInitialized(false));
    void initializeAuthSession().then((result) => {
      if (mounted && result !== "deferred") dispatch(setSessionInitialized(true));
    });
    return () => { mounted = false; };
  }, [dispatch]);

  useEffect(() => {
    if (!sessionInitialized || !token) return;
    const expiresAt = getTokenExpiryMs(token);
    if (!expiresAt) {
      markAuthSessionRecoveryPending();
      void recoverSession();
      return;
    }

    const timeout = window.setTimeout(() => {
      markAuthSessionRecoveryPending();
      void recoverSession();
    }, Math.max(0, expiresAt - Date.now() - TOKEN_REFRESH_SKEW_MS));

    return () => window.clearTimeout(timeout);
  }, [dispatch, recoverSession, sessionInitialized, token]);

  useEffect(() => {
    if (!token && !refreshToken) return;
    const handleResume = () => {
      if (document.visibilityState === "hidden" || (sessionInitialized && token && !tokenNeedsRefresh(token))) return;
      markAuthSessionRecoveryPending();
      void recoverSession(!sessionInitialized);
    };
    const handleOnline = () => {
      if (sessionInitialized && token && !tokenNeedsRefresh(token)) return;
      markAuthSessionRecoveryPending();
      void recoverSession(!sessionInitialized);
    };

    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("online", handleOnline);
    };
  }, [dispatch, recoverSession, refreshToken, sessionInitialized, token]);

  return <>{children}</>;
};
