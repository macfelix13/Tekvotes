import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TekVotes — Voting, Tickets & Awards for Ghana",
  description:
    "Cast verified votes, buy event tickets via MoMo or card, and track audited results across Ghanaian pageants, awards, and live shows.",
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
