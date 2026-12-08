//src/features/father/components/RegistrationSuccess.tsx
"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  MailWarning,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";

import { cn } from "@/shared/utils/utils";

interface RegistrationSuccessProps {
  secularName: string;
  christianName?: string;
  email: string;
  token: string;
  emailDelivered: boolean | null;
  onRegisterAnother: () => void;
  onViewChildren: () => void;
}

/** Clipboard with a fallback for older Android WebViews. */
async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to execCommand */
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">
        {label}
      </dt>
      <dd
        className={cn(
          "min-w-0 text-right text-[12px] font-bold text-slate-800 break-words",
          mono && "font-mono"
        )}
      >
        {value || "—"}
      </dd>
    </div>
  );
}

/**
 * Shown after a child is registered. It deliberately does NOT navigate away —
 * the Father stays here until he copies the covenant key and chooses what to
 * do next, so the credential can be delivered in person / by SMS / securely.
 */
export function RegistrationSuccess({
  secularName,
  christianName,
  email,
  token,
  emailDelivered,
  onRegisterAnother,
  onViewChildren,
}: RegistrationSuccessProps) {
  const [copied, setCopied] = useState<"key" | "all" | null>(null);

  const siteUrl =
    typeof window !== "undefined" ? window.location.origin : "";
  const claimUrl = siteUrl && token ? `${siteUrl}/claim?token=${token}` : siteUrl;

  const fullMessage = [
    "አጸደ ንሰሐ — የንሰሐ ልጅ መመዝገቢያ",
    `ስም: ${secularName || "—"}`,
    christianName ? `ክርስትና ስም: ${christianName}` : "",
    `ኢሜይል: ${email || "—"}`,
    `የቃል ኪዳን ቁልፍ: ${token || "—"}`,
    claimUrl ? `የመግቢያ አድራሻ: ${claimUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopy = async (kind: "key" | "all") => {
    const ok = await copyText(kind === "key" ? token : fullMessage);
    if (!ok) return;
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="w-full px-1 py-4 md:py-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="relative mb-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/60">
            <CheckCircle2
              className="h-11 w-11 text-emerald-600"
              strokeWidth={1.8}
            />
          </div>
        </div>

        <h2 className="text-lg font-black leading-tight text-slate-900 md:text-xl">
          ልጁ በክብር ተመዝግቧል <span className="text-amber-600">✞</span>
        </h2>
        <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.22em] text-amber-700">
          Registration complete
        </p>

        {/* Identity */}
        <div className="mt-5 w-full rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-left">
          <dl className="space-y-3">
            <DetailRow label="ስም" value={secularName} />
            {christianName ? (
              <DetailRow label="ክርስትና ስም" value={christianName} />
            ) : null}
            <DetailRow label="ኢሜይል" value={email} mono />
          </dl>
        </div>

        {/* Covenant key */}
        <div className="mt-4 w-full rounded-2xl bg-slate-950 p-4 text-center shadow-lg">
          <div className="flex items-center justify-center gap-2 text-amber-300/80">
            <KeyRound className="h-3.5 w-3.5" />
            <span className="text-[9px] font-black uppercase tracking-[0.2em]">
              የቃል ኪዳን ቁልፍ · EOTC KEY
            </span>
          </div>
          <p className="mt-2 break-all font-mono text-base font-bold tracking-[0.12em] text-amber-300">
            {token || "—"}
          </p>
          <button
            type="button"
            onClick={() => handleCopy("key")}
            className={cn(
              "mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95",
              copied === "key"
                ? "bg-emerald-500 text-white"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300"
            )}
          >
            {copied === "key" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied === "key" ? "ተቀድቷል" : "ቁልፉን ኮፒ አድርግ"}
          </button>
        </div>

        {/* Email delivery status */}
        <div
          className={cn(
            "mt-4 flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left",
            emailDelivered
              ? "border-emerald-100 bg-emerald-50"
              : "border-amber-200 bg-amber-50"
          )}
        >
          {emailDelivered ? (
            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <MailWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          )}
          <p
            className={cn(
              "text-[10px] leading-relaxed font-semibold",
              emailDelivered ? "text-emerald-800" : "text-amber-800"
            )}
          >
            {emailDelivered ? (
              <>
                የቃል ኪዳን ቁልፉ ወደ <strong>{email}</strong> ተልኳል።
              </>
            ) : (
              <>
                ኢሜይሉ አልተላከም። ቁልፉን ኮፒ አድርገው በአካል፣ በSMS ወይም በደህንነቱ
                የተጠበቀ ቻናል ያስተላልፉ።
              </>
            )}
          </p>
        </div>

        {/* Copy everything */}
        <button
          type="button"
          onClick={() => handleCopy("all")}
          className={cn(
            "mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95",
            copied === "all"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          {copied === "all" ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied === "all"
            ? "ሁሉም መረጃ ተቀድቷል"
            : "ሁሉንም መረጃ ኮፒ አድርግ"}
        </button>

        {/* Father decides what happens next — no auto redirect */}
        <div className="mt-5 grid w-full grid-cols-1 gap-2">
          <button
            type="button"
            onClick={onRegisterAnother}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3.5 text-[10px] font-black uppercase tracking-[0.18em] text-white transition-all hover:bg-amber-600 active:scale-95"
          >
            <UserPlus className="h-4 w-4 text-amber-400" />
            ሌላ ልጅ መዝጋብ
          </button>
          <button
            type="button"
            onClick={onViewChildren}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-[10px] font-black uppercase tracking-[0.18em] text-slate-600 transition-all hover:bg-slate-50 active:scale-95"
          >
            <Users className="h-4 w-4 text-slate-400" />
            ወደ ልጆች ዝርዝር
          </button>
        </div>

        <p className="mt-4 text-[9px] leading-relaxed text-slate-400">
          ይህ ቁልፍ ለልጁ የመግቢያ ቁልፍ ነው። በጥንቃቄ ያስተላልፉት።
        </p>
      </div>
    </div>
  );
}
