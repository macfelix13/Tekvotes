import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/auth";
import {
  computeTrustShieldDigest,
  generateTrustShieldCertificatePdf,
  type TrustShieldIntegrityReport,
} from "@/lib/security-shield";
import { createAdminClient } from "@/lib/supabase/server";

const ShieldActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("block_target"),
    targetType: z.enum(["ip", "phone", "email"]),
    targetValue: z.string().trim().min(3, "Enter a valid IP, phone, or email").max(160),
    reason: z.string().trim().min(3, "Provide a block reason").max(240),
    hours: z.number().int().min(1).max(8760).nullable().optional(),
    threatEventId: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal("unblock_target"),
    blockId: z.string().uuid("Invalid blocklist ID"),
  }),
  z.object({
    action: z.literal("clear_threat"),
    threatEventId: z.string().uuid("Invalid threat event ID"),
  }),
  z.object({
    action: z.literal("run_integrity_check"),
  }),
]);

async function buildIntegrityReport(
  admin: ReturnType<typeof createAdminClient>
): Promise<TrustShieldIntegrityReport> {
  const { data, error } = await admin.rpc("app_verify_trustshield_integrity");
  if (error || !data || typeof data !== "object") {
    throw new Error(error?.message || "Could not run TrustShield verification.");
  }

  const raw = data as Omit<TrustShieldIntegrityReport, "digest">;
  const reportBase: Omit<TrustShieldIntegrityReport, "digest"> = {
    checkedAt: String(raw.checkedAt || new Date().toISOString()),
    allPassed: Boolean(raw.allPassed),
    metrics: {
      totalLedgerVotes: Number(raw.metrics?.totalLedgerVotes ?? 0),
      totalFinancialJournals: Number(raw.metrics?.totalFinancialJournals ?? 0),
      totalIssuedPasses: Number(raw.metrics?.totalIssuedPasses ?? 0),
    },
    checks: Array.isArray(raw.checks)
      ? raw.checks.map((c) => ({
          id: String(c.id),
          label: String(c.label),
          passed: Boolean(c.passed),
          anomalies: Number(c.anomalies ?? 0),
        }))
      : [],
  };

  return {
    ...reportBase,
    digest: computeTrustShieldDigest(reportBase),
  };
}

function csvCell(val: unknown): string {
  const str = String(val ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

export async function GET(req: NextRequest) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const format = (req.nextUrl.searchParams.get("format") ?? "json").toLowerCase();
  const admin = createAdminClient();

  if (format === "certificate") {
    try {
      const report = await buildIntegrityReport(admin);
      const pdfBytes = await generateTrustShieldCertificatePdf({
        report,
        actorEmail: auth.user.email || "super_admin",
      });
      await admin.from("audit_logs").insert({
        actor_id: auth.user.id,
        actor_kind: "user",
        action: "trustshield.certificate.download",
        resource_type: "trustshield",
        after: { allPassed: report.allPassed, digest: report.digest },
      });

      return new NextResponse(new Uint8Array(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="TekVotes-TrustShield-Certificate.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    } catch (err) {
      return NextResponse.json(
        { error: "CERT_FAILED", message: err instanceof Error ? err.message : "Failed generating certificate." },
        { status: 500 }
      );
    }
  }

  if (format === "csv") {
    const { data: threats } = await admin
      .from("security_threat_events")
      .select("id, created_at, event_kind, severity, status, ip_address, target_type, target_value, route")
      .order("created_at", { ascending: false })
      .limit(500);

    const header = ["ID", "Timestamp", "Event Kind", "Severity", "Status", "IP Address", "Target Type", "Target Value", "Route"];
    const lines = [
      header.map(csvCell).join(","),
      ...(threats ?? []).map((t) =>
        [t.id, t.created_at, t.event_kind, t.severity, t.status, t.ip_address, t.target_type, t.target_value, t.route]
          .map(csvCell)
          .join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="TekVotes-ThreatShield-Log.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const [{ data: threats }, { data: blocklist }, integrityReport] = await Promise.all([
    admin
      .from("security_threat_events")
      .select("id, event_kind, severity, status, ip_address, target_type, target_value, route, details, created_at, resolved_at")
      .order("created_at", { ascending: false })
      .limit(80),
    admin
      .from("security_blocklist")
      .select("id, target_type, target_value, reason, source, expires_at, active, created_at")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(100),
    buildIntegrityReport(admin),
  ]);

  const nowMs = Date.now();
  const activeBlocks = (blocklist ?? []).filter(
    (b) => !b.expires_at || new Date(String(b.expires_at)).getTime() > nowMs
  );

  return NextResponse.json(
    {
      threats: threats ?? [],
      blocklist: activeBlocks,
      integrity: integrityReport,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ShieldActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid security action." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const d = parsed.data;

  if (d.action === "run_integrity_check") {
    const report = await buildIntegrityReport(admin);
    await admin.from("audit_logs").insert({
      actor_id: auth.user.id,
      actor_kind: "user",
      action: "trustshield.integrity.verify",
      resource_type: "trustshield",
      after: { allPassed: report.allPassed, digest: report.digest },
    });
    return NextResponse.json({ ok: true, integrity: report });
  }

  if (d.action === "block_target") {
    const cleanVal = d.targetType === "email" ? d.targetValue.toLowerCase() : d.targetValue;
    const expiresAt = d.hours ? new Date(Date.now() + d.hours * 3600 * 1000).toISOString() : null;
    const { error } = await admin.from("security_blocklist").upsert(
      {
        target_type: d.targetType,
        target_value: cleanVal,
        reason: d.reason,
        source: "super_admin",
        expires_at: expiresAt,
        active: true,
        created_by: auth.user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "target_type,target_value" }
    );
    if (error) {
      return NextResponse.json({ error: "BLOCK_FAILED", message: error.message }, { status: 500 });
    }

    if (d.threatEventId) {
      await admin
        .from("security_threat_events")
        .update({
          status: "blocked",
          resolved_by: auth.user.id,
          resolved_at: new Date().toISOString(),
        })
        .eq("id", d.threatEventId);
    }

    await admin.from("audit_logs").insert({
      actor_id: auth.user.id,
      actor_kind: "user",
      action: "threatshield.target.blocked",
      resource_type: "security_blocklist",
      after: { targetType: d.targetType, targetValue: cleanVal, reason: d.reason, expiresAt },
    });

    return NextResponse.json({ ok: true });
  }

  if (d.action === "unblock_target") {
    const { error } = await admin
      .from("security_blocklist")
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq("id", d.blockId);

    if (error) {
      return NextResponse.json({ error: "UNBLOCK_FAILED", message: error.message }, { status: 500 });
    }

    await admin.from("audit_logs").insert({
      actor_id: auth.user.id,
      actor_kind: "user",
      action: "threatshield.target.unblocked",
      resource_type: "security_blocklist",
      resource_id: d.blockId,
    });

    return NextResponse.json({ ok: true });
  }

  if (d.action === "clear_threat") {
    const { error } = await admin
      .from("security_threat_events")
      .update({
        status: "cleared",
        resolved_by: auth.user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", d.threatEventId);

    if (error) {
      return NextResponse.json({ error: "CLEAR_FAILED", message: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
}
