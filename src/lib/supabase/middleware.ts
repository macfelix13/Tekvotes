import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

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

function redirectToLogin(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/auth/login";
  url.searchParams.set("redirectTo", pathname);
  return NextResponse.redirect(url);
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

  // Fast-path 1: Stateless webhooks, payment checkouts, MoMo polls, gate scanner, and public forms
  if (STATELESS_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next({ request });
  }

  // Fast-path 2: Anonymous visitors without any Supabase session cookie (sb-*)
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-"));

  if (!hasSupabaseCookie) {
    if (isProtectedPortalPath(pathname)) {
      return redirectToLogin(request, pathname);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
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

  return supabaseResponse;
}
