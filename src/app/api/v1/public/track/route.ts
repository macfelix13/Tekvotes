import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

const TrackSchema = z.object({
  path: z.string().trim().min(1).max(300),
  referrer: z.string().trim().max(500).optional().or(z.literal("")),
});

function classifyReferrer(rawRef: string | undefined): string {
  if (!rawRef) return "Direct";
  const lower = rawRef.toLowerCase();
  if (lower.includes("tekvotes.com") || lower.includes("localhost")) return "Direct";
  if (lower.includes("whatsapp") || lower.includes("wa.me")) return "WhatsApp";
  if (lower.includes("google.")) return "Google";
  if (lower.includes("instagram")) return "Instagram";
  if (lower.includes("facebook") || lower.includes("fb.com") || lower.includes("l.facebook")) return "Facebook";
  if (lower.includes("t.co") || lower.includes("twitter") || lower.includes("x.com")) return "X / Twitter";
  if (lower.includes("tiktok")) return "TikTok";
  if (lower.includes("bing.") || lower.includes("yahoo.") || lower.includes("duckduckgo.")) return "Search";
  try {
    const u = new URL(rawRef);
    return u.hostname.replace(/^www\./, "").slice(0, 60) || "Referral";
  } catch {
    return "Referral";
  }
}

function classifyDevice(ua: string): "mobile" | "tablet" | "desktop" {
  const lower = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(lower)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(lower)) return "mobile";
  return "desktop";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`track-pv:ip:${ip}`, 120, 60);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false }, { status: 204 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TrackSchema.safeParse(body);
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

  const dayKey = new Date().toISOString().slice(0, 10);
  const visitorHash = createHash("sha256")
    .update(`${dayKey}|${ip}|${ua.slice(0, 160)}`)
    .digest("hex")
    .slice(0, 32);

  const country = (req.headers.get("x-vercel-ip-country") || "").trim().toUpperCase().slice(0, 4) || null;
  const referrerSource = classifyReferrer(parsed.data.referrer);
  const deviceType = classifyDevice(ua);

  const admin = createAdminClient();
  await admin.from("analytics_page_views").insert({
    path: cleanPath,
    visitor_hash: visitorHash,
    referrer_source: referrerSource,
    device_type: deviceType,
    country,
  });

  return new NextResponse(null, { status: 204 });
}
