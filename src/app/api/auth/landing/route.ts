import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getUserAccess } from "@/lib/auth";
import { resolvePortalScopeFromPath } from "@/lib/supabase/portal-scope";

export async function GET(req: NextRequest) {
  const portalPath = req.nextUrl.searchParams.get("portalPath") || req.headers.get("referer");
  const portalScope = resolvePortalScopeFromPath(portalPath);
  const user = await getCurrentUser(portalScope);
  if (!user) {
    return NextResponse.json({ redirectTo: "/auth/login" }, { status: 401 });
  }
  const access = await getUserAccess(user.id);
  const hasActiveOrg = access.organizations.some((o) => o.status === "approved");
  return NextResponse.json({
    redirectTo:
      portalScope === "admin"
        ? "/admin"
        : portalScope === "judge"
          ? "/judge"
          : access.isSuperAdmin && !hasActiveOrg
            ? "/admin"
            : "/org",
    isSuperAdmin: access.isSuperAdmin,
    hasActiveOrg,
  });
}
