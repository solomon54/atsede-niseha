// src/app/layout.tsx

import "./globals.css";
import "@/styles/themes.css";

import type { Metadata } from "next";
import { Inter, Noto_Sans_Ethiopic } from "next/font/google";

import { AppShell } from "./app-shell";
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
  title: "አጸደ ንሰሐ | Atsede Niseha",
  description: "Digital Logistics for the Ethiopian Orthodox Tewahedo Church",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "አጸደ ንሰሐ",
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

        {/* AppShell handles all auth-dependent UI (nav, call, SW update cards).
            It renders nothing on public routes like /register/* so those pages
            never trigger authenticated API calls. */}
        <AppShell>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
