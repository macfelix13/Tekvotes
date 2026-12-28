import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getPublicVapidKey, isWebPushConfigured } from "@/lib/push";

const SubscribeSchema = z.object({
  endpoint: z.string().url("Valid push endpoint URL is required").max(2048),
  keys: z.object({
    p256dh: z.string().trim().min(10, "Valid p256dh key is required").max(512),
    auth: z.string().trim().min(8, "Valid auth key is required").max(512),
  }),
  topics: z.array(z.enum(["general", "votes", "tickets", "nominations", "events"])).max(5).optional(),
});

const UnsubscribeSchema = z.object({
  endpoint: z.string().url("Valid push endpoint URL is required").max(2048),
});

export async function GET() {
  return NextResponse.json(
    {
      configured: isWebPushConfigured(),
      publicKey: getPublicVapidKey(),
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`push:sub:ip:${ip}`, 30, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { error: "PUSH_NOT_CONFIGURED", message: "Web push notifications are not configured on the server yet." },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = SubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid push subscription." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  let role: string | null = null;
  if (user) {
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    role = profile?.role ?? "voter";
  }

  const nowIso = new Date().toISOString();
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: user?.id ?? null,
      role,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: (req.headers.get("user-agent") || "").slice(0, 300) || null,
      topics: parsed.data.topics?.length ? parsed.data.topics : ["general"],
      is_active: true,
      updated_at: nowIso,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: "Could not save push subscription." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, subscribed: true });
}

export async function DELETE(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`push:unsub:ip:${ip}`, 30, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const body = await req.json().catch(() => null);
  const parsed = UnsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid endpoint." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  await admin
    .from("push_subscriptions")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("endpoint", parsed.data.endpoint);

  return NextResponse.json({ ok: true, subscribed: false });
}
