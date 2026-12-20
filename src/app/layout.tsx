import type { Metadata, Viewport } from "next";
import { Alata, Instrument_Sans, Source_Code_Pro } from "next/font/google";
import { SanginiProvider } from "@/lib/store";
import { PinLockOverlay } from "@/components/PinLockOverlay";
import { FeedbackFab } from "@/components/FeedbackFab";
import "./globals.css";

const alata = Alata({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-alata",
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument-sans",
});

const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-source-code-pro",
});

export const metadata: Metadata = {
  title: "Sangini (संगीनी / સંગીની) — Everyday Home Companion",
  description:
    "Warm WhatsApp-style voice & visual companion for Indian homemakers. 100% free, offline-first PWA prototype.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sangini",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#00453D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${alata.variable} ${instrumentSans.variable} ${sourceCodePro.variable}`}
    >
      <body className="font-sans antialiased bg-[#DDE4E0]">
        <SanginiProvider>
          <div className="relative mx-auto min-h-screen w-full max-w-[420px] overflow-x-clip bg-background shadow-xl">
            <PinLockOverlay />
            {children}
            <FeedbackFab />
          </div>
        </SanginiProvider>
      </body>
    </html>
  );
}
