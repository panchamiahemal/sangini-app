import type { Metadata, Viewport } from "next";
import { Alata, Instrument_Sans, Source_Code_Pro } from "next/font/google";
import { SanginiProvider } from "@/lib/store";
import { PinLockOverlay } from "@/components/PinLockOverlay";
import { DelayedFeedbackBanner } from "@/components/DelayedFeedbackBanner";
import { ChatRedirectListener } from "@/components/ChatRedirectListener";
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
            <ChatRedirectListener />
            <PinLockOverlay />
            {children}
            <DelayedFeedbackBanner />
          </div>
        </SanginiProvider>
      </body>
    </html>
  );
}
