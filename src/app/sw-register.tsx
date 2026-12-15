//src/app/sw-register.tsx
"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Routes where the install/update cards must NOT appear.
// These are unauthenticated/public pages — no session, no install prompt.
const UNAUTHENTICATED_PATHS = ["/", "/login", "/claim", "/unauthorized"];

function isUnauthenticatedRoute(pathname: string): boolean {
  return (
    UNAUTHENTICATED_PATHS.includes(pathname) ||
    pathname.startsWith("/claim") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/(auth)")
  );
}

type FlowKind = "install" | "update";
type FlowStage = "idle" | "working" | "success";

// A few celebratory sparks around the success check-mark.
const SPARKS = [
  { top: "-8%", left: "50%", color: "#f59e0b", delay: "0ms" },
  { top: "12%", left: "96%", color: "#10b981", delay: "120ms" },
  { top: "48%", left: "104%", color: "#ef4444", delay: "240ms" },
  { top: "88%", left: "92%", color: "#f59e0b", delay: "80ms" },
  { top: "104%", left: "50%", color: "#10b981", delay: "200ms" },
  { top: "88%", left: "4%", color: "#c0392b", delay: "300ms" },
  { top: "48%", left: "-8%", color: "#f59e0b", delay: "160ms" },
  { top: "12%", left: "0%", color: "#10b981", delay: "260ms" },
];

