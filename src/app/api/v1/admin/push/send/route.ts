import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/auth";
import { isWebPushConfigured, sendPushBroadcast } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/server";

const BroadcastSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(80),
  body: z.string().trim().min(4, "Message body is required").max(220),
  url: z
    .string()
    .trim()
    .max(300)
    .refine((val) => val.startsWith("/"), "Target URL must be a relative path starting with /")
    .optional(),
  topic: z.enum(["all", "general", "votes", "tickets", "nominations", "events"]).optional(),
});

export async function GET() {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { count } = await admin
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);

  return NextResponse.json({
    configured: isWebPushConfigured(),
    activeSubscribers: count ?? 0,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { error: "PUSH_NOT_CONFIGURED", message: "VAPID keys are not configured in environment variables." },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = BroadcastSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid notification payload." },
      { status: 400 }
    );
  }

  const result = await sendPushBroadcast(
    {
      title: parsed.data.title,
      body: parsed.data.body,
      url: parsed.data.url || "/",
      tag: `admin-broadcast-${Date.now()}`,
    },
    parsed.data.topic || "all"
  );

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
