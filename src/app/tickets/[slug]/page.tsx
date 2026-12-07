import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicEvent } from "@/lib/public-events";
import { TicketEventPurchaseClient } from "./TicketEventPurchaseClient";

export const revalidate = 20;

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
    alternates: {
      canonical: `/tickets/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/tickets/${slug}`,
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
  const siteOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes-macfelix13.vercel.app"
  ).replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.name,
    description:
      event.description ||
      `Purchase official tickets for ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`,
    url: `${siteOrigin}/tickets/${event.slug}`,
    image:
      event.ticketFlyerUrl ||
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
    ...(event.ticketTiers && event.ticketTiers.length > 0
      ? {
          offers: event.ticketTiers.map((t) => ({
            "@type": "Offer",
            name: t.name,
            price: (t.priceMinor / 100).toFixed(2),
            priceCurrency: t.currency || "GHS",
            availability:
              t.capacity != null && t.soldCount >= t.capacity
                ? "https://schema.org/SoldOut"
                : "https://schema.org/InStock",
            url: `${siteOrigin}/tickets/${event.slug}`,
          })),
        }
      : {}),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <TicketEventPurchaseClient event={event} />
    </>
  );
}
