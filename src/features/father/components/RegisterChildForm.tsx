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
import { Resolver, SubmitHandler, useForm } from "react-hook-form";

import { SanctuarySurface } from "@/shared/components/ui/sanctuary-surface";
import { getTodayEthiopian } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";
import { validateEmailAddress } from "@/shared/validations/email";

import { sanitizeDraftData } from "../services/draftSchema";
import { draftStorage, RegistrationDraft } from "../services/draftStorage";
import {
  RegisterChildFormData,
  RegisterChildSchema,
} from "../services/validators";
import { DraftsPanel } from "./DraftsPanel";
import {
  AcademicSection,
  ConnectSection,
  EmailVerificationState,
  GeographySection,
  IdentitySection,
} from "./FormModules";
import { PortraitPicker } from "./PortraitPicker";
import { RegistrationSuccess } from "./RegistrationSuccess";
import { TokenSanctuary } from "./TokenSanctuary";

const EMAIL_VERIFIED_MESSAGE = "ኢሜይሉ ተረጋግጧል ✞ (Email verified)";
const MAX_ORIGINAL_PHOTO_BYTES = 25 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel serverless body limit is ~4.5 MB
const MAX_PHOTO_DIMENSION = 1600;
const JPEG_QUALITY = 0.84;
const DECODE_TIMEOUT_MS = 10_000; // fail loudly after 10 s rather than hanging

/**
 * Read a File to a data URL using FileReader.
 * This is the most compatible path on Android: it reads raw bytes and never
 * touches content:// URIs or MIME sniffing — both of which are broken on
 * Android 15's new Photo Picker.
 */
function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("read-failed"));
    reader.readAsDataURL(file);
  });
}

/**
 * Decode an image file into a drawable source.
 *
 * Strategy (most-to-least compatible):
 * 1. FileReader → data URL → <img>  — works on all Android versions including
 *    15 where the Photo Picker returns files with empty MIME type and
 *    createImageBitmap / URL.createObjectURL are unreliable.
 * 2. createImageBitmap (EXIF-aware)  — tried second for EXIF orientation;
 *    silently skipped when it hangs or returns a zero-dimension result.
 * 3. URL.createObjectURL → <img>     — final fallback for desktop browsers.
 *
 * A hard timeout prevents silent hangs (Android 15 regression).
 */
interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  // ── Strategy 1: FileReader → data URL → <img> (most compatible) ─────────
  const decodeViaDataURL = async (): Promise<DecodedImage> => {
    const dataUrl = await readFileAsDataURL(file);
    return new Promise<DecodedImage>((resolve, reject) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          dispose: () => {},
        });
      img.onerror = () => reject(new Error("decode-failed"));
      img.src = dataUrl;
    });
  };

  // ── Strategy 2: createImageBitmap (EXIF-aware, desktop/modern Android) ───
  const decodeViaBitmap = async (): Promise<DecodedImage> => {
    if (typeof createImageBitmap !== "function") throw new Error("unavailable");
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    } as ImageBitmapOptions);
    if (!bitmap.width || !bitmap.height) {
      bitmap.close();
      throw new Error("zero-dimension");
    }
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => {
        try { bitmap.close(); } catch {}
      },
    };
  };

  // ── Strategy 3: URL.createObjectURL → <img> (desktop fallback) ───────────
  const decodeViaObjectURL = async (): Promise<DecodedImage> =>
    new Promise<DecodedImage>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          dispose: () => {},
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("decode-failed"));
      };
      img.src = url;
    });

  // Wrap any strategy in a hard timeout so Android 15 hangs surface an error.
  function withTimeout(p: Promise<DecodedImage>): Promise<DecodedImage> {
    return Promise.race([
      p,
      new Promise<DecodedImage>((_, reject) =>
        setTimeout(() => reject(new Error("decode-timeout")), DECODE_TIMEOUT_MS)
      ),
    ]);
  }

  // Try each strategy in order; return the first that succeeds.
  const strategies = [decodeViaDataURL, decodeViaBitmap, decodeViaObjectURL];
  for (const strategy of strategies) {
    try {
      return await withTimeout(strategy());
    } catch {
      // try next
    }
  }
  throw new Error("decode-failed");
}

/**
 * Downscale/compress an image in the browser before preview + upload.
 * This avoids Vercel's 4.5 MB request limit and prevents huge camera photos
 * (e.g. 50 MP phone images) from failing or stalling on low-memory devices.
 *
 * Throws when the browser cannot decode the file (e.g. an unsupported format),
 * so the caller can show a clear message instead of a blank preview.
 */
