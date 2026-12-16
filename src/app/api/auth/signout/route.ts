import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  let scope: "global" | "local" | "others" = "local";
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await req.json().catch(() => null);
    if (body?.scope === "others" || body?.scope === "global" || body?.scope === "local") {
      scope = body.scope;
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope });
  if (error) {
    return NextResponse.json(
      { ok: false, error: "SIGNOUT_FAILED", message: error.message },
      { status: 400 },
    );
  }

  const accept = req.headers.get("accept") ?? "";
  if (accept.includes("text/html")) {
    return NextResponse.redirect(new URL("/auth/login", req.nextUrl.origin));
  }

  return NextResponse.json({ ok: true, scope });
}
