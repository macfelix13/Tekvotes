import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/rate-limit";
import { recordThreatEvent } from "@/lib/security-shield";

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
  const ip = getClientIp(req);
  const route = req.nextUrl?.pathname || "unknown";

  if (typeof honeypotValue === "string" && honeypotValue.trim().length > 0) {
    await recordThreatEvent({
      eventKind: "honeypot_bot",
      severity: "high",
      route,
      ip,
      targetType: ip !== "unknown" ? "ip" : undefined,
      targetValue: ip !== "unknown" ? ip : undefined,
      autoBlockHours: 2,
      autoBlockReason: "Automated honeypot field triggered",
    });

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
    await recordThreatEvent({
      eventKind: "cross_site_csrf",
      severity: "high",
      route,
      ip,
      targetType: ip !== "unknown" ? "ip" : undefined,
      targetValue: ip !== "unknown" ? ip : undefined,
      autoBlockHours: 1,
      autoBlockReason: "Cross-site POST request blocked",
    });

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
