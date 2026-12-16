import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getUserAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeRelativeRedirect } from "@/lib/security";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const rawNext = url.searchParams.get("next");
  const nextPath = sanitizeRelativeRedirect(rawNext, "/org");

  const supabase = await createClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      let target = nextPath;
      if (!rawNext || nextPath === "/org") {
        const userId = data.user?.id;
        if (userId) {
          const access = await getUserAccess(userId).catch(() => null);
          if (access?.isSuperAdmin) target = "/admin";
        }
      }
      return NextResponse.redirect(new URL(target, url.origin));
    }
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(new URL(nextPath, url.origin));
    }
  }

  const loginUrl = new URL("/auth/login", url.origin);
  loginUrl.searchParams.set("redirectTo", nextPath);
  loginUrl.searchParams.set("error", "auth_callback_failed");
  return NextResponse.redirect(loginUrl);
}
