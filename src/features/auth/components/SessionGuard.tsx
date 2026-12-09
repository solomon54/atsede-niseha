"use client";
// src/features/auth/components/SessionGuard.tsx

import { useEffect } from "react";

/**
 * Lightweight session watchdog.
 *
 * When an account owner signs a device out from another device, that device's
 * server session becomes invalid. This periodic check notices the 401 and sends
 * the (now revoked) browser back to the gateway, instead of leaving a stale
 * authenticated shell on screen.
 */
export function SessionGuard() {
  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const res = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
        });
        if (!cancelled && res.status === 401) {
          window.location.assign("/");
        }
      } catch {
        // Offline / transient error — try again on the next tick.
      }
    };

    void check();

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(check, 60_000);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, []);

  return null;
}
