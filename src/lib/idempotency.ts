import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

interface MemoryEntry {
  requestHash: string;
  status: "in_progress" | "completed";
  responseStatus?: number;
  responseBody?: unknown;
  expiresAtMs: number;
}

const memoryStore = new Map<string, MemoryEntry>();

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function hashIdempotencyPayload(payload: unknown): string {
  return createHash("sha256").update(stableStringify(payload)).digest("hex");
}

export function extractIdempotencyKey(req: NextRequest): string | null {
  const raw = req.headers.get("idempotency-key") || req.headers.get("x-idempotency-key");
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9_.:-]+$/.test(trimmed)) return null;
  return trimmed;
}

export interface IdempotencySession {
  commit: (status: number, body: unknown) => Promise<NextResponse>;
  abort: () => Promise<void>;
}

/**
 * Acquires an idempotency lock for `(scope, key)` using the persistent Postgres RPC,
 * falling back to process-local memory if the RPC is unavailable.
 * Returns `{ response }` immediately if the request is a duplicate/replay/mismatch,
 * or `{ session }` when the caller owns execution.
 */
export async function beginIdempotentRequest(params: {
  scope: string;
  key: string;
  payload: unknown;
  ttlSeconds?: number;
}): Promise<{ response?: NextResponse; session?: IdempotencySession }> {
  const ttlSeconds = params.ttlSeconds ?? 86400;
  const scopeKey = `${params.scope}:${params.key}`;
  const requestHash = hashIdempotencyPayload(params.payload);

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("app_begin_idempotency", {
      p_scope_key: scopeKey,
      p_request_hash: requestHash,
      p_ttl_seconds: ttlSeconds,
    });

    if (!error && data && typeof data === "object") {
      const res = data as {
        state?: "acquired" | "replay" | "in_progress" | "mismatch";
        response_status?: number;
        response_body?: unknown;
      };

      if (res.state === "mismatch") {
        return {
          response: NextResponse.json(
            {
              error: "IDEMPOTENCY_KEY_MISMATCH",
              message: "This Idempotency-Key was already used with a different request payload.",
            },
            { status: 409 },
          ),
        };
      }

      if (res.state === "in_progress") {
        return {
          response: NextResponse.json(
            {
              error: "REQUEST_IN_PROGRESS",
              message: "A matching request is already being processed. Please wait a moment.",
            },
            { status: 409 },
          ),
        };
      }

      if (res.state === "replay") {
        const reply = NextResponse.json(res.response_body ?? { ok: true }, {
          status: res.response_status || 200,
        });
        reply.headers.set("X-Idempotency-Replayed", "true");
        return { response: reply };
      }

      return {
        session: {
          commit: async (status: number, body: unknown) => {
            try {
              await admin.rpc("app_finish_idempotency", {
                p_scope_key: scopeKey,
                p_response_status: status,
                p_response_body: body as Record<string, unknown>,
              });
            } catch {
              // Best-effort persistence
            }
            return NextResponse.json(body, { status });
          },
          abort: async () => {
            try {
              await admin.rpc("app_abort_idempotency", { p_scope_key: scopeKey });
            } catch {
              // Best-effort cleanup
            }
          },
        },
      };
    }
  } catch {
    // Fall back to in-memory idempotency if DB RPC is unavailable
  }

  const nowMs = Date.now();
  const existing = memoryStore.get(scopeKey);
  if (existing && existing.expiresAtMs > nowMs) {
    if (existing.requestHash !== requestHash) {
      return {
        response: NextResponse.json(
          {
            error: "IDEMPOTENCY_KEY_MISMATCH",
            message: "This Idempotency-Key was already used with a different request payload.",
          },
          { status: 409 },
        ),
      };
    }
    if (existing.status === "in_progress") {
      return {
        response: NextResponse.json(
          {
            error: "REQUEST_IN_PROGRESS",
            message: "A matching request is already being processed. Please wait a moment.",
          },
          { status: 409 },
        ),
      };
    }
    const reply = NextResponse.json(existing.responseBody ?? { ok: true }, {
      status: existing.responseStatus || 200,
    });
    reply.headers.set("X-Idempotency-Replayed", "true");
    return { response: reply };
  }

  memoryStore.set(scopeKey, {
    requestHash,
    status: "in_progress",
    expiresAtMs: nowMs + ttlSeconds * 1000,
  });

  return {
    session: {
      commit: async (status: number, body: unknown) => {
        memoryStore.set(scopeKey, {
          requestHash,
          status: "completed",
          responseStatus: status,
          responseBody: body,
          expiresAtMs: Date.now() + ttlSeconds * 1000,
        });
        return NextResponse.json(body, { status });
      },
      abort: async () => {
        const cur = memoryStore.get(scopeKey);
        if (cur?.status === "in_progress") {
          memoryStore.delete(scopeKey);
        }
      },
    },
  };
}

/**
 * Wraps a Next.js POST handler with persistent idempotency protection.
 * Uses the `Idempotency-Key` / `X-Idempotency-Key` header when present, or `fallbackKey` if provided.
 * Transient 5xx errors abort the lock so the caller can safely retry with the same key.
 */
export async function withIdempotency(
  req: NextRequest,
  options: {
    scope: string;
    payload: unknown;
    fallbackKey?: string;
    ttlSeconds?: number;
  },
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const key = extractIdempotencyKey(req) ?? options.fallbackKey ?? null;
  if (!key) {
    return handler();
  }

  const { response, session } = await beginIdempotentRequest({
    scope: options.scope,
    key,
    payload: options.payload,
    ttlSeconds: options.ttlSeconds,
  });

  if (response) return response;
  if (!session) return handler();

  try {
    const res = await handler();
    if (res.status >= 500 || res.status === 429) {
      await session.abort();
      return res;
    }

    const body = await res
      .clone()
      .json()
      .catch(() => null);
    await session.commit(res.status, body);
    return res;
  } catch (err) {
    await session.abort();
    throw err;
  }
}
