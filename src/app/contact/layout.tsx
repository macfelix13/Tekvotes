import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact TekVotes Ghana",
  description:
    "Reach the TekVotes Ghana operations desk for event onboarding, payout inquiries, or receipt and QR ticket support.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
