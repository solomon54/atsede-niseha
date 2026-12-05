// src/features/father/services/draftStorage.ts
/**
 * Registration draft storage for the web app.
 * Drafts are saved to localStorage, scoped by the father's UID so they
 * never leak between accounts.
 *
 * A draft holds every form field EXCEPT photoUrl — no one can be registered
 * without a photo, so the photo must be supplied at final submit time.
 */

import type { RegisterChildFormData } from "./validators";

export type DraftFormData = Omit<RegisterChildFormData, "photoUrl">;

export interface RegistrationDraft {
  draftId: string;
  fatherUid: string;
  data: DraftFormData;
  createdAt: number;
  updatedAt: number;
}

function storageKey(fatherUid: string): string {
  return `atsede_reg_drafts_${fatherUid}`;
}

function readAll(fatherUid: string): RegistrationDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(fatherUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(fatherUid: string, drafts: RegistrationDraft[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(fatherUid), JSON.stringify(drafts));
  } catch {
    // localStorage full or unavailable — silent fail
  }
}

export const draftStorage = {
  /**
   * Save or update a draft. Returns the draftId.
   * Pass an existing draftId to update; omit to create a new one.
   */
  save(fatherUid: string, data: DraftFormData, draftId?: string): string {
    const all = readAll(fatherUid);
    const now = Date.now();
    const id =
      draftId || `draft_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const existing = all.find((d) => d.draftId === id);
    const next: RegistrationDraft = {
      draftId: id,
      fatherUid,
      data,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const updated = existing
      ? all.map((d) => (d.draftId === id ? next : d))
      : [next, ...all];
    writeAll(fatherUid, updated);
    return id;
  },

  list(fatherUid: string): RegistrationDraft[] {
    return readAll(fatherUid).sort((a, b) => b.updatedAt - a.updatedAt);
  },

  get(fatherUid: string, draftId: string): RegistrationDraft | null {
    return readAll(fatherUid).find((d) => d.draftId === draftId) ?? null;
  },

  delete(fatherUid: string, draftId: string): void {
    writeAll(
      fatherUid,
      readAll(fatherUid).filter((d) => d.draftId !== draftId)
    );
  },

  deleteAll(fatherUid: string): void {
    writeAll(fatherUid, []);
  },
};
