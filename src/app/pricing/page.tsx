import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { Reveal } from "@/components/ui/Reveal";
import { getPlatformCmsSettings } from "@/lib/cms";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Organiser Pricing & Commission",
  description:
    "Zero upfront setup fees for Ghanaian event organisers. Create competitions, contestant profiles, QR ticket tiers, and judging panels for free.",
  alternates: {
    canonical: "/pricing",
  },
};

export default async function PricingPage() {
  const cms = await getPlatformCmsSettings();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#11131C]">
      <Navbar />

      <main className="flex-1 py-14 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <Reveal className="max-w-2xl space-y-3">
            <h1 className="font-heading font-extrabold text-3xl sm:text-5xl text-[#11131C] leading-[1.1]">
              Zero upfront cost for event organisers
            </h1>
            <p className="text-sm sm:text-base text-[#575B70] leading-relaxed">
              Create competitions, categories, contestant codes, ticket tiers, and judging panels for free. TekVotes deducts a percentage commission only from paid votes and tickets collected.
            </p>
          </Reveal>

          {/* Editorial Fee Schedule Ledger */}
          <Reveal delayMs={70}>
            <div className="grid lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E0D8] divide-y divide-[#E2E0D8]">
                <div className="p-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-bold text-base text-[#11131C]">
                      Event &amp; Portal Setup
                    </h2>
                    <p className="text-xs text-[#575B70] mt-1 max-w-md leading-relaxed">
                      Organiser registration, unlimited contestant short codes, custom GHS vote bundles, QR ticketing, and role delegation for your team.
                    </p>
                  </div>
                  <div className="font-mono font-bold text-xl text-[#0D8A5B] shrink-0 tabular">
                    GHS 0.00
                  </div>
                </div>

                <div className="p-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-bold text-base text-[#11131C]">
                      Payment Processing Fee
                    </h2>
                    <p className="text-xs text-[#575B70] mt-1 max-w-md leading-relaxed">
                      Standard Paystack Ghana processing fee (1.95%) is absorbed by the TekVotes platform. Voters and ticket buyers pay zero extra checkout surcharge, and it is never deducted from your organiser base revenue.
                    </p>
                  </div>
                  <div className="font-mono font-bold text-xl text-[#0D8A5B] shrink-0 tabular">
                    GHS 0.00 voter
                  </div>
                </div>

                <div className="p-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-bold text-base text-[#11131C]">
                      Post-Close Escrow Payouts
                    </h2>
                    <p className="text-xs text-[#575B70] mt-1 max-w-md leading-relaxed">
                      Every paid vote and ticket is tracked live in your Organiser Portal balance. Request settlement to your Ghanaian bank account or Mobile Money wallet once voting closes.
                    </p>
                  </div>
                  <div className="font-mono font-bold text-base text-[#11131C] shrink-0">
                    Bank / MoMo
                  </div>
                </div>
              </div>

              {/* Commission Highlight Sheet */}
              <div className="lg:col-span-5 bg-[#11131C] text-white rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="text-xs font-mono font-bold text-[#EAB338]">
                    PLATFORM COMMISSION
                  </div>
                  <div className="font-heading font-extrabold text-3xl sm:text-4xl text-white">
                    {cms.pricingCommissionLabel}
                  </div>
                  <p className="text-sm text-[#C9CBD6] leading-relaxed">
                    Applied strictly to the base vote or ticket value collected, set per event based on scale, USSD short-code support, and dedicated event operations.
                  </p>
                </div>

                <ul className="space-y-2.5 text-xs text-[#E2E4EC] pt-5 border-t border-white/10">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>No monthly subscription or minimum vote quota</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>Public audit receipts (TV-... and TT-...) included</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>Live per-event escrow &amp; payout tracking in /org</span>
                  </li>
                </ul>

                <Link
                  href="/apply"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#3B32B8] transition-colors"
                >
                  <span>Apply as an Organiser</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </main>
    </div>
  );
}
