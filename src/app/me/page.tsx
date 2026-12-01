import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MeClient } from "./MeClient";

export const metadata: Metadata = {
  title: "My Votes, Tickets & Favourites | TekVotes",
  description:
    "Look up all past TV-... voting receipts and TT-... event tickets tied to your phone number or email, and manage your saved favourite contestants.",
};

export default async function MePage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <MeClient signedInEmail={user?.email ?? null} />;
}
