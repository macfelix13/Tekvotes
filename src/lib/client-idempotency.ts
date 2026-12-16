"use client";

/**
 * Generates a URL-safe client idempotency key for a single user submission attempt.
 */
export function createClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Returns a stable Idempotency-Key for identical consecutive payloads (protecting against
 * double-clicks and network retries), and rotates when the payload changes.
 */
export function getIdempotencyKeyForPayload(
  ref: { current: { payload: string; key: string } | null },
  payload: string,
): string {
  if (ref.current && ref.current.payload === payload) {
    return ref.current.key;
  }
  const key = createClientIdempotencyKey();
  ref.current = { payload, key };
  return key;
}
