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

/**
 * Browser fetch wrapper with an explicit client-side timeout (default 25s)
 * compatible with all mobile browsers and WebViews.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 25000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Client request timed out", "TimeoutError"));
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  const msg = "message" in err ? String((err as { message?: unknown }).message) : "";
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    msg.toLowerCase().includes("timed out")
  );
}
