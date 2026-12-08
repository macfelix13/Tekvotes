import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicEvent } from "@/lib/public-events";
import { EventClient } from "./EventClient";

export const revalidate = 20;

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ code?: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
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
    event.bannerUrl ||
    "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg";

  return {
    title,
    description,
    alternates: {
      canonical: `/competitions/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/competitions/${slug}`,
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

export default async function CompetitionDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  if (event.eventType === "ticketed_event") {
    redirect(`/tickets/${event.slug}`);
  }
  const siteOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes.com"
  ).replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.name,
    description:
      event.description ||
      `Vote live in ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`,
    url: `${siteOrigin}/competitions/${event.slug}`,
    image:
      event.bannerUrl ||
      `${siteOrigin}/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg`,
    ...(event.eventDate ? { startDate: event.eventDate } : {}),
    ...(event.venue
      ? {
          location: {
            "@type": "Place",
            name: event.venue,
            address: { "@type": "PostalAddress", addressCountry: "GH" },
          },
        }
      : {}),
    organizer: {
      "@type": "Organization",
      name: event.organizerName,
      ...(event.organizerSlug
        ? { url: `${siteOrigin}/organisers/${event.organizerSlug}` }
        : {}),
    },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <EventClient event={event} initialCode={query.code} />
    </>
  );
}
