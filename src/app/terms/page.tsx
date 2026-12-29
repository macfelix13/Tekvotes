import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Terms of Service & Voting Governance",
  description:
    "TekVotes terms of service covering voting integrity, processing fees, promo codes, single-use QR tickets, public nominations, organiser settlements, and Ghana governing law.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-6 sm:p-10 rounded-2xl border border-[#E2E0D8] shadow-xs space-y-6">
          <div className="space-y-2 border-b border-[#E2E0D8] pb-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              TekVotes Legal &amp; Governance
            </span>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
              Terms of Service &amp; Voting Governance Policy
            </h1>
            <p className="text-xs text-[#575B70]">
              Effective Date: December 2026 · TekVotes · Contact:{" "}
              <a
                href="mailto:support@tekvotes.com"
                className="font-semibold text-[#2E269E] hover:underline"
              >
                support@tekvotes.com
              </a>
            </p>
          </div>

          <div className="space-y-5 text-xs sm:text-sm text-[#575B70] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                1. Platform Scope, Accounts &amp; Security
              </h2>
              <p>
                By accessing or using TekVotes (including public voting, event ticketing, public nominations, or organiser/judge portals), you agree to these Terms. Organisers, judges, and administrators may sign in using email/password or Google Sign-In. Privileged portals support TOTP two-factor authentication (2FA) and enforce automatic 30-minute inactivity session locking. You are responsible for safeguarding your account credentials and issued Gate Scanner PINs.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                2. Whole-Vote Arithmetic &amp; Processing Fees
              </h2>
              <p>
                All votes cast on TekVotes are processed strictly in whole integers. Payment network processing/handling fees (1.95% Paystack surcharge) are transparently calculated and displayed at checkout prior to Mobile Money, Visa/Mastercard, or USSD authorization and are borne by the voter or ticket buyer unless otherwise stated.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                3. Late Payment Grace Window (ND-01)
              </h2>
              <p>
                Orders initiated prior to a competition&apos;s scheduled close time have a 180-second grace window for payment processor confirmation. Payments confirmed after a manual pause, cancellation, or outside the grace window are recorded as <code className="font-mono">paid_uncredited</code> so closed competition results are never altered.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                4. Duplicate or Failed Network Debits &amp; Reversals
              </h2>
              <p>
                Votes successfully credited to the audit ledger are final and non-refundable to preserve competition integrity. However, if a voter is debited by their mobile money network or bank due to a network timeout without votes being credited, TekVotes verifies the transaction reference (<code className="font-mono">TV-...</code>) directly with Paystack:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#11131C]">Confirmed by Paystack while voting is open:</strong> TekVotes automatically credits the exact whole votes to the selected contestant without double-crediting.
                </li>
                <li>
                  <strong className="text-[#11131C]">Confirmed by Paystack after voting has closed or paused:</strong> Votes are not injected into closed results. The order is marked <code className="font-mono">paid_uncredited</code> and TekVotes initiates a full reversal via Paystack back to the original payment source.
                </li>
                <li>
                  <strong className="text-[#11131C]">Failed or unreceived at Paystack (telco-side timeout):</strong> Where Paystack confirms the transaction failed or was abandoned, TekVotes did not receive the funds. Unconfirmed mobile money or bank debits are automatically reversed by the voter&apos;s network (MTN MoMo, Telecel Cash, AT Money) or bank — typically within 24–72 hours (up to 7 business days). Voters may submit their <code className="font-mono">TV-...</code> reference and network Transaction ID via our{" "}
                  <Link href="/contact" className="font-semibold text-[#2E269E] hover:underline">
                    Contact page
                  </Link>{" "}
                  for processor trace assistance.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                5. Public Nominations &amp; Contestant Moderation
              </h2>
              <p>
                For events with public nominations enabled, nominators must provide accurate nominee details, valid phone numbers for both nominee and nominator, and only upload photos they are authorized to submit. Event organisers and TekVotes Super Admins reserve the right to approve, reject, or remove any nomination or contestant profile that violates event rules or platform standards.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                6. Event Tickets, Promo Codes &amp; Single-Use Gate Check-In
              </h2>
              <p>
                Each purchased event ticket generates a unique digital QR pass (<code className="font-mono">TT-...</code>). Promotional discount codes are subject to organiser-configured usage caps, expiry timestamps, and single-event restrictions, and hold no cash value. Once a ticket QR pass is scanned at a venue gate, it is permanently marked as used and rendered inaccessible across{" "}
                <Link href="/verify" className="font-semibold text-[#2E269E] hover:underline">
                  /verify
                </Link>
                ,{" "}
                <Link href="/me" className="font-semibold text-[#2E269E] hover:underline">
                  /me
                </Link>
                , and PDF receipts to prevent duplicate entry. Venue map pins are provided via Google Maps for convenience; organisers remain solely responsible for venue operations and event fulfillment.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                7. Central Treasury, Commission &amp; Organiser Settlements
              </h2>
              <p>
                All voting and ticket funds are received into the central TekVotes treasury, tracked permanently per event and per organization, and become eligible for settlement payout to verified organisers after the event/voting window has officially closed. Applicable platform commissions (10%–35% on base revenue depending on event agreement) are deducted prior to disbursement. Organisers are solely responsible for event delivery, award/prize fulfillment, and their own statutory tax obligations.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-heading font-bold text-sm sm:text-base text-[#11131C]">
                8. PWA Alerts, Acceptable Use &amp; Governing Law
              </h2>
              <p>
                TekVotes provides Progressive Web App (PWA) installation and browser Web Push notifications for vote receipts, ticket pass readiness, organiser nomination alerts, and platform updates; users may revoke notification permission anytime in browser or device settings. Automated scraping, bot voting, payment tampering, or unauthorized API probing is strictly prohibited. These Terms are governed by the laws of the Republic of Ghana, including the Electronic Transactions Act, 2008 (Act 772) and the Data Protection Act, 2012 (Act 843).
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
