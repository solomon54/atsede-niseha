// src/app/register/layout.tsx
// Completely standalone layout for the public registration pages.
// No auth, no SanctuaryNavigation, no CallProvider, no service worker UI.
// This page must work for anyone who opens the link — no account required.
export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
