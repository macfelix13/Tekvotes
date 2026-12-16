import { NextResponse } from "next/server";
import { requireApiSuperAdmin } from "@/lib/auth";
import {
  buildPlatformBackupSnapshot,
  emailPlatformBackupSnapshot,
} from "@/lib/backups";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

export async function GET() {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const limit = await checkRateLimit(`admin-backup-dl:${auth.user.id}`, 10, 3600);
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Backup download rate limit reached. Please wait before generating another full snapshot.",
    );
  }

  try {
    const admin = createAdminClient();
    const snap = await buildPlatformBackupSnapshot(admin);

    await admin.from("audit_logs").insert({
      actor_id: auth.user.id,
      actor_kind: "user",
      action: "super_admin.backup.download",
      resource_type: "platform_backup",
      after: {
        filename: snap.filename,
        total_rows: snap.totalRows,
        gzip_bytes: snap.gzipByteLength,
        sha256: snap.sha256,
      },
    });

    return new NextResponse(new Uint8Array(snap.gzipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${snap.filename}"`,
        "X-Backup-SHA256": snap.sha256,
        "X-Backup-Rows": String(snap.totalRows),
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    console.error("Backup download failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: "BACKUP_EXPORT_FAILED",
        message: err instanceof Error ? err.message : "Could not generate backup archive.",
      },
      { status: 500 },
    );
  }
}

export async function POST() {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const limit = await checkRateLimit(`admin-backup-email:${auth.user.id}`, 6, 3600);
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Backup email rate limit reached. Please wait before sending another email snapshot.",
    );
  }

  try {
    const admin = createAdminClient();
    const result = await emailPlatformBackupSnapshot(admin, {
      actorId: auth.user.id,
      trigger: "manual_admin",
    });

    if (!result.sent) {
      return NextResponse.json(
        {
          error: result.error || "BACKUP_EMAIL_FAILED",
          message:
            result.error === "RESEND_API_KEY_MISSING"
              ? "RESEND_API_KEY is not configured in environment variables."
              : `Could not email backup snapshot (${result.error || "unknown error"}).`,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      filename: result.filename,
      totalRows: result.totalRows,
      gzipByteLength: result.gzipByteLength,
      sha256: result.sha256,
      recipients: result.recipients,
    });
  } catch (err) {
    console.error("Manual backup email failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: "BACKUP_EMAIL_FAILED",
        message: err instanceof Error ? err.message : "Could not email backup archive.",
      },
      { status: 500 },
    );
  }
}