async function downscalePhoto(file: File): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }
  // Android 15 Photo Picker returns files with empty MIME type — treat them
  // as images and attempt compression rather than skipping.
  if (file.type === "image/gif") return file; // preserve animation

  const decoded = await decodeImage(file);

  try {
    const { source, width, height } = decoded;
    if (!width || !height) throw new Error("decode-failed");

    // Try progressively smaller/lighter encodes until we fit the upload limit.
    const attempts: ReadonlyArray<readonly [number, number]> = [
      [MAX_PHOTO_DIMENSION, JPEG_QUALITY],
      [MAX_PHOTO_DIMENSION, 0.72],
      [1280, 0.72],
    ];

    let blob: Blob | null = null;
    for (const [maxDim, quality] of attempts) {
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("encode-failed");
      ctx.drawImage(source, 0, 0, targetW, targetH);

      const encoded = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality)
      );
      if (encoded) blob = encoded;
      if (blob && blob.size <= MAX_UPLOAD_BYTES) break;
    }

    if (!blob) throw new Error("encode-failed");

    // Never make an already-small file larger.
    if (file.size > 0 && blob.size >= file.size && file.size <= MAX_UPLOAD_BYTES) {
      return file;
    }

    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    decoded.dispose();
  }
}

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
  onViewChildren?: () => void;
}

type View = "register" | "drafts";

interface RegisteredChild {
  secularName: string;
  christianName: string;
  email: string;
  token: string;
  emailDelivered: boolean | null;
}

