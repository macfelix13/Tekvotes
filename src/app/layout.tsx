import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { PageViewTracker } from "@/components/analytics/PageViewTracker";
import { WebVitalsTracker } from "@/components/analytics/WebVitalsTracker";
import { CookieNotice } from "@/components/legal/CookieNotice";
import { PwaClient } from "@/components/pwa/PwaClient";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#2E269E",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes.com";

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  title: {
    default: "TekVotes — Voting, Tickets & Awards for Ghana",
    template: "%s | TekVotes Ghana",
  },
  description:
    "Cast verified votes, buy event tickets via MTN MoMo, Telecel Cash, AT Money, card, or USSD, and track audited results across Ghanaian pageants, awards, and live shows.",
  keywords: [
    "TekVotes",
    "Ghana voting platform",
    "pageant voting Ghana",
    "awards voting Ghana",
    "MTN MoMo voting",
    "Telecel Cash voting",
    "USSD voting Ghana",
    "event tickets Ghana",
    "QR tickets Accra",
  ],
  authors: [{ name: "TekVotes Ghana" }],
  creator: "TekVotes Ghana",
  publisher: "TekVotes Ghana",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    siteName: "TekVotes",
    locale: "en_GH",
    title: "TekVotes — Voting, Tickets & Awards for Ghana",
    description:
      "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
    type: "website",
    url: "/",
    images: [
      {
        url: "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg",
        width: 1200,
        height: 630,
        alt: "TekVotes Ghana — Verified Voting & QR Ticketing",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TekVotes — Voting, Tickets & Awards for Ghana",
    description:
      "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
    images: ["/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TekVotes",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Hanken+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-[#F7F6F2] text-[#11131C] selection:bg-[#2E269E] selection:text-white">
        {children}
        <PwaClient />
        <CookieNotice />
        <PageViewTracker />
        <WebVitalsTracker />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
