"use client";
// src/app/register/[token]/PublicRegisterClient.tsx

import { zodResolver } from "@hookform/resolvers/zod";
import { RefreshCcw, UserPlus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";

import {
  AcademicSection,
  ConnectSection,
  GeographySection,
  IdentitySection,
} from "@/features/father/components/FormModules";
import { PortraitPicker } from "@/features/father/components/PortraitPicker";
import { TokenSanctuary } from "@/features/father/components/TokenSanctuary";
import {
  RegisterChildFormData,
  RegisterChildSchema,
} from "@/features/father/services/validators";
import { validateEmailAddress } from "@/shared/validations/email";
import { getTodayEthiopian } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";

// ── types ──────────────────────────────────────────────────────────────────
interface FatherInfo {
  fatherId: string;
  fatherEotcUid: string;
  fatherName: string;
  fatherPhoto: string | null;
  expiresAt: number;
}

type PageState = "loading" | "expired" | "not_found" | "error" | "form" | "success";

const EMAIL_VERIFIED_MESSAGE = "ኢሜይሉ ተረጋግጧል ✞";

async function verifyEmail(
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
    const data = await res.json().catch(() => ({})) as { valid?: boolean; message?: string };
    if (res.ok && data.valid) return { valid: true, message: "" };
    return { valid: false, message: data.message || "ኢሜይሉን ማረጋገጥ አልተቻለም" };
  } catch (err) {
    if ((err as any)?.name === "AbortError") throw err;
    return { valid: false, message: "ኢሜይሉን ማረጋገጥ አልተቻለም" };
  }
}

