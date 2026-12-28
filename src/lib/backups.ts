import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BACKUP_TABLES = [
  "public.profiles",
  "public.platform_staff",
  "public.platform_settings",
  "public.platform_cms_settings",
  "public.platform_marquee_items",
  "public.organization_applications",
  "public.organizations",
  "public.organization_members",
  "public.role_assignments",
  "public.events",
  "public.branding_settings",
  "public.event_categories",
  "public.vote_packages",
  "public.contestants",
  "public.contestant_media",
  "public.contestant_social_links",
  "public.contestant_entries",
  "public.category_entries",
  "public.category_entry_tallies",
  "public.voters",
  "public.voting_orders",
  "public.vote_ledger",
  "public.event_ticket_tiers",
  "public.ticket_orders",
  "public.issued_tickets",
  "public.event_nominations",
  "public.event_gallery_media",
  "public.judges",
  "public.judging_criteria",
  "public.judging_assignments",
  "public.judging_submissions",
  "public.judging_scores",
  "public.result_calculations",
  "public.results",
  "public.result_publications",
  "public.audit_logs",
  "fin.financial_accounts",
  "fin.commission_rules",
  "fin.commission_entries",
  "fin.payment_transactions",
  "fin.ledger_journals",
  "fin.ledger_entries",
  "fin.settlement_destinations",
  "fin.settlement_requests",
  "fin.settlement_request_items",
  "fin.settlement_approvals",
  "fin.settlements",
  "fin.refunds",
] as const;

const PAGE_SIZE = 5000;
const CONCURRENCY = 6;

export interface GeneratedBackupSnapshot {
  filename: string;
  generatedAt: string;
  totalRows: number;
  tableCount: number;
  rawByteLength: number;
  gzipByteLength: number;
  sha256: string;
  rowCountsByTable: Record<string, number>;
  gzipBuffer: Buffer;
}

async function exportSingleTable(
  admin: SupabaseClient,
  tableName: string,
): Promise<unknown[]> {
  const allRows: unknown[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await admin.rpc("app_export_backup_table", {
      p_table: tableName,
      p_offset: offset,
      p_limit: PAGE_SIZE,
    });

    if (error) {
      throw new Error(`Backup export failed on ${tableName}: ${error.message}`);
    }

    const batch = Array.isArray(data) ? data : [];
    for (const row of batch) {
      allRows.push(row);
    }

    if (batch.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return allRows;
}

async function exportAuthUsers(admin: SupabaseClient): Promise<unknown[]> {
  // Login accounts only: id, contact, timestamps and metadata. Password hashes are never exported.
  const users: unknown[] = [];
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      throw new Error(`Backup export failed on auth.users: ${error.message}`);
    }
    const batch = data?.users ?? [];
    for (const u of batch) {
      users.push({
        id: u.id,
        email: u.email ?? null,
        phone: u.phone ?? null,
        created_at: u.created_at,
        email_confirmed_at: u.email_confirmed_at ?? null,
        last_sign_in_at: u.last_sign_in_at ?? null,
        raw_user_meta_data: u.user_metadata ?? {},
        raw_app_meta_data: u.app_metadata ?? {},
      });
    }
    if (batch.length < 1000) break;
    page += 1;
  }
  return users;
}

export async function buildPlatformBackupSnapshot(
  admin: SupabaseClient,
): Promise<GeneratedBackupSnapshot> {
  const generatedAt = new Date().toISOString();
  const dateStamp = generatedAt.replace(/[:.]/g, "-").slice(0, 19);
  const filename = `tekvotes-backup-${dateStamp}Z.json.gz`;

  const tables: Record<string, unknown[]> = {};
  const rowCountsByTable: Record<string, number> = {};
  let totalRows = 0;

  for (let i = 0; i < BACKUP_TABLES.length; i += CONCURRENCY) {
    const slice = BACKUP_TABLES.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map(async (tbl) => ({
        tbl,
        rows: await exportSingleTable(admin, tbl),
      })),
    );

    for (const { tbl, rows } of results) {
      tables[tbl] = rows;
      rowCountsByTable[tbl] = rows.length;
      totalRows += rows.length;
    }
  }

  const authUsers = await exportAuthUsers(admin);
  tables["auth.users"] = authUsers;
  rowCountsByTable["auth.users"] = authUsers.length;
  totalRows += authUsers.length;

  const jsonString = JSON.stringify({
    meta: {
      platform: "TekVotes Ghana",
      formatVersion: "1.0",
      generatedAt,
      tableCount: BACKUP_TABLES.length + 1,
      totalRows,
      rowCountsByTable,
    },
    tables,
  });

  const rawBuffer = Buffer.from(jsonString, "utf8");
  const gzipBuffer = gzipSync(rawBuffer, { level: 9 });
  const sha256 = createHash("sha256").update(gzipBuffer).digest("hex");

  return {
    filename,
    generatedAt,
    totalRows,
    tableCount: BACKUP_TABLES.length + 1,
    rawByteLength: rawBuffer.byteLength,
    gzipByteLength: gzipBuffer.byteLength,
    sha256,
    rowCountsByTable,
    gzipBuffer,
  };
}

