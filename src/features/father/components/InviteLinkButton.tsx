"use client";
// src/features/father/components/InviteLinkButton.tsx

import { Check, Copy, Loader2, Link as LinkIcon, RefreshCcw, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/shared/utils/utils";

interface SavedLink {
  token: string;
  createdAt: number;
  expiresAt: number;
  used: number;
  expired: boolean;
}

function timeLeft(expiresAt: number): string {
  const ms = expiresAt - Date.now();
  if (ms <= 0) return "ጊዜው አልፏል";
  const hrs = Math.floor(ms / (1000 * 60 * 60));
  const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  if (hrs > 0) return `${hrs} ሰዓት ይቀራል`;
  return `${mins} ደቂቃ ይቀራል`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString("am-ET", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function linkUrl(token: string): string {
  const base =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://atsede-niseha-v1.vercel.app";
  return `${base}/register/${token}`;
}

export function InviteLinkButton() {
  const [generating, setGenerating] = useState(false);
  const [links, setLinks] = useState<SavedLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(true);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [deletingToken, setDeletingToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLinks = async () => {
    try {
      const res = await fetch("/api/father/invite-link/list", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setLinks(data.links || []);
      }
    } catch {}
    setLoadingLinks(false);
  };

  useEffect(() => { void loadLinks(); }, []);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/father/invite-link", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "ሊንኩን መፍጠር አልተሳካም"); return; }
      await loadLinks();
    } catch {
      setError("ኔትወርክ ስህተት። እንደገና ይሞክሩ።");
    } finally {
      setGenerating(false);
    }
  };

  const copy = async (token: string) => {
    await navigator.clipboard.writeText(linkUrl(token));
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2500);
  };

  const deleteLink = async (token: string) => {
    setDeletingToken(token);
    try {
      await fetch("/api/father/invite-link/list", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token }),
      });
      setLinks((prev) => prev.filter((l) => l.token !== token));
    } catch {}
    setDeletingToken(null);
  };

  const activeLinks = links.filter((l) => !l.expired);
  const expiredLinks = links.filter((l) => l.expired);

  return (
    <div className="rounded-2xl border border-[#9b2d30]/15 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[#9b2d30]/8">
            <LinkIcon className="w-4 h-4 text-[#9b2d30]" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-800">የምዝገባ ሊንኮች</p>
            <p className="text-[9px] text-slate-400 uppercase tracking-wider">
              ልጆችዎ ራሳቸውን እንዲመዘግቡ
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={generate}
          disabled={generating}
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-black transition-all",
            "bg-[#9b2d30] hover:bg-[#7a2326] text-white disabled:opacity-60"
          )}
        >
          {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <LinkIcon className="w-3 h-3" />}
          {generating ? "..." : "አዲስ ሊንክ"}
        </button>
      </div>

      {error && (
        <p className="px-4 py-2 text-xs text-red-600 font-bold border-b border-red-100 bg-red-50">{error}</p>
      )}

      {loadingLinks ? (
        <div className="px-4 py-6 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-slate-300" />
        </div>
      ) : links.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-xs text-slate-400">ገና ምንም ሊንክ አልተፈጠረም።</p>
          <p className="text-[10px] text-slate-400 mt-1">«አዲስ ሊንክ» ቢጫኑ ሊንክ ይፈጠርና ልጆችዎ ራሳቸው ሊመዘገቡ ይችላሉ።</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {/* Active links */}
          {activeLinks.map((link) => (
            <div key={link.token} className="px-4 py-3 space-y-2">
              {/* Status row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    ንቁ
                  </span>
                  <span className="text-[10px] text-amber-600 font-bold">⏱ {timeLeft(link.expiresAt)}</span>
                </div>
                <div className="flex items-center gap-1">
                  {link.used > 0 && (
                    <span className="flex items-center gap-1 text-[10px] text-slate-500 font-bold">
                      <Users className="w-3 h-3" />
                      {link.used}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteLink(link.token)}
                    disabled={deletingToken === link.token}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                    title="ሊንኩን ሰርዝ"
                  >
                    {deletingToken === link.token
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : <Trash2 className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              {/* Link + copy */}
              <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                <p className="flex-1 text-[9px] font-mono text-slate-500 truncate">
                  {linkUrl(link.token)}
                </p>
                <button
                  type="button"
                  onClick={() => copy(link.token)}
                  className={cn(
                    "shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[9px] font-black transition-all",
                    copiedToken === link.token
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-[#9b2d30] text-white hover:bg-[#7a2326]"
                  )}
                >
                  {copiedToken === link.token
                    ? <><Check className="w-3 h-3" /> ተቀድቷል</>
                    : <><Copy className="w-3 h-3" /> ቅዳ</>}
                </button>
              </div>

              <p className="text-[9px] text-slate-400">
                የተፈጠረበት: {formatDate(link.createdAt)} · ሊንኩን ብቻውን (ሌላ ፅሁፍ ሳይታከልበት) ሲልኩ ይሻላል
              </p>
            </div>
          ))}

          {/* Expired links */}
          {expiredLinks.length > 0 && (
            <div className="px-4 py-2">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-400 mb-2">ጊዜው ያለፈ</p>
              {expiredLinks.map((link) => (
                <div key={link.token} className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-bold text-slate-400">
                      {formatDate(link.createdAt)}
                    </span>
                    {link.used > 0 && (
                      <span className="flex items-center gap-1 text-[9px] text-slate-400">
                        <Users className="w-2.5 h-2.5" /> {link.used} ምዝገባ
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteLink(link.token)}
                    disabled={deletingToken === link.token}
                    className="p-1.5 rounded-lg text-red-300 hover:bg-red-50 hover:text-red-500 transition-colors"
                  >
                    {deletingToken === link.token
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : <Trash2 className="w-3 h-3" />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
