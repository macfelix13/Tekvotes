import type { Metadata } from "next";
import { getPlatformCmsSettings } from "@/lib/cms";
import { ApplyClient } from "./ApplyClient";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Apply to Host Events",
  description:
    "Sign up as a TekVotes Ghana event organiser to host digital voting competitions, pageants, awards shows, and QR ticketed events.",
  alternates: {
    canonical: "/apply",
  },
};

export default async function ApplyPage() {
  const cms = await getPlatformCmsSettings();
  return <ApplyClient authSignupImageUrl={cms.authSignupImageUrl} />;
}
