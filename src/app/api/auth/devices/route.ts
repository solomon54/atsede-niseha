// src/app/api/auth/devices/route.ts
import { NextRequest, NextResponse } from "next/server";

import {
  ensureCurrentDevice,
  getCurrentDeviceId,
  listDevices,
} from "@/core/auth/device.service";
import { requireSession } from "@/core/auth/requireSession";

/**
 * GET /api/auth/devices
 *
 * Lists the devices currently signed in to the caller's account. The current
 * browser is registered/refreshed on demand so it always appears in the list.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const session = await requireSession();

    // Only web clients (cookie jar) can be tracked per-device.
    const isWeb = Boolean(req.cookies.get("atsede_session")?.value);
    const currentId = isWeb
      ? await ensureCurrentDevice(session.uid)
      : (await getCurrentDeviceId()) || "";

    const devices = await listDevices(session.uid, currentId);

    return NextResponse.json({
      success: true,
      count: devices.length,
      devices,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";

    if (
      message === "UNAUTHORIZED" ||
      message === "USER_NOT_FOUND" ||
      message === "INCOMPLETE_PROFILE"
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("[GET /api/auth/devices]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
