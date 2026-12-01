import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MPMP - Machine Performance Monitoring Platform",
  description: "Boiler monitoring, energy, emission, alerts and maintenance platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
