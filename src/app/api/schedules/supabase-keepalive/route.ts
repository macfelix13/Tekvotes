import { handleSchedule } from "@vercel/schedules";
import { emailPlatformBackupSnapshot } from "@/lib/backups";
import { syncAndReleaseExpiredEvents } from "@/lib/settlements";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Private Vercel Schedule running every 24 hours (03:00 Africa/Accra)
 * to keep the Supabase Postgres instance active and prevent inactivity pausing.
 */
export const POST = handleSchedule(async (metadata) => {
  const admin = createAdminClient();

  const [{ error: readErr }, { error: writeErr }] = await Promise.all([
    admin.from("currencies").select("code").limit(1),
    admin.rpc("app_check_rate_limit", {
      p_bucket: "system:supabase_keepalive",
      p_max_hits: 1000,
      p_window_seconds: 86400,
    }),
  ]);

  if (readErr || writeErr) {
    console.error(
      "[supabase-keepalive] failed:",
      readErr?.message || writeErr?.message
    );
    throw new Error(readErr?.message || writeErr?.message || "Keepalive failed");
  }

  const [{ closedCount, releasedMinor }, { data: cleanupStats, error: cleanupErr }] =
    await Promise.all([
      syncAndReleaseExpiredEvents(admin),
      admin.rpc("app_cleanup_expired_timeouts", { p_stale_hours: 24 }),
    ]);

  if (cleanupErr) {
    console.warn("[supabase-keepalive] timeout cleanup warning:", cleanupErr.message);
  }

  let backupStatus = "skipped";
  try {
    const backupRes = await emailPlatformBackupSnapshot(admin, {
      trigger: "scheduled_daily",
    });
    backupStatus = backupRes.sent
      ? `emailed:${backupRes.filename}:${backupRes.totalRows}rows`
      : `not_sent:${backupRes.error || "unknown"}`;
  } catch (err) {
    backupStatus = `error:${err instanceof Error ? err.message : "unknown"}`;
    console.warn("[supabase-keepalive] daily backup warning:", backupStatus);
  }

  console.info(
    `[supabase-keepalive] ok executionId=${metadata.executionId} scheduledAt=${metadata.scheduledAt.toISOString()} autoClosed=${closedCount} releasedMinor=${releasedMinor} cleanup=${JSON.stringify(cleanupStats ?? {})} backup=${backupStatus}`
  );
});
