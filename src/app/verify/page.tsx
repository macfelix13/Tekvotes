"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Navbar } from "@/components/navigation/Navbar";
import {
  ShieldCheck,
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
      <div className="text-center space-y-2 no-print">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E8E5FD] text-[#4B35E0] text-xs font-bold uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" /> Public Vote &amp; Ticket Verifier
        </div>
        <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-[#0E1030]">
          Verify Vote Receipt or Event Ticket
        </h1>
        <p className="text-sm text-[#5B5F85] max-w-xl mx-auto">
          Enter your vote reference (<code className="font-mono font-bold text-[#0E1030]">TV-...</code>) or ticket reference (<code className="font-mono font-bold text-[#0E1030]">TT-...</code>) to inspect payment confirmation and pass codes.
        </p>
      </div>

      <form
        onSubmit={handleVerify}
        className="bg-white p-4 rounded-2xl border border-[#D9DBEA] shadow-md flex flex-col sm:flex-row gap-3 no-print"
      >
        <div className="relative flex-1">
          <input
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder="Enter TV-... or TT-... reference..."
            aria-label="Order or ticket reference"
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] font-mono text-sm text-[#0E1030] focus:outline-none focus:ring-2 focus:ring-[#4B35E0]"
          />
          <Search className="w-4 h-4 text-[#5B5F85] absolute left-3.5 top-3.5" />
        </div>
        <button
          type="submit"
          disabled={loading || !refInput.trim()}
          className="px-6 py-3 rounded-xl bg-[#4B35E0] text-white font-semibold text-sm hover:bg-[#3B28B8] shadow-md shadow-[#4B35E0]/20 disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Checking..." : "Verify Reference"}
        </button>
      </form>

      {loading && (
        <div className="bg-white rounded-3xl border border-[#D9DBEA] p-10 text-center space-y-3 shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-[#4B35E0] mx-auto" />
          <p className="text-sm font-semibold text-[#0E1030]">
            Verifying payment with Paystack &amp; audit ledger...
          </p>
        </div>
      )}

      {!loading && errorMsg && (
        <div className="bg-white rounded-3xl border border-[#D13A3A]/30 p-8 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-8 h-8 text-[#D13A3A] mx-auto" />
          <h2 className="font-heading font-bold text-lg text-[#0E1030]">Reference Not Verified</h2>
          <p className="text-sm text-[#5B5F85]">{errorMsg}</p>
        </div>
      )}

      {!loading && !errorMsg && !receipt && !ticketReceipt && (
        <div className="bg-white rounded-3xl border border-[#D9DBEA] p-8 text-center text-sm text-[#5B5F85]">
          Paste your vote (<code className="font-mono">TV-...</code>) or ticket (<code className="font-mono">TT-...</code>) reference above to inspect your verified receipt or digital ticket passes.
        </div>
      )}

      {!loading && ticketReceipt && (
        <div className="bg-white rounded-3xl border border-[#D9DBEA] shadow-xl overflow-hidden">
          {ticketReceipt.status === "paid" ? (
            <div className="bg-[#0F9D6B] text-white px-6 py-4 flex items-center justify-between gap-2">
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
            <div className="bg-[#C77700] text-white px-6 py-4 flex items-center justify-between gap-2">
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
                <span className="text-xs text-[#5B5F85]">Event &amp; Venue</span>
                <p className="font-heading font-extrabold text-lg text-[#0E1030]">{ticketReceipt.eventName}</p>
                {ticketReceipt.venue ? <p className="text-xs text-[#5B5F85]">{ticketReceipt.venue}</p> : null}
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#5B5F85]">Ticket Holder</span>
                <p className="font-heading font-bold text-base text-[#0E1030]">{ticketReceipt.buyerName}</p>
                <p className="text-xs text-[#4B35E0] font-bold">
                  {ticketReceipt.tierName} × {ticketReceipt.quantity}
                </p>
              </div>
            </div>

            {ticketReceipt.passes.length > 0 ? (
              <div className="space-y-2.5">
                <span className="text-xs font-bold uppercase text-[#4B35E0]">
                  Digital Gate Pass Codes (Present at Venue Entrance)
                </span>
                <div className="grid sm:grid-cols-2 gap-3">
                  {ticketReceipt.passes.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-2xl bg-[#0E1030] text-white border border-white/15 flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <span className="text-[10px] uppercase text-[#F2A900] font-bold block">
                          {ticketReceipt.tierName}
                        </span>
                        <span className="font-mono font-extrabold text-sm text-white block break-all">
                          {p.ticketCode}
                        </span>
                        <span className="text-[11px] text-white/70 block truncate">{p.holderName}</span>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            p.status === "valid"
                              ? "bg-[#E6F8F0] text-[#0F9D6B]"
                              : p.status === "checked_in"
                              ? "bg-[#FDF3D6] text-[#C77700]"
                              : "bg-[#D13A3A] text-white"
                          }`}
                        >
                          {p.status === "valid" ? "VALID PASS" : p.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <Image
                        src={`/api/v1/tickets/qr?code=${encodeURIComponent(p.ticketCode)}`}
                        alt={`QR code for ${p.ticketCode}`}
                        width={96}
                        height={96}
                        unoptimized
                        className="w-24 h-24 rounded-xl bg-white p-1 shrink-0"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="pt-5 border-t border-[#D9DBEA] space-y-2 text-xs text-[#5B5F85]">
              <div className="flex justify-between">
                <span>Total Paid</span>
                <span className="font-mono font-bold text-[#0E1030]">
                  {fmtGhs(ticketReceipt.totalAmountMinor, ticketReceipt.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Payment Timestamp</span>
                <span className="font-mono text-[#0E1030]">
                  {fmtUtc(ticketReceipt.paidAt ?? ticketReceipt.createdAt)}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#D9DBEA] flex flex-wrap items-center justify-between gap-3 no-print">
              <Link
                href="/tickets"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B35E0] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Event Tickets
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                {ticketReceipt.status !== "paid" ? (
                  <button
                    type="button"
                    onClick={() => void lookupReference(ticketReceipt.reference)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-xs font-bold text-[#0E1030] hover:border-[#4B35E0] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-check Status
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-xs font-bold text-[#0E1030] hover:border-[#4B35E0] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Ticket
                </button>
                <a
                  href={`/api/v1/receipts/pdf?ref=${encodeURIComponent(ticketReceipt.reference)}`}
                  download
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4B35E0] text-white text-xs font-bold hover:bg-[#3B28B8] shadow-sm"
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
        <div className="bg-white rounded-3xl border border-[#D9DBEA] shadow-xl overflow-hidden">
          {receipt.status === "credited" ? (
            <div className="bg-[#0F9D6B] text-white px-6 py-4 flex items-center justify-between gap-2">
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
            <div className="bg-[#D13A3A] text-white px-6 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span className="font-heading font-bold text-sm">
                  Paid Uncredited · Queued for Post-Close Refund Review (ND-01)
                </span>
              </div>
              <span className="font-mono text-xs bg-white/20 px-2.5 py-1 rounded-md font-bold">
                {receipt.reference}
              </span>
            </div>
          ) : (
            <div className="bg-[#C77700] text-white px-6 py-4 flex items-center justify-between gap-2">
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
                <span className="text-xs text-[#5B5F85]">Contestant</span>
                <p className="font-heading font-extrabold text-lg text-[#0E1030]">
                  {receipt.contestantName}{" "}
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#E8E5FD] text-[#4B35E0]">
                    {receipt.contestantCode}
                  </span>
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#5B5F85]">Competition &amp; Category</span>
                <p className="font-semibold text-sm text-[#0E1030]">{receipt.eventName}</p>
                <p className="text-xs text-[#5B5F85]">{receipt.categoryName}</p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#5B5F85]">
                  {receipt.status === "credited" ? "Whole Votes Credited" : "Requested Votes"}
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#4B35E0]">
                  {receipt.status === "credited" ? `+${receipt.votes}` : receipt.votes} Votes
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#5B5F85]">Amount Breakdown ({receipt.currency})</span>
                <p className="font-bold text-sm text-[#0E1030]">
                  Total: {fmtGhs(receipt.totalAmountMinor, receipt.currency)}
                </p>
                <p className="text-xs text-[#5B5F85]">
                  Base Vote: {fmtGhs(receipt.baseAmountMinor, receipt.currency)} · Surcharge:{" "}
                  {fmtGhs(receipt.surchargeMinor, receipt.currency)}
                </p>
              </div>
            </div>

            <div className="pt-5 border-t border-[#D9DBEA] space-y-2 text-xs text-[#5B5F85]">
              <div className="flex justify-between">
                <span>Payment Channel</span>
                <span className="font-semibold text-[#0E1030]">{receipt.channel}</span>
              </div>
              <div className="flex justify-between">
                <span>{receipt.creditedAt ? "Credited At" : "Created At"}</span>
                <span className="font-mono text-[#0E1030]">
                  {fmtUtc(receipt.creditedAt ?? receipt.createdAt)}
                </span>
              </div>
              {receipt.auditHash ? (
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pt-2">
                  <span className="flex items-center gap-1 font-semibold text-[#0F9D6B]">
                    <Lock className="w-3.5 h-3.5" /> Ledger Audit Hash (#{receipt.ledgerId})
                  </span>
                  <span className="font-mono text-[11px] text-[#0E1030] break-all">
                    {receipt.auditHash}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="pt-4 border-t border-[#D9DBEA] flex flex-wrap items-center justify-between gap-3 no-print">
              <Link
                href={`/competitions/${receipt.eventSlug}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B35E0] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {receipt.eventName}
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                {(receipt.status === "pending" || receipt.status === "payment_initiated") && (
                  <button
                    type="button"
                    onClick={() => void lookupReference(receipt.reference)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-xs font-bold text-[#0E1030] hover:border-[#4B35E0] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-check Status
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-xs font-bold text-[#0E1030] hover:border-[#4B35E0] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
                <a
                  href={`/api/v1/receipts/pdf?ref=${encodeURIComponent(receipt.reference)}`}
                  download
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4B35E0] text-white text-xs font-bold hover:bg-[#3B28B8] shadow-sm"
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
    <div className="min-h-screen flex flex-col bg-[#F6F7FC]">
      <Navbar />
      <main className="flex-1 py-12">
        <Suspense
          fallback={
            <div className="max-w-3xl mx-auto px-4 py-12 text-center text-sm text-[#5B5F85]">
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