// ── component ──────────────────────────────────────────────────────────────
export default function PublicRegisterClient({ token }: { token: string }) {
  const [pageState, setPageState] = useState<PageState>("loading");
  const [father, setFather] = useState<FatherInfo | null>(null);

  // Photo
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Email verification
  const [emailStatus, setEmailStatus] = useState<"idle" | "checking" | "valid" | "invalid">("idle");
  const [emailMessage, setEmailMessage] = useState("");

  // Toast
  const [toast, setToast] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  // ── Load & validate the invite token ──────────────────────────────────
  useEffect(() => {
    if (!token) { setPageState("not_found"); return; }
    fetch(`/api/father/invite-link/${token}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.status === 410 || data.code === "EXPIRED") {
          setPageState("expired");
        } else if (res.status === 404 || data.code === "NOT_FOUND") {
          setPageState("not_found");
        } else if (!res.ok) {
          setPageState("error");
        } else {
          setFather(data as FatherInfo);
          setPageState("form");
        }
      })
      .catch(() => setPageState("error"));
  }, [token]);

  // ── Form ──────────────────────────────────────────────────────────────
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterChildFormData>({
    resolver: zodResolver(RegisterChildSchema) as any,
    mode: "all",
    defaultValues: {
      fullToken: "",
      secularName: "",
      christianName: "",
      spiritualFatherId: "",
      gender: undefined,
      birthDate: { year: getTodayEthiopian().year - 20, month: 1, day: 1 },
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

  // Generate token using Father's EOTC key once father is loaded
  const tokenGenerated = useRef(false);
  useEffect(() => {
    if (!father?.fatherEotcUid || tokenGenerated.current) return;
    tokenGenerated.current = true;
    const fCore = father.fatherEotcUid.replace("EOTC-", "").toUpperCase();
    const cSeed = Math.random().toString(16).slice(2, 6).toUpperCase();
    let mixed = "";
    let fIdx = 0, cIdx = 0;
    for (let i = 0; i < 4; i++) {
      mixed += (fCore[fIdx++] || "X") + (fCore[fIdx++] || "X") + (cSeed[cIdx++] || "Z");
    }
    setValue("fullToken", `EOTC-${mixed}`);
    setValue("spiritualFatherId", father.fatherEotcUid);
  }, [father, setValue]);

  const regenerateToken = useCallback(() => {
    if (!father?.fatherEotcUid) return;
    const fCore = father.fatherEotcUid.replace("EOTC-", "").toUpperCase();
    const cSeed = Math.random().toString(16).slice(2, 6).toUpperCase();
    let mixed = "";
    let fIdx = 0, cIdx = 0;
    for (let i = 0; i < 4; i++) {
      mixed += (fCore[fIdx++] || "X") + (fCore[fIdx++] || "X") + (cSeed[cIdx++] || "Z");
    }
    setValue("fullToken", `EOTC-${mixed}`);
  }, [father, setValue]);

  // ── Email verification ─────────────────────────────────────────────────
  useEffect(() => {
    const email = (emailValue || "").trim();
    if (!email) { setEmailStatus("idle"); setEmailMessage(""); return; }
    const local = validateEmailAddress(email);
    if (!local.valid) { setEmailStatus("invalid"); setEmailMessage(local.message); return; }
    setEmailStatus("checking");
    setEmailMessage("ኢሜይሉን በማረጋገጥ ላይ...");
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await verifyEmail(email, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setEmailStatus(result.valid ? "valid" : "invalid");
        setEmailMessage(result.valid ? EMAIL_VERIFIED_MESSAGE : result.message);
      } catch {
        if (!ctrl.signal.aborted) {
          setEmailStatus("invalid");
          setEmailMessage("ኢሜይሉን ማረጋገጥ አልተቻለም");
        }
      }
    }, 650);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [emailValue]);

  // ── Photo ──────────────────────────────────────────────────────────────
  const handlePhotoSelect = (selectedFile: File) => {
    setFile(selectedFile);
    setPhotoError(null);
    const url = URL.createObjectURL(selectedFile);
    setPreview(url);
    setValue("photoUrl", url, { shouldValidate: true });
  };

  const removePhoto = () => {
    setFile(null);
    setPreview(null);
    setPhotoError(null);
    setValue("photoUrl", "", { shouldValidate: true });
  };

  // ── Submit ─────────────────────────────────────────────────────────────
  const onSubmit: SubmitHandler<RegisterChildFormData> = async (data) => {
    if (!father) return;
    setToast(null);

    // Re-verify email
    const emailCheck = await verifyEmail(data.email);
    if (!emailCheck.valid) {
      setEmailStatus("invalid");
      setEmailMessage(emailCheck.message);
      setToast({ type: "error", text: emailCheck.message });
      return;
    }

    // Upload photo
    let photoUrl = "";
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("type", "student-portrait");
      const uploadRes = await fetch("/api/upload", { method: "POST", body: fd });
      if (!uploadRes.ok) {
        setToast({ type: "error", text: "ፎቶ መጫን አልተሳካም። እንደገና ይሞክሩ።" });
        return;
      }
      const uploadData = await uploadRes.json();
      photoUrl = uploadData.url;
    }

    const payload = {
      fatherId: father.fatherId,
      data: {
        ...data,
        photoUrl,
        fatherId: father.fatherId,
        spiritualFatherId: father.fatherEotcUid,
        eotcUid: currentToken,
        // Mark this registration as self-registered via invite link
        selfRegistered: true,
        inviteToken: token,
      },
    };

    const res = await fetch("/api/father/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = (err.message || err.error || "ምዝገባ አልተሳካም") as string;
      setToast({ type: "error", text: msg });
      return;
    }

    // Notify Father about the new self-registration (best-effort)
    fetch("/api/father/invite-link/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        childName: data.secularName,
        fatherId: father.fatherId,
      }),
    }).catch(() => {});

    setPageState("success");
  };

  // ── Render: loading ───────────────────────────────────────────────────
  if (pageState === "loading") {
    return (
      <div className="min-h-screen bg-[#fdfcf6] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-100 border-t-[#9b2d30] rounded-full animate-spin" />
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
            በመጫን ላይ...
          </p>
        </div>
      </div>
    );
  }

  // ── Render: expired ───────────────────────────────────────────────────
  if (pageState === "expired") {
    return (
      <div className="min-h-screen bg-[#fdfcf6] flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-amber-50 border-2 border-amber-200 flex items-center justify-center mx-auto text-2xl">
            ⌛
          </div>
          <h1 className="text-lg font-black text-slate-800">የሊንኩ ጊዜ አልፏል</h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            ይህ የምዝገባ ሊንክ ለ72 ሰዓት ብቻ ሲሰራ ቆይቷል። አባትዎ አዲስ ሊንክ እንዲፈጥሩ ይጠይቁ።
          </p>
        </div>
      </div>
    );
  }

  // ── Render: not found / error ─────────────────────────────────────────
  if (pageState === "not_found" || pageState === "error") {
    return (
      <div className="min-h-screen bg-[#fdfcf6] flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-red-50 border-2 border-red-200 flex items-center justify-center mx-auto text-2xl">
            ✕
          </div>
          <h1 className="text-lg font-black text-slate-800">ሊንኩ አልተገኘም</h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            ይህ ሊንክ ትክክል አይደለም ወይም ተሰርዟል። አባትዎ አዲስ ሊንክ እንዲሰጡዎ ይጠይቁ።
          </p>
        </div>
      </div>
    );
  }

  // ── Render: success ───────────────────────────────────────────────────
  if (pageState === "success" && father) {
    return (
      <div className="min-h-screen bg-[#fdfcf6] flex items-center justify-center p-6">
        <div className="max-w-sm w-full">
          <div className="bg-white rounded-[2rem] border border-emerald-100 shadow-xl p-8 flex flex-col items-center gap-5 text-center">
            {/* Father photo */}
            <div className="w-20 h-20 rounded-full overflow-hidden border-4 border-[#9b2d30]/20 shadow-md bg-amber-50 flex items-center justify-center shrink-0">
              {father.fatherPhoto ? (
                <img src={father.fatherPhoto} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-3xl font-black text-[#9b2d30]">
                  {father.fatherName.trim().charAt(0)}
                </span>
              )}
            </div>

            {/* Success mark */}
            <div className="w-14 h-14 rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center text-2xl">
              ✞
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-black text-slate-900">
                ምዝገባዎ ተጠናቋል!
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {father.fatherName} መረጃዎን ተቀብለዋል።
                የመግቢያ ቁልፍዎትን አባትዎ ይልክልዎታል።
                ሲደርስዎ መተግበሪያውን ጭነው ይግቡ።
              </p>
              <p className="text-xs text-amber-700 font-bold mt-2">
                እግዚአብሔር ይባርክዎ ✞
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Render: form ──────────────────────────────────────────────────────
  if (pageState !== "form" || !father) return null;

  return (
    <div className="min-h-screen bg-[#fdfcf6] pb-16">
      {/* Father greeting header */}
      <div className="bg-white border-b border-[#9b2d30]/10 px-4 py-5">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#9b2d30]/20 shadow-sm bg-amber-50 flex items-center justify-center shrink-0">
            {father.fatherPhoto ? (
              <img src={father.fatherPhoto} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl font-black text-[#9b2d30]">
                {father.fatherName.trim().charAt(0)}
              </span>
            )}
          </div>
          <div>
            <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">
              አባትዎ
            </p>
            <p className="text-base font-black text-slate-900 leading-tight">
              {father.fatherName}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              ወደ አጸደ ንሰሐ ቤተሰብ እንኳን ደህና መጡ — ምዝገባዎን ያጠናቅቁ
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">

          {/* Token — masked on public page, child doesn't need to see it */}
          <div className="px-1">
            <TokenSanctuary
              fatherEotcId={father.fatherEotcUid}
              currentToken={currentToken}
              onRegenerate={regenerateToken}
              masked
            />
          </div>

          {/* All the same form sections Father uses */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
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
              emailVerification={{ status: emailStatus, message: emailMessage }}
            />
          </div>

          {/* Portrait */}
          <div className="flex flex-col items-center gap-4">
            <PortraitPicker
              preview={preview}
              onSelect={handlePhotoSelect}
              onRemove={removePhoto}
              onSelectEmpty={() =>
                setPhotoError("ምስል አልተመረጠም። እንደገና ይሞክሩ።")
              }
              error={photoError || errors.photoUrl?.message}
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting || emailStatus !== "valid"}
            title={
              emailStatus !== "valid"
                ? "ኢሜይሉ እስኪረጋገጥ ድረስ መመዝገብ አይቻልም"
                : undefined
            }
            className={cn(
              "w-full py-4 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em]",
              "flex items-center justify-center gap-2 transition-all active:scale-95",
              "bg-[#9b2d30] hover:bg-[#7a2326] text-white shadow-lg disabled:opacity-50"
            )}
          >
            {isSubmitting ? (
              <RefreshCcw size={16} className="animate-spin" />
            ) : (
              <UserPlus size={16} />
            )}
            {isSubmitting ? "በሂደት ላይ..." : "ምዝገባ አጠናቅቅ ✞"}
          </button>
        </form>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-3 duration-300">
          <div className={cn(
            "px-6 py-3 rounded-2xl shadow-xl border flex items-center gap-3 min-w-[280px] justify-center",
            toast.type === "success"
              ? "bg-emerald-50/95 border-emerald-200 text-emerald-900"
              : "bg-red-50/95 border-red-200 text-red-900"
          )}>
            <div className={cn(
              "w-2 h-2 rounded-full",
              toast.type === "success" ? "bg-emerald-500" : "bg-red-500"
            )} />
            <span className="text-xs font-bold">{toast.text}</span>
          </div>
        </div>
      )}

      {/* sanctuary-input style — defined here because this page does not
          inherit the RegisterChildForm wrapper that injects it globally */}
      <style>{`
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
