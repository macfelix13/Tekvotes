import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { getPlatformCmsSettings } from "@/lib/cms";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How TekVotes collects, uses, and protects voter, ticket buyer, nominee, and organiser data across Mobile Money, Card, USSD, Google Sign-In, and Web Push in compliance with Ghana Act 843.",
  alternates: {
    canonical: "/privacy",
  },
};

export default async function PrivacyPage() {
  const cms = await getPlatformCmsSettings();
  const publicEmail = cms.supportEmail || "support@tekvotes.com";
  const publicAddress =
    cms.supportAddress || "Accra, Ghana (Remote & Event Operations)";

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-6 sm:p-10 rounded-2xl border border-[#E2E0D8] shadow-xs space-y-6">
          <div className="space-y-2 border-b border-[#E2E0D8] pb-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              TekVotes Legal &amp; Data Protection (Act 843)
            </span>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#575B70]">
              Effective Date: December 2026 · TekVotes · {publicAddress}
            </p>
          </div>

          <div className="space-y-5 text-xs sm:text-sm text-[#575B70] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                1. Information We Collect
              </h2>
              <p>
                TekVotes collects only the information necessary to process votes, issue event passes, moderate nominations, and secure organiser/judge workspaces:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#11131C]">Voters &amp; Ticket Buyers:</strong> Name, mobile number (for Mobile Money prompts, SMS receipts, and pass lookup), email address (for PDF e-tickets and audit receipts), promo codes applied, and transaction references (<code className="font-mono">TV-...</code> / <code className="font-mono">TT-...</code>).
                </li>
                <li>
                  <strong className="text-[#11131C]">Public Nominations:</strong> Nominee name, phone number, biography, photo, and optional social links, alongside the nominator&apos;s name, email address, and phone number for organiser verification and anti-spam review.
                </li>
                <li>
                  <strong className="text-[#11131C]">Organisers, Judges &amp; Administrators:</strong> Name, email address, phone number, organization details, payout destination details (encrypted at rest), Google Sign-In profile info (when using Google OAuth), and two-factor authentication (2FA) session metadata.
                </li>
                <li>
                  <strong className="text-[#11131C]">PWA Push &amp; Security Telemetry:</strong> Browser Web Push subscription keys/endpoints (when notifications are allowed), user-agent strings, and IP/rate-limit buckets used strictly to prevent automated abuse and brute-force attacks.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                2. Payment &amp; Card Security
              </h2>
              <p>
                All Mobile Money (MTN MoMo, Telecel Cash, AT Money) and Visa/Mastercard payments are processed securely by <strong className="text-[#11131C]">Paystack</strong>. TekVotes never collects, views, or stores your Mobile Money PIN, full card number, or CVV on its servers.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                3. How We Use Your Data
              </h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>To credit verified whole votes to the double-entry ledger and issue single-use QR event passes.</li>
                <li>To deliver transactional email, SMS, and Web Push alerts (including vote confirmations, QR passes, and organiser nomination notifications) and power <Link href="/verify" className="font-semibold text-[#2E269E] hover:underline">/verify</Link> and <Link href="/me" className="font-semibold text-[#2E269E] hover:underline">/me</Link>.</li>
                <li>To authenticate staff via Supabase Auth (Email/Password, Google OAuth, and TOTP 2FA) and enforce 30-minute idle session locks.</li>
                <li>To display venue directions using Google Maps and protect the platform from bot traffic, duplicate check-ins, and fraud.</li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                4. Third-Party Processors &amp; Data Retention
              </h2>
              <p>
                We never sell or rent personal data. Necessary data is shared only with trusted infrastructure providers required to operate TekVotes: <strong className="text-[#11131C]">Supabase</strong> (database, auth, and media storage), <strong className="text-[#11131C]">Paystack</strong> (payments and reversals), <strong className="text-[#11131C]">Vercel</strong> (hosting and scheduled backups), <strong className="text-[#11131C]">Resend</strong> (transactional emails), <strong className="text-[#11131C]">Arkesel</strong> (SMS/USSD), and <strong className="text-[#11131C]">Google</strong> (OAuth sign-in and Maps embeds). Audit ledger and payment settlement records are retained as required for election integrity and financial accountability; non-ledger profile and notification tokens can be removed upon request.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                5. Your Rights Under Ghana&apos;s Data Protection Act (Act 843)
              </h2>
              <p>
                In accordance with the Republic of Ghana Data Protection Act, 2012 (Act 843), you have the right to request access to, correction of, or deletion of your personal profile or contestant listing, and you may disable Web Push notifications at any time in your browser settings. To submit a privacy or deletion request, email{" "}
                <a
                  href={`mailto:${publicEmail}`}
                  className="font-semibold text-[#2E269E] hover:underline"
                >
                  {publicEmail}
                </a>{" "}
                or write via our{" "}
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
