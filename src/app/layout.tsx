import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { SolanaProviders } from "@/components/gy/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "GRAVEYIELD — Salvage Console",
  description:
    "Institutional salvage console on Solana devnet (NS-3): derelict pool explorer, salvor fleet, LP claims, and protocol invariants.",
  openGraph: {
    title: "GRAVEYIELD — Salvage Console",
    description: "Institutional salvage console on Solana devnet (NS-3).",
    siteName: "GRAVEYIELD",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FCFCFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0D0F" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}
      >
        <SolanaProviders>
          {children}
        </SolanaProviders>
        <Toaster />
      </body>
    </html>
  );
}
