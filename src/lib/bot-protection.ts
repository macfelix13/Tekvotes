import { NextRequest, NextResponse } from "next/server";

export interface BotCheckResult {
  blocked: boolean;
  response?: NextResponse;
}

/**
 * Enforces honeypot rejection and blocks cross-site browser POSTs.
 * Relies on Postgres rate limiting (src/lib/rate-limit.ts) rather than hard-blocking
 * on Vercel BotID verdicts so paying voters and ticket buyers are never falsely rejected.
 */
export async function checkBotProtection(
  req: NextRequest,
  honeypotValue?: unknown
): Promise<BotCheckResult> {
  if (typeof honeypotValue === "string" && honeypotValue.trim().length > 0) {
    return {
      blocked: true,
      response: NextResponse.json(
        {
          error: "BOT_DETECTED",
          message: "Automated submission rejected.",
        },
        { status: 403 }
      ),
    };
  }

  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return {
      blocked: true,
      response: NextResponse.json(
        {
          error: "CROSS_SITE_FORBIDDEN",
          message: "Cross-site requests are not permitted for this action.",
        },
        { status: 403 }
      ),
    };
  }

  return { blocked: false };
}
