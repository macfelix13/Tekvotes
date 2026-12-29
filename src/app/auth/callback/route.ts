import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getUserAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeRelativeRedirect } from "@/lib/security";

function resolveSafeOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (
    forwardedHost &&
    (forwardedHost === "tekvotes.com" || forwardedHost === "www.tekvotes.com")
  ) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const origin = resolveSafeOrigin(request);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const cookieNext = request.cookies.get("tv_oauth_next")?.value;
  const decodedCookieNext = cookieNext
    ? (() => {
        try {
          return decodeURIComponent(cookieNext);
        } catch {
          return null;
        }
      })()
    : null;
  const rawNext = url.searchParams.get("next") || decodedCookieNext;
  const nextPath = sanitizeRelativeRedirect(rawNext, "/org");

  const clearNextCookie = (res: NextResponse) => {
    if (cookieNext) {
      res.cookies.set("tv_oauth_next", "", { path: "/", maxAge: 0 });
    }
    return res;
  };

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
      return clearNextCookie(NextResponse.redirect(new URL(target, origin)));
    }
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return clearNextCookie(NextResponse.redirect(new URL(nextPath, origin)));
    }
  }

  const loginUrl = new URL("/auth/login", origin);
  loginUrl.searchParams.set("redirectTo", nextPath);
  loginUrl.searchParams.set("error", "auth_callback_failed");
  return clearNextCookie(NextResponse.redirect(loginUrl));
}
