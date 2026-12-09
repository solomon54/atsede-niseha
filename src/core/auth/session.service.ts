// src/core/auth/session.service.ts

import { cookies, headers } from "next/headers";

import { adminAuth } from "@/services/firebase/admin";

import {
  clearStaleDeviceCookie,
  DEVICE_COOKIE,
  isDeviceRevoked,
  revokeCurrentDevice,
} from "./device.service";

const SESSION_NAME = "atsede_session";

/**
 * Exchange a UID for a Session Cookie by bypassing client-side login.
 * Used during account claiming and registration.
 */
export async function createSessionFromUid(uid: string) {
  // 1. Generate a Custom Token (Server-side)
  const customToken = await adminAuth.createCustomToken(uid);

  // 2. Exchange Custom Token for ID Token via Google Identity Toolkit REST API
  const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${API_KEY}`,
    {
      method: "POST",
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
      headers: { "Content-Type": "application/json" },
    }
  );

  const data = await res.json();
  if (!data.idToken) throw new Error("Failed to exchange custom token");

  // 3. Hand off the real ID Token to your existing session logic
  const token = await createSession(data.idToken);
  // Drop a device cookie that belongs to a revoked/old account so it does not
  // reject the user immediately after a fresh login.
  await clearStaleDeviceCookie(uid).catch(() => {});
  return token;
}

export async function getSession() {
  const cookieStore = await cookies();
  let sessionCookie = cookieStore.get(SESSION_NAME)?.value;

  if (!sessionCookie) {
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      sessionCookie = authHeader.slice(7).trim();
    } else {
      sessionCookie = headerStore.get("x-session-token") || undefined;
    }
  }

  if (!sessionCookie) return null;
  try {
    const decodedToken = await adminAuth.verifySessionCookie(
      sessionCookie,
      true
    );

    // Per-device revocation: if this browser was explicitly signed out from
    // another device, reject the session. Bulk sign-out is already enforced by
    // Firebase's own `checkRevoked` above.
    const deviceId = cookieStore.get(DEVICE_COOKIE)?.value;
    if (await isDeviceRevoked(deviceId, decodedToken.uid)) {
      try {
        cookieStore.delete(SESSION_NAME);
      } catch {
        // Cookie mutation is not allowed in every context; the caller will
        // treat a null session as signed-out regardless.
      }
      return null;
    }

    return decodedToken;
  } catch (error) {
    console.error("Session verification failed:", error);
    return null;
  }
}

export async function createSession(idToken: string) {
  const sessionCookie = await adminAuth.createSessionCookie(idToken, {
    expiresIn: 5 * 24 * 60 * 60 * 1000, // 5 days
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_NAME, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  // Device registration happens on the first web request (GET
  // /api/auth/refresh) where a cookie jar is guaranteed to exist. Native
  // clients have no cookie jar, so registering here would create a duplicate
  // device record on every login.
  return sessionCookie;
}

export async function destroySession() {
  const cookieStore = await cookies();

  // Tombstone the current device so it disappears from the account's device
  // list and cannot be reused by a lingering session cookie.
  try {
    await revokeCurrentDevice();
  } catch {
    // best-effort
  }

  cookieStore.delete(SESSION_NAME);
  try {
    cookieStore.delete(DEVICE_COOKIE);
  } catch {
    // ignore
  }
}
