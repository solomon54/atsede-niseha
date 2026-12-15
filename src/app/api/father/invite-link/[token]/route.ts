// src/app/api/father/invite-link/[token]/route.ts
import { NextRequest, NextResponse } from "next/server";

import { adminDb } from "@/services/firebase/admin";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
): Promise<NextResponse> {
  try {
    const { token } = await params;

    if (!token || token.length < 10) {
      return NextResponse.json({ error: "ሊንኩ ልክ አይደለም" }, { status: 400 });
    }

    const doc = await adminDb.collection("InviteLinks").doc(token).get();

    if (!doc.exists) {
      return NextResponse.json(
        { error: "ሊንኩ አልተገኘም", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const data = doc.data()!;

    if (data.expiresAt < Date.now()) {
      return NextResponse.json(
        { error: "የሊንኩ ጊዜ አልፏል", code: "EXPIRED" },
        { status: 410 }
      );
    }

    return NextResponse.json({
      valid: true,
      fatherId: data.fatherId as string,
      fatherEotcUid: data.fatherEotcUid as string,
      fatherName: data.fatherName as string,
      fatherPhoto: (data.fatherPhoto as string | null) ?? null,
      expiresAt: data.expiresAt as number,
    });
  } catch (err) {
    console.error("[GET /api/father/invite-link/:token]", err);
    return NextResponse.json({ error: "ስህተት ተፈጥሯል" }, { status: 500 });
  }
}
