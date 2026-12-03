import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { checkBotProtection } from "@/lib/bot-protection";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getCanonicalAppOrigin, sanitizeRelativeRedirect } from "@/lib/security";

const SendLinkSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(160),
    purpose: z.enum(["magic", "reset"]),
    redirectTo: z.string().max(300).optional(),
    _hp: z.string().max(200).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = SendLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const bot = await checkBotProtection(req, parsed.data._hp);
    if (bot.blocked && bot.response) return bot.response;

    const email = parsed.data.email.toLowerCase();
    const ip = getClientIp(req);

    const [ipLimit, emailLimit] = await Promise.all([
      checkRateLimit(`send-link:ip:${ip}`, 5, 900),
      checkRateLimit(`send-link:email:${email}`, 3, 900),
    ]);

    if (!ipLimit.allowed) {
      return rateLimitResponse(
        ipLimit.retryAfterSeconds,
        "Too many link requests from your network. Please wait 15 minutes."
      );
    }
    if (!emailLimit.allowed) {
      return rateLimitResponse(
        emailLimit.retryAfterSeconds,
        "Please wait 15 minutes before requesting another email link."
      );
    }

    const purpose = parsed.data.purpose;
    const nextPath =
      purpose === "reset"
        ? "/auth/reset-password"
        : sanitizeRelativeRedirect(parsed.data.redirectTo, "/org");
    const origin = getCanonicalAppOrigin(req);

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.generateLink({
      type: purpose === "reset" ? "recovery" : "magiclink",
      email,
    });

    // Never reveal whether an email account exists
    if (error || !data?.properties?.hashed_token) {
      return NextResponse.json({ ok: true, provider: "resend" });
    }

    const otpType = purpose === "reset" ? "recovery" : "magiclink";
    const callbackUrl = `${origin}/auth/callback?token_hash=${encodeURIComponent(
      data.properties.hashed_token
    )}&type=${otpType}&next=${encodeURIComponent(nextPath)}`;

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";

    if (resendKey) {
      const subject =
        purpose === "reset" ? "Set your TekVotes password" : "Your TekVotes Magic Sign-In Link";
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #0E1030; margin-bottom: 12px;">${subject}</h2>
          <p style="color: #5B5F85; font-size: 14px; line-height: 1.6;">
            Click the button below to ${purpose === "reset" ? "set a new password for" : "sign in to"} your TekVotes workspace:
          </p>
          <p style="margin: 24px 0;">
            <a href="${callbackUrl}" style="background: #2E269E; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: bold; font-size: 14px; display: inline-block;">
              ${purpose === "reset" ? "Set Password" : "Sign In to TekVotes"}
            </a>
          </p>
          <p style="color: #8A8EAE; font-size: 12px;">
            If the button does not work, copy and paste this link into your browser:<br />
            <a href="${callbackUrl}">${callbackUrl}</a>
          </p>
        </div>
      `;

      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject,
          html,
        }),
      });

      if (resendRes.ok) {
        return NextResponse.json({ ok: true, provider: "resend" });
      }
    }

    return NextResponse.json({ ok: false, fallbackRequired: true }, { status: 200 });
  } catch (err: unknown) {
    console.error("send-link error:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to process sign-in link request." }, { status: 500 });
  }
}
