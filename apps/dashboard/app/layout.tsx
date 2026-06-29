import "./globals.css";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AgentGuard",
  description: "Environment hygiene for AI coding agents."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>): React.ReactElement {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
