// src/app/api/auth/devices/revoke/route.ts
import { NextResponse } from "next/server";

import {
  getCurrentDeviceId,
  markOtherDevicesRevoked,
  revokeDevice,
} from "@/core/auth/device.service";
import { requireSession } from "@/core/auth/requireSession";
import {
  createSessionFromUid,
  destroySession,
} from "@/core/auth/session.service";
import { adminAuth } from "@/services/firebase/admin";

/**
 * POST /api/auth/devices/revoke
 *
 * Body:
 *   { all: true }              -> sign out every OTHER device, keep this one
 *   { sessionId: "..." }       -> sign out a single device
 *
 * Bulk sign-out uses Firebase `revokeRefreshTokens`, which invalidates every
 * session cookie / refresh token for the user; the current browser is then
 * issued a fresh session so it stays signed in. Single-device sign-out marks
 * the device tombstone and is enforced by the per-request device check.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const body = (await req.json().catch(() => ({}))) as {
      all?: boolean;
      sessionId?: string;
    };

    const currentId = (await getCurrentDeviceId()) || "";

    // ── Sign out all other devices ──
    if (body?.all === true) {
      await adminAuth.revokeRefreshTokens(session.uid);
      const revoked = await markOtherDevicesRevoked(session.uid, currentId);

      // Firebase stores the revocation cut-off in whole seconds. Wait one
      // second so the freshly minted session is unambiguously after it and the
      // current browser is not signed out along with the others.
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Re-issue this browser's session so the caller is not logged out.
      const token = await createSessionFromUid(session.uid);

      return NextResponse.json({
        success: true,
        revoked,
        token,
      });
    }

    // ── Sign out one device ──
    const sessionId =
      typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) {
      return NextResponse.json(
        { error: "sessionId is required" },
        { status: 400 }
      );
    }

    if (sessionId === currentId) {
      // Revoking the current device = full logout of this browser.
      await revokeDevice(session.uid, sessionId);
      await destroySession().catch(() => {});
      return NextResponse.json({ success: true, signedOut: true });
    }

    const ok = await revokeDevice(session.uid, sessionId);
    if (!ok) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, signedOut: false });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";

    if (
      message === "UNAUTHORIZED" ||
      message === "USER_NOT_FOUND" ||
      message === "INCOMPLETE_PROFILE"
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("[POST /api/auth/devices/revoke]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
