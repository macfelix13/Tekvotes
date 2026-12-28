export const PROCESSING_FEE_BPS = 195; // 1.95% Paystack processing / handling fee

/**
 * Calculates the 1.95% Paystack processing/handling fee in minor currency units (pesewas),
 * paid by the voter or ticket buyer. Returns 0 when the payable subtotal is 0.
 */
export function calculateProcessingFeeMinor(baseAmountMinor: number): number {
  if (!Number.isFinite(baseAmountMinor) || baseAmountMinor <= 0) return 0;
  return Math.max(1, Math.round((baseAmountMinor * PROCESSING_FEE_BPS) / 10000));
}

export function calculatePromoDiscountMinor(params: {
  baseAmountMinor: number;
  discountType: "percent" | "fixed_minor";
  discountValue: number;
}): number {
  const base = Math.max(0, Math.round(params.baseAmountMinor));
  if (base <= 0 || params.discountValue <= 0) return 0;

  if (params.discountType === "percent") {
    const pct = Math.min(100, Math.max(1, params.discountValue));
    return Math.min(base, Math.round((base * pct) / 100));
  }

  return Math.min(base, Math.round(params.discountValue));
}
