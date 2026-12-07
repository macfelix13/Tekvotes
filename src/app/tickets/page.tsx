import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";
import { listPublicTicketedEvents } from "@/lib/public-events";
import { TicketsClient } from "./TicketsClient";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Event Tickets & Digital Passes",
  description:
    "Purchase official event tickets and VIP passes for pageants, awards shows, and live concerts across Ghana with instant MoMo & Card checkout.",
  alternates: {
    canonical: "/tickets",
  },
  openGraph: {
    title: "Event Tickets & Digital Passes | TekVotes Ghana",
    description:
      "Purchase official event tickets and VIP passes for pageants, awards shows, and live concerts across Ghana with instant MoMo & Card checkout.",
    url: "/tickets",
  },
};

export default async function TicketsPage() {
  const events = await listPublicTicketedEvents();
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12">
        <TicketsClient events={events} />
      </main>
    </div>
  );
}
