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
    openGraph: {
      title,
      description,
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
  return <ContestantTrackerClient tracker={tracker} />;
}
