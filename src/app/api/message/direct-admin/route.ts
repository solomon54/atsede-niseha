// src/app/api/message/direct-admin/route.ts
import { NextResponse } from "next/server";

import { requireSession } from "@/core/auth/requireSession";
import { adminDb } from "@/services/firebase/admin";

type Body = {
  fatherUid?: string;
  fatherEotcUid?: string;
};

function makeId() {
  return adminDb.collection("_").doc().id;
}

export async function POST(req: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const body = (await req.json().catch(() => ({}))) as Body;

    let governorUid = "";
    let fatherUid = "";

    if (session.role === "GOVERNOR") {
      governorUid = session.uid;
      fatherUid = String(body.fatherUid || "").trim();
      const fatherEotcUid = String(body.fatherEotcUid || "").trim();
      if (!fatherUid && !fatherEotcUid) {
        return NextResponse.json({ error: "fatherUid or fatherEotcUid is required" }, { status: 400 });
      }

      // Resolve Father auth uid.
      let resolvedFatherUid = fatherUid;
      if (!resolvedFatherUid && fatherEotcUid) {
        const byEotc = await adminDb.collection("Fathers").where("eotcUid", "==", fatherEotcUid).limit(1).get();
        if (!byEotc.empty) {
          resolvedFatherUid = String(byEotc.docs[0].data()?.uid || "").trim();
        } else {
          const byDoc = await adminDb.collection("Fathers").doc(fatherEotcUid).get();
          if (byDoc.exists) {
            resolvedFatherUid = String(byDoc.data()?.uid || "").trim();
          }
        }
      }

      if (!resolvedFatherUid) {
        // Verify target exists at least
        const fatherSnap = await adminDb.collection("Fathers").where("uid", "==", fatherUid).limit(1).get();
        if (fatherSnap.empty) {
          const byDoc = await adminDb.collection("Fathers").doc(fatherUid).get();
          if (!byDoc.exists) {
            return NextResponse.json({ error: "Father not found" }, { status: 404 });
          }
          resolvedFatherUid = String(byDoc.data()?.uid || byDoc.id).trim();
        } else {
          resolvedFatherUid = String(fatherSnap.docs[0].data()?.uid || fatherUid).trim();
        }
      } else {
        // Ensure the father exists
        const fatherSnap = await adminDb.collection("Fathers").where("uid", "==", resolvedFatherUid).limit(1).get();
        if (fatherSnap.empty) {
          const byDoc = await adminDb.collection("Fathers").doc(resolvedFatherUid).get();
          if (!byDoc.exists && !fatherEotcUid) {
            return NextResponse.json({ error: "Father not found" }, { status: 404 });
          }
        }
      }

      fatherUid = resolvedFatherUid;
      if (!fatherUid) {
        return NextResponse.json({ error: "Father account has not claimed/login UID yet" }, { status: 400 });
      }
    } else if (session.role === "FATHER") {
      fatherUid = session.uid;
      // Find governor (system owner). Some deployments don't use isActive.
      let govSnap = await adminDb
        .collection("Governors")
        .where("isActive", "==", true)
        .limit(2)
        .get();
      if (govSnap.empty) {
        govSnap = await adminDb.collection("Governors").limit(2).get();
      }
      if (govSnap.empty) {
        return NextResponse.json({ error: "No administrator account found" }, { status: 404 });
      }
      // Prefer a doc that has a uid (claimed account).
      const govDoc =
        govSnap.docs.find((d) => String((d.data() as any)?.uid || "").trim()) ||
        govSnap.docs.find((d) => String((d.data() as any)?.authUid || "").trim()) ||
        govSnap.docs[0];
      const govData = govDoc.data() as { uid?: string; authUid?: string };
      governorUid = String(govData.uid || govData.authUid || "").trim();
      if (!governorUid) {
        return NextResponse.json(
          { error: "Administrator account is not claimed/linked yet (missing uid)" },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const familyId = `admin_dm:${governorUid}`;

    const result = await adminDb.runTransaction(async (tx) => {
      const now = Date.now();

      // READS first
      const directSnap = await tx.get(
        adminDb
          .collection("Channels")
          .where("familyId", "==", familyId)
          .where("type", "==", "DIRECT")
          .limit(50)
      );

      const memberSnaps = [] as Array<{ id: string; memberIds: Set<string> }>;
      for (const doc of directSnap.docs) {
        const membersSnap = await tx.get(
          adminDb.collection("ChannelMembers").where("channelId", "==", doc.id)
        );
        memberSnaps.push({
          id: doc.id,
          memberIds: new Set(membersSnap.docs.map((m) => String(m.data().userId || ""))),
        });
      }

      const existing = memberSnaps.find(
        (c) => c.memberIds.has(governorUid) && c.memberIds.has(fatherUid)
      );

      if (existing) {
        return { channelId: existing.id, created: false };
      }

      // WRITE
      const channelId = makeId();
      const channelRef = adminDb.collection("Channels").doc(channelId);
      tx.set(channelRef, {
        id: channelId,
        familyId,
        type: "DIRECT",
        title: "System Administrator",
        createdBy: session.uid,
        createdAt: now,
        metadata: { description: "Solomon Tsehay (+251946083421)" },
      });

      const govMemberRef = adminDb.collection("ChannelMembers").doc();
      tx.set(govMemberRef, {
        id: govMemberRef.id,
        channelId,
        userId: governorUid,
        role: "GOVERNOR",
        joinedAt: now,
        isActive: true,
      });

      const fatherMemberRef = adminDb.collection("ChannelMembers").doc();
      tx.set(fatherMemberRef, {
        id: fatherMemberRef.id,
        channelId,
        userId: fatherUid,
        role: "FATHER",
        joinedAt: now,
        isActive: true,
      });

      return { channelId, created: true };
    });

    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[direct-admin] Failed:", message);
    return NextResponse.json({ error: message || "Failed to open direct channel" }, { status: 500 });
  }
}
