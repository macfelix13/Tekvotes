"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Navbar } from "@/components/navigation/Navbar";
import { resolveGoogleMapsConfig } from "@/lib/maps";
import {
  Search,
  CheckCircle2,
  Lock,
  Clock,
  AlertTriangle,
  Loader2,
  RefreshCw,
  ArrowLeft,
  Ticket,
  Download,
  Printer,
} from "lucide-react";

interface ApiReceipt {
  orderId: string;
  reference: string;
  status: string;
  contestantName: string;
  contestantCode: string;
  eventName: string;
  eventSlug: string;
  categoryName: string;
  votes: number;
  baseAmountMinor: number;
  surchargeMinor: number;
  totalAmountMinor: number;
  currency: string;
  channel: string;
  createdAt: string;
  creditedAt: string | null;
  ledgerId: number | null;
  providerTxnId: string | null;
  auditHash: string | null;
  paystackStatus?: string | null;
}

interface ApiTicketPass {
  id: string;
  ticketCode: string;
  holderName: string;
  status: "valid" | "checked_in" | "cancelled";
  checkedInAt: string | null;
}

interface ApiTicketReceipt {
  orderId: string;
  reference: string;
  status: string;
  buyerName: string;
  eventName: string;
  eventSlug: string;
  venue: string | null;
  venueMapUrl?: string | null;
  tierName: string;
  quantity: number;
  unitPriceMinor: number;
  baseAmountMinor: number;
  surchargeMinor: number;
  totalAmountMinor: number;
  currency: string;
  channel: string;
  createdAt: string;
  paidAt: string | null;
  passes: ApiTicketPass[];
}

const fmtGhs = (minor: number, currency: string) => `${currency} ${(minor / 100).toFixed(2)}`;
const fmtUtc = (iso: string | null) =>
  iso ? `${iso.replace("T", " ").slice(0, 19)} UTC` : "Pending";

