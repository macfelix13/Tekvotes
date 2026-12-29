import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  computeAuditHash,
  fulfillPaystackOrderByReference,
  type ReceiptRecord,
} from "@/lib/paystack";

export const maxDuration = 30;

const REF_PATTERN = /^[A-Z0-9-]{4,64}$/;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  const { reference } = await context.params;
  const cleaned = reference.trim().toUpperCase();

  if (!REF_PATTERN.test(cleaned)) {
    return NextResponse.json(
      { error: "INVALID_REFERENCE", message: "Invalid receipt reference format." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const isPollOnly = req.nextUrl.searchParams.get("poll") === "1";

  if (isPollOnly) {
    // DB-only lightweight poll: allow shared auditorium Wi-Fi / mobile CGNAT IPs cleanly
    const [refLimit, ipCeiling] = await Promise.all([
      checkRateLimit(`vote-poll:${ip}:${cleaned}`, 40, 60),
      checkRateLimit(`vote-poll-ip:${ip}`, 600, 60),
    ]);
    if (!refLimit.allowed) return rateLimitResponse(refLimit.retryAfterSeconds);
    if (!ipCeiling.allowed) return rateLimitResponse(ipCeiling.retryAfterSeconds);
  } else {
    const limit = await checkRateLimit(`vote-lookup:ip:${ip}`, 120, 60);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }
  }

  const supabase = createAdminClient();
  const { data: initialData, error: initErr } = await supabase.rpc("app_get_receipt_by_reference", {
    p_reference: cleaned,
  });

  if (initErr) {
    console.error("Receipt lookup error:", initErr.message);
    return NextResponse.json({ error: "LOOKUP_FAILED", message: "Failed to query receipt." }, { status: 500 });
  }

  let receipt = initialData as ReceiptRecord | null;
  if (!receipt) {
    return NextResponse.json(
      { error: "RECEIPT_NOT_FOUND", message: "No voting order found for that reference." },
      { status: 404 }
    );
  }

  // Only call outbound Paystack /transaction/verify when not a routine DB-only poll,
  // and throttle live Paystack verifies per reference to prevent Paystack 429 storms at peak hour.
  // Also allow re-checking expired/failed orders so late-confirmed network debits reconcile cleanly
  // (crediting if open/grace window, or queueing as paid_uncredited for Paystack reversal if closed).
  let paystackStatus: string | null = null;
  if (
    !isPollOnly &&
    (receipt.status === "pending" ||
      receipt.status === "payment_initiated" ||
      receipt.status === "expired" ||
      receipt.status === "failed")
  ) {
    const verifyBudget = await checkRateLimit(`paystack-verify:${receipt.reference}`, 8, 60);
    if (verifyBudget.allowed) {
      try {
        const result = await fulfillPaystackOrderByReference(receipt.reference);
        if (result.found && result.paystackStatus) {
          paystackStatus = result.paystackStatus;
        }
        const { data: refreshed } = await supabase.rpc("app_get_receipt_by_reference", {
          p_reference: receipt.reference,
        });
        if (refreshed) {
          receipt = refreshed as ReceiptRecord;
        }
      } catch (err) {
        // Transient Paystack error or amount mismatch — keep returning current DB state safely
        console.warn("Paystack verify on receipt lookup:", err instanceof Error ? err.message : err);
      }
    }
  }

  return NextResponse.json({
    receipt: {
      ...receipt,
      paystackStatus,
      auditHash: computeAuditHash(receipt),
    },
  });
}
