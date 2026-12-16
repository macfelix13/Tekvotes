import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { getPlatformCmsSettings } from "@/lib/cms";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How TekVotes Ghana collects, uses, and protects voter, ticket buyer, and organiser data across Mobile Money, Card, USSD, and Google Sign-In.",
  alternates: {
    canonical: "/privacy",
  },
};

export default async function PrivacyPage() {
  const cms = await getPlatformCmsSettings();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-6 sm:p-10 rounded-2xl border border-[#E2E0D8] shadow-xs space-y-6">
          <div className="space-y-2 border-b border-[#E2E0D8] pb-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              TekVotes Legal &amp; Data Protection
            </span>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#575B70]">
              Effective Date: December 2026 · TekVotes Ghana Ltd
            </p>
          </div>

          <div className="space-y-5 text-xs sm:text-sm text-[#575B70] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                1. Information We Collect
              </h2>
              <p>
                When you vote, purchase an event ticket, or apply to host an event on TekVotes, we collect only the information needed to process your transaction and verify your identity:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong className="text-[#11131C]">Voters &amp; Ticket Buyers:</strong> Name, phone number (for Mobile Money prompts and SMS receipts/QR passes), email address (for e-tickets and audit receipts), and transaction references.
                </li>
                <li>
                  <strong className="text-[#11131C]">Organisers, Judges &amp; Team Members:</strong> Name, email address, phone number, organization details, and (when using Google Sign-In) your basic Google profile name and verified email address.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                2. Payment &amp; Card Security
              </h2>
              <p>
                All Mobile Money and Visa/Mastercard payments are processed securely through <strong className="text-[#11131C]">Paystack</strong>. TekVotes never stores your Mobile Money PIN, full card number, or CVV on its servers.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                3. How We Use Your Data
              </h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>To credit verified whole votes and issue scannable QR event passes.</li>
                <li>To send transactional email and SMS receipts/passes and support public receipt verification (<code className="font-mono">/verify</code>).</li>
                <li>To authenticate organisers, judges, and administrators securely via Supabase Auth (including Google OAuth).</li>
                <li>To prevent fraud, duplicate gate check-ins, and automated abuse.</li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                4. Data Sharing &amp; Retention
              </h2>
              <p>
                We do not sell or rent personal data. Essential transaction details are shared only with infrastructure providers strictly required to operate TekVotes (Supabase, Paystack, Vercel, Resend, and Arkesel SMS). Audit and ledger records are retained to guarantee verifiable election and payout integrity.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                5. Your Rights &amp; Contact
              </h2>
              <p>
                You may request access, correction, or deletion of your account profile at any time by contacting us at{" "}
                <a href={`mailto:${cms.supportEmail}`} className="font-semibold text-[#2E269E] hover:underline">
                  {cms.supportEmail}
                </a>{" "}
                or via our{" "}
                <Link href="/contact" className="font-semibold text-[#2E269E] hover:underline">
                  Contact page
                </Link>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
