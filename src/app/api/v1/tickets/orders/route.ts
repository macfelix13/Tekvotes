import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkBotProtection } from "@/lib/bot-protection";
import {
  chargePaystackMobileMoney,
  fulfillTicketOrderByReference,
  initializePaystackTransaction,
  sendTicketPassesEmail,
  type PaystackPaymentChannel,
} from "@/lib/paystack";
import { calculateProcessingFeeMinor } from "@/lib/pricing";
import { validateTicketPromoCode } from "@/lib/promo-codes";
import {
  detectGhanaMomoProvider,
  normalizeGhanaPhone,
  toLocalGhanaPhone,
} from "@/lib/phone";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { checkRequestBlocklist, recordThreatEvent } from "@/lib/security-shield";
import { withIdempotency } from "@/lib/idempotency";
import { getCanonicalAppOrigin } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const CreateTicketOrderSchema = z.object({
  tierId: z.string().uuid("Invalid ticket tier ID"),
  quantity: z.number().int().min(1).max(20),
  paymentMode: z.enum(["mobile_money", "card", "all"]).default("all"),
  buyerName: z.string().trim().min(2, "Enter your full name").max(120),
  buyerPhone: z.string().trim().max(20).optional().or(z.literal("")),
  buyerEmail: z.string().email("Enter a valid email address").optional().or(z.literal("")),
  promoCode: z.string().trim().max(32).optional().or(z.literal("")),
});

function generateTicketOrderRef(): string {
  const now = new Date();
  const y = String(now.getUTCFullYear()).slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = randomBytes(4).toString("hex").toUpperCase();
  return `TT-${y}${m}${d}-${rand}`;
}