export function SWRegister() {
  const pathname = usePathname();
  const [updateReady, setUpdateReady] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  // ── Progress / celebration overlay ──────────────────────────────
  const [flowKind, setFlowKind] = useState<FlowKind | null>(null);
  const [flowStage, setFlowStage] = useState<FlowStage>("idle");
  const [progress, setProgress] = useState(0);
  const [successText, setSuccessText] = useState("");

  const flowKindRef = useRef<FlowKind | null>(null);
  const finishedRef = useRef(false);
  const finishRef = useRef<(kind: FlowKind) => void>(() => {});

  const isLoggedInRoute = !isUnauthenticatedRoute(pathname);

  // ── Service worker registration & update detection ──────────────
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let interval: ReturnType<typeof setInterval> | undefined;

    navigator.serviceWorker.register("/sw.js").then((registration) => {
      const checkWaiting = () => {
        if (registration.waiting) setUpdateReady(true);
      };
      checkWaiting();

      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (
            newWorker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            setUpdateReady(true);
            setUpdateDismissed(false);
          }
        });
      });

      interval = setInterval(() => registration.update(), 60 * 60 * 1000);
    });

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;

      if (flowKindRef.current === "update") {
        // An update is mid-flight: show the celebration first, then reload.
        finishRef.current("update");
      } else {
        // Unrelated controller change (e.g. first install) — keep legacy
        // behaviour and simply reload so the new worker takes control.
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange
    );

    return () => {
      if (interval) clearInterval(interval);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
    };
  }, []);

  // ── Capture install prompt ───────────────────────────────────────
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // ── Celebrate when the app actually finishes installing ─────────
  useEffect(() => {
    const onInstalled = () => {
      if (flowKindRef.current === "install" && !finishedRef.current) {
        finishRef.current("install");
      }
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  // ── Smooth phased progress ───────────────────────────────────────
  // Browsers do not expose byte-level service-worker / install progress, so we
  // simulate a believable staged bar. It advances to ~92% and waits for real
  // completion; finishFlow then ramps to 100% before celebrating.
  const startedAtRef = useRef<number>(0);
  const pendingFinishRef = useRef<FlowKind | null>(null);

  useEffect(() => {
    if (flowStage !== "working") return;
    const id = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 92) return p;
        // staged: quick start, slower middle, crawl near end
        const bump =
          p < 18 ? 6 + Math.random() * 4 :
          p < 42 ? 3 + Math.random() * 3 :
          p < 68 ? 2 + Math.random() * 2 :
          p < 84 ? 0.8 + Math.random() * 1.2 :
          0.3 + Math.random() * 0.6;
        return Math.min(92, +(p + bump).toFixed(1));
      });
    }, 320);
    return () => window.clearInterval(id);
  }, [flowStage]);

  const finishFlow = useCallback((kind: FlowKind) => {
    if (finishedRef.current) return;

    const minMs = kind === "update" ? 2600 : 2400;
    const elapsed = Date.now() - startedAtRef.current;
    const remaining = Math.max(0, minMs - elapsed);

    // Defer so the progress feels real (not an instant jump).
    if (remaining > 0) {
      if (pendingFinishRef.current) return; // already scheduled
      pendingFinishRef.current = kind;
      // nudge progress forward during the wait so it doesn't look stuck
      window.setTimeout(() => setProgress((p) => Math.max(p, 72)), Math.min(350, remaining));
      window.setTimeout(() => setProgress((p) => Math.max(p, 88)), Math.min(900, remaining));
      window.setTimeout(() => {
        pendingFinishRef.current = null;
        finishRef.current(kind);
      }, remaining);
      return;
    }

    finishedRef.current = true;
    // smooth ramp to 100% before celebration
    setProgress(96);
    window.setTimeout(() => setProgress(100), 180);
    window.setTimeout(() => {
      setFlowStage("success");
      if (kind === "update") {
        setSuccessText("አዲሱ ስሪት በተሳካ ሁኔታ ተጭኗል።");
        // Let the celebration breathe, then reload into the new version.
        window.setTimeout(() => window.location.reload(), 1800);
      } else {
        setSuccessText("መተግበሪያው በተሳካ ሁኔታ ተጭኗል።");
        window.setTimeout(() => {
          flowKindRef.current = null;
          setFlowKind(null);
          setFlowStage("idle");
          setProgress(0);
          finishedRef.current = false;
          startedAtRef.current = 0;
        }, 2600);
      }
    }, 420);
  }, []);

  useEffect(() => {
    finishRef.current = finishFlow;
  }, [finishFlow]);

  const resetFlow = () => {
    flowKindRef.current = null;
    finishedRef.current = false;
    pendingFinishRef.current = null;
    startedAtRef.current = 0;
    setFlowKind(null);
    setFlowStage("idle");
    setProgress(0);
  };

  const applyUpdate = async () => {
    if (flowKindRef.current) return;
    flowKindRef.current = "update";
    finishedRef.current = false;
    pendingFinishRef.current = null;
    startedAtRef.current = Date.now();
    setFlowKind("update");
    setFlowStage("working");
    setProgress(6);
    setUpdateReady(false);

    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        // Small deliberate delay so the user sees real "updating" progress before SW swap.
        window.setTimeout(() => {
          reg.waiting?.postMessage({ type: "SKIP_WAITING" });
        }, 900);
        // Safety net in case `controllerchange` never fires on this browser.
        window.setTimeout(() => {
          if (!finishedRef.current) finishRef.current("update");
        }, 9000);
      } else {
        // Nothing waiting — still show a brief realistic progress before completing.
        window.setTimeout(() => {
          if (!finishedRef.current) finishRef.current("update");
        }, 3200);
      }
    } catch {
      resetFlow();
    }
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    flowKindRef.current = "install";
    finishedRef.current = false;
    pendingFinishRef.current = null;
    startedAtRef.current = Date.now();
    setFlowKind("install");
    setFlowStage("working");
    setProgress(8);
    setInstallDismissed(true);

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);

      if (outcome === "accepted") {
        // Let the staged progress run; finish after a believable minimum duration.
        // (also confirmed by the `appinstalled` event, which will defer if too early)
        window.setTimeout(() => {
          if (!finishedRef.current) finishRef.current("install");
        }, 2600);
      } else {
        // Native dialog dismissed — quietly return to the app.
        resetFlow();
      }
    } catch {
      resetFlow();
    }
  };

  const showUpdate = updateReady && !updateDismissed && isLoggedInRoute;
  const showInstall =
    !!installPrompt && !installDismissed && !showUpdate && isLoggedInRoute;
  const showOverlay = flowStage !== "idle" && flowKind !== null;
  const isSuccess = flowStage === "success";
  const percent = Math.round(progress);
  const isInstall = flowKind === "install";

  const workingTitle = isInstall
    ? "መተግበሪያውን በመጫን ላይ…"
    : "ዝማኔውን በማዘመን ላይ…";
  const workingSubtitle = isInstall
    ? "አጸደ ንሰሐ ወደ መነሻ ማያዎ እየተጨመረ ነው።"
    : "አዲሱ ስሪት እየተጫነ ነው። እባክዎ ጥቂት ይጠብቁ።";
  const stepLabel =
    percent < 30
      ? "በማዘጋጀት"
      : percent < 80
        ? isInstall
          ? "በመጫን"
          : "በማዘመን"
        : "በማጠናቀቅ";

  return (
    <>
      {/* ── UPDATE CARD ─────────────────────────────────────────────
          Bottom-right on desktop, above mobile bottom nav on phone.
          Slides in from the bottom-right corner.
      ── */}
      {showUpdate && (
        <div
          className="
            fixed z-[9999]
            bottom-[calc(1rem+env(safe-area-inset-bottom))]
            right-3
            md:bottom-6 md:right-6
            w-72
            animate-in fade-in slide-in-from-bottom-4 duration-300
          "
          role="status"
          aria-live="polite"
        >
          <div className="
            relative overflow-hidden
            rounded-2xl border border-amber-200
            bg-[#fffbeb]/98 backdrop-blur-md
            shadow-2xl shadow-amber-900/10
          ">
            {/* Accent bar */}
            <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-300" />

            <div className="p-4">
              {/* Header row */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  {/* App icon */}
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-amber-200 shadow-sm">
                    <img
                      src="/assets/app-icon.jpeg"
                      alt="አጸደ ንሰሐ"
                      className="h-full w-full object-cover"
                    />
                    {/* Green dot badge */}
                    <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#fffbeb] bg-emerald-500" />
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-slate-800 leading-tight">
                      አጸደ ንሰሐ
                    </p>
                    <p className="text-[9px] font-bold text-amber-600 uppercase tracking-widest leading-tight">
                      አዲስ ዝማኔ ተዘጋጅቷል
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUpdateDismissed(true)}
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-slate-100 hover:text-slate-500 transition-colors"
                  aria-label="Dismiss"
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed mb-3">
                አዲስ ስሪት ተዘጋጅቷል። ለተሻለ አፈጻጸም አሁን ያዘምኑ።
              </p>

              {/* Action row */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={applyUpdate}
                  className="
                    flex-1 flex items-center justify-center gap-1.5
                    rounded-xl bg-slate-900 py-2.5
                    text-[11px] font-black text-amber-300
                    hover:bg-amber-600 hover:text-white
                    active:scale-95 transition-all
                  "
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M6 1v7M3 5l3 3 3-3M1 10h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  አሁን አዘምን
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateDismissed(true)}
                  className="
                    px-3 py-2.5 rounded-xl
                    text-[11px] font-bold text-slate-400
                    hover:bg-slate-100 hover:text-slate-600
                    transition-colors
                  "
                >
                  በኋላ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── INSTALL CARD ────────────────────────────────────────────
          Same corner, same entrance. Only shown when no update card
          is visible. Auto-hides after a few seconds if ignored.
      ── */}
      {showInstall && (
        <div
          className="
            fixed z-[9998]
            bottom-[calc(1rem+env(safe-area-inset-bottom))]
            right-3
            md:bottom-6 md:right-6
            w-72
            animate-in fade-in slide-in-from-bottom-4 duration-300
          "
        >
          <div className="
            relative overflow-hidden
            rounded-2xl border border-[#9b2d30]/15
            bg-[#fdfaf1]/98 backdrop-blur-md
            shadow-2xl shadow-slate-900/10
          ">
            {/* Accent bar */}
            <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#9b2d30] via-[#c0392b] to-amber-500" />

            <div className="p-4">
              {/* Header row */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  {/* App icon */}
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[#9b2d30]/15 shadow-sm">
                    <img
                      src="/assets/app-icon.jpeg"
                      alt="አጸደ ንሰሐ"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-slate-800 leading-tight">
                      አጸደ ንሰሐ
                    </p>
                    <p className="text-[9px] font-bold text-[#9b2d30] uppercase tracking-widest leading-tight">
                      መተግበሪያ ጫን
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInstallDismissed(true)}
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-slate-100 hover:text-slate-500 transition-colors"
                  aria-label="Dismiss"
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed mb-3">
                ወደ መነሻ ማያ ያክሉ። ያለ ኢንተርኔት ፈጠን ብሎ ይሰራል።
              </p>

              {/* Action row */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstall}
                  className="
                    flex-1 flex items-center justify-center gap-1.5
                    rounded-xl bg-[#9b2d30] py-2.5
                    text-[11px] font-black text-white
                    hover:bg-[#7a2326]
                    active:scale-95 transition-all
                  "
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M6 1v7M3 5l3 3 3-3M2 11h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  አፕሊኬሽኑን ጫን
                </button>
                <button
                  type="button"
                  onClick={() => setInstallDismissed(true)}
                  className="
                    px-3 py-2.5 rounded-xl
                    text-[11px] font-bold text-slate-400
                    hover:bg-slate-100 hover:text-slate-600
                    transition-colors
                  "
                >
                  በኋላ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── PROGRESS / CELEBRATION OVERLAY ──────────────────────────
          Centered, app-themed modal shown while installing or updating.
          Browsers don't expose real byte progress, so the bar stages up
          smoothly and snaps to 100% on success.
      ── */}
      {showOverlay && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/45 px-5 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-live="polite"
            className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-amber-200/70 bg-[#fdfaf1] shadow-2xl shadow-slate-950/30 animate-in zoom-in-95 slide-in-from-bottom-2 duration-300"
          >
            {/* Top accent */}
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-[#c0392b] to-amber-500" />
            {/* Soft halo */}
            <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-amber-300/25 blur-3xl" />

            <div className="relative px-6 pb-7 pt-8">
              {!isSuccess ? (
                <>
                  {/* Pulsing app icon */}
                  <div className="relative mx-auto mb-5 h-16 w-16">
                    <span className="absolute inset-0 animate-ping rounded-2xl bg-amber-400/40" />
                    <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
                      <img
                        src="/assets/app-icon.jpeg"
                        alt="አጸደ ንሰሐ"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  <h2 className="text-center text-base font-black text-slate-900">
                    {workingTitle}
                  </h2>
                  <p className="mt-1.5 text-center text-[11px] leading-relaxed text-slate-500">
                    {workingSubtitle}
                  </p>

                  {/* Progress bar */}
                  <div className="mt-6">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold">
                      <span className="uppercase tracking-widest text-amber-700">
                        {percent}%
                      </span>
                      <span className="text-slate-400">{stepLabel}</span>
                    </div>
                    <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-400 via-[#c0392b] to-amber-500 transition-all duration-300 ease-out"
                        style={{ width: `${percent}%` }}
                      >
                        <span className="absolute inset-0 animate-pulse bg-white/30" />
                      </div>
                    </div>
                  </div>

                  {/* Phase dots */}
                  <div className="mt-5 flex items-center justify-center gap-1.5">
                    {[0, 1, 2].map((i) => {
                      const active =
                        i === 0
                          ? percent < 30
                          : i === 1
                            ? percent >= 30 && percent < 85
                            : percent >= 85;
                      return (
                        <span
                          key={i}
                          className={
                            "h-1.5 rounded-full transition-all duration-300 " +
                            (active
                              ? "w-7 bg-gradient-to-r from-amber-400 to-[#c0392b]"
                              : "w-1.5 bg-slate-300")
                          }
                        />
                      );
                    })}
                  </div>

                  <p className="mt-5 text-center text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    {isInstall ? "በመጫን ላይ" : "በማዘመን ላይ"}
                  </p>
                </>
              ) : (
                <>
                  {/* Celebration check + sparks */}
                  <div className="relative mx-auto mb-5 h-20 w-20">
                    {SPARKS.map((spark, i) => (
                      <span
                        key={i}
                        className="absolute h-2 w-2 animate-ping rounded-full"
                        style={{
                          top: spark.top,
                          left: spark.left,
                          backgroundColor: spark.color,
                          animationDelay: spark.delay,
                          animationDuration: "1.4s",
                        }}
                      />
                    ))}
                    <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-lg shadow-emerald-500/30 animate-in zoom-in duration-500">
                      <svg
                        width="38"
                        height="38"
                        viewBox="0 0 24 24"
                        fill="none"
                        className="text-white"
                      >
                        <path
                          d="M5 12.5l4.2 4.2L19 7"
                          stroke="currentColor"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>

                  <p className="text-center text-[10px] font-black uppercase tracking-[0.25em] text-emerald-600">
                    ተሳክቷል
                  </p>
                  <h2 className="mt-1 text-center text-lg font-black text-slate-900">
                    በተሳካ ሁኔታ ተጠናቋል!
                  </h2>
                  <p className="mt-2 text-center text-xs leading-relaxed text-slate-500">
                    {successText}
                  </p>

                  {!isInstall && (
                    <p className="mt-3 text-center text-[10px] text-slate-400">
                      አዲሱ ስሪት እንዲጫን ገጹ በራስ-ሰር ይታደሳል…
                    </p>
                  )}

                  <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-emerald-100">
                    <div className="h-full w-full bg-gradient-to-r from-emerald-400 to-emerald-600" />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
