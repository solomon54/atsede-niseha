// src/shared/components/layout/SanctuaryNavigation.tsx
"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useScrollDirection } from "@/shared/config/useScrollDirection";
import { NAVIGATION_ITEMS } from "@/shared/constants/navigation";
import { UserRole } from "@/shared/types/auth.types";
import { cn } from "@/shared/utils/utils";

type SessionState = "loading" | "authenticated" | "unauthenticated";

export function SanctuaryNavigation() {
  const pathname = usePathname();
  const scrollDirection = useScrollDirection();

  const [role, setRole] = useState<UserRole | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>("loading");

  // Verify the session server-side on mount and whenever the path changes
  // (catches back-navigation after logout)
  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      // Gateway page — never show nav here
      if (pathname === "/") {
        setSessionState("unauthenticated");
        setRole(null);
        return;
      }

      try {
        const res = await fetch("/api/auth/refresh", {
          credentials: "include",
          // Don't cache — we need live verification
          headers: { "Cache-Control": "no-cache" },
        });

        if (!res.ok) {
          if (!cancelled) {
            setSessionState("unauthenticated");
            setRole(null);
            // Clear stale localStorage entry
            localStorage.removeItem("sacred_ledger_session");
          }
          return;
        }

        const data = await res.json();
        if (!cancelled) {
          const detectedRole = data?.role as UserRole | undefined;
          setRole(detectedRole ?? null);
          setSessionState(detectedRole ? "authenticated" : "unauthenticated");
          // Keep localStorage in sync so messaging client works
          if (detectedRole) {
            localStorage.setItem(
              "sacred_ledger_session",
              JSON.stringify(data)
            );
          }
        }
      } catch {
        if (!cancelled) {
          setSessionState("unauthenticated");
          setRole(null);
        }
      }
    }

    checkSession();
    return () => { cancelled = true; };
  }, [pathname]);

  // Don't render anything on the gateway page, loading, or during an active call
  if (pathname === "/" || pathname.startsWith("/call/") || sessionState !== "authenticated" || !role) return null;

  const items = NAVIGATION_ITEMS.filter((item) =>
    (item.roles as string[]).includes(role)
  );

  return (
    <>
      {/* ── DESKTOP TOP BAR ─────────────────────────────── */}
      <header className="hidden md:flex fixed left-0 right-0 top-0 h-16
        items-center justify-between px-6 lg:px-12 border-b border-[#9b2d30]/10 bg-[#fdfaf1]/95 backdrop-blur-md z-50 shadow-xs">

        {/* Brand / Logo */}
        <Link href="/" className="flex items-center gap-3 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-[#9b2d30]/10 border border-[#9b2d30]/20 flex items-center justify-center text-[#9b2d30] font-black font-ethiopic text-sm shadow-inner group-hover:bg-[#9b2d30]/15 transition-colors">
            ዐ
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black text-[#9b2d30] tracking-[0.15em] font-ethiopic leading-tight group-hover:text-[#7a2326] transition-colors">
              ዐጸደ ንስሐ
            </span>
            <span className="text-[8px] font-bold text-amber-700 uppercase tracking-widest leading-none">
              መንፈሳዊ መዝገብ
            </span>
          </div>
        </Link>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 lg:gap-2">
          {items.map((item) => {
            const isActive = pathname === item.href ||
              pathname.startsWith(item.href + "/");
            return (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all duration-200 text-xs font-bold font-ethiopic",
                  isActive
                    ? "bg-[#9b2d30]/10 text-[#9b2d30] font-black"
                    : "text-slate-500 hover:bg-[#9b2d30]/5 hover:text-slate-800"
                )}>
                <item.icon
                  className={cn(
                    "w-4 h-4 shrink-0",
                    isActive ? "text-[#9b2d30]" : "text-slate-400"
                  )}
                />
                <span>{item.ethLabel}</span>
                {isActive && (
                  <motion.div
                    layoutId="activeTopNav"
                    className="absolute -bottom-2 left-3 right-3 h-[2px] bg-[#9b2d30] rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* ── MOBILE BOTTOM TABS ──────────────────────────── */}
      <nav
        className={cn(
          "md:hidden fixed bottom-0 left-0 right-0 z-50",
          "bg-[#fdfaf1]/96 backdrop-blur-xl border-t border-[#9b2d30]/15",
          "px-1 flex items-stretch justify-around",
          "transition-transform duration-300 ease-in-out",
          // Hide on scroll down
          scrollDirection === "down" ? "translate-y-full" : "translate-y-0"
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {items.map((item) => {
          const isActive = pathname === item.href ||
            pathname.startsWith(item.href + "/");
          return (
            <Link
              key={`mob-${item.href}-${item.label}`}
              href={item.href}
              className="relative flex flex-col items-center justify-center
                min-w-0 flex-1 py-2 gap-0.5 group">
              <div
                className={cn(
                  "p-1.5 rounded-xl transition-colors",
                  isActive
                    ? "text-[#9b2d30] bg-[#9b2d30]/8"
                    : "text-slate-400 group-active:bg-slate-100"
                )}>
                <item.icon className="w-[19px] h-[19px]" />
              </div>
              <span
                className={cn(
                  "text-[8px] font-black uppercase tracking-tight font-ethiopic leading-none",
                  isActive ? "text-[#9b2d30]" : "text-slate-400"
                )}>
                {item.ethLabel}
              </span>
              {isActive && (
                <motion.div
                  layoutId="activeMobileTab"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-[2px]
                    bg-[#9b2d30] rounded-full"
                />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
