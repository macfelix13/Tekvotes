import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  AUTH_SCOPE_HEADER,
  getCookieOptionsForScope,
  hasScopedSessionCookie,
  isNoStorePath,
  resolvePortalScopeFromPath,
} from "@/lib/supabase/portal-scope";

const STATELESS_API_PREFIXES = [
  "/api/v1/webhooks/",
  "/api/v1/voting/",
  "/api/v1/tickets/",
  "/api/v1/payments/",
  "/api/v1/gate/",
  "/api/v1/receipts/",
  "/api/schedules/",
  "/api/v1/public/nominations",
  "/api/v1/public/contact",
  "/api/v1/public/org-applications",
  "/api/v1/public/poster",
];

function isProtectedPortalPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/org" ||
    pathname.startsWith("/org/") ||
    pathname === "/judge" ||
    pathname.startsWith("/judge/")
  );
}

function applyNoStoreHeaders(response: NextResponse, pathname: string): NextResponse {
  if (isNoStorePath(pathname)) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Vary", "Cookie");
  }
  return response;
}

function redirectToLogin(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/auth/login";
  url.searchParams.set("redirectTo", pathname);
  return applyNoStoreHeaders(NextResponse.redirect(url), pathname);
}

export async function updateSession(request: NextRequest) {
  const fwdProto = request.headers.get("x-forwarded-proto");
  const host = request.headers.get("host") ?? "";
  const isLocalHost =
    host.startsWith("localhost") || host.startsWith("127.0.0.1");

  if (process.env.NODE_ENV === "production" && fwdProto === "http" && !isLocalHost) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  const pathname = request.nextUrl.pathname;

  // If Supabase strips /auth/callback and redirects ?code= or ?token_hash= to /, forward to /auth/callback
  if (
    pathname === "/" &&
    (request.nextUrl.searchParams.has("code") ||
      (request.nextUrl.searchParams.has("token_hash") && request.nextUrl.searchParams.has("type")))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (!url.searchParams.has("next")) {
      url.searchParams.set("next", "/org");
    }
    return NextResponse.redirect(url);
  }

  const portalScope = resolvePortalScopeFromPath(pathname);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(AUTH_SCOPE_HEADER, portalScope);

  // Fast-path 1: Stateless webhooks, payment checkouts, MoMo polls, gate scanner, and public forms
  if (STATELESS_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return applyNoStoreHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      pathname
    );
  }

  // Fast-path 2: Public pages do not need a blocking Supabase Auth round-trip in middleware
  const requiresAuthCheck =
    isProtectedPortalPath(pathname) ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/");

  if (!requiresAuthCheck) {
    return applyNoStoreHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      pathname
    );
  }

  // Fast-path 3: Visitors without a Supabase session cookie for this portal scope
  const hasScopedCookie = hasScopedSessionCookie(request.cookies.getAll(), portalScope);

  if (!hasScopedCookie) {
    if (isProtectedPortalPath(pathname)) {
      return redirectToLogin(request, pathname);
    }
    return applyNoStoreHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      pathname
    );
  }

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return applyNoStoreHeaders(supabaseResponse, pathname);
  }

  const cookieOptions = getCookieOptionsForScope(portalScope);
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookieOptions,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request: { headers: requestHeaders },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, {
            ...options,
            secure: process.env.NODE_ENV === "production",
            sameSite: options?.sameSite ?? "lax",
          })
        );
      },
    },
  });

  // IMPORTANT: Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedPortalPath(pathname) && !user) {
    return redirectToLogin(request, pathname);
  }

  return applyNoStoreHeaders(supabaseResponse, pathname);
}
