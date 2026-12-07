import { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";
import { listPublicEvents } from "@/lib/public-events";
import { CompetitionsClient } from "./CompetitionsClient";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Live Competitions & Voting",
  description:
    "Browse active Ghanaian pageants, awards shows, talent contests, and campus elections. Vote securely with Mobile Money, Visa/Mastercard, or USSD.",
  alternates: {
    canonical: "/competitions",
  },
  openGraph: {
    title: "Live Competitions & Voting | TekVotes Ghana",
    description:
      "Browse active Ghanaian pageants, awards shows, talent contests, and campus elections. Vote securely with MoMo, card, or USSD.",
    url: "/competitions",
  },
};

export default async function CompetitionsPage() {
  const events = await listPublicEvents();
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12">
        <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-12 text-center text-[#575B70]">Loading competitions...</div>}>
          <CompetitionsClient events={events} />
        </Suspense>
      </main>
    </div>
  );
}
