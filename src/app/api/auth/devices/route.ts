// src/app/api/auth/devices/route.ts
import { after, NextRequest, NextResponse } from "next/server";

import {
  ensureCurrentDevice,
  getCurrentDeviceId,
  listDevices,
} from "@/core/auth/device.service";
import { maybeSendNewDeviceAlert } from "@/core/auth/device-alert.service";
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
    let currentId = (await getCurrentDeviceId()) || "";

    if (isWeb) {
      const device = await ensureCurrentDevice(session.uid).catch(() => null);
      if (device) {
        currentId = device.sessionId;
        if (device.isNew) {
          after(() =>
            maybeSendNewDeviceAlert({
              uid: session.uid,
              authTime: session.authTime,
              deviceLabel: device.label,
              browser: device.browser,
              platform: device.platform,
              ip: device.ip,
            })
          );
        }
      }
    }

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
