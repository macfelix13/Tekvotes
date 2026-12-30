import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { sendPushToUserByEmailOrId } from "@/lib/push";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

export type ThreatSeverity = "low" | "medium" | "high" | "critical";
export type ThreatTargetType = "ip" | "phone" | "email";

export interface BlocklistHit {
  blocked: boolean;
  targetType?: ThreatTargetType;
  targetValue?: string;
  reason?: string;
  source?: string;
  expiresAt?: string | null;
}

export interface TrustShieldCheckRow {
  id: string;
  label: string;
  passed: boolean;
  anomalies: number;
}

export interface TrustShieldIntegrityReport {
  checkedAt: string;
  allPassed: boolean;
  digest: string;
  metrics: {
    totalLedgerVotes: number;
    totalFinancialJournals: number;
    totalIssuedPasses: number;
  };
  checks: TrustShieldCheckRow[];
}

export async function isTargetBlocked(params: {
  ip?: string | null;
  phone?: string | null;
  email?: string | null;
}): Promise<BlocklistHit> {
  const cleanIp = params.ip && params.ip !== "unknown" ? params.ip.trim() : null;
  const cleanPhone = params.phone?.trim() || null;
  const cleanEmail = params.email?.trim().toLowerCase() || null;
  if (!cleanIp && !cleanPhone && !cleanEmail) {
    return { blocked: false };
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("app_is_target_blocked", {
      p_ip: cleanIp,
      p_phone: cleanPhone,
      p_email: cleanEmail,
    });
    if (error || !data || typeof data !== "object") {
      return { blocked: false };
    }
    const hit = data as BlocklistHit;
    return hit.blocked ? hit : { blocked: false };
  } catch {
    return { blocked: false };
  }
}

export function blockedTargetResponse(): NextResponse {
  return NextResponse.json(
    {
      error: "THREAT_BLOCKED",
      message: "Access temporarily restricted by TekVotes security protection.",
    },
    { status: 403 }
  );
}

export async function checkRequestBlocklist(
  req: NextRequest,
  extra?: { phone?: string | null; email?: string | null }
): Promise<NextResponse | null> {
  const ip = getClientIp(req);
  const hit = await isTargetBlocked({
    ip,
    phone: extra?.phone,
    email: extra?.email,
  });
  return hit.blocked ? blockedTargetResponse() : null;
}

async function notifySuperAdminCriticalThreat(params: {
  eventKind: string;
  route: string;
  ip?: string | null;
  summary: string;
}): Promise<void> {
  const superAdminEmail = (process.env.SUPER_ADMIN_ROOT_EMAIL || "frametek93@gmail.com").trim();
  if (!superAdminEmail) return;

  const alertBudget = await checkRateLimit(`threat-alert:${params.eventKind}`, 1, 300);
  if (!alertBudget.allowed) return;

  const tasks: Promise<unknown>[] = [
    sendPushToUserByEmailOrId(
      { email: superAdminEmail },
      {
        title: `ThreatShield Alert: ${params.eventKind}`,
        body: params.summary.slice(0, 180),
        url: "/admin?tab=security",
        tag: `threat-${params.eventKind}`,
      }
    ).catch(() => {}),
  ];

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "TekVotes <noreply@tekvotes.com>";
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [superAdminEmail],
          subject: `[ThreatShield CRITICAL] ${params.eventKind} on ${params.route}`,
          text: `ThreatShield detected a critical security event on TekVotes.\n\nKind: ${params.eventKind}\nRoute: ${params.route}\nIP: ${params.ip || "unknown"}\nSummary: ${params.summary}\n\nOpen /admin -> Security tab to review.`,
        }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => {})
    );
  }

  await Promise.all(tasks);
}

export async function recordThreatEvent(params: {
  eventKind: string;
  severity: ThreatSeverity;
  route: string;
  ip?: string | null;
  targetType?: ThreatTargetType;
  targetValue?: string | null;
  autoBlockHours?: number;
  autoBlockReason?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    const cleanIp = params.ip && params.ip !== "unknown" ? params.ip.trim() : null;
    const cleanTargetVal =
      params.targetValue && params.targetValue !== "unknown"
        ? params.targetType === "email"
          ? params.targetValue.trim().toLowerCase()
          : params.targetValue.trim()
        : null;

    const shouldAutoBlock =
      Boolean(params.autoBlockHours && params.autoBlockHours > 0) &&
      Boolean(params.targetType && cleanTargetVal);

    if (shouldAutoBlock && params.targetType && cleanTargetVal) {
      const expiresAt = new Date(Date.now() + params.autoBlockHours! * 3600 * 1000).toISOString();
      await admin.from("security_blocklist").upsert(
        {
          target_type: params.targetType,
          target_value: cleanTargetVal,
          reason: params.autoBlockReason || `Auto-blocked by ThreatShield (${params.eventKind})`,
          source: "auto",
          expires_at: expiresAt,
          active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "target_type,target_value" }
      );
    }

    await admin.from("security_threat_events").insert({
      event_kind: params.eventKind,
      severity: params.severity,
      status: shouldAutoBlock ? "auto_blocked" : "open",
      ip_address: cleanIp,
      target_type: cleanTargetVal ? (params.targetType ?? null) : null,
      target_value: cleanTargetVal,
      route: params.route,
      details: params.details ?? {},
    });

    if (params.severity === "critical") {
      await notifySuperAdminCriticalThreat({
        eventKind: params.eventKind,
        route: params.route,
        ip: cleanIp,
        summary:
          params.autoBlockReason ||
          `${params.eventKind} from ${cleanIp || cleanTargetVal || "unknown"} on ${params.route}`,
      });
    }
  } catch (err) {
    console.warn("ThreatShield log error:", err instanceof Error ? err.message : err);
  }
}

