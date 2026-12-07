import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicEvent } from "@/lib/public-events";
import { TicketEventPurchaseClient } from "./TicketEventPurchaseClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) {
    return { title: "Event Tickets Not Found | TekVotes" };
  }
  const title = `Buy Tickets: ${event.name} | TekVotes Ghana`;
  const description =
    event.description ||
    `Purchase official tickets for ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`;
  const flyer =
    event.ticketFlyerUrl ||
    event.bannerUrl ||
    "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: flyer, alt: event.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [flyer],
    },
  };
}

export default async function TicketEventDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  if (event.eventType !== "ticketed_event" && (event.ticketTiers?.length ?? 0) === 0) {
    redirect(`/competitions/${event.slug}`);
  }
  return <TicketEventPurchaseClient event={event} />;
}
