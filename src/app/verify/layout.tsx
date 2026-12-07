import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Vote Receipt & Ticket Pass",
  description:
    "Enter any TV-... vote receipt or TT-... ticket code to verify payment confirmation, ledger audit hash, and QR gate pass status.",
  alternates: { canonical: "/verify" },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
