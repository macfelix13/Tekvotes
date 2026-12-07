import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicEvent } from "@/lib/public-events";
import { EventClient } from "./EventClient";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ code?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) {
    return { title: "Competition Not Found | TekVotes" };
  }
  const title = `${event.name} | TekVotes Ghana`;
  const description =
    event.description ||
    `Vote live in ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`;

  const previewImage =
    event.bannerUrl || "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: previewImage, alt: event.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [previewImage],
    },
  };
}

export default async function CompetitionDetailPage({ params, searchParams }: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  if (event.eventType === "ticketed_event") {
    redirect(`/tickets/${event.slug}`);
  }
  return <EventClient event={event} initialCode={query.code} />;
}
