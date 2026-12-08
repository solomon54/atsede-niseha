// src/features/father/services/draftSchema.ts
/**
 * Shared registration-draft contract.
 *
 * Drafts are intentionally photo-less: a child cannot be registered without a
 * portrait, so the photo is always supplied at final submit time. This module
 * is used by both the browser client and the server API so the payload shape,
 * sanitization and validation stay identical on both sides.
 */

import type { RegisterChildFormData } from "./validators";

/** Every form field except the photo (which must be re-added on resume). */
export type DraftFormData = Omit<RegisterChildFormData, "photoUrl">;

/**
 * The only keys a draft is ever allowed to persist. Anything else coming from
 * a client (including `photoUrl` or arbitrary injected fields) is dropped.
 */
export const DRAFT_FIELD_KEYS = [
  "fullToken",
  "secularName",
  "christianName",
  "gender",
  "birthDate",
  "region",
  "zone",
  "city",
  "spiritualTitle",
  "spiritualFatherId",
  "language",
  "university",
  "college",
  "department",
  "entryYear",
  "programDuration",
  "phone",
  "email",
] as const;

export interface RegistrationDraft {
  draftId: string;
  fatherUid: string;
  data: DraftFormData;
  createdAt: number;
  updatedAt: number;
}

const DRAFT_ID_PATTERN = /^[A-Za-z0-9_-]{1,140}$/;

export function isValidDraftId(id: unknown): id is string {
  return typeof id === "string" && DRAFT_ID_PATTERN.test(id);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Keep only known, JSON-safe form fields. This is the single source of truth
 * for what a draft may contain, and it is safe to call on untrusted input.
 */
export function sanitizeDraftData(input: unknown): DraftFormData {
  const output: Record<string, unknown> = {};

  if (!isPlainObject(input)) return output as DraftFormData;

  for (const key of DRAFT_FIELD_KEYS) {
    const value = input[key];
    if (value === undefined || value === null) continue;

    if (key === "birthDate") {
      if (!isPlainObject(value)) continue;
      const birthDate: Record<string, number> = {};
      for (const part of ["year", "month", "day"] as const) {
        const numeric = value[part];
        if (typeof numeric === "number" && Number.isFinite(numeric)) {
          birthDate[part] = numeric;
        }
      }
      if (Object.keys(birthDate).length > 0) output.birthDate = birthDate;
      continue;
    }

    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      output[key] = value;
    }
  }

  return output as DraftFormData;
}
