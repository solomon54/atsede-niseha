"use client";
// src/app/app-shell.tsx
// Wraps all auth-dependent UI (nav, call provider, SW update cards).
// Renders nothing on public routes like /register/* so those pages
// never trigger authenticated API calls (session, refresh, etc.)

import { usePathname } from "next/navigation";

import { CallProvider } from "@/features/calling/callProvider";
import { CallRuntime } from "@/features/calling/components/CallRuntime";
import { SanctuaryNavigation } from "@/shared/components/layout/SanctuaryNavigation";
import { ImmersiveTransition } from "@/shared/components/ui/immersive-transition";
import { SanctuaryBackground } from "@/shared/components/ui/sanctuary-background";

import { SWRegister } from "./sw-register";

// Routes that must be fully public — no auth API calls, no nav, no call provider.
const PUBLIC_PATHS = ["/register/"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname.startsWith(p));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isPublicPath(pathname)) {
    // Completely bare — just the page content, no app chrome at all.
    return <>{children}</>;
  }

  return (
    <>
      <SWRegister />
      <CallProvider>
        <SanctuaryBackground />
        <ImmersiveTransition>
          <main className="pt-0 md:pt-16 pb-20 md:pb-8 min-h-screen w-full">
            {children}
          </main>
        </ImmersiveTransition>
        <SanctuaryNavigation />
        <CallRuntime />
      </CallProvider>
    </>
  );
}
