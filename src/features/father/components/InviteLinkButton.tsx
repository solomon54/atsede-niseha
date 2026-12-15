"use client";
// src/features/father/components/InviteLinkButton.tsx
// Lets a Father generate a 72-hour public registration link and copy it.

import { Check, Copy, Loader2, Link as LinkIcon, RefreshCcw } from "lucide-react";
import { useState } from "react";

import { cn } from "@/shared/utils/utils";

interface LinkState {
  url: string;
  expiresAt: number;
  fatherName: string;
}

function timeLeft(expiresAt: number): string {
  const ms = expiresAt - Date.now();
  if (ms <= 0) return "ጊዜው አልፏል";
  const hrs = Math.floor(ms / (1000 * 60 * 60));
  const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  if (hrs > 0) return `${hrs} ሰዓት ይቀራል`;
  return `${mins} ደቂቃ ይቀራል`;
}

export function InviteLinkButton() {
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<LinkState | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/father/invite-link", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ሊንኩን መፍጠር አልተሳካም");
        return;
      }
      setLink({ url: data.url, expiresAt: data.expiresAt, fatherName: data.fatherName });
    } catch {
      setError("ኔትወርክ ስህተት። እንደገና ይሞክሩ።");
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="rounded-2xl border border-[#9b2d30]/15 bg-white p-4 space-y-3 shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-[#9b2d30]/8">
          <LinkIcon className="w-4 h-4 text-[#9b2d30]" />
        </div>
        <div>
          <p className="text-xs font-black text-slate-800">የምዝገባ ሊንክ</p>
          <p className="text-[9px] text-slate-400 uppercase tracking-wider">
            ልጆችዎ ራሳቸውን እንዲመዘግቡ
          </p>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-600 font-bold">{error}</p>
      )}

      {!link ? (
        // Generate button
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className={cn(
            "w-full flex items-center justify-center gap-2 py-3 rounded-xl",
            "bg-[#9b2d30] hover:bg-[#7a2326] text-white text-xs font-black",
            "transition-all active:scale-95 disabled:opacity-60"
          )}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LinkIcon className="w-4 h-4" />
          )}
          {loading ? "በመፍጠር ላይ..." : "Link ፍጠር"}
        </button>
      ) : (
        <div className="space-y-2">
          {/* Link display */}
          <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
            <p className="flex-1 text-[10px] font-mono text-slate-600 truncate">
              {link.url}
            </p>
            <button
              type="button"
              onClick={copy}
              className={cn(
                "shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-black transition-all",
                copied
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-[#9b2d30] text-white hover:bg-[#7a2326]"
              )}
            >
              {copied ? (
                <><Check className="w-3 h-3" /> ተቀድቷል</>
              ) : (
                <><Copy className="w-3 h-3" /> ቅዳ</>
              )}
            </button>
          </div>

          {/* Expiry + regenerate */}
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-amber-600 font-bold">
              ⏱ {timeLeft(link.expiresAt)}
            </p>
            <button
              type="button"
              onClick={generate}
              disabled={loading}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-600 font-bold transition-colors"
            >
              <RefreshCcw className="w-3 h-3" />
              አዲስ ሊንክ
            </button>
          </div>

          {/* Instruction */}
          <p className="text-[10px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2">
            ሊንኩን ለልጆችዎ ይላኩ። ሊንኩን ብቻውን (ሌላ ፅሁፍ ሳይታከልበት) ሲልኩ መልካም ይሰራል።
            ምዝገባ ሲጠናቀቅ ቁልፋቸውን ከዝርዝሩ ቀድተው በጥበቃ ያስተላልፉ።
          </p>
        </div>
      )}
    </div>
  );
}
