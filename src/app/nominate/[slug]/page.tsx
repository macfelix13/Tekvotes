import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { getPublicEvent } from "@/lib/public-events";
import { NominateEventClient } from "./NominateEventClient";

export const revalidate = 20;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) {
    return { title: "Event Not Found | TekVotes Nominations" };
  }

  const title = `Nominate for ${event.name} | TekVotes Ghana`;
  const description =
    event.description ||
    `Submit a nomination for ${event.name} organized by ${event.organizerName} on TekVotes Ghana.`;
  const previewImage =
    event.bannerUrl ||
    "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg";

  return {
    title,
    description,
    alternates: {
      canonical: `/nominate/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/nominate/${slug}`,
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

export default async function NominateEventPage({ params }: PageProps) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1">
        <NominateEventClient event={event} />
      </main>
    </div>
  );
}
