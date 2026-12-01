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
