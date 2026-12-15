// src/app/api/father/invite-link/notify/route.ts
// Best-effort: increments the usage counter on the invite link and
// creates an in-app notification for the Father.
import { NextRequest, NextResponse } from "next/server";

import { adminDb } from "@/services/firebase/admin";

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const { token, childName, fatherId } = await req.json().catch(() => ({}));
    if (!token || !fatherId) return NextResponse.json({ ok: false });

    const ref = adminDb.collection("InviteLinks").doc(token);

    // Increment usage counter
    await ref.update({ used: (await ref.get()).data()?.used + 1 || 1 }).catch(() => {});

    // Create in-app notification for the Father
    await adminDb.collection("Notifications").add({
      userId: fatherId,
      type: "SELF_REGISTRATION",
      title: "አዲስ ምዝገባ ደርሷል",
      body: `${childName || "ልጅ"} ራሱን/ራሷን ምዝግቧል/ምዝግባለች። ቁልፉን ለማስተላለፍ መዝገቡን ይፈትሹ።`,
      read: false,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[notify invite]", err);
    return NextResponse.json({ ok: false });
  }
}
