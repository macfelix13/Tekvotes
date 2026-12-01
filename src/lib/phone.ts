/**
 * Normalizes a Ghanaian or international mobile number to E.164 format.
 * Returns null if the input does not match a valid phone pattern.
 */
export function normalizeGhanaPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (/^\+[1-9][0-9]{7,14}$/.test(cleaned)) return cleaned;
  if (/^0[0-9]{9}$/.test(cleaned)) return `+233${cleaned.slice(1)}`;
  if (/^233[0-9]{9}$/.test(cleaned)) return `+${cleaned}`;
  return null;
}

/**
 * Converts a +233XXXXXXXXX E.164 number to 0XXXXXXXXX local format (required by Paystack MoMo charge).
 */
export function toLocalGhanaPhone(phoneE164: string): string {
  if (phoneE164.startsWith("+233") && phoneE164.length === 13) {
    return `0${phoneE164.slice(4)}`;
  }
  return phoneE164;
}

/**
 * Infers the Paystack mobile_money provider code from a Ghanaian phone number prefix.
 */
export function detectGhanaMomoProvider(
  phoneE164: string,
  networkHint?: string | null
): { provider: "mtn" | "vod" | "tgo"; label: string } {
  const hint = (networkHint ?? "").toLowerCase();
  if (hint.includes("mtn")) return { provider: "mtn", label: "MTN MoMo" };
  if (hint.includes("vod") || hint.includes("telecel")) return { provider: "vod", label: "Telecel Cash" };
  if (hint.includes("tgo") || hint.includes("airtel") || hint.includes("at")) {
    return { provider: "tgo", label: "AT Money" };
  }

  const local = toLocalGhanaPhone(phoneE164);
  const prefix = local.slice(0, 3);
  if (["020", "050"].includes(prefix)) return { provider: "vod", label: "Telecel Cash" };
  if (["026", "027", "056", "057"].includes(prefix)) return { provider: "tgo", label: "AT Money" };
  return { provider: "mtn", label: "MTN MoMo" };
}
