import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`health:ip:${ip}`, 60, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.from("currencies").select("code").limit(1);

    return NextResponse.json(
      {
        status: error ? "degraded" : "ok",
        timestamp: new Date().toISOString(),
      },
      {
        status: error ? 503 : 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      {
        status: "error",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
