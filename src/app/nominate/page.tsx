import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";
import { listPublicNominationEvents } from "@/lib/public-events";
import { NominateClient } from "./NominateClient";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Nominate Contestants",
  description:
    "Nominate outstanding individuals for Ghanaian awards, pageants, talent shows, and campus competitions on TekVotes.",
  alternates: {
    canonical: "/nominate",
  },
};

export default async function NominatePage() {
  const events = await listPublicNominationEvents();
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1">
        <NominateClient events={events} />
      </main>
    </div>
  );
}
