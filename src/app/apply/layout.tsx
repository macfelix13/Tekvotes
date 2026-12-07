import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Apply as an Organiser",
  description:
    "Host your Ghanaian beauty pageant, awards show, talent competition, or ticketed live event on TekVotes with zero upfront cost.",
  alternates: { canonical: "/apply" },
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
