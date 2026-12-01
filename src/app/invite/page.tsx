import { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";
import { InviteAcceptClient } from "./InviteAcceptClient";

export const metadata: Metadata = {
  title: "Accept Team Invitation | TekVotes",
  description: "Accept an organisation or contestant management invitation on TekVotes.",
};

export default function InvitePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FC]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense
          fallback={
            <div className="text-sm font-semibold text-[#5B5F85]">
              Loading invitation details...
            </div>
          }
        >
          <InviteAcceptClient />
        </Suspense>
      </main>
    </div>
  );
}
