// src/core/auth/device-alert.service.ts
import "server-only";

import { sendNewDeviceEmail } from "@/services/email/email.service";
import { adminDb } from "@/services/firebase/admin";

/**
 * New-device sign-in alert.
 *
 * Best-effort security notice. It must NEVER block, slow down, or fail a
 * sign-in. Every failure path is swallowed. If email is not configured yet the
 * send is a fast no-op inside the email service.
 */

/** A login older than this is a legacy/backfilled session, not a fresh login. */
const FRESH_LOGIN_WINDOW_MS = 5 * 60 * 1000;

/** Upper bound for the Firestore lookup that resolves the account email. */
const LOOKUP_TIMEOUT_MS = 3_000;

/** Upper bound for the email send so a hung provider cannot leak the task. */
const SEND_TIMEOUT_MS = 10_000;

const COLLECTIONS = ["Fathers", "Students", "Governors"] as const;

interface AccountContact {
  email: string;
  name?: string;
}

function pickName(data: Record<string, unknown>): string | undefined {
  const candidates = [
    data.christianName,
    data.fullName,
    data.secularName,
    data.name,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

/**
 * Finds the account's email/display name from whichever role collection owns
 * this uid. Records are small and this runs at most once per new device.
 */
async function resolveAccountContact(uid: string): Promise<AccountContact | null> {
  for (const collection of COLLECTIONS) {
    const snap = await adminDb
      .collection(collection)
      .where("uid", "==", uid)
      .limit(1)
      .get();

    if (snap.empty) continue;

    const data = snap.docs[0].data() as Record<string, unknown>;
    const email =
      typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (!email) continue;

    return { email, name: pickName(data) };
  }

  return null;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export interface NewDeviceAlertInput {
  uid: string;
  /** Firebase auth_time in seconds — only alerts for genuinely fresh logins. */
  authTime?: number;
  deviceLabel: string;
  browser: string;
  platform: string;
  ip?: string;
}

/**
 * Sends a new-device security email when (and only when) a device is registered
 * shortly after a real authentication event. Returns early for legacy sessions
 * so historical logins do not trigger an alert storm.
 */
export async function maybeSendNewDeviceAlert(
  input: NewDeviceAlertInput
): Promise<void> {
  try {
    if (!input.authTime) return;

    const ageMs = Date.now() - input.authTime * 1000;
    // Fresh = authenticated within the last 5 minutes. A small negative skew is
    // tolerated because clock/timezone drift is possible.
    if (ageMs > FRESH_LOGIN_WINDOW_MS || ageMs < -60_000) return;

    const contact = await withTimeout(
      resolveAccountContact(input.uid),
      LOOKUP_TIMEOUT_MS,
      null
    );
    if (!contact?.email) return;

    await withTimeout(
      sendNewDeviceEmail({
        toEmail: contact.email,
        recipientName: contact.name,
        deviceLabel: input.deviceLabel,
        browser: input.browser,
        platform: input.platform,
        ip: input.ip || undefined,
        when: Date.now(),
      }),
      SEND_TIMEOUT_MS,
      undefined
    );
  } catch (error) {
    // Security notices are best-effort; never surface failures to the caller.
    console.error("[device-alert] new-device alert failed:", error);
  }
}
