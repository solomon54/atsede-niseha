// src/app/register/[token]/page.tsx
import { Metadata } from "next";

import PublicRegisterClient from "./PublicRegisterClient";

export const metadata: Metadata = {
  title: "ምዝገባ — አጸደ ንሰሐ",
  description: "የንስሐ ልጅ ምዝገባ",
  robots: "noindex, nofollow", // Public page but not indexed
};

interface Props {
  params: Promise<{ token: string }>;
}

export default async function PublicRegisterPage({ params }: Props) {
  const { token } = await params;
  return <PublicRegisterClient token={token} />;
}
