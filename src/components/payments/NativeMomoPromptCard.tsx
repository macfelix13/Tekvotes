"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Smartphone,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  KeyRound,
  Clock,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { fetchWithTimeout, isTimeoutError } from "@/lib/client-idempotency";

const AUTO_POLL_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes

function getNextPollDelayMs(elapsedMs: number): number {
  if (elapsedMs < 30_000) return 3000; // Fast 3s checks during first 30s
  if (elapsedMs < 90_000) return 5000; // 5s checks up to 90s
  return 8000; // 8s checks up to 3m cap
}

interface NativeMomoPromptCardProps {
  kind: "vote" | "ticket";
  reference: string;
  phone: string;
  providerLabel: string;
  amountFormatted: string;
  summaryLine: string;
  initialStatus: string;
  initialDisplayText: string;
  onRetry?: () => void;
}

export function NativeMomoPromptCard({
  kind,
  reference,
  phone,
  providerLabel,
  amountFormatted,
  summaryLine,
  initialStatus,
  initialDisplayText,
  onRetry,
}: NativeMomoPromptCardProps) {
  const router = useRouter();
  const [chargeStatus, setChargeStatus] = useState(initialStatus);
  const [displayText, setDisplayText] = useState(initialDisplayText);
  const [otp, setOtp] = useState("");
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [terminalFailure, setTerminalFailure] = useState<string | null>(null);

  const verifyUrl = `/verify?ref=${encodeURIComponent(reference)}`;

  const checkOrderStatus = useCallback(
    async (mode: "poll" | "verify" = "poll") => {
      try {
        const baseEndpoint =
          kind === "vote"
            ? `/api/v1/voting/orders/${encodeURIComponent(reference)}`
            : `/api/v1/tickets/orders/${encodeURIComponent(reference)}`;
        const endpoint = mode === "poll" ? `${baseEndpoint}?poll=1` : `${baseEndpoint}?verify=1`;
        const res = await fetchWithTimeout(
          endpoint,
          { cache: "no-store" },
          mode === "verify" ? 15000 : 10000,
        );
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      const status = String(
        (kind === "vote" ? data?.receipt?.status : data?.ticketReceipt?.status) ?? "",
      ).toLowerCase();

      if (status === "credited" || status === "paid" || status === "paid_uncredited") {
        setConfirmed(true);
        setTimedOut(false);
        setTerminalFailure(null);
        setTimeout(() => {
          router.push(verifyUrl);
        }, 700);
        return true;
      }

      if (
        status === "failed" ||
        status === "expired" ||
        status === "cancelled" ||
        status === "reversed"
      ) {
        setTerminalFailure(status);
        return true;
      }

      return false;
    } catch {
      return false;
    }
    },
    [kind, reference, router, verifyUrl],
  );

  useEffect(() => {
    if (confirmed || timedOut || terminalFailure) return;
    let cancelled = false;
    let pollCount = 0;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();

    const scheduleNext = () => {
      if (cancelled) return;
      const elapsed = Date.now() - startedAt;
      if (elapsed >= AUTO_POLL_TIMEOUT_MS) {
        setTimedOut(true);
        return;
      }
      const delay = pollCount === 0 ? 1500 : getNextPollDelayMs(elapsed);
      timeoutHandle = setTimeout(async () => {
        if (cancelled) return;
        pollCount += 1;
        // Every 5th background poll (~18-25s), allow a live Paystack fallback verify
        // in case webhook delivery is delayed during peak telco traffic
        const mode: "poll" | "verify" = pollCount % 5 === 0 ? "verify" : "poll";
        const done = await checkOrderStatus(mode);
        if (!done && !cancelled) {
          scheduleNext();
        }
      }, delay);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timeoutHandle) clearTimeout(timeoutHandle);
    };
  }, [confirmed, timedOut, terminalFailure, checkOrderStatus]);

  const handleSubmitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) return;
    setOtpSubmitting(true);
    setOtpError("");
    try {
      const res = await fetchWithTimeout(
        "/api/v1/payments/submit-otp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference, otp: otp.trim() }),
        },
        25000,
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setOtpError(data?.message || "Invalid OTP. Please check the SMS and try again.");
        return;
      }
      setChargeStatus(String(data?.status ?? "pending"));
      setDisplayText(
        String(
          data?.displayText ??
            "OTP verified. Approve the MoMo prompt on your phone if requested.",
        ),
      );
      setOtp("");
      setTimedOut(false);
      await checkOrderStatus("verify");
    } catch (err) {
      setOtpError(
        isTimeoutError(err)
          ? "Connection timed out verifying OTP. Tap Submit OTP to try again."
          : "Network error verifying OTP. Try again.",
      );
    } finally {
      setOtpSubmitting(false);
    }
  };

  if (confirmed) {
    return (
      <div className="py-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-[#E6F6EF] text-[#0D8A5B] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div>
          <h3 className="font-heading font-extrabold text-xl text-[#11131C]">
            Payment Confirmed
          </h3>
          <p className="text-sm text-[#575B70] mt-1">
            {kind === "vote"
              ? "Your votes have been credited. Opening your verified receipt..."
              : "Your e-ticket passes are ready. Opening your digital pass..."}
          </p>
        </div>
        <Link
          href={verifyUrl}
          className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#0D8A5B] text-white text-sm font-bold hover:bg-[#0B754E]"
        >
          View Official Receipt
        </Link>
      </div>
    );
  }

  return (
    <div className="py-4 text-center space-y-4">
      <div
        className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
          terminalFailure
            ? "bg-[#FDECEC] text-[#C43232]"
            : timedOut
              ? "bg-[#FDF5E2] text-[#A36E0A]"
              : "bg-[#ECEBFF] text-[#2E269E]"
        }`}
      >
        {terminalFailure ? (
          <AlertCircle className="w-7 h-7" />
        ) : timedOut ? (
          <Clock className="w-7 h-7" />
        ) : (
          <Smartphone className="w-7 h-7" />
        )}
      </div>

      <div className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
          {providerLabel} · {phone}
        </span>
        <h3 className="font-heading font-extrabold text-xl text-[#11131C]">
          {terminalFailure
            ? "Mobile Money Prompt Declined or Expired"
            : timedOut
              ? "Still Waiting for MoMo Approval?"
              : "Approve Payment on Your Phone"}
        </h3>
        <p className="text-xs sm:text-sm text-[#575B70] max-w-sm mx-auto leading-relaxed">
          {terminalFailure
            ? "This payment attempt did not complete. No votes or tickets were charged — you can start a fresh prompt below."
            : timedOut
              ? "Automatic checking paused after 3 minutes. If you already entered your PIN, tap Check Now — late approvals are still credited automatically via webhook & SMS/email receipt."
              : displayText ||
                `A Mobile Money prompt for ${amountFormatted} has been sent to ${phone}. Enter your MoMo PIN to confirm.`}
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] text-left text-xs space-y-2 max-w-sm mx-auto">
        <div className="flex justify-between gap-2">
          <span className="text-[#575B70]">Reference</span>
          <span className="font-mono font-bold text-[#11131C]">{reference}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#575B70]">Order</span>
          <span className="font-bold text-[#11131C] text-right">{summaryLine}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#575B70]">Total Amount</span>
          <span className="font-mono font-extrabold text-[#2E269E]">{amountFormatted}</span>
        </div>
      </div>

      {chargeStatus === "send_otp" && !terminalFailure ? (
        <form onSubmit={handleSubmitOtp} className="max-w-sm mx-auto space-y-2.5 text-left">
          <label className="block text-xs font-bold uppercase text-[#575B70]">
            Enter SMS / Voucher OTP
          </label>
          {otpError ? (
            <p className="text-xs font-semibold text-[#C43232] bg-[#C43232]/10 rounded-lg px-3 py-2">
              {otpError}
            </p>
          ) : null}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                inputMode="numeric"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter OTP code"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-sm font-bold text-[#11131C]"
              />
              <KeyRound className="w-4 h-4 text-[#575B70] absolute left-3 top-3" />
            </div>
            <button
              type="submit"
              disabled={otpSubmitting}
              className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
            >
              {otpSubmitting ? "Verifying..." : "Submit OTP"}
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-col items-center gap-2.5 pt-1">
        {!timedOut && !terminalFailure ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2E269E]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Waiting for confirmation...</span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {!terminalFailure ? (
            <button
              type="button"
              disabled={checkingNow}
              onClick={async () => {
                setCheckingNow(true);
                const done = await checkOrderStatus("verify");
                setCheckingNow(false);
                if (!done && timedOut) {
                  // Resume another 3-minute polling window if user requested re-check
                  setTimedOut(false);
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
            >
              {checkingNow ? "Checking..." : "I Have Approved — Check Now"}
            </button>
          ) : null}

          {(timedOut || terminalFailure) && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-bold hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again / New Prompt</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#575B70]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#0D8A5B]" />
        <span>Encrypted Mobile Money checkout</span>
      </div>
    </div>
  );
}
