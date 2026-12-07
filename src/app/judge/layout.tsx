import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Judge Adjudication Portal",
  robots: { index: false, follow: false },
};

export default function JudgeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
