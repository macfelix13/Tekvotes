import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getContestantTracker } from "@/lib/public-events";
import { ContestantTrackerClient } from "./ContestantTrackerClient";

interface PageProps {
  params: Promise<{ slug: string; code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, code } = await params;
  const tracker = await getContestantTracker(slug, code);
  if (!tracker) {
    return { title: "Contestant Not Found | TekVotes" };
  }
  const title = `${tracker.contestant.name} (${tracker.contestant.code}) — ${tracker.event.name}`;
  const description =
    tracker.contestant.bio ||
    `Support and vote for ${tracker.contestant.name} in ${tracker.event.name} on TekVotes Ghana.`;

  const posterPath = `/api/v1/public/poster?event=${encodeURIComponent(slug)}&code=${encodeURIComponent(
    tracker.contestant.code
  )}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/competitions/${slug}/contestants/${tracker.contestant.code}`,
    },
    openGraph: {
      title,
      description,
      url: `/competitions/${slug}/contestants/${tracker.contestant.code}`,
      images: [
        {
          url: posterPath,
          width: 1080,
          height: 1350,
          alt: `Vote for ${tracker.contestant.name} (${tracker.contestant.code})`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [posterPath],
    },
  };
}

export default async function ContestantTrackerPage({ params }: PageProps) {
  const { slug, code } = await params;
  const tracker = await getContestantTracker(slug, code);
  if (!tracker) notFound();
  const siteOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes-macfelix13.vercel.app"
  ).replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: tracker.contestant.name,
    description:
      tracker.contestant.bio ||
      `Contestant ${tracker.contestant.code} in ${tracker.event.name} (${tracker.category.name}) on TekVotes Ghana.`,
    url: `${siteOrigin}/competitions/${slug}/contestants/${encodeURIComponent(tracker.contestant.code)}`,
    ...(tracker.contestant.photoUrl ? { image: tracker.contestant.photoUrl } : {}),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ContestantTrackerClient tracker={tracker} />
    </>
  );
}
