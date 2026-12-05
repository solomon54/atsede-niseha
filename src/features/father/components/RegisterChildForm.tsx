// src/features/father/components/RegisterChildForm.tsx
/**
 * EOTC Sacred Ledger - RegisterChildForm
 * FINAL MERGED BUILD
 * ------------------------------------------------------------
 * ✔ Unified validation + pristine reset
 * ✔ Token generator (stable)
 * ✔ Image upload + preview
 * ✔ Compact mobile-first UI (tight spacing)
 * ✔ Adaptive toast system
 * ✔ Reduced font + whitespace (ultra-dense but readable)
 * ✔ Clean separated layout preserved
 * ✔ Fully adaptable on <320px devices
 * ✔ Draft save/restore (Father fills form, saves without photo, resumes later)
 * ✔ Duplicate phone/email check before final submission
 */

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Church, RefreshCcw, Save, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";

import { SanctuarySurface } from "@/shared/components/ui/sanctuary-surface";
import { getTodayEthiopian } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";
import { validateEmailAddress } from "@/shared/validations/email";

import {
  RegisterChildFormData,
  RegisterChildSchema,
} from "../services/validators";
import { draftStorage, RegistrationDraft } from "../services/draftStorage";
import {
  AcademicSection,
  ConnectSection,
  EmailVerificationState,
  GeographySection,
  IdentitySection,
} from "./FormModules";
import { PortraitPicker } from "./PortraitPicker";
import { TokenSanctuary } from "./TokenSanctuary";
import { DraftsPanel } from "./DraftsPanel";

const EMAIL_VERIFIED_MESSAGE = "ኢሜይሉ ተረጋግጧል ✞ (Email verified)";

/**
 * Asks the server to verify the address (syntax + blocklist + MX). The server
 * repeats the same checks on submit, so this is purely for early UI feedback.
 */
async function requestEmailVerification(
  email: string,
  signal?: AbortSignal
): Promise<{ valid: boolean; message: string }> {
  const local = validateEmailAddress(email);
  if (!local.valid) return { valid: false, message: local.message };

  try {
    const res = await fetch("/api/email/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      message?: string;
    };

    if (res.ok && data.valid) return { valid: true, message: "" };

    return {
      valid: false,
      message:
        data.message ||
        "ኢሜይሉን ማረጋገጥ አልተቻለም። እባክዎ ትክክለኛ ኢሜይል ያስገቡ። (Could not verify this email)",
    };
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") throw error;
    return {
      valid: false,
      message:
        "የኢሜይል ማረጋገጫ ግንኙነት አልተሳካም። እንደገና ይሞክሩ። (Email verification unavailable)",
    };
  }
}

interface RegisterChildFormProps {
  fatherId: string;
  fatherEotcId: string;
  onSuccess?: () => void;
}

type View = "register" | "drafts";

