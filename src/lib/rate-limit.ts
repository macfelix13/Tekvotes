import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memoryBuckets = new Map<string, { windowStartMs: number; hits: number }>();

/**
 * Extracts client IP safely, preferring Vercel's non-spoofable forwarded header first.
 */
export function getClientIp(req: NextRequest): string {
  const vercelFwd = req.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const first = vercelFwd.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}

function checkRateLimitInMemory(
  bucket: string,
  maxHits: number,
  windowSeconds: number
): RateLimitResult {
  const nowMs = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const existing = memoryBuckets.get(bucket);

  if (!existing || existing.windowStartMs + windowMs <= nowMs) {
    memoryBuckets.set(bucket, { windowStartMs: nowMs, hits: 1 });
    return {
      allowed: true,
      remaining: Math.max(0, maxHits - 1),
      retryAfterSeconds: 0,
    };
  }

  existing.hits += 1;
  const allowed = existing.hits <= maxHits;
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((existing.windowStartMs + windowMs - nowMs) / 1000));

  return {
    allowed,
    remaining: Math.max(0, maxHits - existing.hits),
    retryAfterSeconds,
  };
}

/**
 * Cross-instance persistent Postgres rate limiter with in-memory fallback.
 */
export async function checkRateLimit(
  bucket: string,
  maxHits: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("app_check_rate_limit", {
      p_bucket: bucket,
      p_max_hits: maxHits,
      p_window_seconds: windowSeconds,
    });

    if (!error && data && typeof data === "object") {
      const payload = data as {
        allowed?: boolean;
        remaining?: number;
        retry_after_seconds?: number;
      };
      return {
        allowed: Boolean(payload.allowed),
        remaining: Number(payload.remaining ?? 0),
        retryAfterSeconds: Number(payload.retry_after_seconds ?? 0),
      };
    }
  } catch {
    // Fall back to process-local limiter if DB RPC is temporarily unavailable
  }

  return checkRateLimitInMemory(bucket, maxHits, windowSeconds);
}

/**
 * Standardized 429 response with Retry-After header.
 */
export function rateLimitResponse(
  retryAfterSeconds: number,
  message = "Too many requests. Please wait a moment and try again."
): NextResponse {
  return NextResponse.json(
    {
      error: "RATE_LIMITED",
      message,
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
      },
    }
  );
}
