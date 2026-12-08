// src/app/api/father/drafts/route.ts
import { NextResponse } from "next/server";

import {
  isValidDraftId,
  type RegistrationDraft,
  sanitizeDraftData,
} from "@/features/father/services/draftSchema";
import {
  adminDb,
  DraftRequestError,
  DRAFTS_COLLECTION,
  requireDraftActor,
  resolveDraftFatherUid,
} from "@/features/father/services/draftServer";

function errorResponse(error: unknown): NextResponse {
  if (error instanceof DraftRequestError) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status }
    );
  }

  console.error("[FATHER_DRAFTS_API]:", error);
  return NextResponse.json(
    { success: false, error: "የውስጥ ችግር ተፈጥሯል (Internal error)" },
    { status: 500 }
  );
}

function generateDraftId(now: number): string {
  return `draft_${now}_${Math.random().toString(36).slice(2, 7)}`;
}

function toRecord(
  draftId: string,
  fatherUid: string,
  raw: unknown
): RegistrationDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as {
    data?: unknown;
    createdAt?: unknown;
    updatedAt?: unknown;
  };
  const createdAt =
    typeof value.createdAt === "number" && Number.isFinite(value.createdAt)
      ? value.createdAt
      : Date.now();
  const updatedAt =
    typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
      ? value.updatedAt
      : createdAt;

  return {
    draftId,
    fatherUid,
    data: sanitizeDraftData(value.data),
    createdAt,
    updatedAt,
  };
}

/** List the drafts belonging to a Father (newest first). */
export async function GET(req: Request): Promise<NextResponse> {
  try {
    const actor = await requireDraftActor();
    const { searchParams } = new URL(req.url);
    const fatherUid = resolveDraftFatherUid(actor, searchParams.get("fatherUid"));

    const snapshot = await adminDb
      .collection(DRAFTS_COLLECTION)
      .where("fatherUid", "==", fatherUid)
      .get();

    const drafts = snapshot.docs
      .map((doc) => toRecord(doc.id, fatherUid, doc.data()))
      .filter((draft): draft is RegistrationDraft => draft !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    return NextResponse.json({ success: true, drafts });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Create or update a draft. */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const actor = await requireDraftActor();

    const body = (await req.json().catch(() => null)) as {
      fatherUid?: unknown;
      data?: unknown;
      draftId?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      throw new DraftRequestError("Invalid request payload", 400);
    }

    const fatherUid = resolveDraftFatherUid(
      actor,
      typeof body.fatherUid === "string" ? body.fatherUid : null
    );

    const now = Date.now();
    const draftId = isValidDraftId(body.draftId)
      ? body.draftId
      : generateDraftId(now);
    const data = sanitizeDraftData(body.data);

    const ref = adminDb.collection(DRAFTS_COLLECTION).doc(draftId);
    const existing = await ref.get();

    if (existing.exists) {
      const existingFather = existing.data()?.fatherUid;
      if (typeof existingFather === "string" && existingFather !== fatherUid) {
        throw new DraftRequestError("Draft belongs to another Father", 403);
      }
    }

    const existingCreatedAt = existing.data()?.createdAt;
    const createdAt =
      typeof existingCreatedAt === "number" &&
      Number.isFinite(existingCreatedAt)
        ? existingCreatedAt
        : now;

    await ref.set({
      draftId,
      fatherUid,
      data,
      createdAt,
      updatedAt: now,
    });

    return NextResponse.json({
      success: true,
      draftId,
      createdAt,
      updatedAt: now,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
