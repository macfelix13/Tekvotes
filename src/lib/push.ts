import * as webpush from "web-push";
import { escapeIlikePattern } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
}

function getVapidConfig() {
  const publicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VAPID_PUBLIC_KEY ||
    ""
  ).trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (
    process.env.VAPID_SUBJECT || "mailto:support@tekvotes.com"
  ).trim();

  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured(): boolean {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

export function getPublicVapidKey(): string | null {
  const { publicKey } = getVapidConfig();
  return publicKey || null;
}

let vapidInitialized = false;
function ensureVapidConfigured(): boolean {
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) return false;
  if (!vapidInitialized) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidInitialized = true;
  }
  return true;
}

interface PushSubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function deliverToSubscriptions(
  subs: PushSubRow[],
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; deactivated: number }> {
  if (!ensureVapidConfigured() || subs.length === 0) {
    return { sent: 0, failed: 0, deactivated: 0 };
  }

  const admin = createAdminClient();
  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/",
    tag: payload.tag || "tekvotes-notification",
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    data: payload.data || {},
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];
  const deliveredIds: string[] = [];

  const BATCH_SIZE = 25;
  for (let i = 0; i < subs.length; i += BATCH_SIZE) {
    const batch = subs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            serialized,
            { TTL: 86400 }
          );
          sent += 1;
          deliveredIds.push(sub.id);
        } catch (err: unknown) {
          failed += 1;
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );
  }

  const nowIso = new Date().toISOString();
  if (deliveredIds.length > 0) {
    await admin
      .from("push_subscriptions")
      .update({ last_sent_at: nowIso, updated_at: nowIso })
      .in("id", deliveredIds);
  }
  if (expiredIds.length > 0) {
    await admin
      .from("push_subscriptions")
      .update({ is_active: false, updated_at: nowIso })
      .in("id", expiredIds);
  }

  return { sent, failed, deactivated: expiredIds.length };
}

export async function sendPushToUser(
  userId: string,
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; deactivated: number }> {
  if (!userId || !isWebPushConfigured()) {
    return { sent: 0, failed: 0, deactivated: 0 };
  }

  const admin = createAdminClient();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .eq("is_active", true)
    .limit(20);

  if (!subs || subs.length === 0) {
    return { sent: 0, failed: 0, deactivated: 0 };
  }

  return deliverToSubscriptions(subs as PushSubRow[], payload);
}

export async function sendPushToUserByEmailOrId(
  identity: { userId?: string | null; email?: string | null },
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; deactivated: number }> {
  if (!isWebPushConfigured()) {
    return { sent: 0, failed: 0, deactivated: 0 };
  }

  let resolvedUserId = identity.userId?.trim() || "";
  if (!resolvedUserId && identity.email?.trim()) {
    const admin = createAdminClient();
    const { data: prof } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", escapeIlikePattern(identity.email.trim()))
      .maybeSingle();
    if (prof?.id) {
      resolvedUserId = String(prof.id);
    }
  }

  if (!resolvedUserId) {
    return { sent: 0, failed: 0, deactivated: 0 };
  }

  return sendPushToUser(resolvedUserId, payload);
}

export async function sendPushBroadcast(
  payload: WebPushPayload,
  topic?: string
): Promise<{ sent: number; failed: number; deactivated: number; totalTargeted: number }> {
  if (!isWebPushConfigured()) {
    return { sent: 0, failed: 0, deactivated: 0, totalTargeted: 0 };
  }

  const admin = createAdminClient();
  let query = admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(500);

  if (topic && topic !== "all") {
    query = query.contains("topics", [topic]);
  }

  const { data: subs } = await query;
  const list = (subs ?? []) as PushSubRow[];
  const result = await deliverToSubscriptions(list, payload);
  return { ...result, totalTargeted: list.length };
}
