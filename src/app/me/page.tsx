import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MeClient } from "./MeClient";

export const metadata: Metadata = {
  title: "My Votes, Tickets & Favourites",
  description:
    "Look up all past TV-... voting receipts and TT-... event tickets tied to your phone number or email, and manage your saved favourite contestants.",
  robots: { index: false, follow: false },
};

interface MePageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function MePage({ searchParams }: MePageProps) {
  await connection();
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rawTab = params.tab;
  const initialTab: "tickets" | "votes" | "favourites" =
    rawTab === "favourites" || rawTab === "votes" || rawTab === "tickets"
      ? rawTab
      : "tickets";

  return (
    <MeClient
      key={initialTab}
      signedInEmail={user?.email ?? null}
      initialTab={initialTab}
    />
  );
}
