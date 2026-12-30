import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

const VitalsSchema = z.object({
  path: z.string().trim().min(1).max(300),
  lcpMs: z.number().int().min(0).max(120000).nullable().optional(),
  fcpMs: z.number().int().min(0).max(120000).nullable().optional(),
  ttfbMs: z.number().int().min(0).max(60000).nullable().optional(),
  cls: z.number().min(0).max(20).nullable().optional(),
});

function classifyDevice(ua: string): "mobile" | "tablet" | "desktop" {
  const lower = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(lower)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(lower)) return "mobile";
  return "desktop";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`track-vitals:ip:${ip}`, 120, 60);
  if (!limit.allowed) {
    return new NextResponse(null, { status: 204 });
  }

  const body = await req.json().catch(() => null);
  const parsed = VitalsSchema.safeParse(body);
  if (!parsed.success) {
    return new NextResponse(null, { status: 204 });
  }

  const cleanPath = parsed.data.path.split("?")[0] || "/";
  if (
    !cleanPath.startsWith("/") ||
    cleanPath.startsWith("/admin") ||
    cleanPath.startsWith("/org") ||
    cleanPath.startsWith("/judge") ||
    cleanPath.startsWith("/gate") ||
    cleanPath.startsWith("/auth") ||
    cleanPath.startsWith("/api")
  ) {
    return new NextResponse(null, { status: 204 });
  }

  const ua = req.headers.get("user-agent") || "";
  if (/bot|crawler|spider|headless|curl|wget|python-requests/i.test(ua)) {
    return new NextResponse(null, { status: 204 });
  }

  const { lcpMs, fcpMs, ttfbMs, cls } = parsed.data;
  if (lcpMs == null && fcpMs == null && ttfbMs == null && cls == null) {
    return new NextResponse(null, { status: 204 });
  }

  const admin = createAdminClient();
  await admin.from("analytics_web_vitals").insert({
    path: cleanPath,
    device_type: classifyDevice(ua),
    lcp_ms: lcpMs ?? null,
    fcp_ms: fcpMs ?? null,
    ttfb_ms: ttfbMs ?? null,
    cls: cls != null ? Number(cls.toFixed(4)) : null,
  });

  return new NextResponse(null, { status: 204 });
}
