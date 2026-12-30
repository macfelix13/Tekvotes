import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { resolvePortalScopeFromPath } from "@/lib/supabase/portal-scope";
import { getUserAccess } from "@/lib/auth";
import { checkBotProtection } from "@/lib/bot-protection";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { checkRequestBlocklist, recordThreatEvent } from "@/lib/security-shield";
import { sanitizeRelativeRedirect } from "@/lib/security";

const LoginBodySchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(160),
    password: z.string().min(1, "Enter your password.").max(128),
    redirectTo: z.string().max(300).optional(),
    _hp: z.string().max(200).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = LoginBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Enter your email and password.",
      },
      { status: 400 }
    );
  }

  const bot = await checkBotProtection(req, parsed.data._hp);
  if (bot.blocked && bot.response) return bot.response;

  const email = parsed.data.email.toLowerCase();
  const ip = getClientIp(req);

  const blockedResp = await checkRequestBlocklist(req, { email });
  if (blockedResp) return blockedResp;

  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit(`login:ip:${ip}`, 10, 900),
    checkRateLimit(`login:email:${email}`, 5, 900),
  ]);

  if (!ipLimit.allowed) {
    await recordThreatEvent({
      eventKind: "auth_bruteforce",
      severity: "high",
      route: "/api/auth/login",
      ip,
      targetType: ip !== "unknown" ? "ip" : undefined,
      targetValue: ip !== "unknown" ? ip : undefined,
      autoBlockHours: 1,
      autoBlockReason: "Repeated failed login brute-force from IP",
    });
    return rateLimitResponse(
      ipLimit.retryAfterSeconds,
      "Too many sign-in attempts from your network. Please wait 15 minutes and try again."
    );
  }
  if (!emailLimit.allowed) {
    await recordThreatEvent({
      eventKind: "auth_bruteforce",
      severity: "medium",
      route: "/api/auth/login",
      ip,
      targetType: "email",
      targetValue: email,
    });
    return rateLimitResponse(
      emailLimit.retryAfterSeconds,
      "Too many sign-in attempts for this account. Please wait 15 minutes or reset your password."
    );
  }

  const requestedScope = resolvePortalScopeFromPath(parsed.data.redirectTo);
  const supabase = await createClient(requestedScope);
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      {
        error: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
      { status: 401 }
    );
  }

  let target = parsed.data.redirectTo
    ? sanitizeRelativeRedirect(parsed.data.redirectTo, "/org")
    : "/org";

  if (!parsed.data.redirectTo) {
    try {
      const access = await getUserAccess(data.user.id);
      if (access.isSuperAdmin && access.organizations.length === 0) {
        target = "/admin";
        if (data.session) {
          const adminScoped = await createClient("admin");
          await adminScoped.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
        }
      } else if (access.organizations.length > 0) {
        target = "/org";
      }
    } catch {
      // Fallback to /org
    }
  }

  return NextResponse.json({
    ok: true,
    redirectTo: target,
  });
}
