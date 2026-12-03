import { NextRequest, NextResponse } from "next/server";
import { checkBotId } from "botid/server";

export interface BotCheckResult {
  blocked: boolean;
  response?: NextResponse;
}

/**
 * Enforces honeypot rejection everywhere and Vercel BotID verification on Vercel deployments.
 * Verified helpful bots (if any) are checked, while automated abuse is blocked with HTTP 403.
 */
export async function checkBotProtection(
  _req: NextRequest,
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

  if (process.env.VERCEL === "1") {
    try {
      const verification = await checkBotId();
      if (verification.isBot && !verification.isVerifiedBot) {
        return {
          blocked: true,
          response: NextResponse.json(
            {
              error: "BOT_DETECTED",
              message: "Automated requests are not permitted for this action.",
            },
            { status: 403 }
          ),
        };
      }
    } catch (err) {
      // Fail open only if Vercel BotID infrastructure throws (e.g., missing OIDC in custom runtimes)
      console.warn(
        "BotID check error:",
        err instanceof Error ? err.message : err
      );
    }
  }

  return { blocked: false };
}
