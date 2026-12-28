import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateProcessingFeeMinor,
  calculatePromoDiscountMinor,
} from "@/lib/pricing";

export interface ValidatedPromoResult {
  ok: true;
  promoId: string;
  code: string;
  discountType: "percent" | "fixed_minor";
  discountValue: number;
  originalBaseMinor: number;
  discountMinor: number;
  discountedBaseMinor: number;
  surchargeMinor: number;
  totalAmountMinor: number;
}

export async function validateTicketPromoCode(params: {
  admin: SupabaseClient;
  eventId: string;
  rawCode: string;
  baseAmountMinor: number;
}): Promise<ValidatedPromoResult | { ok: false; code: string; message: string }> {
  const normalized = params.rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(normalized)) {
    return {
      ok: false,
      code: "INVALID_PROMO_CODE",
      message: "Enter a valid promo code (letters, numbers, hyphens, or underscores).",
    };
  }

  const { data: promo, error } = await params.admin
    .from("event_promo_codes")
    .select("id, code, discount_type, discount_value, max_uses, used_count, starts_at, expires_at, active")
    .eq("event_id", params.eventId)
    .eq("code", normalized)
    .maybeSingle();

  if (error || !promo) {
    return {
      ok: false,
      code: "PROMO_NOT_FOUND",
      message: "This promo code is not valid for this event.",
    };
  }

  if (!promo.active) {
    return {
      ok: false,
      code: "PROMO_INACTIVE",
      message: "This promo code is no longer active.",
    };
  }

  const nowMs = Date.now();
  if (promo.starts_at && new Date(String(promo.starts_at)).getTime() > nowMs) {
    return {
      ok: false,
      code: "PROMO_NOT_STARTED",
      message: "This promo code is not active yet.",
    };
  }
  if (promo.expires_at && new Date(String(promo.expires_at)).getTime() <= nowMs) {
    return {
      ok: false,
      code: "PROMO_EXPIRED",
      message: "This promo code has expired.",
    };
  }
  if (promo.max_uses != null && Number(promo.used_count) >= Number(promo.max_uses)) {
    return {
      ok: false,
      code: "PROMO_EXHAUSTED",
      message: "This promo code has reached its maximum usage limit.",
    };
  }

  const discountType = promo.discount_type === "fixed_minor" ? "fixed_minor" : "percent";
  const discountValue = Number(promo.discount_value);
  const discountMinor = calculatePromoDiscountMinor({
    baseAmountMinor: params.baseAmountMinor,
    discountType,
    discountValue,
  });
  const discountedBaseMinor = Math.max(0, params.baseAmountMinor - discountMinor);
  const surchargeMinor = calculateProcessingFeeMinor(discountedBaseMinor);
  const totalAmountMinor = discountedBaseMinor + surchargeMinor;

  return {
    ok: true,
    promoId: String(promo.id),
    code: String(promo.code),
    discountType,
    discountValue,
    originalBaseMinor: params.baseAmountMinor,
    discountMinor,
    discountedBaseMinor,
    surchargeMinor,
    totalAmountMinor,
  };
}