export async function POST(req: NextRequest) {
  try {
    const bot = await checkBotProtection(req);
    if (bot.blocked && bot.response) return bot.response;

    const ip = getClientIp(req);
    // Shared venue Wi-Fi / Ghana mobile CGNAT ceiling (paired with strict per-buyer contact limit below)
    const limit = await checkRateLimit(`checkout:ip:${ip}`, 180, 60);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateTicketOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid ticket order." },
        { status: 400 }
      );
    }

    return withIdempotency(
      req,
      { scope: "ticket_order", payload: parsed.data },
      async () => {
        const { tierId, quantity, paymentMode, buyerName, buyerPhone, buyerEmail, promoCode } = parsed.data;
    const rawPhone = (buyerPhone || "").trim();
    const phoneE164 = rawPhone ? normalizeGhanaPhone(rawPhone) : null;
    if (paymentMode === "mobile_money" && !phoneE164) {
      return NextResponse.json(
        { error: "INVALID_PHONE", message: "Please enter a valid 10-digit Ghanaian mobile number (e.g. 0241234567)." },
        { status: 400 }
      );
    }
    if (rawPhone && !phoneE164) {
      return NextResponse.json(
        { error: "INVALID_PHONE", message: "Please enter a valid 10-digit Ghanaian mobile number (e.g. 0241234567)." },
        { status: 400 }
      );
    }
    const cleanBuyerEmail = (buyerEmail || "").trim().toLowerCase() || null;
    if (!phoneE164 && !cleanBuyerEmail) {
      return NextResponse.json(
        { error: "MISSING_CONTACT", message: "Please enter your email address for your e-ticket receipt." },
        { status: 400 }
      );
    }

    const contactKey = phoneE164 || cleanBuyerEmail!;
    const blockedResp = await checkRequestBlocklist(req, {
      phone: phoneE164,
      email: cleanBuyerEmail,
    });
    if (blockedResp) return blockedResp;

    const contactLimit = await checkRateLimit(`checkout:contact:${contactKey}`, 10, 60);
    if (!contactLimit.allowed) {
      await recordThreatEvent({
        eventKind: "velocity_anomaly",
        severity: "medium",
        route: "/api/v1/tickets/orders",
        ip,
        targetType: phoneE164 ? "phone" : "email",
        targetValue: contactKey,
        details: { tierId, quantity },
      });
      return rateLimitResponse(
        contactLimit.retryAfterSeconds,
        "Too many ticket payment prompts requested for this phone/email. Please wait a minute and try again.",
      );
    }

    const admin = createAdminClient();
    const { data: tier, error: tierErr } = await admin
      .from("event_ticket_tiers")
      .select("id, event_id, organization_id, name, price_minor, currency, capacity, sold_count, max_per_order, active")
      .eq("id", tierId)
      .maybeSingle();

    if (tierErr || !tier || !tier.active) {
      return NextResponse.json({ error: "TIER_NOT_FOUND", message: "This ticket tier is unavailable." }, { status: 404 });
    }

    if (quantity > Number(tier.max_per_order ?? 10)) {
      return NextResponse.json(
        { error: "MAX_PER_ORDER", message: `Maximum ${tier.max_per_order} tickets allowed per order.` },
        { status: 400 }
      );
    }

    if (tier.capacity != null && Number(tier.sold_count) + quantity > Number(tier.capacity)) {
      const remaining = Math.max(0, Number(tier.capacity) - Number(tier.sold_count));
      return NextResponse.json(
        { error: "SOLD_OUT", message: remaining === 0 ? "This ticket tier is sold out." : `Only ${remaining} ticket(s) remaining.` },
        { status: 409 }
      );
    }

    const { data: ev } = await admin
      .from("events")
      .select("id, name, approval_status, publication_status, commission_bps")
      .eq("id", tier.event_id)
      .maybeSingle();

    if (!ev || ev.publication_status !== "published" || ev.approval_status === "rejected" || ev.approval_status === "revoked") {
      return NextResponse.json({ error: "EVENT_UNAVAILABLE", message: "Event is not accepting ticket orders." }, { status: 409 });
    }

    const unitPriceMinor = Number(tier.price_minor);
    const originalBaseMinor = unitPriceMinor * quantity;
    let promoId: string | null = null;
    let appliedPromoCode: string | null = null;
    let discountMinor = 0;

    if (promoCode?.trim()) {
      const promoRes = await validateTicketPromoCode({
        admin,
        eventId: String(tier.event_id),
        rawCode: promoCode,
        baseAmountMinor: originalBaseMinor,
      });
      if (!promoRes.ok) {
        return NextResponse.json(
          { error: promoRes.code, message: promoRes.message },
          { status: 400 },
        );
      }
      promoId = promoRes.promoId;
      appliedPromoCode = promoRes.code;
      discountMinor = promoRes.discountMinor;
    }

    const baseAmountMinor = Math.max(0, originalBaseMinor - discountMinor);
    // 1.95% Paystack processing / handling fee paid by the ticket buyer
    const surchargeMinor = calculateProcessingFeeMinor(baseAmountMinor);
    const totalAmountMinor = baseAmountMinor + surchargeMinor;
    const reference = generateTicketOrderRef();
    const cleanEmail = cleanBuyerEmail;

    const { data: order, error: insErr } = await admin
      .from("ticket_orders")
      .insert({
        reference,
        organization_id: tier.organization_id,
        event_id: tier.event_id,
        tier_id: tier.id,
        buyer_name: buyerName,
        buyer_phone_e164: phoneE164,
        buyer_email: cleanEmail,
        quantity,
        unit_price_minor: unitPriceMinor,
        base_amount_minor: baseAmountMinor,
        surcharge_minor: surchargeMinor,
        total_amount_minor: totalAmountMinor,
        promo_code_id: promoId,
        promo_code: appliedPromoCode,
        discount_minor: discountMinor,
        currency: tier.currency || "GHS",
        commission_bps: Number(ev.commission_bps ?? 1000),
        status: "payment_initiated",
      })
      .select("id, reference, total_amount_minor, currency")
      .single();

    if (insErr || !order) {
      return NextResponse.json({ error: "ORDER_FAILED", message: insErr?.message || "Could not create ticket order." }, { status: 500 });
    }

    if (totalAmountMinor === 0) {
      const { error: freeErr } = await admin.rpc("app_process_ticket_payment_success", {
        p_ticket_order_id: order.id,
        p_provider_txn_id: `PROMO-${order.reference}`,
        p_provider_fee_minor: 0,
        p_channel: "promo_comp",
        p_raw_verification: { promoCode: appliedPromoCode, discountMinor },
      });
      if (freeErr) {
        await admin.from("ticket_orders").update({ status: "cancelled" }).eq("id", order.id);
        const errMsg = freeErr.message || "";
        if (errMsg.includes("SOLD_OUT")) {
          return NextResponse.json(
            { error: "SOLD_OUT", message: "This ticket tier just sold out." },
            { status: 409 },
          );
        }
        if (errMsg.includes("PROMO_EXHAUSTED")) {
          return NextResponse.json(
            { error: "PROMO_EXHAUSTED", message: "This promo code just reached its maximum usage limit." },
            { status: 409 },
          );
        }
        return NextResponse.json(
          { error: "PROMO_FULFILL_FAILED", message: "Could not issue complimentary promo ticket." },
          { status: 500 },
        );
      }
      await sendTicketPassesEmail(admin, String(order.id), String(order.reference)).catch((err) => {
        console.warn("Free promo ticket email failed:", err instanceof Error ? err.message : err);
      });
      return NextResponse.json(
        {
          flow: "free_promo",
          orderId: order.id,
          reference: order.reference,
          quantity,
          discountMinor,
          baseAmountMinor,
          surchargeMinor,
          totalAmountMinor,
          currency: order.currency,
        },
        { status: 201 },
      );
    }

    const origin = getCanonicalAppOrigin(req);
    const callbackUrl = `${origin}/verify?ref=${encodeURIComponent(order.reference)}`;
    const paystackEmail =
      cleanEmail || `ticket-${(phoneE164 || "guest").replace(/\D/g, "")}@voters.tekvotes.app`;

    if (paymentMode === "mobile_money" && phoneE164) {
      const momo = detectGhanaMomoProvider(phoneE164);
      const localPhone = toLocalGhanaPhone(phoneE164);
      try {
        const chargeRes = await chargePaystackMobileMoney({
          email: paystackEmail,
          amountMinor: Number(order.total_amount_minor),
          currency: String(order.currency),
          reference: order.reference,
          localPhone,
          provider: momo.provider,
          metadata: {
            ticketOrderId: order.id,
            tierId: tier.id,
            quantity,
            paymentMode: "mobile_money",
          },
        });

        if (chargeRes.status === "success") {
          await fulfillTicketOrderByReference(order.reference).catch(() => null);
        }

        return NextResponse.json(
          {
            flow: "momo_prompt",
            chargeStatus: chargeRes.status,
            displayText: chargeRes.displayText,
            phone: localPhone,
            providerLabel: momo.label,
            orderId: order.id,
            reference: order.reference,
            quantity,
            baseAmountMinor,
            surchargeMinor,
            totalAmountMinor,
            currency: order.currency,
          },
          { status: 201 }
        );
      } catch (directErr) {
        console.warn(
          "Direct ticket MoMo charge fallback to checkout URL:",
          directErr instanceof Error ? directErr.message : directErr
        );
      }
    }

    const paystackChannels: PaystackPaymentChannel[] =
      paymentMode === "mobile_money"
        ? ["mobile_money"]
        : paymentMode === "card"
        ? ["card"]
        : ["mobile_money", "card"];

    let paystackInit;
    try {
      paystackInit = await initializePaystackTransaction({
        email: paystackEmail,
        amountMinor: Number(order.total_amount_minor),
        currency: String(order.currency),
        reference: order.reference,
        callbackUrl,
        channels: paystackChannels,
        metadata: {
          ticketOrderId: order.id,
          tierId: tier.id,
          quantity,
          paymentMode,
        },
      });
    } catch (err) {
      await admin.from("ticket_orders").update({ status: "failed" }).eq("id", order.id);
      const msg = err instanceof Error ? err.message : "Payment initialization failed.";
      return NextResponse.json({ error: "PAYMENT_INIT_FAILED", message: msg }, { status: 502 });
    }

    return NextResponse.json(
      {
        flow: "redirect",
        orderId: order.id,
        reference: order.reference,
        authorizationUrl: paystackInit.authorizationUrl,
        accessCode: paystackInit.accessCode,
        quantity,
        baseAmountMinor,
        surchargeMinor,
        totalAmountMinor,
        currency: order.currency,
      },
      { status: 201 }
    );
      },
    );
  } catch (err) {
    console.error("Create ticket order error:", err);
    return NextResponse.json({ error: "INTERNAL_ERROR", message: "Unexpected server error." }, { status: 500 });
  }
}
