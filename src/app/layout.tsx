import type { Metadata, Viewport } from "next";
import { SanginiProvider } from "@/lib/store";
import { PinLockOverlay } from "@/components/PinLockOverlay";
import { DelayedFeedbackBanner } from "@/components/DelayedFeedbackBanner";
import { ChatRedirectListener } from "@/components/ChatRedirectListener";
import { PersistentAIButton } from "@/components/PersistentAIButton";
import { DemoModeBanner } from "@/components/DemoModeBanner";
import { LegacyQuarantineBanner } from "@/components/LegacyQuarantineBanner";
import { PwaManager } from "@/components/PwaManager";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://sangini-app.vercel.app"),
  title: "Sangini (સંગીની / संगीनी) — તમારા ઘરની સાચી સહેલી",
  description:
    "WhatsApp જેવી સરળ એપ — દરરોજની રસોઈ, બોલીને ઘરનો હિસાબ, અને તમારા હુનરની ઓળખ. 100% ફ્રી!",
  manifest: "/manifest.json",
  openGraph: {
    title: "Sangini (સંગીની / संगीनी) — તમારા ઘરની સાચી સહેલી",
    description:
      "WhatsApp જેવી સરળ એપ — દરરોજની રસોઈ, બોલીને ઘરનો હિસાબ, અને તમારા હુનરની ઓળખ. 100% ફ્રી!",
    url: "https://sangini-app.vercel.app",
    siteName: "Sangini",
    locale: "gu_IN",
    type: "website",
    images: [
      {
        url: "https://sangini-app.vercel.app/images/welcome-hero.png",
        width: 1200,
        height: 675,
        alt: "Sangini — તમારા ઘરની સાચી સહેલી",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sangini (સંગીની / संगीनी) — તમારા ઘરની સાચી સહેલી",
    description:
      "WhatsApp જેવી સરળ એપ — દરરોજની રસોઈ, બોલીને ઘરનો હિસાબ, અને તમારા હુનરની ઓળખ. 100% ફ્રી!",
    images: ["https://sangini-app.vercel.app/images/welcome-hero.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sangini",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#075E54",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="gu">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Alata&family=Instrument+Sans:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Gujarati:wght@400;500;600;700&family=Source+Code+Pro:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-[#DDE4E0]">
        <SanginiProvider>
          <div className="relative mx-auto min-h-screen w-full max-w-[420px] overflow-x-clip bg-[#EFEAE2] shadow-xl">
            <PwaManager />
            <DemoModeBanner />
            <LegacyQuarantineBanner />
            <ChatRedirectListener />
            <PinLockOverlay />
            {children}
            <PersistentAIButton />
            <DelayedFeedbackBanner />
          </div>
        </SanginiProvider>
      </body>
    </html>
  );
}
