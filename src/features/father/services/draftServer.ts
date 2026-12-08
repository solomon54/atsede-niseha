// src/features/father/services/draftServer.ts
import "server-only";

import { requireSession, type SessionUser } from "@/core/auth/requireSession";
import { adminDb } from "@/services/firebase/admin";

import { canAccessDrafts } from "./draftAuth";

export const DRAFTS_COLLECTION = "RegistrationDrafts";

export class DraftRequestError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "DraftRequestError";
    this.status = status;
  }
}

export function isGovernor(actor: SessionUser): boolean {
  return (actor.role || "").toUpperCase() === "GOVERNOR";
}

export async function requireDraftActor(): Promise<SessionUser> {
  try {
    return await requireSession();
  } catch {
    throw new DraftRequestError("Unauthorized", 401);
  }
}

/** Resolve the Father a request targets, enforcing ownership/role rules. */
export function resolveDraftFatherUid(
  actor: SessionUser,
  requested: string | null | undefined
): string {
  const fatherUid =
    (requested || "").trim() || (isGovernor(actor) ? "" : actor.uid);

  if (!fatherUid) {
    throw new DraftRequestError("Missing father context", 400);
  }

  if (!canAccessDrafts(actor, fatherUid)) {
    throw new DraftRequestError("Forbidden", 403);
  }

  return fatherUid;
}

export { adminDb };
