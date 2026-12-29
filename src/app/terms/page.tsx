import type { Metadata } from "next";
import { Navbar } from "@/components/navigation/Navbar";

export const metadata: Metadata = {
  title: "Terms of Service & Voting Governance",
  description:
    "TekVotes Ghana terms of service, whole-vote arithmetic policy, grace window rules, and audited central treasury settlement governance.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-8 rounded-2xl border border-[#E2E0D8] shadow-xs space-y-6">
          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
            Terms of Service & Voting Governance Policy
          </h1>
          <div className="space-y-4 text-xs sm:text-sm text-[#575B70] leading-relaxed">
            <p>
              <strong className="text-[#11131C]">1. Whole-Vote Arithmetic (Q33):</strong> All votes cast on TekVotes are processed in whole integers. Payment network processing fees are transparently displayed at checkout prior to Mobile Money authorization.
            </p>
            <p>
              <strong className="text-[#11131C]">2. Late Payment Grace Window (ND-01):</strong> Orders initiated prior to a competition&apos;s scheduled close time have a 180-second grace window for payment webhook confirmation. Payments confirmed after a manual pause, cancellation, or outside the grace window are recorded as <code className="font-mono">paid_uncredited</code> for post-event refund processing.
            </p>
            <p>
              <strong className="text-[#11131C]">3. Central Treasury &amp; Post-Event Settlements (OD-07):</strong> All voting funds are received into the central TekVotes Super Admin treasury, tracked permanently by event (<code className="font-mono">fin.v_event_funds</code>) and by organization (<code className="font-mono">fin.v_org_funds</code>), and disbursed to verified organizers after voting has officially closed.
            </p>
            <div className="space-y-2">
              <p>
                <strong className="text-[#11131C]">4. Duplicate or Failed Network Debits &amp; Reversals:</strong> Votes successfully credited to the audit ledger are final and non-refundable to preserve competition integrity. However, if a voter is debited by their mobile money network or bank due to a network timeout without votes being credited, TekVotes verifies the transaction reference (<code className="font-mono">TV-...</code>) directly with our payment processor (Paystack):
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#11131C]">Confirmed by Paystack while voting is open:</strong> TekVotes automatically credits the exact whole votes to the selected contestant without double-crediting.
                </li>
                <li>
                  <strong className="text-[#11131C]">Confirmed by Paystack after voting has closed or paused:</strong> Votes are not injected into closed results. The order is recorded as <code className="font-mono">paid_uncredited</code> and TekVotes initiates a full reversal via Paystack back to the original payment source.
                </li>
                <li>
                  <strong className="text-[#11131C]">Failed or unreceived at Paystack (telco-side timeout):</strong> Where Paystack confirms the transaction failed or was abandoned, TekVotes did not receive the funds. Unconfirmed mobile money or bank debits are automatically reversed by the voter&apos;s network (MTN MoMo, Telecel Cash, AT Money) or bank — typically within 24–72 hours (up to 7 business days). Voters may submit their <code className="font-mono">TV-...</code> reference and network Transaction ID via our Contact page for processor trace assistance.
                </li>
              </ul>
            </div>
            <p>
              <strong className="text-[#11131C]">5. Event Tickets &amp; Single-Use Gate Check-In:</strong> Each purchased event ticket generates a unique digital QR pass (<code className="font-mono">TT-...</code>). Once scanned at the venue gate, that pass is permanently marked as used and rendered inaccessible to prevent duplicate entry.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
