import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { SolanaProviders } from "@/components/gy/providers";
import { NONCE_HEADER } from "@/lib/gy/securityHeaders";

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
    { media: "(prefers-color-scheme: light)", color: "#F6F6F4" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0E10" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}
      >
        <SolanaProviders nonce={nonce}>
          {children}
        </SolanaProviders>
        <Toaster />
      </body>
    </html>
  );
}