export function computeTrustShieldDigest(report: Omit<TrustShieldIntegrityReport, "digest">): string {
  const payload = JSON.stringify({
    checkedAt: report.checkedAt,
    allPassed: report.allPassed,
    metrics: report.metrics,
    checks: report.checks,
  });
  return `sha256:${createHash("sha256").update(payload).digest("hex")}`;
}

function pdfSafe(input: string | null | undefined, fallback = "-"): string {
  if (!input) return fallback;
  return (
    input
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .trim() || fallback
  );
}

export async function generateTrustShieldCertificatePdf(params: {
  report: TrustShieldIntegrityReport;
  actorEmail: string;
}): Promise<Uint8Array> {
  const { report, actorEmail } = params;
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.067, 0.075, 0.11);
  const indigo = rgb(0.18, 0.149, 0.62);
  const gold = rgb(0.918, 0.702, 0.22);
  const emerald = rgb(0.051, 0.541, 0.357);
  const crimson = rgb(0.77, 0.2, 0.2);
  const slate = rgb(0.34, 0.36, 0.44);
  const lightBg = rgb(0.97, 0.965, 0.95);
  const borderCol = rgb(0.88, 0.87, 0.84);
  const white = rgb(1, 1, 1);

  page.drawRectangle({ x: 0, y: height - 112, width, height: 112, color: navy });
  page.drawText("TEKVOTES TRUSTSHIELD  -  COMPLIANCE & INTEGRITY CERTIFICATE", {
    x: 40,
    y: height - 34,
    size: 9.5,
    font: fontBold,
    color: gold,
  });
  page.drawText(
    report.allPassed ? "ALL LEDGER & VOTE INTEGRITY CHECKS PASSED" : "INTEGRITY ANOMALIES DETECTED",
    {
      x: 40,
      y: height - 62,
      size: 16,
      font: fontBold,
      color: white,
    }
  );
  page.drawText(
    `Standards: OWASP Automated Threats  |  NIST SP 800-53 (AU-9 / SI-4)  |  Double-Entry Audit`,
    { x: 40, y: height - 86, size: 8.5, font: fontMono, color: rgb(0.84, 0.86, 0.94) }
  );

  let y = height - 142;

  page.drawRectangle({
    x: 40,
    y: y - 66,
    width: width - 80,
    height: 66,
    color: lightBg,
    borderColor: borderCol,
    borderWidth: 1,
  });
  page.drawText("LEDGER VOTES VERIFIED", { x: 54, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(report.metrics.totalLedgerVotes.toLocaleString("en-US"), {
    x: 54,
    y: y - 42,
    size: 15,
    font: fontBold,
    color: indigo,
  });

  page.drawText("FINANCIAL JOURNALS", { x: 225, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(report.metrics.totalFinancialJournals.toLocaleString("en-US"), {
    x: 225,
    y: y - 42,
    size: 15,
    font: fontBold,
    color: navy,
  });

  page.drawText("ISSUED QR PASSES", { x: 395, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(report.metrics.totalIssuedPasses.toLocaleString("en-US"), {
    x: 395,
    y: y - 42,
    size: 15,
    font: fontBold,
    color: emerald,
  });

  y -= 96;
  page.drawText("AUTOMATED TRUSTSHIELD VERIFICATION MATRIX", {
    x: 40,
    y,
    size: 10,
    font: fontBold,
    color: indigo,
  });
  y -= 8;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.8, color: borderCol });
  y -= 22;

  for (const chk of report.checks) {
    page.drawText(pdfSafe(chk.label), { x: 46, y, size: 10, font: fontBold, color: navy });
    page.drawText(
      chk.passed ? "PASS (0 anomalies)" : `FAIL (${chk.anomalies} anomalies)`,
      {
        x: 390,
        y,
        size: 10,
        font: fontMono,
        color: chk.passed ? emerald : crimson,
      }
    );
    y -= 22;
  }

  y -= 16;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.8, color: borderCol });
  y -= 18;
  page.drawText(`Verified At: ${pdfSafe(report.checkedAt)}`, {
    x: 40,
    y,
    size: 8.5,
    font: fontRegular,
    color: slate,
  });
  y -= 14;
  page.drawText(`Authorized Super Admin: ${pdfSafe(actorEmail)}`, {
    x: 40,
    y,
    size: 8.5,
    font: fontRegular,
    color: slate,
  });
  y -= 14;
  page.drawText(`Cryptographic Integrity Digest: ${pdfSafe(report.digest)}`, {
    x: 40,
    y,
    size: 8,
    font: fontMono,
    color: indigo,
  });

  return pdfDoc.save();
}
