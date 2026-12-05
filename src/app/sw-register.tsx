//src/app/sw-register.tsx
"use client";

import { useEffect, useState } from "react";

// Extend the BeforeInstallPromptEvent which is not in standard TS lib
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function SWRegister() {
  const [updateReady, setUpdateReady] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // ── Register the service worker ──────────────────────────────────
    navigator.serviceWorker.register("/sw.js").then((registration) => {

      // Detect a waiting worker (new version downloaded but not yet active)
      const checkWaiting = () => {
        if (registration.waiting) setUpdateReady(true);
      };
      checkWaiting();

      // Also fires when a new SW finishes installing and enters waiting state
      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        });
      });

      // Poll for updates every 60 minutes (browser also polls on page focus)
      const interval = setInterval(() => registration.update(), 60 * 60 * 1000);
      return () => clearInterval(interval);
    });

    // When the new SW takes over, reload to pick up fresh assets
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }, []);

  // ── Capture the install prompt before the browser dismisses it ────
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // ── Apply the update: tell the waiting SW to skip waiting ─────────
  const applyUpdate = () => {
    navigator.serviceWorker.getRegistration().then((registration) => {
      registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
      setUpdateReady(false);
    });
  };

  // ── Trigger the native install prompt ────────────────────────────
  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") setInstallPrompt(null);
    setInstallDismissed(true);
  };

  const showInstall = !!installPrompt && !installDismissed;

  return (
    <>
      {/* ── UPDATE BANNER ── */}
      {updateReady && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm
          animate-in fade-in slide-in-from-bottom-3 duration-300">
          <div className="flex items-center gap-3 rounded-2xl border border-amber-300
            bg-amber-50/95 backdrop-blur px-4 py-3 shadow-xl">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
              bg-amber-100 text-amber-700 text-base font-black">
              ↑
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-slate-800">አዲስ ዝማኔ አለ</p>
              <p className="text-[10px] text-slate-500">New version is ready</p>
            </div>
            <button
              type="button"
              onClick={applyUpdate}
              className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5
                text-[10px] font-black uppercase tracking-wider text-amber-300
                hover:bg-amber-600 hover:text-white transition-colors"
            >
              አዘምን
            </button>
          </div>
        </div>
      )}

      {/* ── INSTALL BANNER ── */}
      {showInstall && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9998] w-[calc(100%-2rem)] max-w-sm
          animate-in fade-in slide-in-from-bottom-3 duration-300">
          <div className="flex items-center gap-3 rounded-2xl border border-[#9b2d30]/20
            bg-[#fdfaf1]/95 backdrop-blur px-4 py-3 shadow-xl">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
              bg-[#9b2d30]/10 text-[#9b2d30] text-sm font-black">
              ⬇
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-slate-800">አፕሊኬሽኑን ጫን</p>
              <p className="text-[10px] text-slate-500">Install as a native app</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstall}
                className="rounded-xl bg-[#9b2d30] px-3 py-1.5
                  text-[10px] font-black uppercase tracking-wider text-white
                  hover:bg-[#7a2326] transition-colors"
              >
                ጫን
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                className="rounded-xl bg-slate-100 px-2 py-1.5
                  text-[10px] font-black text-slate-400
                  hover:bg-slate-200 transition-colors"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
