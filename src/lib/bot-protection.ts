import { NextRequest, NextResponse } from "next/server";
import { checkBotId } from "botid/server";

export interface BotCheckResult {
  blocked: boolean;
  response?: NextResponse;
}

/**
 * Enforces honeypot rejection everywhere and Vercel BotID verification on Vercel deployments.
 * Allows real same-origin browser requests if the client BotID script was blocked by an
 * adblocker or mobile data-saver browser (e.g. Opera Mini / Brave), while still blocking
 * raw automated scripts that lack both BotID challenge headers and same-origin browser signals.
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

  if (process.env.VERCEL === "1") {
    const hasChallengeHeader = Boolean(req.headers.get("x-is-human"));
    const secFetchSite = req.headers.get("sec-fetch-site");
    const isSameOriginBrowser = secFetchSite === "same-origin";

    if (!hasChallengeHeader && isSameOriginBrowser) {
      return { blocked: false };
    }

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