export default function RegisterChildForm({
  fatherId,
  fatherEotcId,
  onSuccess,
}: RegisterChildFormProps) {
  // ─────────────────────────────────────────────
  // LOCAL STATE
  // ─────────────────────────────────────────────
  const [view, setView] = useState<View>("register");
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<{
    type: "success" | "error" | "draft";
    text: string;
  } | null>(null);
  const [emailVerification, setEmailVerification] =
    useState<EmailVerificationState>({
      status: "idle",
      message: "",
    });
  const [currentDraftId, setCurrentDraftId] = useState<string | undefined>();
  const [savingDraft, setSavingDraft] = useState(false);
  // Track draft count for the badge on the drafts button
  const [draftCount, setDraftCount] = useState(0);

  // Refresh draft count whenever the view changes or a draft is saved/deleted
  const refreshDraftCount = useCallback(() => {
    setDraftCount(draftStorage.list(fatherId).length);
  }, [fatherId]);

  useEffect(() => {
    refreshDraftCount();
  }, [refreshDraftCount]);

  // ─────────────────────────────────────────────
  // FORM SETUP
  // ─────────────────────────────────────────────
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    control,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterChildFormData>({
    resolver: zodResolver(RegisterChildSchema) as any,
    mode: "all",
    defaultValues: {
      fullToken: "",
      secularName: "",
      christianName: "",
      spiritualFatherId: fatherEotcId,
      gender: undefined,
      birthDate: {
        year: getTodayEthiopian().year - 20,
        month: 1,
        day: 1,
      },
      region: "",
      zone: "",
      city: "",
      spiritualTitle: "",
      language: "",
      university: "",
      college: "",
      department: "",
      entryYear: getTodayEthiopian().year,
      programDuration: 4,
      phone: "+2519",
      email: "",
      photoUrl: "",
    },
  });

  const currentToken = watch("fullToken");
  const emailValue = watch("email");

  // ─────────────────────────────────────────────
  // EMAIL VERIFICATION (debounced)
  // ─────────────────────────────────────────────
  useEffect(() => {
    const email = (emailValue || "").trim();

    if (!email) {
      setEmailVerification({ status: "idle", message: "" });
      return;
    }

    const local = validateEmailAddress(email);
    if (!local.valid) {
      setEmailVerification({ status: "invalid", message: local.message });
      return;
    }

    setEmailVerification({
      status: "checking",
      message: "ኢሜይሉን በማረጋገጥ ላይ... (Verifying email)",
    });

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await requestEmailVerification(
          email,
          controller.signal
        );
        if (controller.signal.aborted) return;

        setEmailVerification(
          result.valid
            ? { status: "valid", message: EMAIL_VERIFIED_MESSAGE }
            : { status: "invalid", message: result.message }
        );
      } catch (error) {
        if ((error as { name?: string }).name === "AbortError") return;
        setEmailVerification({
          status: "invalid",
          message:
            "የኢሜይል ማረጋገጫ ግንኙነት አልተሳካም። (Email verification unavailable)",
        });
      }
    }, 650);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [emailValue]);

  // ─────────────────────────────────────────────
  // TOKEN GENERATOR
  // ─────────────────────────────────────────────
  const generateFullToken = useCallback(() => {
    if (!fatherEotcId) return;

    const fCore = fatherEotcId.replace("EOTC-", "").toUpperCase();
    const cSeed = Math.random().toString(16).slice(2, 6).toUpperCase();

    let mixed = "";
    let fIdx = 0;
    let cIdx = 0;

    for (let i = 0; i < 4; i++) {
      mixed +=
        (fCore[fIdx++] || "X") +
        (fCore[fIdx++] || "X") +
        (cSeed[cIdx++] || "Z");
    }

    setValue("fullToken", `EOTC-${mixed}`);
  }, [fatherEotcId, setValue]);

  useEffect(() => {
    if (!currentToken) generateFullToken();
  }, [generateFullToken, currentToken]);

  // ─────────────────────────────────────────────
  // PHOTO HANDLING
  // ─────────────────────────────────────────────
  const handlePhotoSelect = (selectedFile: File) => {
    setFile(selectedFile);
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreview(objectUrl);
    setValue("photoUrl", objectUrl, { shouldValidate: true });
  };

  const removePhoto = () => {
    setFile(null);
    setPreview(null);
    setValue("photoUrl", "", { shouldValidate: true });
  };

  // ─────────────────────────────────────────────
  // TOAST AUTO-HIDE
  // ─────────────────────────────────────────────
  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => setStatus(null), status.type === "error" ? 6000 : 4000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  // ─────────────────────────────────────────────
  // DRAFT SAVE
  // ─────────────────────────────────────────────
  const handleSaveDraft = async () => {
    const values = getValues();
    if (!values.secularName?.trim() && !values.christianName?.trim()) {
      setStatus({ type: "error", text: "ቢያንስ የልጁን ስም ያስገቡ ከዚያ ረቂቁን ያስቀምጡ።" });
      return;
    }
    setSavingDraft(true);
    try {
      // Strip photoUrl — drafts never store photos
      const { photoUrl: _photoUrl, ...draftData } = values;
      const savedId = draftStorage.save(fatherId, draftData, currentDraftId);
      setCurrentDraftId(savedId);
      refreshDraftCount();
      setStatus({ type: "draft", text: "ረቂቁ ተቀምጧል ✓ — ፎቶ ሲሟላ ወደ ረቂቆቼ ሂደው ቀጥሉ።" });
    } finally {
      setSavingDraft(false);
    }
  };

  // ─────────────────────────────────────────────
  // DRAFT RESUME (called from DraftsPanel)
  // ─────────────────────────────────────────────
  const handleResumeDraft = (draft: RegistrationDraft) => {
    const d = draft.data;
    // Restore every field from the draft
    const fields: Array<[keyof typeof d, any]> = Object.entries(d) as any;
    fields.forEach(([key, value]) => {
      setValue(key as any, value);
    });
    // Photo must be re-added — do not restore it from draft
    removePhoto();
    setCurrentDraftId(draft.draftId);
    setView("register");
    setStatus({ type: "draft", text: "ረቂቁ ተመልሷል — ፎቶ ያክሉ ከዚያ ምዝገባ ያጠናቅቁ።" });
  };

  // ─────────────────────────────────────────────
  // SUBMIT
  // ─────────────────────────────────────────────
  const onSubmit: SubmitHandler<RegisterChildFormData> = async (data) => {
    setStatus(null);

    try {
      // Re-verify email before submission
      const emailCheck = await requestEmailVerification(data.email);
      if (!emailCheck.valid) {
        setEmailVerification({ status: "invalid", message: emailCheck.message });
        setStatus({ type: "error", text: emailCheck.message });
        return;
      }
      setEmailVerification({ status: "valid", message: EMAIL_VERIFIED_MESSAGE });

      // Duplicate check: phone and email
      try {
        const dupRes = await fetch("/api/father/check-duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: data.phone,
            email: data.email.trim().toLowerCase(),
          }),
          credentials: "include",
        });
        if (dupRes.ok) {
          const dupData = await dupRes.json() as { phoneExists?: boolean; emailExists?: boolean };
          if (dupData.phoneExists) {
            setStatus({ type: "error", text: `${data.phone} ቀደም ሲል ሌላ ተጠቃሚ ተምዝግቦበታል። ሌላ ስልክ ቁጥር ያስገቡ።` });
            return;
          }
          if (dupData.emailExists) {
            setStatus({ type: "error", text: `${data.email} ቀደም ሲል ሌላ ተጠቃሚ ተምዝግቦበታል። ሌላ ኢሜይል ያስገቡ።` });
            return;
          }
        }
        // If endpoint returns 404 (not yet deployed), proceed and let the
        // register endpoint enforce uniqueness server-side.
      } catch {
        // Network error on duplicate check — proceed; server enforces uniqueness.
      }

      let photoUrl = "";

      // Upload image
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("type", "student-portrait");

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: fd,
        });

        if (!uploadRes.ok) throw new Error("የምስል ጭነት አልተሳካም (Image upload failed)");

        const uploadData = await uploadRes.json();
        photoUrl = uploadData.url;
      }

      // Payload
      const finalPayload = {
        ...data,
        photoUrl,
        fatherId,
        spiritualFatherId: fatherEotcId,
        eotcUid: currentToken,
      };

      const res = await fetch("/api/father/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fatherId, data: finalPayload }),
      });

      if (!res.ok) {
        const err = await res.json();
        const errMsg: string = err.message || "ምዝገባው አልተሳካም";
        // Friendly duplicate error messages from the server
        if (errMsg.toLowerCase().includes("phone") || errMsg.toLowerCase().includes("ስልክ")) {
          throw new Error("ይህ ስልክ ቁጥር ቀደም ሲል ተምዝግቧል። ሌላ ቁጥር ያስገቡ።");
        }
        if (errMsg.toLowerCase().includes("email") || errMsg.toLowerCase().includes("ኢሜ")) {
          throw new Error("ይህ ኢሜይል ቀደም ሲል ተምዝግቧል። ሌላ ኢሜይል ያስገቡ።");
        }
        throw new Error(errMsg);
      }

      // SUCCESS — delete the draft if one was being completed
      if (currentDraftId) {
        draftStorage.delete(fatherId, currentDraftId);
        setCurrentDraftId(undefined);
        refreshDraftCount();
      }

      setStatus({ type: "success", text: "የልጁ መረጃ በክብር ተመዝግቧል ✞" });
      reset({}, { keepValues: false, keepErrors: false });
      removePhoto();
      generateFullToken();
      onSuccess?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "የኔትወርክ ችግር ተፈጥሯል (Network error)";
      setStatus({ type: "error", text: message });
    }
  };

  // ─────────────────────────────────────────────
  // UI
  // ─────────────────────────────────────────────
  return (
    <div className="w-full min-h-screen bg-white md:bg-transparent p-0 md:p-4 mb-10">
      <SanctuarySurface className="p-1 md:p-6 border-0 md:border shadow-none md:shadow-xl rounded-none md:rounded-[2rem]">

        {/* ── TAB SWITCHER: Register vs Drafts ── */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-50 rounded-full text-amber-600">
              <Church size={24} />
            </div>
            <h2 className="text-sm md:text-xl text-slate-600 font-black">
              የልጆች መዝገብ <br />
              <span className="text-[9px] md:text-xs text-amber-600">
                (Register Spiritual Child)
              </span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {/* Drafts button */}
            <button
              type="button"
              onClick={() => { setView("drafts"); refreshDraftCount(); }}
              className={cn(
                "relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors",
                view === "drafts"
                  ? "bg-[#9b2d30]/10 text-[#9b2d30]"
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              <BookOpen className="h-3.5 w-3.5" />
              ረቂቆቼ
              {draftCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#9b2d30] text-[9px] font-black text-white">
                  {draftCount}
                </span>
              )}
            </button>
            {view === "drafts" && (
              <button
                type="button"
                onClick={() => setView("register")}
                className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 hover:bg-amber-600 hover:text-white transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" />
                አዲስ
              </button>
            )}
            {view === "register" && (
              <span className="shrink-0 px-2 py-1 bg-slate-900 text-amber-300 text-[6px] xs:text-[8px] md:text-[12px] font-black uppercase rounded-full tracking-[0.1em] xs:tracking-widest">
                ♱ መዝገበ ሕይወት
              </span>
            )}
          </div>
        </div>

        {/* ── DRAFTS VIEW ── */}
        {view === "drafts" && (
          <div className="p-3 md:p-6">
            <DraftsPanel
              fatherUid={fatherId}
              onResume={handleResumeDraft}
              onNewRegistration={() => { setView("register"); }}
            />
          </div>
        )}

        {/* ── REGISTER VIEW ── */}
        {view === "register" && (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6 md:space-y-10"
          >
            {/* Resume banner when a draft is loaded */}
            {currentDraftId && (
              <div className="mx-3 mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5">
                <BookOpen className="h-4 w-4 shrink-0 text-amber-600" />
                <p className="flex-1 text-xs text-amber-800">
                  ረቂቅ ተመልሷል — ፎቶ ያክሉ ከዚያ ምዝገባ ያጠናቅቁ።
                </p>
                <button
                  type="button"
                  onClick={() => { setCurrentDraftId(undefined); setView("drafts"); }}
                  className="text-[10px] font-black text-amber-700 hover:underline"
                >
                  ሁሉንም ረቂቆች ይመልከቱ
                </button>
              </div>
            )}

            {/* TOKEN SECTION */}
            <div className="px-2">
              <TokenSanctuary
                fatherEotcId={fatherEotcId}
                currentToken={currentToken}
                onRegenerate={generateFullToken}
              />
            </div>

            {/* FORM GRID */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-10 px-1">
              <IdentitySection
                register={register}
                errors={errors}
                control={control as any}
              />
              <GeographySection control={control as any} errors={errors} />
              <AcademicSection
                register={register}
                control={control as any}
                errors={errors}
                setValue={setValue}
              />
              <ConnectSection
                register={register}
                errors={errors}
                control={control as any}
                emailVerification={emailVerification}
              />
            </div>

            {/* PORTRAIT + SUBMIT */}
            <div className="pt-4 flex flex-col items-center gap-4 pb-6 px-2">
              <PortraitPicker
                preview={preview}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                error={errors.photoUrl?.message}
              />

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting || emailVerification.status !== "valid"}
                title={
                  emailVerification.status === "valid"
                    ? undefined
                    : "ኢሜይሉ እስኪረጋገጥ ድረስ መመዝገብ አይቻልም (Verify the email first)"
                }
                className={cn(
                  "w-full md:w-2/3 lg:w-1/3 py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-600",
                  "bg-slate-950 hover:bg-amber-600 text-white shadow-lg"
                )}
              >
                {isSubmitting ? (
                  <RefreshCcw size={16} className="animate-spin text-amber-400" />
                ) : (
                  <UserPlus size={16} className="text-amber-400" />
                )}
                {isSubmitting ? "በሂደት ላይ..." : (<>መዝግብ <span className="text-amber-400">✞</span></>)}
              </button>

              {/* Save Draft */}
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={savingDraft}
                className={cn(
                  "w-full md:w-2/3 lg:w-1/3 py-3 rounded-2xl font-black text-[10px] uppercase tracking-[0.15em] flex items-center justify-center gap-2 transition-all active:scale-95",
                  "border border-[#9b2d30]/30 bg-[#9b2d30]/6 text-[#9b2d30] hover:bg-[#9b2d30]/12"
                )}
              >
                {savingDraft ? (
                  <RefreshCcw size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                {currentDraftId ? "ረቂቁን አዘምን" : "ረቂቅ አስቀምጥ (ፎቶ ሳይኖር)"}
              </button>
            </div>
          </form>
        )}
      </SanctuarySurface>

      {/* TOAST */}
      {status && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div
            className={cn(
              "px-8 py-4 rounded-[2rem] shadow-2xl border backdrop-blur-xl flex items-center gap-4 min-w-[300px] justify-center",
              status.type === "success"
                ? "bg-emerald-50/95 border-emerald-200 text-emerald-900"
                : status.type === "draft"
                ? "bg-amber-50/95 border-amber-200 text-amber-900"
                : "bg-red-50/95 border-red-200 text-red-900"
            )}
          >
            <div
              className={cn(
                "w-2.5 h-2.5 rounded-full animate-pulse",
                status.type === "success"
                  ? "bg-emerald-500 shadow-[0_0_10px_#10b981]"
                  : status.type === "draft"
                  ? "bg-amber-500 shadow-[0_0_10px_#f59e0b]"
                  : "bg-red-500 shadow-[0_0_10px_#ef4444]"
              )}
            />
            <span className="text-[10px] font-black uppercase tracking-[0.15em]">
              {status.text}
            </span>
          </div>
        </div>
      )}

      {/* GLOBAL INPUT STYLE */}
      <style jsx global>{`
        .sanctuary-input {
          width: 100%;
          padding: 0.8rem 1rem !important;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          font-size: 11px !important;
          font-weight: 700;
          color: #1e293b;
          transition: all 0.2s ease;
        }
        .sanctuary-input:focus {
          background: #ffffff;
          border-color: #fbbf24;
          box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.1);
          outline: none;
        }
      `}</style>
    </div>
  );
}


import { zodResolver } from "@hookform/resolvers/zod";
import { Church, RefreshCcw, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";

import { SanctuarySurface } from "@/shared/components/ui/sanctuary-surface";
import { getTodayEthiopian } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";
import { validateEmailAddress } from "@/shared/validations/email";

import {
  RegisterChildFormData,
  RegisterChildSchema,
} from "../services/validators";
import {
  AcademicSection,
  ConnectSection,
  EmailVerificationState,
  GeographySection,
  IdentitySection,
} from "./FormModules";
import { PortraitPicker } from "./PortraitPicker";
import { TokenSanctuary } from "./TokenSanctuary";

const EMAIL_VERIFIED_MESSAGE = "ኢሜይሉ ተረጋግጧል ✞ (Email verified)";

/**
 * Asks the server to verify the address (syntax + blocklist + MX). The server
 * repeats the same checks on submit, so this is purely for early UI feedback.
 */
async function requestEmailVerification(
  email: string,
  signal?: AbortSignal
): Promise<{ valid: boolean; message: string }> {
  const local = validateEmailAddress(email);
  if (!local.valid) return { valid: false, message: local.message };

  try {
    const res = await fetch("/api/email/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      message?: string;
    };

    if (res.ok && data.valid) return { valid: true, message: "" };

    return {
      valid: false,
      message:
        data.message ||
        "ኢሜይሉን ማረጋገጥ አልተቻለም። እባክዎ ትክክለኛ ኢሜይል ያስገቡ። (Could not verify this email)",
    };
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") throw error;
    return {
      valid: false,
      message:
        "የኢሜይል ማረጋገጫ ግንኙነት አልተሳካም። እንደገና ይሞክሩ። (Email verification unavailable)",
    };
  }
}

interface RegisterChildFormProps {
  fatherId: string;
  fatherEotcId: string;
  onSuccess?: () => void;
}

export default function RegisterChildForm({
  fatherId,
  fatherEotcId,
  onSuccess,
}: RegisterChildFormProps) {
  // ─────────────────────────────────────────────
  // LOCAL STATE
  // ─────────────────────────────────────────────
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [emailVerification, setEmailVerification] =
    useState<EmailVerificationState>({
      status: "idle",
      message: "",
    });

  // ─────────────────────────────────────────────
  // FORM SETUP
  // ─────────────────────────────────────────────
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterChildFormData>({
    resolver: zodResolver(RegisterChildSchema) as any,
    mode: "all", // 🔥 CHANGED: Enables true real-time feedback as the user types/selects
    defaultValues: {
      fullToken: "",
      secularName: "",
      christianName: "",
      spiritualFatherId: fatherEotcId,
      gender: undefined,
      birthDate: {
        year: getTodayEthiopian().year - 20,
        month: 1,
        day: 1,
      },
      region: "",
      zone: "",
      city: "",
      spiritualTitle: "",
      language: "",
      university: "",
      college: "",
      department: "",
      entryYear: getTodayEthiopian().year,
      programDuration: 4,
      phone: "+2519",
      email: "",
      photoUrl: "",
    },
  });

  const currentToken = watch("fullToken");
  const emailValue = watch("email");

  // ─────────────────────────────────────────────
  // EMAIL VERIFICATION (debounced)
  // ─────────────────────────────────────────────
  useEffect(() => {
    const email = (emailValue || "").trim();

    if (!email) {
      setEmailVerification({ status: "idle", message: "" });
      return;
    }

    const local = validateEmailAddress(email);
    if (!local.valid) {
      setEmailVerification({ status: "invalid", message: local.message });
      return;
    }

    setEmailVerification({
      status: "checking",
      message: "ኢሜይሉን በማረጋገጥ ላይ... (Verifying email)",
    });

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await requestEmailVerification(
          email,
          controller.signal
        );
        if (controller.signal.aborted) return;

        setEmailVerification(
          result.valid
            ? { status: "valid", message: EMAIL_VERIFIED_MESSAGE }
            : { status: "invalid", message: result.message }
        );
      } catch (error) {
        if ((error as { name?: string }).name === "AbortError") return;
        setEmailVerification({
          status: "invalid",
          message:
            "የኢሜይል ማረጋገጫ ግንኙነት አልተሳካም። (Email verification unavailable)",
        });
      }
    }, 650);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [emailValue]);

  // ─────────────────────────────────────────────
  // TOKEN GENERATOR
  // ─────────────────────────────────────────────
  const generateFullToken = useCallback(() => {
    if (!fatherEotcId) return;

    const fCore = fatherEotcId.replace("EOTC-", "").toUpperCase();
    const cSeed = Math.random().toString(16).slice(2, 6).toUpperCase();

    let mixed = "";
    let fIdx = 0;
    let cIdx = 0;

    for (let i = 0; i < 4; i++) {
      mixed +=
        (fCore[fIdx++] || "X") +
        (fCore[fIdx++] || "X") +
        (cSeed[cIdx++] || "Z");
    }

    setValue("fullToken", `EOTC-${mixed}`);
  }, [fatherEotcId, setValue]);

  useEffect(() => {
    if (!currentToken) generateFullToken();
  }, [generateFullToken, currentToken]);

  // ─────────────────────────────────────────────
  // PHOTO HANDLING
  // ─────────────────────────────────────────────
  const handlePhotoSelect = (selectedFile: File) => {
    setFile(selectedFile);
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreview(objectUrl);
    setValue("photoUrl", objectUrl, { shouldValidate: true });
  };

  const removePhoto = () => {
    setFile(null);
    setPreview(null);
    setValue("photoUrl", "", { shouldValidate: true });
  };

  // ─────────────────────────────────────────────
  // TOAST AUTO-HIDE (Unseen Bug Fix)
  // ─────────────────────────────────────────────
  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => setStatus(null), status.type === "error" ? 6000 : 4000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  // ─────────────────────────────────────────────
  // SUBMIT
  // ─────────────────────────────────────────────
  const onSubmit: SubmitHandler<RegisterChildFormData> = async (data) => {
    setStatus(null);

    try {
      // Re-check immediately before submission so a stale "valid" state from
      // a previous address can never slip through.
      const emailCheck = await requestEmailVerification(data.email);
      if (!emailCheck.valid) {
        setEmailVerification({ status: "invalid", message: emailCheck.message });
        setStatus({ type: "error", text: emailCheck.message });
        return;
      }
      setEmailVerification({
        status: "valid",
        message: EMAIL_VERIFIED_MESSAGE,
      });

      let photoUrl = "";

      // Upload image
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("type", "student-portrait");

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: fd,
        });

        if (!uploadRes.ok) throw new Error("የምስል ጭነት አልተሳካም (Image upload failed)");

        const uploadData = await uploadRes.json();
        photoUrl = uploadData.url;
      }

      // Payload
      const finalPayload = {
        ...data,
        photoUrl,
        fatherId,
        spiritualFatherId: fatherEotcId,
        eotcUid: currentToken,
      };

      const res = await fetch("/api/father/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fatherId, data: finalPayload }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "ምዝገባው አልተሳካም");
      }

      // SUCCESS FLOW
      setStatus({
        type: "success",
        text: "የልጁ መረጃ በክብር ተመዝግቧል ✞",
      });

      reset({}, { keepValues: false, keepErrors: false });
      removePhoto();
      generateFullToken();

      onSuccess?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "የኔትወርክ ችግር ተፈጥሯል (Network error)";
      setStatus({ type: "error", text: message });
    }
  };

  // ─────────────────────────────────────────────
  // UI
  // ─────────────────────────────────────────────
  return (
    <div className="w-full min-h-screen bg-white md:bg-transparent p-0 md:p-4 mb-10">
      <SanctuarySurface className="p-1 md:p-6 border-0 md:border shadow-none md:shadow-xl rounded-none md:rounded-[2rem]">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-6 md:space-y-10">
          {/* HEADER - Clean & Separated */}
          <header className="flex flex-row items-center justify-between px-3 py-2 border-b border-slate-50">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-50 rounded-full text-amber-600">
                <Church size={24} />
              </div>
              <h2 className="text-sm md:text-xl text-slate-600 font-black">
                የልጆች መዝገብ <br />
                <span className="text-[9px] md:text-xs text-amber-600">
                  (Register Spiritual Child)
                </span>
              </h2>
            </div>
            <span className="shrink-0 px-2 py-1 bg-slate-900 text-amber-300 text-[6px] xs:text-[8px] md:text-[12px] font-black uppercase rounded-full tracking-[0.1em] xs:tracking-widest">
              ♱ መዝገበ ሕይወት
            </span>
          </header>

          {/* TOKEN SECTION */}
          <div className="px-2">
            <TokenSanctuary
              fatherEotcId={fatherEotcId}
              currentToken={currentToken}
              onRegenerate={generateFullToken}
            />
          </div>

          {/* FORM GRID - Clear separated layout */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-10 px-1">
            <IdentitySection
              register={register}
              errors={errors}
              control={control as any}
            />
            <GeographySection control={control as any} errors={errors} />
            <AcademicSection
              register={register}
              control={control as any}
              errors={errors}
              setValue={setValue}
            />
            <ConnectSection
              register={register}
              errors={errors}
              control={control as any}
              emailVerification={emailVerification}
            />
          </div>

          {/* PORTRAIT + SUBMIT - Spacious and clean */}
          <div className="pt-4 flex flex-col items-center gap-6 pb-6">
            <PortraitPicker
              preview={preview}
              onSelect={handlePhotoSelect}
              onRemove={removePhoto}
              error={errors.photoUrl?.message}
            />

            <button
              type="submit"
              disabled={
                isSubmitting || emailVerification.status !== "valid"
              }
              title={
                emailVerification.status === "valid"
                  ? undefined
                  : "ኢሜይሉ እስኪረጋገጥ ድረስ መመዝገብ አይቻልም (Verify the email first)"
              }
              className={cn(
                "w-full md:w-2/3 lg:w-1/3 py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-600",
                "bg-slate-950 hover:bg-amber-600 text-white shadow-lg"
              )}>
              {isSubmitting ? (
                <RefreshCcw size={16} className="animate-spin text-amber-400" />
              ) : (
                <UserPlus size={16} className="text-amber-400" />
              )}
              {isSubmitting ? (
                "በሂደት ላይ..."
              ) : (
                <>
                  መዝግብ <span className="text-amber-400">✞</span>
                </>
              )}
            </button>
          </div>
        </form>
      </SanctuarySurface>

      {/* TOAST - Premium floating style preserved */}
      {status && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div
            className={cn(
              "px-8 py-4 rounded-[2rem] shadow-2xl border backdrop-blur-xl flex items-center gap-4 min-w-[300px] justify-center",
              status.type === "success"
                ? "bg-emerald-50/95 border-emerald-200 text-emerald-900"
                : "bg-red-50/95 border-red-200 text-red-900"
            )}>
            <div
              className={cn(
                "w-2.5 h-2.5 rounded-full animate-pulse",
                status.type === "success"
                  ? "bg-emerald-500 shadow-[0_0_10px_#10b981]"
                  : "bg-red-500 shadow-[0_0_10px_#ef4444]"
              )}
            />
            <span className="text-[10px] font-black uppercase tracking-[0.15em]">
              {status.text}
            </span>
          </div>
        </div>
      )}

      {/* GLOBAL INPUT STYLE - Compact & Readable */}
      <style jsx global>{`
        .sanctuary-input {
          width: 100%;
          padding: 0.8rem 1rem !important;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          font-size: 11px !important;
          font-weight: 700;
          color: #1e293b;
          transition: all 0.2s ease;
        }
        .sanctuary-input:focus {
          background: #ffffff;
          border-color: #fbbf24;
          box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.1);
          outline: none;
        }
      `}</style>
    </div>
  );
}