export default function RegisterChildForm({
  fatherId,
  fatherEotcId,
  onSuccess,
  onViewChildren,
}: RegisterChildFormProps) {
  // ─────────────────────────────────────────────
  // LOCAL STATE
  // ─────────────────────────────────────────────
  const [view, setView] = useState<View>("register");
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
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
  // When set, the register view shows the post-registration success screen
  // (with the covenant key) instead of navigating away automatically.
  const [registered, setRegistered] = useState<RegisteredChild | null>(null);

  // Refresh the badge count from the server-backed draft store.
  const refreshDraftCount = useCallback(async () => {
    try {
      const drafts = await draftStorage.list(fatherId);
      setDraftCount(drafts.length);
    } catch {
      // Keep the previous count if the network is unavailable.
    }
  }, [fatherId]);

  // On mount: push any legacy localStorage drafts up to the server, then
  // load the authoritative count.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await draftStorage.migrateLocal(fatherId);
      } catch {
        // Migration is best-effort; listing below still works.
      }
      if (cancelled) return;
      await refreshDraftCount();
    })();

    return () => {
      cancelled = true;
    };
  }, [fatherId, refreshDraftCount]);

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
    resolver: zodResolver(RegisterChildSchema) as unknown as Resolver<RegisterChildFormData>,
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
  const handlePhotoSelect = async (selectedFile: File) => {
    setPhotoError(null);

    // Some Android pickers report an empty or generic MIME type for a valid
    // gallery image, so be lenient and let the preview decide.
    const mime = (selectedFile.type || "").toLowerCase();
    const looksLikeImage =
      mime.startsWith("image/") ||
      mime === "" ||
      mime === "application/octet-stream" ||
      /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i.test(selectedFile.name);

    if (!looksLikeImage) {
      setPhotoError(
        "እባክዎ የምስል ፋይል ይምረጡ (Please select an image file)"
      );
      return;
    }

    // Guard against absurdly large files before decoding (memory safety on phones).
    if (selectedFile.size > MAX_ORIGINAL_PHOTO_BYTES) {
      setPhotoError(
        "ምስሉ በጣም ትልቅ ነው። እባክዎ ሌላ ምስል ይምረጡ። (Image is too large to process)"
      );
      return;
    }

    // Downscale before preview/upload so 50 MP phone photos fit Vercel's 4.5 MB
    // body limit and don't stall low-memory mobile browsers.
    let fileForUpload: File;
    try {
      fileForUpload = await downscalePhoto(selectedFile);
    } catch (err: any) {
      const msg = err?.message || "";
      if (msg === "decode-timeout") {
        setPhotoError(
          "ምስሉ ሊነበብ አልቻለም (ስልኩ ምስሉን ለመክፈት ፈቃድ ሊኖረው ይችላል)። ምስሉን ፎቶ አባዥ ወይም ካሜራ ቀጥታ ሞክሩ።"
        );
      } else {
        setPhotoError(
          "ይህን ምስል ማንበብ አልተቻለም። እባክዎ በJPG ወይም PNG ቅርጸት ይምረጡ። (Could not read this image — choose a JPG or PNG)"
        );
      }
      return;
    }

    if (fileForUpload.size > MAX_UPLOAD_BYTES) {
      setPhotoError(
        "ምስሉ ከ4MB በላይ ነው እና መጫን አልተቻለም። እባክዎ ሌላ ምስል ይምረጡ። (Image is still too large after compression)"
      );
      return;
    }

    // Read into a self-contained data URL. Unlike blob object URLs, this keeps
    // working on Android browsers/WebViews that detach the file when the
    // input is reset, and it survives re-renders.
    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        setPhotoError(
          "ምስሉን ማሳየት አልተቻለም። እንደገና ይሞክሩ። (Could not preview image)"
        );
        return;
      }
      setFile(fileForUpload);
      setPreview(result);
      setValue("photoUrl", result, { shouldValidate: true });
    };

    reader.onerror = () => {
      setPhotoError(
        "ምስሉን ማንበብ አልተቻለም። እንደገና ይሞክሩ። (Could not read image)"
      );
    };

    reader.readAsDataURL(fileForUpload);
  };

  const removePhoto = () => {
    setFile(null);
    setPreview(null);
    setPhotoError(null);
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
      // Drafts never store photos — sanitize also strips photoUrl and any
      // unexpected fields before the server sees them.
      const draftData = sanitizeDraftData(values);
      const savedId = await draftStorage.save(
        fatherId,
        draftData,
        currentDraftId
      );
      setCurrentDraftId(savedId);
      await refreshDraftCount();
      setStatus({ type: "draft", text: "ረቂቁ ተቀምጧል ✓ — ፎቶ ሲሟላ ወደ ረቂቆቼ ሂደው ቀጥሉ።" });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "ረቂቁን ማስቀመጥ አልተቻለም። እንደገና ይሞክሩ።";
      setStatus({ type: "error", text: message });
    } finally {
      setSavingDraft(false);
    }
  };

  // ─────────────────────────────────────────────
  // DRAFT RESUME (called from DraftsPanel)
  // ─────────────────────────────────────────────
  const handleResumeDraft = (draft: RegistrationDraft) => {
    // Restore every field from the draft. Values are cast because the draft is
    // a partial form snapshot; RHF validates on the next interaction.
    const entries = Object.entries(draft.data) as Array<
      [keyof RegisterChildFormData, RegisterChildFormData[keyof RegisterChildFormData]]
    >;
    for (const [key, value] of entries) {
      setValue(key as never, value as never, { shouldValidate: false });
    }
    // Photo must be re-added — do not restore it from draft
    removePhoto();
    setRegistered(null);
    setCurrentDraftId(draft.draftId);
    setView("register");
    setStatus({ type: "draft", text: "ረቂቁ ተመልሷል — ፎቶ ያክሉ ከዚያ ምዝገባ ያጠናቅቁ።" });
  };

  // ─────────────────────────────────────────────
  // START A FRESH REGISTRATION (from success screen)
  // ─────────────────────────────────────────────
  const handleRegisterAnother = () => {
    setRegistered(null);
    setStatus(null);
    reset();
    removePhoto();
    generateFullToken();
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
        try {
          await draftStorage.delete(fatherId, currentDraftId);
        } catch {
          // The child is registered; a stale draft is harmless.
        }
        setCurrentDraftId(undefined);
        await refreshDraftCount();
      }

      // Read the server result so we know whether the email was really sent.
      const result = (await res.json().catch(() => ({}))) as {
        token?: string;
        emailDelivered?: boolean;
      };

      // Keep the Father on this form and show the covenant key + details.
      // No automatic redirect to the children list.
      setRegistered({
        secularName: data.secularName,
        christianName: data.christianName,
        email: data.email,
        token: result.token || data.fullToken || currentToken || "",
        emailDelivered:
          typeof result.emailDelivered === "boolean"
            ? result.emailDelivered
            : null,
      });
      setStatus(null);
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
                onClick={() => {
                  if (registered) handleRegisterAnother();
                  setView("register");
                }}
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
              onNewRegistration={() => {
                if (registered) handleRegisterAnother();
                setView("register");
              }}
              onChanged={() => void refreshDraftCount()}
            />
          </div>
        )}

        {/* ── REGISTER VIEW ── */}
        {view === "register" && (
          registered ? (
            <RegistrationSuccess
              secularName={registered.secularName}
              christianName={registered.christianName}
              email={registered.email}
              token={registered.token}
              emailDelivered={registered.emailDelivered}
              onRegisterAnother={handleRegisterAnother}
              onViewChildren={() => onViewChildren?.()}
            />
          ) : (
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
                control={control}
              />
              <GeographySection control={control} errors={errors} />
              <AcademicSection
                register={register}
                control={control}
                errors={errors}
                setValue={setValue}
              />
              <ConnectSection
                register={register}
                errors={errors}
                control={control}
                emailVerification={emailVerification}
              />
            </div>

            {/* PORTRAIT + SUBMIT */}
            <div className="pt-4 flex flex-col items-center gap-4 pb-6 px-2">
              <PortraitPicker
                preview={preview}
                onSelect={handlePhotoSelect}
                onRemove={removePhoto}
                onSelectEmpty={() =>
                  setPhotoError(
                    "ምስል አልተመረጠም። እንደገና ይሞክሩ። (No image was returned by the gallery)"
                  )
                }
                error={photoError || errors.photoUrl?.message}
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
          )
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
