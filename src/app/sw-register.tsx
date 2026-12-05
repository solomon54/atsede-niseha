//src/app/sw-register.tsx
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Routes where the install/update cards must NOT appear.
// These are unauthenticated pages — no session, no install prompt.
const UNAUTHENTICATED_PATHS = ["/", "/login", "/claim", "/unauthorized"];

function isUnauthenticatedRoute(pathname: string): boolean {
  return (
    UNAUTHENTICATED_PATHS.includes(pathname) ||
    pathname.startsWith("/claim") ||
    pathname.startsWith("/(auth)")
  );
}

export function SWRegister() {
  const pathname = usePathname();
  const [updateReady, setUpdateReady] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  const isLoggedInRoute = !isUnauthenticatedRoute(pathname);

  // ── Service worker registration & update detection ──────────────
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js").then((registration) => {
      const checkWaiting = () => {
        if (registration.waiting) setUpdateReady(true);
      };
      checkWaiting();

      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            setUpdateReady(true);
            setUpdateDismissed(false);
          }
        });
      });

      const interval = setInterval(() => registration.update(), 60 * 60 * 1000);
      return () => clearInterval(interval);
    });

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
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

  const applyUpdate = () => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      reg?.waiting?.postMessage({ type: "SKIP_WAITING" });
      setUpdateReady(false);
    });
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") setInstallPrompt(null);
    setInstallDismissed(true);
  };

  const showUpdate = updateReady && !updateDismissed && isLoggedInRoute;
  const showInstall = !!installPrompt && !installDismissed && !showUpdate && isLoggedInRoute;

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
    </>
  );
}
