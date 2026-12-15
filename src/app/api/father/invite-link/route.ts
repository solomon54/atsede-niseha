// src/app/api/father/invite-link/route.ts
import crypto from "crypto";
import { NextResponse } from "next/server";

import { requireSession } from "@/core/auth/requireSession";
import { adminDb } from "@/services/firebase/admin";

const TTL_MS = 72 * 60 * 60 * 1000; // 72 hours

export async function POST(): Promise<NextResponse> {
  try {
    const session = await requireSession();

    if (session.role !== "FATHER") {
      return NextResponse.json({ error: "ለአባት ብቻ ነው" }, { status: 403 });
    }

    // Fetch Father profile for display on the public registration page
    const fSnap = await adminDb
      .collection("Fathers")
      .where("uid", "==", session.uid)
      .limit(1)
      .get();

    if (fSnap.empty) {
      return NextResponse.json({ error: "የአባት መዝገብ አልተገኘም" }, { status: 404 });
    }

    const fData = fSnap.docs[0].data();
    const fatherName =
      (fData.title ? `${fData.title} ` : "") +
      (fData.christianName || fData.fullName || fData.secularName || "አባት");
    const fatherPhoto = (fData.photoUrl as string) || null;
    const fatherEotcUid = (fData.eotcUid as string) || fSnap.docs[0].id;

    // Generate a secure random token
    const token = crypto.randomBytes(24).toString("hex");
    const expiresAt = Date.now() + TTL_MS;

    await adminDb.collection("InviteLinks").doc(token).set({
      token,
      fatherId: session.uid,
      fatherEotcUid,
      fatherName,
      fatherPhoto,
      createdAt: Date.now(),
      expiresAt,
      used: 0, // count of registrations via this link
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://atsede-niseha-v1.vercel.app";
    const url = `${baseUrl}/register/${token}`;

    return NextResponse.json({
      success: true,
      url,
      token,
      expiresAt,
      fatherName,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[POST /api/father/invite-link]", err);
    return NextResponse.json({ error: "ስህተት ተፈጥሯል" }, { status: 500 });
  }
}
