// src/features/father/components/DraftsPanel.tsx
"use client";

import {
  Clock,
  FileEdit,
  Loader2,
  RefreshCcw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/shared/utils/utils";

import { draftStorage, RegistrationDraft } from "../services/draftStorage";

interface DraftsPanelProps {
  fatherUid: string;
  onResume: (draft: RegistrationDraft) => void;
  onNewRegistration: () => void;
  onChanged?: () => void;
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "አሁን";
  if (mins < 60) return `${mins} ደቂቃ በፊት`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ሰዓት በፊት`;
  const days = Math.floor(hrs / 24);
  return `${days} ቀን በፊት`;
}

export function DraftsPanel({
  fatherUid,
  onResume,
  onNewRegistration,
  onChanged,
}: DraftsPanelProps) {
  const [drafts, setDrafts] = useState<RegistrationDraft[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        // Pick up any drafts still in this browser's localStorage first.
        await draftStorage.migrateLocal(fatherUid);
        const list = await draftStorage.list(fatherUid);
        if (!cancelled) setDrafts(list);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "ረቂቆችን መጫን አልተቻለም (Could not load drafts)"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fatherUid, reloadKey]);

  const handleDelete = async (draftId: string) => {
    setDeleting(draftId);
    setError(null);
    try {
      await draftStorage.delete(fatherUid, draftId);
      setDrafts((prev) => prev.filter((draft) => draft.draftId !== draftId));
      setConfirmDelete(null);
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ረቂቁን መሰረዝ አልተቻለም (Could not delete draft)"
      );
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        <p className="text-xs font-bold text-slate-500">
          ረቂቆችን በመጫን ላይ... (Loading drafts)
        </p>
      </div>
    );
  }

  if (error && drafts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <div className="rounded-full bg-red-50 p-5">
          <FileEdit className="h-10 w-10 text-red-400" />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-700">
            ረቂቆችን መጫን አልተቻለም
          </h3>
          <p className="mt-1 max-w-xs text-xs text-slate-500 leading-relaxed">
            {error}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className="mt-2 flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-xs font-black uppercase tracking-widest text-amber-300 hover:bg-amber-600 hover:text-white transition-colors"
        >
          <RefreshCcw className="h-4 w-4" />
          እንደገና ይሞክሩ
        </button>
      </div>
    );
  }

  if (drafts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <div className="rounded-full bg-slate-100 p-5">
          <FileEdit className="h-10 w-10 text-slate-400" />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-700">ምንም ረቂቅ የለም</h3>
          <p className="mt-1 max-w-xs text-xs text-slate-500 leading-relaxed">
            ምዝገባ ሲጀምሩ ፎቶ ሳይሟላ «ረቂቅ አስቀምጥ» ቢሉ ይህ ቦታ ይሞላል።
          </p>
        </div>
        <button
          type="button"
          onClick={onNewRegistration}
          className="mt-2 flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-xs font-black uppercase tracking-widest text-amber-300 hover:bg-amber-600 hover:text-white transition-colors"
        >
          <UserPlus className="h-4 w-4" />
          አዲስ ምዝገባ ጀምር
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Banner */}
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-xs text-amber-800 leading-relaxed">
          ፎቶ ሳይኖር የተቀመጡ ምዝገባዎች። ፎቶ ሲሟላ «ቀጥል» ብለው ምዝገባ ያጠናቅቁ።
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {/* Draft cards */}
      {drafts.map((draft) => {
        const name =
          draft.data.secularName?.trim() || draft.data.christianName?.trim() || "ያልተሰየመ ልጅ";
        const initial = name.charAt(0).toUpperCase();
        const university = draft.data.university || "";
        const department = draft.data.department || "";

        return (
          <div
            key={draft.draftId}
            className="flex items-center gap-3 rounded-2xl border border-[#9b2d30]/15 bg-white px-4 py-3 shadow-sm"
          >
            {/* Avatar */}
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#9b2d30]/20 bg-[#9b2d30]/8 font-black text-[#9b2d30]">
              {initial}
            </div>

            {/* Info */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black text-slate-800">{name}</p>
              {draft.data.christianName?.trim() && (
                <p className="truncate text-xs font-semibold text-amber-600">{draft.data.christianName}</p>
              )}
              {university && (
                <p className="truncate text-[11px] text-slate-500">
                  {university}{department ? ` · ${department}` : ""}
                </p>
              )}
              <div className="mt-1 flex items-center gap-2">
                <Clock className="h-3 w-3 text-slate-400" />
                <span className="text-[10px] text-slate-400">{relativeTime(draft.updatedAt)}</span>
                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-700">
                  ፎቶ ያስፈልጋል
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onResume(draft)}
                className="rounded-xl bg-[#9b2d30] px-3 py-1.5 text-[11px] font-black text-white hover:bg-[#7a2326] transition-colors"
              >
                ቀጥል
              </button>

              {confirmDelete === draft.draftId ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDelete(draft.draftId)}
                    disabled={deleting === draft.draftId}
                    className="flex items-center justify-center rounded-lg bg-red-100 px-2 py-1 text-[10px] font-black text-red-700 hover:bg-red-200 disabled:opacity-60"
                  >
                    {deleting === draft.draftId ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      "አረጋግጥ"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-black text-slate-600 hover:bg-slate-200"
                  >
                    አይ
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(draft.draftId)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                  title="ረቂቁን ሰርዝ"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* New registration link */}
      <button
        type="button"
        onClick={onNewRegistration}
        className={cn(
          "w-full rounded-2xl border-2 border-dashed border-[#9b2d30]/20 py-3",
          "flex items-center justify-center gap-2",
          "text-xs font-black text-[#9b2d30] hover:border-[#9b2d30]/40 hover:bg-[#9b2d30]/3 transition-colors"
        )}
      >
        <UserPlus className="h-4 w-4" />
        አዲስ ምዝገባ ጀምር
      </button>
    </div>
  );
}
