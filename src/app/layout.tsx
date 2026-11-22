// src/app/layout.tsx

import "./globals.css";
import "@/styles/themes.css";

import type { Metadata } from "next";
import { Inter, Noto_Sans_Ethiopic } from "next/font/google";

import { CallProvider } from "@/features/calling/callProvider";
import { CallRuntime } from "@/features/calling/components/CallRuntime";
import { SanctuaryNavigation } from "@/shared/components/layout/SanctuaryNavigation";
import { ImmersiveTransition } from "@/shared/components/ui/immersive-transition";
import { SanctuaryBackground } from "@/shared/components/ui/sanctuary-background";

import { LegacySupport } from "./legacy-support";
import { SWRegister } from "./sw-register";

/* ---------- VIEWPORT ---------- */
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover" as const,
};

/* ---------- FONTS ---------- */
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const ethiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
});

/* ---------- METADATA ---------- */
export const metadata: Metadata = {
  title: "ዐጸደ ንስሐ | Atsede Niseha",
  description: "Digital Logistics for the Ethiopian Orthodox Tewahedo Church",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ዐፀደ ንስሐ",
  },
  icons: {
    icon: "/assets/icons/favicon-for-app/icon1.png",
    apple: "/assets/icons/favicon-for-app/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="am" className="selection:bg-amber-200">
      <body
        className={[
          inter.variable,
          ethiopic.variable,
          "font-sans antialiased text-slate-900",
          "font-features-['ss01','cv01','cv02']",
        ].join(" ")}>
        {/* Polyfills for Safari 15 / iPad mini 4 — must load first */}
        <LegacySupport />

        {/* Service Worker registration */}
        <SWRegister />

        {/* Call state is app-level: one controller, one LiveKit room, one
            set of global call surfaces across every page. */}
        <CallProvider>
          {/* Background visuals */}
          <SanctuaryBackground />

          {/* Main content wrapper */}
          <ImmersiveTransition>
            <main className="pt-0 md:pt-16 pb-20 md:pb-8 min-h-screen w-full">
              {children}
            </main>
          </ImmersiveTransition>

          {/* Navigation only appears after login */}
          <SanctuaryNavigation />

          <CallRuntime />
        </CallProvider>
      </body>
    </html>
  );
}
