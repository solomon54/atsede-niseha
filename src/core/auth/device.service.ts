// src/core/auth/device.service.ts
import "server-only";

import { randomUUID } from "node:crypto";

import { cookies, headers } from "next/headers";

import { adminDb } from "@/services/firebase/admin";

/**
 * Device / session registry.
 *
 * Firebase session cookies do not carry a per-device identifier, so we keep a
 * lightweight registry in Firestore and bind each browser to a device id via
 * an httpOnly cookie. This lets the account owner see where they are signed in
 * and revoke individual devices.
 *
 * Bulk revocation ("sign out everywhere else") does NOT rely on this registry:
 * it uses Firebase's own `revokeRefreshTokens`, which invalidates every session
 * cookie and ID token for the user except ones minted afterwards.
 */

export const DEVICE_COOKIE = "atsede_device";
const COLLECTION = "UserSessions";
const MAX_DEVICES = 100;
const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60;

export interface DeviceRecord {
  sessionId: string;
  uid: string;
  label: string;
  browser: string;
  platform: string;
  ip: string;
  userAgent: string;
  createdAt: number;
  lastSeenAt: number;
  revoked: boolean;
  revokedAt: number | null;
}

export interface PublicDevice {
  sessionId: string;
  label: string;
  browser: string;
  platform: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}

interface DetectedClient {
  label: string;
  browser: string;
  platform: string;
}

function detectClient(userAgent: string): DetectedClient {
  const s = userAgent.toLowerCase();

  let platform = "Unknown device";
  if (/ipad/.test(s)) platform = "iPad";
  else if (/iphone/.test(s)) platform = "iPhone";
  else if (/ipod/.test(s)) platform = "iPod";
  else if (/android/.test(s)) platform = "Android";
  else if (/windows/.test(s)) platform = "Windows";
  else if (/mac os x|macintosh/.test(s)) platform = "macOS";
  else if (/linux/.test(s)) platform = "Linux";

  let browser = "Browser";
  if (/edg\//.test(s)) browser = "Edge";
  else if (/opr\/|opera/.test(s)) browser = "Opera";
  else if (/chrome|crios/.test(s)) browser = "Chrome";
  else if (/firefox|fxios/.test(s)) browser = "Firefox";
  else if (/safari/.test(s)) browser = "Safari";

  return { browser, platform, label: `${browser} · ${platform}` };
}

async function readRequestMeta(): Promise<
  DetectedClient & { ip: string; userAgent: string }
> {
  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent") || "";
  const forwarded = headerStore.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip")?.trim() ||
    "";

  return { userAgent, ip, ...detectClient(userAgent) };
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export interface DeviceRegistration {
  sessionId: string;
  /** True when this request created a brand-new device record. */
  isNew: boolean;
  label: string;
  browser: string;
  platform: string;
  ip: string;
}

/**
 * Returns the device for the current request, registering this browser if it
 * has no device cookie yet. MUST run in a Route Handler / Server Action
 * context because it sets a cookie.
 */
export async function ensureCurrentDevice(
  uid: string
): Promise<DeviceRegistration> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(DEVICE_COOKIE)?.value;

  if (existing) {
    const ref = adminDb.collection(COLLECTION).doc(existing);
    const snap = await ref.get();
    const data = snap.data() as DeviceRecord | undefined;
    if (snap.exists && data && data.uid === uid && !data.revoked) {
      // Throttle the last-seen write to at most once per minute.
      if (Date.now() - (data.lastSeenAt || 0) > 60_000) {
        await ref
          .set({ lastSeenAt: Date.now() }, { merge: true })
          .catch(() => {});
      }
      return {
        sessionId: existing,
        isNew: false,
        label: data.label,
        browser: data.browser,
        platform: data.platform,
        ip: data.ip,
      };
    }
  }

  const meta = await readRequestMeta();
  const sessionId = randomUUID();
  const now = Date.now();
  const record: DeviceRecord = {
    sessionId,
    uid,
    label: meta.label,
    browser: meta.browser,
    platform: meta.platform,
    ip: meta.ip,
    userAgent: meta.userAgent.slice(0, 500),
    createdAt: now,
    lastSeenAt: now,
    revoked: false,
    revokedAt: null,
  };

  await adminDb.collection(COLLECTION).doc(sessionId).set(record);
  cookieStore.set(DEVICE_COOKIE, sessionId, cookieOptions());
  return {
    sessionId,
    isNew: true,
    label: meta.label,
    browser: meta.browser,
    platform: meta.platform,
    ip: meta.ip,
  };
}

export async function getCurrentDeviceId(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(DEVICE_COOKIE)?.value;
}

/**
 * Removes a device cookie that points to a revoked document or a different
 * account. Without this a browser that was signed out (or switched accounts)
 * would keep presenting the stale id and be rejected right after logging in.
 * MUST run in a Route Handler / Server Action context.
 */
export async function clearStaleDeviceCookie(uid: string): Promise<void> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(DEVICE_COOKIE)?.value;
  if (!sessionId) return;

  try {
    const snap = await adminDb.collection(COLLECTION).doc(sessionId).get();
    const data = snap.data() as DeviceRecord | undefined;
    if (!snap.exists || !data || data.uid !== uid || data.revoked) {
      cookieStore.delete(DEVICE_COOKIE);
      forgetDevice(sessionId);
    }
  } catch {
    // Best-effort; a failed check must not block login.
  }
}

