import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolvePortalScopeFromPath } from "@/lib/supabase/portal-scope";

export async function POST(req: NextRequest) {
  let scope: "global" | "local" | "others" = "local";
  let portalPath: string | null = null;
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await req.json().catch(() => null);
    if (body?.scope === "others" || body?.scope === "global" || body?.scope === "local") {
      scope = body.scope;
    }
    if (typeof body?.portalPath === "string") {
      portalPath = body.portalPath;
    }
  }

  const portalScope = resolvePortalScopeFromPath(portalPath || req.headers.get("referer"));
  const supabase = await createClient(portalScope);
  const { error } = await supabase.auth.signOut({ scope });
  if (error) {
    return NextResponse.json(
      { ok: false, error: "SIGNOUT_FAILED", message: error.message },
      { status: 400 }
    );
  }

  const accept = req.headers.get("accept") ?? "";
  if (accept.includes("text/html")) {
    return NextResponse.redirect(new URL("/auth/login", req.nextUrl.origin));
  }

  return NextResponse.json({ ok: true, scope, portalScope });
}
