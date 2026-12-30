import type { CookieOptionsWithName } from "@supabase/ssr";

export type AuthPortalScope = "admin" | "judge" | "default";

export const AUTH_SCOPE_HEADER = "x-tv-auth-scope";

const SCOPE_COOKIE_NAMES: Record<Exclude<AuthPortalScope, "default">, string> = {
  admin: "sb-tv-admin-auth",
  judge: "sb-tv-judge-auth",
};

/**
 * Maps a pathname or relative redirect URL to its isolated auth session scope.
 * - /admin & /api/v1/admin -> "admin"
 * - /judge & /api/v1/judge -> "judge"
 * - /org, /api/v1/org, public pages, voters, buyers -> "default"
 */
export function resolvePortalScopeFromPath(
  pathnameOrUrl: string | null | undefined
): AuthPortalScope {
  if (!pathnameOrUrl) return "default";

  let pathname = pathnameOrUrl.trim();
  if (!pathname) return "default";

  if (pathname.startsWith("http://") || pathname.startsWith("https://")) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return "default";
    }
  } else {
    const qIdx = pathname.indexOf("?");
    if (qIdx !== -1) pathname = pathname.slice(0, qIdx);
    const hIdx = pathname.indexOf("#");
    if (hIdx !== -1) pathname = pathname.slice(0, hIdx);
  }

  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api/v1/admin" ||
    pathname.startsWith("/api/v1/admin/")
  ) {
    return "admin";
  }

  if (
    pathname === "/judge" ||
    pathname.startsWith("/judge/") ||
    pathname === "/api/v1/judge" ||
    pathname.startsWith("/api/v1/judge/")
  ) {
    return "judge";
  }

  return "default";
}

export function getCookieOptionsForScope(
  scope: AuthPortalScope
): CookieOptionsWithName | undefined {
  if (scope === "default") return undefined;
  return { name: SCOPE_COOKIE_NAMES[scope] };
}

export function hasScopedSessionCookie(
  cookies: ReadonlyArray<{ name: string }>,
  scope: AuthPortalScope
): boolean {
  if (scope === "admin") {
    const prefix = SCOPE_COOKIE_NAMES.admin;
    return cookies.some((c) => c.name === prefix || c.name.startsWith(`${prefix}.`));
  }
  if (scope === "judge") {
    const prefix = SCOPE_COOKIE_NAMES.judge;
    return cookies.some((c) => c.name === prefix || c.name.startsWith(`${prefix}.`));
  }
  return cookies.some(
    (c) =>
      c.name.startsWith("sb-") &&
      !c.name.startsWith(SCOPE_COOKIE_NAMES.admin) &&
      !c.name.startsWith(SCOPE_COOKIE_NAMES.judge)
  );
}

export function isNoStorePath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/org" ||
    pathname.startsWith("/org/") ||
    pathname === "/judge" ||
    pathname.startsWith("/judge/") ||
    pathname === "/gate" ||
    pathname.startsWith("/gate/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname === "/me" ||
    pathname.startsWith("/me/") ||
    pathname.startsWith("/api/")
  );
}
