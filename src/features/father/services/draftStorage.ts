// src/features/father/services/draftStorage.ts
/**
 * Registration draft API client.
 *
 * Drafts live in Firestore (via /api/father/drafts) so they follow the Father
 * across devices and browsers. The previous implementation used localStorage,
 * which is why drafts were invisible after logging in elsewhere.
 *
 * A one-time, best-effort migration moves any drafts still sitting in this
 * browser's localStorage up to the server. Local drafts are only removed once
 * the server has accepted them, so nothing is lost if the network fails.
 */

import {
  type DraftFormData,
  isValidDraftId,
  type RegistrationDraft,
  sanitizeDraftData,
} from "./draftSchema";

export type { DraftFormData, RegistrationDraft };

const LEGACY_KEY_PREFIX = "atsede_reg_drafts_";
const API_BASE = "/api/father/drafts";

function legacyStorageKey(fatherUid: string): string {
  return `${LEGACY_KEY_PREFIX}${fatherUid}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeDraft(
  raw: unknown,
  fallbackFatherUid: string
): RegistrationDraft | null {
  if (!isPlainObject(raw)) return null;
  if (!isValidDraftId(raw.draftId)) return null;

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : createdAt;

  return {
    draftId: raw.draftId,
    fatherUid:
      typeof raw.fatherUid === "string" && raw.fatherUid
        ? raw.fatherUid
        : fallbackFatherUid,
    data: sanitizeDraftData(raw.data),
    createdAt,
    updatedAt,
  };
}

/** Read and sanitize any legacy localStorage drafts for this Father. */
function readLegacyDrafts(fatherUid: string): RegistrationDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(legacyStorageKey(fatherUid));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((draft) => normalizeDraft(draft, fatherUid))
      .filter((draft): draft is RegistrationDraft => draft !== null);
  } catch {
    return [];
  }
}

function writeLegacyDrafts(
  fatherUid: string,
  drafts: RegistrationDraft[]
): void {
  if (typeof window === "undefined") return;
  try {
    if (drafts.length === 0) {
      window.localStorage.removeItem(legacyStorageKey(fatherUid));
    } else {
      window.localStorage.setItem(
        legacyStorageKey(fatherUid),
        JSON.stringify(drafts)
      );
    }
  } catch {
    // Storage full or unavailable — the server copy is authoritative.
  }
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    return body.error || body.message || fallback;
  } catch {
    return fallback;
  }
}

export const draftStorage = {
  /** Load every draft for a Father, newest first. */
  async list(fatherUid: string): Promise<RegistrationDraft[]> {
    if (!fatherUid) return [];

    const res = await fetch(
      `${API_BASE}?fatherUid=${encodeURIComponent(fatherUid)}`,
      { cache: "no-store" }
    );

    if (!res.ok) {
      throw new Error(await readError(res, "ረቂቆችን መጫን አልተቻለም (Could not load drafts)"));
    }

    const body = (await res.json()) as { drafts?: unknown };
    const drafts = Array.isArray(body.drafts) ? body.drafts : [];

    return drafts
      .map((draft) => normalizeDraft(draft, fatherUid))
      .filter((draft): draft is RegistrationDraft => draft !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },

  /**
   * Save or update a draft. Returns the draftId.
   * Pass an existing draftId to update; omit to create a new one.
   */
  async save(
    fatherUid: string,
    data: DraftFormData,
    draftId?: string
  ): Promise<string> {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fatherUid,
        data: sanitizeDraftData(data),
        draftId: isValidDraftId(draftId) ? draftId : undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(await readError(res, "ረቂቁን ማስቀመጥ አልተቻለም (Could not save draft)"));
    }

    const body = (await res.json()) as { draftId?: unknown };
    if (!isValidDraftId(body.draftId)) {
      throw new Error("ረቂቁን ማስቀመጥ አልተቻለም (Could not save draft)");
    }
    return body.draftId;
  },

  async delete(_fatherUid: string, draftId: string): Promise<void> {
    if (!isValidDraftId(draftId)) return;

    const res = await fetch(`${API_BASE}/${encodeURIComponent(draftId)}`, {
      method: "DELETE",
    });

    if (!res.ok && res.status !== 404) {
      throw new Error(await readError(res, "ረቂቁን መሰረዝ አልተቻለም (Could not delete draft)"));
    }
  },

  /**
   * Push legacy localStorage drafts to the server. Returns how many were
   * migrated. Successfully uploaded drafts are removed locally; any that fail
   * stay put so a later attempt can retry them.
   */
  async migrateLocal(fatherUid: string): Promise<number> {
    const legacy = readLegacyDrafts(fatherUid);
    if (legacy.length === 0) return 0;

    const failed: RegistrationDraft[] = [];
    let migrated = 0;

    for (const draft of legacy) {
      try {
        await draftStorage.save(fatherUid, draft.data, draft.draftId);
        migrated += 1;
      } catch {
        failed.push(draft);
      }
    }

    if (migrated > 0) writeLegacyDrafts(fatherUid, failed);
    return migrated;
  },
};
