// src/app/api/father/invite-link/list/route.ts
import { NextResponse } from "next/server";
import { requireSession } from "@/core/auth/requireSession";
import { adminDb } from "@/services/firebase/admin";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireSession();
    if (session.role !== "FATHER") {
      return NextResponse.json({ error: "ለአባት ብቻ ነው" }, { status: 403 });
    }

    const snap = await adminDb
      .collection("InviteLinks")
      .where("fatherId", "==", session.uid)
      .limit(20)
      .get();

    const links = snap.docs
      .map((doc) => {
        const d = doc.data();
        return {
          token: doc.id,
          createdAt: (d.createdAt as number) || 0,
          expiresAt: (d.expiresAt as number) || 0,
          used: (d.used as number) || 0,
          expired: ((d.expiresAt as number) || 0) < Date.now(),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10);

    return NextResponse.json({ links });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "ስህተት ተፈጥሯል" }, { status: 500 });
  }
}

export async function DELETE(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    if (session.role !== "FATHER") {
      return NextResponse.json({ error: "ለአባት ብቻ ነው" }, { status: 403 });
    }

    const { token } = await req.json().catch(() => ({}));
    if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });

    const doc = await adminDb.collection("InviteLinks").doc(token).get();
    if (!doc.exists || doc.data()?.fatherId !== session.uid) {
      return NextResponse.json({ error: "ሊንኩ አልተገኘም" }, { status: 404 });
    }

    await adminDb.collection("InviteLinks").doc(token).delete();
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "ስህተት ተፈጥሯል" }, { status: 500 });
  }
}
