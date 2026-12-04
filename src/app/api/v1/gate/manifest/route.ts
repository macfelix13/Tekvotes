import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { GATE_COOKIE_NAME, verifyGateSession } from "@/lib/gate-session";

export async function GET(req: NextRequest) {
  const rawCookie = req.cookies.get(GATE_COOKIE_NAME)?.value;
  const session = verifyGateSession(rawCookie);
  if (!session) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Gate session expired. Sign in again with your Gate PIN." },
      { status: 401 }
    );
  }

  const admin = createAdminClient();
  const { data: scanner } = await admin
    .from("event_gate_scanners")
    .select("id, event_id, organization_id, active")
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

  const { data: passRows, error } = await admin
    .from("issued_tickets")
    .select(
      "ticket_code, holder_name, status, checked_in_at, checked_in_gate_label, event_ticket_tiers(name)"
    )
    .eq("event_id", scanner.event_id)
    .eq("organization_id", scanner.organization_id)
    .order("ticket_code", { ascending: true })
    .limit(10000);

  if (error) {
    console.error("Gate manifest fetch error:", error.message);
    return NextResponse.json(
      { error: "MANIFEST_FAILED", message: "Could not load event pass manifest." },
      { status: 500 }
    );
  }

  type TierJoin = { name: string } | { name: string }[] | null;

  const passes = (passRows ?? []).map((p) => {
    const tierRaw = p.event_ticket_tiers as TierJoin;
    const tierName = (Array.isArray(tierRaw) ? tierRaw[0]?.name : tierRaw?.name) ?? "General Pass";
    return {
      ticketCode: String(p.ticket_code),
      holderName: String(p.holder_name ?? "Guest"),
      tierName,
      status: String(p.status) as "valid" | "checked_in" | "cancelled",
      checkedInAt: (p.checked_in_at as string | null) ?? null,
      gateLabel: (p.checked_in_gate_label as string | null) ?? null,
    };
  });

  const nonCancelled = passes.filter((p) => p.status !== "cancelled");
  const checkedIn = nonCancelled.filter((p) => p.status === "checked_in").length;
  const totalIssued = nonCancelled.length;

  return NextResponse.json(
    {
      eventId: String(scanner.event_id),
      syncedAt: new Date().toISOString(),
      passes,
      stats: {
        totalIssued,
        checkedIn,
        remaining: Math.max(0, totalIssued - checkedIn),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
