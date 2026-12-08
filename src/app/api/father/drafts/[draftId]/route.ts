// src/app/api/father/drafts/[draftId]/route.ts
import { NextResponse } from "next/server";

import { canAccessDrafts } from "@/features/father/services/draftAuth";
import { isValidDraftId } from "@/features/father/services/draftSchema";
import {
  adminDb,
  DraftRequestError,
  DRAFTS_COLLECTION,
  requireDraftActor,
} from "@/features/father/services/draftServer";

function errorResponse(error: unknown): NextResponse {
  if (error instanceof DraftRequestError) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status }
    );
  }

  console.error("[FATHER_DRAFTS_DELETE]:", error);
  return NextResponse.json(
    { success: false, error: "የውስጥ ችግር ተፈጥሯል (Internal error)" },
    { status: 500 }
  );
}

/** Delete a single draft. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ draftId: string }> }
): Promise<NextResponse> {
  try {
    const { draftId } = await params;

    if (!isValidDraftId(draftId)) {
      throw new DraftRequestError("Invalid draft id", 400);
    }

    const actor = await requireDraftActor();
    const ref = adminDb.collection(DRAFTS_COLLECTION).doc(draftId);
    const snapshot = await ref.get();

    // Deleting something that no longer exists is a success for the caller.
    if (!snapshot.exists) {
      return NextResponse.json({ success: true });
    }

    const fatherUid = snapshot.data()?.fatherUid;
    if (typeof fatherUid !== "string" || !canAccessDrafts(actor, fatherUid)) {
      throw new DraftRequestError("Forbidden", 403);
    }

    await ref.delete();
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
