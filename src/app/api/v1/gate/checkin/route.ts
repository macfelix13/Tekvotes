import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";
import {
  extractTicketPassCode,
  GATE_COOKIE_NAME,
  verifyGateSession,
} from "@/lib/gate-session";

const CheckInBodySchema = z.object({
  ticketCode: z.string().trim().min(4, "Scan or enter a ticket pass code"),
});

export async function POST(req: NextRequest) {
  const rawCookie = req.cookies.get(GATE_COOKIE_NAME)?.value;
  const session = verifyGateSession(rawCookie);
  if (!session) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Gate session expired. Sign in again with your Gate PIN." },
      { status: 401 }
    );
  }

  const limit = await checkRateLimit(`gate-checkin:scanner:${session.scannerId}`, 120, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds, "Scanner rate limit exceeded. Pause briefly.");
  }

  const body = await req.json().catch(() => null);
  const parsed = CheckInBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid ticket pass code." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: scanner } = await admin
    .from("event_gate_scanners")
    .select("id, event_id, organization_id, label, active, scans_count")
    .eq("id", session.scannerId)
    .maybeSingle();

  if (!scanner || !scanner.active) {
    const res = NextResponse.json(
      { error: "REVOKED", message: "This Gate PIN was revoked by the organiser." },
      { status: 403 }
    );
    res.cookies.delete(GATE_COOKIE_NAME);
    return res;
  }

  const cleanCode = extractTicketPassCode(parsed.data.ticketCode);

  const { data: pass } = await admin
    .from("issued_tickets")
    .select("id, ticket_code, holder_name, status, checked_in_at, checked_in_gate_label, event_ticket_tiers(name)")
    .eq("event_id", scanner.event_id)
    .eq("organization_id", scanner.organization_id)
    .eq("ticket_code", cleanCode)
    .maybeSingle();

  if (!pass) {
    return NextResponse.json(
      {
        error: "PASS_NOT_FOUND",
        message: `INVALID PASS — "${cleanCode}" does not belong to this event.`,
      },
      { status: 404 }
    );
  }

  type TierJoin = { name: string } | { name: string }[] | null;
  const tierRaw = pass.event_ticket_tiers as TierJoin;
  const tierName = (Array.isArray(tierRaw) ? tierRaw[0]?.name : tierRaw?.name) ?? "General Pass";

  if (pass.status === "cancelled") {
    return NextResponse.json(
      {
        error: "PASS_CANCELLED",
        message: `CANCELLED PASS — ${cleanCode} (${pass.holder_name}) is cancelled and cannot enter.`,
      },
      { status: 409 }
    );
  }

  if (pass.status === "checked_in") {
    const gateNote = pass.checked_in_gate_label ? ` via ${pass.checked_in_gate_label}` : "";
    return NextResponse.json(
      {
        error: "ALREADY_CHECKED_IN",
        message: `ALREADY USED — ${pass.holder_name} (${tierName}) checked in at ${String(pass.checked_in_at).replace("T", " ").slice(11, 19)} UTC${gateNote}.`,
        pass: {
          ticketCode: String(pass.ticket_code),
          holderName: String(pass.holder_name),
          tierName,
          checkedInAt: String(pass.checked_in_at),
          gateLabel: pass.checked_in_gate_label ?? null,
        },
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updErr } = await admin
    .from("issued_tickets")
    .update({
      status: "checked_in",
      checked_in_at: nowIso,
      checked_in_scanner_id: scanner.id,
      checked_in_gate_label: String(scanner.label),
    })
    .eq("id", pass.id)
    .eq("status", "valid")
    .select("id, ticket_code, holder_name, status, checked_in_at")
    .maybeSingle();

  if (updErr || !updated) {
    return NextResponse.json(
      { error: "CHECKIN_CONFLICT", message: "Pass was just checked in at another gate." },
      { status: 409 }
    );
  }

  await admin
    .from("event_gate_scanners")
    .update({
      scans_count: Number(scanner.scans_count ?? 0) + 1,
      last_used_at: nowIso,
    })
    .eq("id", scanner.id);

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

  const total = Number(totalIssued ?? 0);
  const checkedIn = Number(checkedInCount ?? 0);

  return NextResponse.json({
    ok: true,
    pass: {
      ticketCode: String(updated.ticket_code),
      holderName: String(updated.holder_name),
      tierName,
      checkedInAt: String(updated.checked_in_at),
      gateLabel: String(scanner.label),
    },
    stats: {
      totalIssued: total,
      checkedIn,
      remaining: Math.max(0, total - checkedIn),
    },
  });
}
