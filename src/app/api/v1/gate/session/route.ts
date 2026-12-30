import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkBotProtection } from "@/lib/bot-protection";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { checkRequestBlocklist, recordThreatEvent } from "@/lib/security-shield";
import { safeCompareStrings, verifySecretScrypt } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";
import {
  GATE_COOKIE_NAME,
  signGateSession,
  verifyGateSession,
} from "@/lib/gate-session";

const LoginSchema = z.union([
  z.object({
    token: z.string().trim().min(16, "Invalid usher link token").max(128),
  }),
  z.object({
    eventCode: z
      .string()
      .trim()
      .min(2, "Enter the Event Short Code")
      .max(20)
      .regex(/^[A-Za-z0-9-]+$/, "Invalid Event Short Code"),
    pin: z.string().trim().regex(/^[0-9]{6}$/, "Enter the 6-digit Gate PIN"),
  }),
]);

async function buildGateState(admin: ReturnType<typeof createAdminClient>, scannerId: string) {
  const { data: scanner } = await admin
    .from("event_gate_scanners")
    .select("id, organization_id, event_id, label, active, scans_count, events(name, public_code, venue, event_date)")
    .eq("id", scannerId)
    .maybeSingle();

  if (!scanner || !scanner.active) return null;

  const [{ count: totalIssued }, { count: checkedInCount }] = await Promise.all([
    admin
      .from("issued_tickets")
      .select("id", { count: "exact", head: true })
      .eq("event_id", scanner.event_id)
      .neq("status", "cancelled"),
    admin
      .from("issued_tickets")
      .select("id", { count: "exact", head: true })
      .eq("event_id", scanner.event_id)
      .eq("status", "checked_in"),
  ]);

  type EvEmbed =
    | { name: string; public_code: string; venue: string | null; event_date: string | null }
    | { name: string; public_code: string; venue: string | null; event_date: string | null }[]
    | null;

  const evRaw = scanner.events as EvEmbed;
  const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
  const total = Number(totalIssued ?? 0);
  const checkedIn = Number(checkedInCount ?? 0);

  return {
    scannerId: scanner.id as string,
    organizationId: scanner.organization_id as string,
    eventId: scanner.event_id as string,
    scannerLabel: String(scanner.label),
    scannerScansCount: Number(scanner.scans_count ?? 0),
    eventName: ev?.name ?? "Event",
    eventCode: ev?.public_code ?? "",
    venue: ev?.venue ?? null,
    eventDate: ev?.event_date ?? null,
    stats: {
      totalIssued: total,
      checkedIn,
      remaining: Math.max(0, total - checkedIn),
    },
  };
}

export async function GET(req: NextRequest) {
  const rawCookie = req.cookies.get(GATE_COOKIE_NAME)?.value;
  const session = verifyGateSession(rawCookie);
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  const admin = createAdminClient();
  const state = await buildGateState(admin, session.scannerId);
  if (!state) {
    const res = NextResponse.json({ authenticated: false, reason: "REVOKED" }, { status: 200 });
    res.cookies.delete(GATE_COOKIE_NAME);
    return res;
  }

  return NextResponse.json({
    authenticated: true,
    gate: {
      scannerLabel: state.scannerLabel,
      scannerScansCount: state.scannerScansCount,
      eventName: state.eventName,
      eventCode: state.eventCode,
      venue: state.venue,
      eventDate: state.eventDate,
      stats: state.stats,
    },
  });
}

export async function POST(req: NextRequest) {
  const bot = await checkBotProtection(req);
  if (bot.blocked && bot.response) return bot.response;

  const ip = getClientIp(req);
  const blockedResp = await checkRequestBlocklist(req);
  if (blockedResp) return blockedResp;

  const ipLimit = await checkRateLimit(`gate-login:ip:${ip}`, 8, 900);
  if (!ipLimit.allowed) {
    await recordThreatEvent({
      eventKind: "gate_pin_bruteforce",
      severity: "high",
      route: "/api/v1/gate/session",
      ip,
      targetType: ip !== "unknown" ? "ip" : undefined,
      targetValue: ip !== "unknown" ? ip : undefined,
      autoBlockHours: 2,
      autoBlockReason: "Repeated failed Gate PIN attempts",
    });
    return rateLimitResponse(
      ipLimit.retryAfterSeconds,
      "Too many gate sign-in attempts. Please wait 15 minutes and try again."
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Enter Event Code and 6-digit Gate PIN." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  let scannerId: string | null = null;

  if ("token" in parsed.data) {
    const { data: row } = await admin
      .from("event_gate_scanners")
      .select("id, active")
      .eq("access_token", parsed.data.token)
      .maybeSingle();

    if (!row) {
      return NextResponse.json({ error: "INVALID_LINK", message: "Invalid or expired usher link." }, { status: 401 });
    }
    if (!row.active) {
      return NextResponse.json({ error: "REVOKED", message: "This usher link has been disabled by the organiser." }, { status: 403 });
    }
    scannerId = row.id as string;
  } else {
    const cleanCode = parsed.data.eventCode.toUpperCase();
    const evLimit = await checkRateLimit(`gate-login:event:${cleanCode}:${ip}`, 5, 900);
    if (!evLimit.allowed) {
      return rateLimitResponse(
        evLimit.retryAfterSeconds,
        "Too many failed Gate PIN attempts for this event. Please wait 15 minutes."
      );
    }

    const { data: ev } = await admin
      .from("events")
      .select("id")
      .eq("public_code", cleanCode)
      .maybeSingle();

    if (!ev) {
      return NextResponse.json({ error: "INVALID_CREDENTIALS", message: "Invalid Event Code or Gate PIN." }, { status: 401 });
    }

    const pin = parsed.data.pin;
    const { data: candidates } = await admin
      .from("event_gate_scanners")
      .select("id, active, pin_code, pin_hash")
      .eq("event_id", ev.id);

    const matched = (candidates ?? []).find((c) => {
      if (c.pin_hash) {
        return verifySecretScrypt(pin, String(c.pin_hash));
      }
      if (c.pin_code) {
        return safeCompareStrings(pin, String(c.pin_code));
      }
      return false;
    });

    if (!matched) {
      return NextResponse.json({ error: "INVALID_CREDENTIALS", message: "Invalid Event Code or Gate PIN." }, { status: 401 });
    }
    if (!matched.active) {
      return NextResponse.json({ error: "REVOKED", message: "This Gate PIN has been revoked by the organiser." }, { status: 403 });
    }
    scannerId = matched.id as string;
  }

  const state = await buildGateState(admin, scannerId);
  if (!state) {
    return NextResponse.json({ error: "REVOKED", message: "Gate access is currently inactive." }, { status: 403 });
  }

  const { cookieValue, maxAge } = signGateSession({
    scannerId: state.scannerId,
    eventId: state.eventId,
    organizationId: state.organizationId,
  });

  const res = NextResponse.json({
    authenticated: true,
    gate: {
      scannerLabel: state.scannerLabel,
      scannerScansCount: state.scannerScansCount,
      eventName: state.eventName,
      eventCode: state.eventCode,
      venue: state.venue,
      eventDate: state.eventDate,
      stats: state.stats,
    },
  });

  res.cookies.set(GATE_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });

  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GATE_COOKIE_NAME);
  return res;
}
