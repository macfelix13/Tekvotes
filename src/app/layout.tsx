import type { Metadata } from "next";
import "./globals.css";

const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes-macfelix13.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  title: "TekVotes — Voting, Tickets & Awards for Ghana",
  description:
    "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
  icons: {
    icon: "/images/brand/05_TekVotes_App_Icon_and_Social_Avatar.jpg",
    apple: "/images/brand/05_TekVotes_App_Icon_and_Social_Avatar.jpg",
  },
  openGraph: {
    title: "TekVotes — Voting, Tickets & Awards for Ghana",
    description:
      "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
    type: "website",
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
      </body>
    </html>
  );
}
