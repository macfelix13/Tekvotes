import { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";
import { InviteAcceptClient } from "./InviteAcceptClient";

export const metadata: Metadata = {
  title: "Accept Team Invitation",
  description: "Accept an organisation or contestant management invitation on TekVotes.",
  robots: { index: false, follow: false },
};

export default function InvitePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense
          fallback={
            <div className="text-sm font-semibold text-[#575B70]">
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