/**
 * Mark the current browser's device as revoked (used on logout so the account
 * owner no longer sees it as an active device). The document is kept as a
 * tombstone so a stolen session cookie cannot resurrect the session by simply
 * dropping the device cookie.
 */
export async function revokeCurrentDevice(): Promise<void> {
  const sessionId = await getCurrentDeviceId();
  if (!sessionId) return;
  await adminDb
    .collection(COLLECTION)
    .doc(sessionId)
    .set({ revoked: true, revokedAt: Date.now() }, { merge: true })
    .catch(() => {});
  forgetDevice(sessionId);
}

/**
 * Short-lived cache so the revocation check does not add a Firestore read to
 * every single request. Revocation in the same server instance is applied
 * immediately via `forgetDevice`.
 */
const revokeCache = new Map<string, { revoked: boolean; expires: number }>();
const REVOKE_CACHE_TTL_MS = 5_000;

function forgetDevice(sessionId: string) {
  revokeCache.delete(sessionId);
}

/**
 * True when the current request's device has been explicitly revoked.
 * A missing device cookie (native app / legacy session) is NOT treated as
 * revoked — bulk sign-out is enforced by Firebase itself.
 */
export async function isDeviceRevoked(
  deviceId: string | undefined,
  uid: string
): Promise<boolean> {
  if (!deviceId) return false;

  const cached = revokeCache.get(deviceId);
  if (cached && cached.expires > Date.now()) return cached.revoked;

  try {
    const snap = await adminDb.collection(COLLECTION).doc(deviceId).get();
    if (!snap.exists) {
      // Unknown/legacy cookie — allow, will be registered on next session mint.
      revokeCache.set(deviceId, {
        revoked: false,
        expires: Date.now() + REVOKE_CACHE_TTL_MS,
      });
      return false;
    }

    const data = snap.data() as DeviceRecord;
    const revoked = Boolean(data.revoked) || data.uid !== uid;
    revokeCache.set(deviceId, {
      revoked,
      expires: Date.now() + REVOKE_CACHE_TTL_MS,
    });
    return revoked;
  } catch (error) {
    // Fail-open: a transient Firestore error must never lock users out.
    console.error("[device] revocation check failed:", error);
    return false;
  }
}

export async function listDevices(
  uid: string,
  currentId: string
): Promise<PublicDevice[]> {
  const snap = await adminDb
    .collection(COLLECTION)
    .where("uid", "==", uid)
    .limit(MAX_DEVICES)
    .get();

  return snap.docs
    .map((doc) => doc.data() as DeviceRecord)
    .filter((d) => !d.revoked)
    .sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0))
    .map((d) => ({
      sessionId: d.sessionId,
      label: d.label,
      browser: d.browser,
      platform: d.platform,
      createdAt: d.createdAt,
      lastSeenAt: d.lastSeenAt,
      current: d.sessionId === currentId,
    }));
}

/** Revoke a single device owned by `uid`. Returns false if not found/owned. */
export async function revokeDevice(
  uid: string,
  sessionId: string
): Promise<boolean> {
  const ref = adminDb.collection(COLLECTION).doc(sessionId);
  const snap = await ref.get();
  if (!snap.exists) return false;

  const data = snap.data() as DeviceRecord;
  if (data.uid !== uid) return false;

  await ref.set({ revoked: true, revokedAt: Date.now() }, { merge: true });
  forgetDevice(sessionId);
  return true;
}

/** Mark every other device of `uid` as revoked (used for display history). */
export async function markOtherDevicesRevoked(
  uid: string,
  currentId: string
): Promise<number> {
  const snap = await adminDb
    .collection(COLLECTION)
    .where("uid", "==", uid)
    .limit(MAX_DEVICES)
    .get();

  const batch = adminDb.batch();
  const now = Date.now();
  let count = 0;

  snap.docs.forEach((doc) => {
    const data = doc.data() as DeviceRecord;
    if (data.revoked) return;
    if (data.sessionId === currentId) return;
    batch.set(doc.ref, { revoked: true, revokedAt: now }, { merge: true });
    forgetDevice(data.sessionId);
    count++;
  });

  if (count > 0) await batch.commit();
  return count;
}
