import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";
import {
  extractTicketPassCode,
  GATE_COOKIE_NAME,
  verifyGateSession,
} from "@/lib/gate-session";

const SyncBodySchema = z.object({
  scans: z
    .array(
      z.object({
        ticketCode: z.string().trim().min(4).max(80),
        scannedAt: z.string().datetime({ offset: true }).optional(),
      })
    )
    .min(1)
    .max(200),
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

  const limit = await checkRateLimit(`gate-sync:scanner:${session.scannerId}`, 30, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds, "Offline sync rate limit reached. Wait a moment and retry.");
  }

  const body = await req.json().catch(() => null);
  const parsed = SyncBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Invalid offline sync batch." },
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

  let syncedCount = 0;
  const results: Array<{
    ticketCode: string;
    outcome: "synced" | "already_checked_in" | "cancelled" | "not_found";
  }> = [];

  for (const item of parsed.data.scans) {
    const cleanCode = extractTicketPassCode(item.ticketCode);
    const { data: pass } = await admin
      .from("issued_tickets")
      .select("id, status")
      .eq("event_id", scanner.event_id)
      .eq("organization_id", scanner.organization_id)
      .eq("ticket_code", cleanCode)
      .maybeSingle();

    if (!pass) {
      results.push({ ticketCode: cleanCode, outcome: "not_found" });
      continue;
    }

    if (pass.status === "cancelled") {
      results.push({ ticketCode: cleanCode, outcome: "cancelled" });
      continue;
    }

    if (pass.status === "checked_in") {
      results.push({ ticketCode: cleanCode, outcome: "already_checked_in" });
      continue;
    }

    const checkedAt = item.scannedAt || new Date().toISOString();
    const { data: updated } = await admin
      .from("issued_tickets")
      .update({
        status: "checked_in",
        checked_in_at: checkedAt,
        checked_in_scanner_id: scanner.id,
        checked_in_gate_label: `${String(scanner.label)} (Offline Sync)`,
      })
      .eq("id", pass.id)
      .eq("status", "valid")
      .select("id")
      .maybeSingle();

    if (updated) {
      syncedCount += 1;
      results.push({ ticketCode: cleanCode, outcome: "synced" });
    } else {
      results.push({ ticketCode: cleanCode, outcome: "already_checked_in" });
    }
  }

  if (syncedCount > 0) {
    await admin.rpc("app_increment_gate_scanner_count", {
      p_scanner_id: scanner.id,
      p_delta: syncedCount,
    });
  }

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
    syncedCount,
    results,
    stats: {
      totalIssued: total,
      checkedIn,
      remaining: Math.max(0, total - checkedIn),
    },
  });
}