async function fetchAnyReceiptByRef(ref: string): Promise<{
  receipt: ApiReceipt | null;
  ticketReceipt: ApiTicketReceipt | null;
  error: string;
}> {
  const cleaned = ref.trim().toUpperCase();
  try {
    if (cleaned.startsWith("TT-")) {
      const res = await fetch(`/api/v1/tickets/orders/${encodeURIComponent(cleaned)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ticketReceipt) {
        return {
          receipt: null,
          ticketReceipt: null,
          error: data?.message || "No ticket receipt found for that reference.",
        };
      }
      return { receipt: null, ticketReceipt: data.ticketReceipt as ApiTicketReceipt, error: "" };
    }

    const res = await fetch(`/api/v1/voting/orders/${encodeURIComponent(cleaned)}`, {
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.receipt) {
      return {
        receipt: null,
        ticketReceipt: null,
        error: data?.message || "No vote or ticket receipt found for that reference.",
      };
    }
    return { receipt: data.receipt as ApiReceipt, ticketReceipt: null, error: "" };
  } catch {
    return {
      receipt: null,
      ticketReceipt: null,
      error: "Unable to contact verification service. Please try again.",
    };
  }
}

function VerifyReceiptContent({ initialRef }: { initialRef: string }) {
  const [refInput, setRefInput] = useState(initialRef);
  const [receipt, setReceipt] = useState<ApiReceipt | null>(null);
  const [ticketReceipt, setTicketReceipt] = useState<ApiTicketReceipt | null>(null);
  const [loading, setLoading] = useState(Boolean(initialRef));
  const [errorMsg, setErrorMsg] = useState("");

  const lookupReference = useCallback(async (ref: string) => {
    const cleaned = ref.trim();
    if (!cleaned) return;
    setLoading(true);
    setErrorMsg("");
    const result = await fetchAnyReceiptByRef(cleaned);
    setReceipt(result.receipt);
    setTicketReceipt(result.ticketReceipt);
    setErrorMsg(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!initialRef) return;
    let active = true;
    void fetchAnyReceiptByRef(initialRef).then((result) => {
      if (!active) return;
      setReceipt(result.receipt);
      setTicketReceipt(result.ticketReceipt);
      setErrorMsg(result.error);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [initialRef]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupReference(refInput);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2 no-print">
        <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-[#11131C]">
          Verify Vote Receipt or Event Ticket
        </h1>
        <p className="text-sm text-[#575B70] max-w-xl">
          Enter a vote reference (<code className="font-mono font-bold text-[#11131C]">TV-...</code>) or ticket reference (<code className="font-mono font-bold text-[#11131C]">TT-...</code>) to check payment confirmation, audit hash, and pass codes.
        </p>
      </div>

      <form
        onSubmit={handleVerify}
        className="bg-white p-4 rounded-2xl border border-[#E2E0D8] flex flex-col sm:flex-row gap-3 no-print"
      >
        <div className="relative flex-1">
          <input
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder="TV-... or TT-... reference"
            aria-label="Order or ticket reference"
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
          />
          <Search className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3.5" />
        </div>
        <button
          type="submit"
          disabled={loading || !refInput.trim()}
          className="px-6 py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] shadow-md shadow-[#2E269E]/20 disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Checking..." : "Verify Reference"}
        </button>
      </form>

      {loading && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-10 text-center space-y-3 shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-[#2E269E] mx-auto" />
          <p className="text-sm font-semibold text-[#11131C]">
            Verifying payment with Paystack &amp; audit ledger...
          </p>
        </div>
      )}

      {!loading && errorMsg && (
        <div className="bg-white rounded-2xl border border-[#C43232]/30 p-8 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-8 h-8 text-[#C43232] mx-auto" />
          <h2 className="font-heading font-bold text-lg text-[#11131C]">Reference Not Verified</h2>
          <p className="text-sm text-[#575B70]">{errorMsg}</p>
        </div>
      )}

      {!loading && !errorMsg && !receipt && !ticketReceipt && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-8 text-center space-y-2 text-sm text-[#575B70]">
          <p>
            Paste your vote (<code className="font-mono text-[#11131C]">TV-...</code>) or ticket (<code className="font-mono text-[#11131C]">TT-...</code>) reference above to inspect your verified receipt or digital ticket passes.
          </p>
          <p className="text-xs">
            Lost your reference?{" "}
            <Link href="/me" className="font-semibold text-[#2E269E] hover:underline">
              Look up all past orders by phone number →
            </Link>
          </p>
        </div>
      )}

      {!loading && ticketReceipt && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] shadow-xl overflow-hidden">
          {ticketReceipt.status === "paid" ? (
            <div className="bg-[#0D8A5B] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Ticket className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Official Verified Event E-Ticket · Paid &amp; Issued
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {ticketReceipt.reference}
              </span>
            </div>
          ) : (
            <div className="bg-[#A36E0A] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Ticket Payment Status: {ticketReceipt.status.toUpperCase()}
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {ticketReceipt.reference}
              </span>
            </div>
          )}

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid sm:grid-cols-2 gap-6">
              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">Event &amp; Venue</span>
                <p className="font-heading font-extrabold text-lg text-[#11131C]">{ticketReceipt.eventName}</p>
                {ticketReceipt.venue ? <p className="text-xs text-[#575B70]">{ticketReceipt.venue}</p> : null}
                {(() => {
                  const maps = resolveGoogleMapsConfig({
                    venue: ticketReceipt.venue,
                    venueMapUrl: ticketReceipt.venueMapUrl,
                  });
                  if (!maps) return null;
                  return (
                    <a
                      href={maps.directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2E269E] hover:underline pt-1"
                    >
                      Open Venue in Google Maps →
                    </a>
                  );
                })()}
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">Ticket Holder</span>
                <p className="font-heading font-bold text-base text-[#11131C]">{ticketReceipt.buyerName}</p>
                <p className="text-xs text-[#2E269E] font-bold">
                  {ticketReceipt.tierName} × {ticketReceipt.quantity}
                </p>
              </div>
            </div>

            {ticketReceipt.passes.length > 0 ? (
              <div className="space-y-2.5">
                <span className="text-xs font-bold uppercase text-[#2E269E]">
                  Digital Gate Pass Codes (Present at Venue Entrance)
                </span>
                <div className="grid sm:grid-cols-2 gap-3">
                  {ticketReceipt.passes.map((p) => {
                    const isUsed = p.status === "checked_in";
                    const isInaccessible = p.status !== "valid";
                    const maskedCode =
                      p.ticketCode.length > 6
                        ? `${p.ticketCode.slice(0, 3)}••••••${p.ticketCode.slice(-2)}`
                        : "••••••";

                    return (
                      <div
                        key={p.id}
                        className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                          isInaccessible
                            ? "bg-[#1C1F2A]/85 text-white/75 border-white/10 opacity-80"
                            : "bg-[#11131C] text-white border-white/15"
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <span className="text-[10px] uppercase text-[#EAB338] font-bold block">
                            {ticketReceipt.tierName}
                          </span>
                          <span
                            className={`font-mono font-extrabold text-sm block break-all ${
                              isInaccessible ? "line-through text-white/45 select-none" : "text-white"
                            }`}
                          >
                            {isInaccessible ? maskedCode : p.ticketCode}
                          </span>
                          <span className="text-[11px] text-white/70 block truncate">{p.holderName}</span>
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              p.status === "valid"
                                ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                : isUsed
                                ? "bg-[#FDF5E2] text-[#A36E0A]"
                                : "bg-[#C43232] text-white"
                            }`}
                          >
                            {p.status === "valid"
                              ? "VALID PASS"
                              : isUsed
                              ? "USED · INACCESSIBLE"
                              : p.status.replace(/_/g, " ")}
                          </span>
                          {isUsed && p.checkedInAt ? (
                            <span className="text-[10px] text-white/55 block">
                              Scanned {new Date(p.checkedInAt).toLocaleString()}
                            </span>
                          ) : null}
                        </div>
                        {isInaccessible ? (
                          <div
                            aria-label="Ticket used and inaccessible"
                            className="w-24 h-24 rounded-xl bg-white/5 border border-white/15 flex flex-col items-center justify-center gap-1 shrink-0 text-center px-2"
                          >
                            <Lock className="w-5 h-5 text-[#EAB338]" />
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-white/75">
                              {isUsed ? "USED PASS" : "VOID PASS"}
                            </span>
                          </div>
                        ) : (
                          <Image
                            src={`/api/v1/tickets/qr?code=${encodeURIComponent(p.ticketCode)}`}
                            alt={`QR code for ${p.ticketCode}`}
                            width={96}
                            height={96}
                            unoptimized
                            className="w-24 h-24 rounded-xl bg-white p-1 shrink-0"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="pt-5 border-t border-[#E2E0D8] space-y-2 text-xs text-[#575B70]">
              <div className="flex justify-between">
                <span>Total Paid</span>
                <span className="font-mono font-bold text-[#11131C]">
                  {fmtGhs(ticketReceipt.totalAmountMinor, ticketReceipt.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Payment Timestamp</span>
                <span className="font-mono text-[#11131C]">
                  {fmtUtc(ticketReceipt.paidAt ?? ticketReceipt.createdAt)}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3 no-print">
              <Link
                href="/tickets"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Event Tickets
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                {ticketReceipt.status !== "paid" ? (
                  <button
                    type="button"
                    onClick={() => void lookupReference(ticketReceipt.reference)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-check Status
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Ticket
                </button>
                <a
                  href={`/api/v1/receipts/pdf?ref=${encodeURIComponent(ticketReceipt.reference)}`}
                  download
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF E-Ticket
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {!loading && receipt && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] shadow-xl overflow-hidden">
          {receipt.status === "credited" ? (
            <div className="bg-[#0D8A5B] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Official Verified Vote Receipt · Credited to Ledger
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {receipt.reference}
              </span>
            </div>
          ) : receipt.status === "paid_uncredited" ? (
            <div className="bg-[#C43232] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Paid Uncredited · Queued for Paystack Reversal (ND-01)
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {receipt.reference}
              </span>
            </div>
          ) : receipt.status === "refunded" ? (
            <div className="bg-[#2E269E] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Refund Processed · Reversed to Original Payment Method
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {receipt.reference}
              </span>
            </div>
          ) : (
            <div className="bg-[#A36E0A] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Payment Status: {receipt.status.replace(/_/g, " ").toUpperCase()}
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {receipt.reference}
              </span>
            </div>
          )}

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid sm:grid-cols-2 gap-6">
              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">Contestant</span>
                <p className="font-heading font-extrabold text-lg text-[#11131C]">
                  {receipt.contestantName}{" "}
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#ECEBFF] text-[#2E269E]">
                    {receipt.contestantCode}
                  </span>
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">Competition &amp; Category</span>
                <p className="font-semibold text-sm text-[#11131C]">{receipt.eventName}</p>
                <p className="text-xs text-[#575B70]">{receipt.categoryName}</p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">
                  {receipt.status === "credited" ? "Whole Votes Credited" : "Requested Votes"}
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#2E269E]">
                  {receipt.status === "credited" ? `+${receipt.votes}` : receipt.votes} Votes
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#575B70]">Amount Breakdown ({receipt.currency})</span>
                <p className="font-bold text-sm text-[#11131C]">
                  Total: {fmtGhs(receipt.totalAmountMinor, receipt.currency)}
                </p>
                <p className="text-xs text-[#575B70]">
                  Base Vote: {fmtGhs(receipt.baseAmountMinor, receipt.currency)} · Surcharge:{" "}
                  {fmtGhs(receipt.surchargeMinor, receipt.currency)}
                </p>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E2E0D8] space-y-2 text-xs text-[#575B70]">
              <div className="flex justify-between">
                <span>Payment Channel</span>
                <span className="font-semibold text-[#11131C]">{receipt.channel}</span>
              </div>
              <div className="flex justify-between">
                <span>{receipt.creditedAt ? "Credited At" : "Created At"}</span>
                <span className="font-mono text-[#11131C]">
                  {fmtUtc(receipt.creditedAt ?? receipt.createdAt)}
                </span>
              </div>
              {receipt.auditHash ? (
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pt-2">
                  <span className="flex items-center gap-1 font-semibold text-[#0D8A5B]">
                    <Lock className="w-3.5 h-3.5" /> Ledger Audit Hash (#{receipt.ledgerId})
                  </span>
                  <span className="font-mono text-[11px] text-[#11131C] break-all">
                    {receipt.auditHash}
                  </span>
                </div>
              ) : null}
            </div>

            {receipt.status === "paid_uncredited" && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                <p className="font-bold">Why were these votes not credited?</p>
                <p>
                  Paystack confirmed this payment after voting closed, paused, or outside the 180-second grace window (ND-01). To protect competition integrity, late votes are never injected into closed results — your full payment is queued for reversal via Paystack back to your original MoMo wallet or card.
                </p>
              </div>
            )}

            {receipt.status === "refunded" && (
              <div className="p-4 rounded-xl bg-[#ECEBFF] border border-[#2E269E]/20 text-xs text-[#11131C] space-y-1">
                <p className="font-bold text-[#2E269E]">Reversal Completed</p>
                <p>
                  This uncredited payment has been reversed via Paystack to your original Mobile Money wallet or bank card. Depending on your network or bank, funds reflect within 24–72 hours.
                </p>
              </div>
            )}

            {(receipt.status === "pending" ||
              receipt.status === "payment_initiated" ||
              receipt.status === "expired" ||
              receipt.status === "failed") && (
              <div className="p-4 rounded-xl bg-[#FDF5E2] border border-[#EAB338]/40 text-xs text-[#57410A] space-y-1.5">
                <p className="font-bold text-[#11131C]">
                  {receipt.paystackStatus === "failed" ||
                  receipt.paystackStatus === "abandoned" ||
                  receipt.status === "failed" ||
                  receipt.status === "expired"
                    ? "Payment not received by Paystack — were you debited?"
                    : "Awaiting confirmation from Paystack"}
                </p>
                <p>
                  {receipt.paystackStatus === "failed" ||
                  receipt.paystackStatus === "abandoned" ||
                  receipt.status === "failed" ||
                  receipt.status === "expired"
                    ? "Our payment processor (Paystack) did not receive funds for this reference. If your Mobile Money wallet or bank was debited due to a network timeout, your network (MTN MoMo, Telecel Cash, AT Money, or bank) automatically reverses unconfirmed debits within 24–72 hours (up to 7 business days). Click Re-check Status below to re-verify, or contact support with this reference and your MoMo Transaction ID."
                    : "If you just approved the Mobile Money prompt, wait a few seconds and click Re-check Status. If Paystack confirms the payment while voting is open, your votes will credit automatically."}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3 no-print">
              <Link
                href={`/competitions/${receipt.eventSlug}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {receipt.eventName}
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                {(receipt.status === "pending" ||
                  receipt.status === "payment_initiated" ||
                  receipt.status === "expired" ||
                  receipt.status === "failed") && (
                  <button
                    type="button"
                    onClick={() => void lookupReference(receipt.reference)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-check Status
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
                <a
                  href={`/api/v1/receipts/pdf?ref=${encodeURIComponent(receipt.reference)}`}
                  download
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF Receipt
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VerifyReceiptWithParams() {
  const searchParams = useSearchParams();
  const initialRef = (
    searchParams.get("ref") ||
    searchParams.get("reference") ||
    searchParams.get("trxref") ||
    ""
  ).trim();
  return <VerifyReceiptContent key={initialRef} initialRef={initialRef} />;
}

export default function VerifyReceiptPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 py-12">
        <Suspense
          fallback={
            <div className="max-w-3xl mx-auto px-4 py-12 text-center text-sm text-[#575B70]">
              Loading receipt verifier...
            </div>
          }
        >
          <VerifyReceiptWithParams />
        </Suspense>
      </main>
    </div>
  );
}
