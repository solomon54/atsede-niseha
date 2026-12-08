// src/features/father/services/draftAuth.ts
/**
 * Pure authorization rules for registration drafts.
 *
 * A draft belongs to a Father (by auth UID). The Father can access their own
 * drafts; a Governor is allowed to manage any Father's drafts (impersonation /
 * management mode). No other role may read or write them.
 */

export interface DraftActor {
  uid: string;
  role?: string;
}

export function canAccessDrafts(
  actor: DraftActor | null | undefined,
  fatherUid: string
): boolean {
  if (!actor || !actor.uid || !fatherUid) return false;

  if ((actor.role || "").toUpperCase() === "GOVERNOR") return true;

  return actor.uid === fatherUid;
}