export async function resolveSuperAdminBackupEmails(
  admin: SupabaseClient,
): Promise<string[]> {
  const configured = process.env.BACKUP_ADMIN_EMAIL?.trim();
  if (configured) {
    const list = configured
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    if (list.length > 0) return list;
  }

  const { data: staffRows } = await admin
    .from("platform_staff")
    .select("user_id")
    .eq("platform_role", "super_admin")
    .is("revoked_at", null);

  const emails = new Set<string>();
  for (const row of staffRows ?? []) {
    const uid = String(row.user_id);
    const { data: prof } = await admin
      .from("profiles")
      .select("email")
      .eq("id", uid)
      .maybeSingle();
    if (typeof prof?.email === "string" && prof.email.trim()) {
      emails.add(prof.email.trim());
      continue;
    }
    const { data: authUser } = await admin.auth.admin
      .getUserById(uid)
      .catch(() => ({ data: null }));
    if (authUser?.user?.email?.trim()) {
      emails.add(authUser.user.email.trim());
    }
  }

  return Array.from(emails);
}

export async function emailPlatformBackupSnapshot(
  admin: SupabaseClient,
  options?: {
    actorId?: string | null;
    trigger?: "scheduled_daily" | "manual_admin";
  },
): Promise<{
  sent: boolean;
  recipients: string[];
  filename?: string;
  totalRows?: number;
  gzipByteLength?: number;
  sha256?: string;
  error?: string;
}> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return { sent: false, recipients: [], error: "RESEND_API_KEY_MISSING" };
  }

  const recipients = await resolveSuperAdminBackupEmails(admin);
  if (recipients.length === 0) {
    return { sent: false, recipients: [], error: "NO_SUPER_ADMIN_EMAIL_FOUND" };
  }

  const snap = await buildPlatformBackupSnapshot(admin);
  const fromEmail =
    process.env.NOTIFICATIONS_FROM_EMAIL?.trim() || "onboarding@resend.dev";
  const kb = (snap.gzipByteLength / 1024).toFixed(1);
  const rawKb = (snap.rawByteLength / 1024).toFixed(1);
  const c = snap.rowCountsByTable;
  const triggerLabel =
    options?.trigger === "manual_admin"
      ? "Manual Super Admin Snapshot"
      : "Automated Daily Snapshot (03:00 Africa/Accra)";

  // Resend caps attachments at 40 MB; guard cleanly if snapshot ever grows huge
  if (snap.gzipByteLength > 28 * 1024 * 1024) {
    return {
      sent: false,
      recipients,
      filename: snap.filename,
      totalRows: snap.totalRows,
      gzipByteLength: snap.gzipByteLength,
      sha256: snap.sha256,
      error: "BACKUP_EXCEEDS_EMAIL_ATTACHMENT_LIMIT",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: recipients,
      subject: `[TekVotes Backup] ${snap.generatedAt.slice(0, 10)} · ${snap.totalRows.toLocaleString()} rows (${kb} KB)`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #E2E0D8; border-radius: 12px;">
          <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: #0D8A5B;">
            TekVotes Off-Site Disaster Recovery
          </div>
          <h2 style="color: #11131C; margin: 6px 0 8px;">Encrypted-Transit Database Backup Attached</h2>
          <p style="font-size: 13px; color: #575B70; margin-top: 0;">
            ${triggerLabel}
          </p>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin: 14px 0; border-top: 1px solid #E2E0D8; border-bottom: 1px solid #E2E0D8;">
            <tr><td style="padding: 6px 0; color: #575B70;">Archive File</td><td style="font-family: monospace; font-weight: bold; text-align: right;">${snap.filename}</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Tables Exported</td><td style="font-weight: bold; text-align: right;">${snap.tableCount} (public.* + fin.*)</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Total Records</td><td style="font-weight: bold; text-align: right;">${snap.totalRows.toLocaleString()}</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Compressed Size</td><td style="font-weight: bold; text-align: right;">${kb} KB (from ${rawKb} KB JSON)</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Organisations / Events</td><td style="text-align: right;">${c["public.organizations"] ?? 0} orgs · ${c["public.events"] ?? 0} events</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Contestants / Nominations</td><td style="text-align: right;">${c["public.contestants"] ?? 0} contestants · ${c["public.event_nominations"] ?? 0} nominations</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Vote / Ticket Orders</td><td style="text-align: right;">${c["public.voting_orders"] ?? 0} vote orders · ${c["public.ticket_orders"] ?? 0} ticket orders</td></tr>
            <tr><td style="padding: 6px 0; color: #575B70;">Financial Ledger Entries</td><td style="text-align: right;">${c["fin.ledger_entries"] ?? 0} entries · ${c["fin.settlements"] ?? 0} payouts</td></tr>
          </table>
          <p style="font-size: 11px; color: #575B70; word-break: break-all;">
            <strong>SHA-256 Checksum:</strong> <span style="font-family: monospace;">${snap.sha256}</span>
          </p>
        </div>
      `,
      attachments: [
        {
          filename: snap.filename,
          content: snap.gzipBuffer.toString("base64"),
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`Resend backup email failed (${res.status}):`, errText);
    return {
      sent: false,
      recipients,
      filename: snap.filename,
      totalRows: snap.totalRows,
      gzipByteLength: snap.gzipByteLength,
      sha256: snap.sha256,
      error: `RESEND_${res.status}`,
    };
  }

  await admin.from("audit_logs").insert({
    actor_id: options?.actorId ?? null,
    actor_kind: options?.actorId ? "user" : "system",
    action:
      options?.trigger === "manual_admin"
        ? "super_admin.backup.email"
        : "system.backup.daily_email",
    resource_type: "platform_backup",
    after: {
      filename: snap.filename,
      total_rows: snap.totalRows,
      gzip_bytes: snap.gzipByteLength,
      sha256: snap.sha256,
      recipients_count: recipients.length,
    },
  });

  return {
    sent: true,
    recipients,
    filename: snap.filename,
    totalRows: snap.totalRows,
    gzipByteLength: snap.gzipByteLength,
    sha256: snap.sha256,
  };
}
