import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validateTicketPromoCode } from "@/lib/promo-codes";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

const ValidatePromoSchema = z.object({
  tierId: z.string().uuid("Invalid ticket tier ID"),
  quantity: z.number().int().min(1).max(100),
  code: z.string().trim().min(2, "Enter a promo code").max(32),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`promo-validate:ip:${ip}`, 30, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const body = await req.json().catch(() => null);
  const parsed = ValidatePromoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid promo check." },
      { status: 400 },
    );
  }

  const { tierId, quantity, code } = parsed.data;
  const admin = createAdminClient();

  const { data: tier } = await admin
    .from("event_ticket_tiers")
    .select("id, event_id, price_minor, currency, active")
    .eq("id", tierId)
    .maybeSingle();

  if (!tier || !tier.active) {
    return NextResponse.json(
      { error: "TIER_NOT_FOUND", message: "Selected ticket tier is unavailable." },
      { status: 404 },
    );
  }

  const originalBaseMinor = Number(tier.price_minor) * quantity;
  const result = await validateTicketPromoCode({
    admin,
    eventId: String(tier.event_id),
    rawCode: code,
    baseAmountMinor: originalBaseMinor,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.code, message: result.message },
      { status: 400 },
    );
  }

  return NextResponse.json({
    valid: true,
    currency: String(tier.currency || "GHS"),
    code: result.code,
    discountType: result.discountType,
    discountValue: result.discountValue,
    originalBaseMinor: result.originalBaseMinor,
    discountMinor: result.discountMinor,
    discountedBaseMinor: result.discountedBaseMinor,
    surchargeMinor: result.surchargeMinor,
    totalAmountMinor: result.totalAmountMinor,
  });
}
