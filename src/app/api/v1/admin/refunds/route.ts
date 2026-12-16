import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/auth";
import { withIdempotency } from "@/lib/idempotency";
import { createAdminClient } from "@/lib/supabase/server";
import { getPaystackSecretKey } from "@/lib/paystack";

export const maxDuration = 30;

const ExecuteRefundSchema = z.object({
  orderId: z.string().uuid("Invalid voting order ID"),
  reason: z.string().trim().max(240).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ExecuteRefundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid refund request." },
      { status: 400 }
    );
  }

  const { orderId, reason } = parsed.data;
  const cleanReason = reason?.trim() || "Post-close uncredited late payment refund (ND-01)";

  return withIdempotency(
    req,
    {
      scope: "admin_refund",
      payload: { orderId, reason: cleanReason },
      fallbackKey: orderId,
    },
    async () => {
      const admin = createAdminClient();
  const { data: order, error: ordErr } = await admin
    .from("voting_orders")
    .select("id, reference, status, snapshot_amount_minor, snapshot_currency")
    .eq("id", orderId)
    .maybeSingle();

  if (ordErr || !order) {
    return NextResponse.json(
      { error: "ORDER_NOT_FOUND", message: "Voting order not found." },
      { status: 404 }
    );
  }

  if (order.status !== "paid_uncredited") {
    return NextResponse.json(
      {
        error: "INVALID_STATUS",
        message: `Only paid_uncredited orders can be refunded here (current status: ${order.status}).`,
      },
      { status: 409 }
    );
  }

  let paystackRefundId = "";
  try {
    const secret = getPaystackSecretKey();
    const psRes = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transaction: String(order.reference),
        amount: Number(order.snapshot_amount_minor),
        currency: String(order.snapshot_currency || "GHS"),
        customer_note: "TekVotes late vote payment refund",
        merchant_note: cleanReason,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const psPayload = await psRes.json().catch(() => null);
    if (!psRes.ok || !psPayload?.status) {
      return NextResponse.json(
        {
          error: "PAYSTACK_REFUND_FAILED",
          message: psPayload?.message || `Paystack refund failed (${psRes.status}).`,
        },
        { status: 502 }
      );
    }

    paystackRefundId = String(psPayload?.data?.id ?? psPayload?.data?.transaction?.reference ?? order.reference);
  } catch (err) {
    return NextResponse.json(
      {
        error: "PAYSTACK_NETWORK_ERROR",
        message: err instanceof Error ? err.message : "Could not reach Paystack Refund API.",
      },
      { status: 502 }
    );
  }

  const { data: recorded, error: recErr } = await admin.rpc("app_record_uncredited_refund", {
    p_actor: auth.user.id,
    p_order_id: order.id,
    p_provider_refund_id: paystackRefundId,
    p_reason: cleanReason,
  });

  if (recErr) {
    return NextResponse.json(
      {
        error: "RECORD_FAILED",
        message: `Paystack refund initiated (${paystackRefundId}), but DB recording failed: ${recErr.message}`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    providerRefundId: paystackRefundId,
    result: recorded,
  });
    },
  );
}
