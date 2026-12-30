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
  searchParams,
}: PageProps): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const event = await getPublicEvent(slug);
  if (!event) {
    return { title: "Competition Not Found | TekVotes" };
  }

  const requestedCode = (query.code ?? "").trim().toUpperCase();
  const matchedEntry = requestedCode
    ? event.entries.find((e) => e.code.toUpperCase() === requestedCode)
    : undefined;

  if (matchedEntry) {
    const title = `Vote for ${matchedEntry.name} (${matchedEntry.code}) — ${event.name} | TekVotes`;
    const description = `Support ${matchedEntry.name} (Code: ${matchedEntry.code}) in ${matchedEntry.categoryName}. Vote instantly with MTN MoMo, Telecel Cash, AT Money, Visa & Mastercard on TekVotes.`;
    const ogImage = `/api/v1/public/og?type=contestant&event=${encodeURIComponent(slug)}&code=${encodeURIComponent(matchedEntry.code)}`;
    const shareUrl = `/competitions/${slug}?code=${encodeURIComponent(matchedEntry.code)}`;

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
        url: shareUrl,
        images: [{ url: ogImage, width: 1200, height: 630, alt: `${matchedEntry.name} (${matchedEntry.code})` }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [ogImage],
      },
    };
  }

  const title = `${event.name} | TekVotes Ghana`;
  const description =
    event.description ||
    `Vote live in ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`;

  const previewImage = `/api/v1/public/og?type=event&event=${encodeURIComponent(slug)}`;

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
      images: [{ url: previewImage, width: 1200, height: 630, alt: event.name }],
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
}: PageProps) {
  const { slug } = await params;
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
      <EventClient event={event} />
    </>
  );
}
