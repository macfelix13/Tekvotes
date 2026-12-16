import type { SupabaseClient } from "@supabase/supabase-js";

async function resolveAuditActorId(
  admin: SupabaseClient,
  preferredActorId?: string,
  organizationId?: string,
): Promise<string | null> {
  if (preferredActorId) return preferredActorId;

  if (organizationId) {
    const { data: orgOwner } = await admin
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (orgOwner?.user_id) return String(orgOwner.user_id);
  }

  const { data: superAdmin } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "super_admin")
    .limit(1)
    .maybeSingle();
  if (superAdmin?.user_id) return String(superAdmin.user_id);

  return null;
}

/**
 * Fast in-memory check over already-loaded event & fund rows to determine
 * whether `syncAndReleaseExpiredEvents` needs to run.
 */
export function needsPostCloseEscrowSync(
  events: Array<{ voting_status?: unknown; voting_closes_at?: unknown }> | null | undefined,
  eventFunds:
    | Array<{ voting_status?: unknown; total_earned_pending_minor?: unknown }>
    | null
    | undefined,
): boolean {
  const nowMs = Date.now();
  const hasExpiredWindow = (events ?? []).some((e) => {
    const st = String(e.voting_status ?? "");
    if (st !== "active" && st !== "paused") return false;
    if (!e.voting_closes_at) return false;
    return new Date(String(e.voting_closes_at)).getTime() <= nowMs;
  });
  if (hasExpiredWindow) return true;

  return (eventFunds ?? []).some(
    (f) =>
      String(f.voting_status ?? "") === "closed" &&
      Number(f.total_earned_pending_minor ?? 0) > 0,
  );
}

/**
 * Automatically closes events whose scheduled voting_closes_at has passed
 * and releases any pending net organizer escrow (L-ORG-PEND -> L-ORG-AVAIL)
 * for closed events so post-commission payable funds are immediately available.
 */
export async function syncAndReleaseExpiredEvents(
  admin: SupabaseClient,
  options?: { organizationId?: string; actorId?: string },
): Promise<{ closedCount: number; releasedMinor: number }> {
  const nowIso = new Date().toISOString();
  let closedCount = 0;
  let releasedMinor = 0;

  let expiredQuery = admin
    .from("events")
    .select("id, organization_id, voting_status")
    .in("voting_status", ["active", "paused"])
    .not("voting_closes_at", "is", null)
    .lte("voting_closes_at", nowIso);

  if (options?.organizationId) {
    expiredQuery = expiredQuery.eq("organization_id", options.organizationId);
  }

  let pendingClosedQuery = admin
    .from("v_event_funds")
    .select("event_id, organization_id, total_earned_pending_minor")
    .eq("voting_status", "closed")
    .gt("total_earned_pending_minor", 0);

  if (options?.organizationId) {
    pendingClosedQuery = pendingClosedQuery.eq("organization_id", options.organizationId);
  }

  const [{ data: expiredEvents, error: expErr }, { data: initialPendingClosed, error: pendErr }] =
    await Promise.all([expiredQuery, pendingClosedQuery]);

  if (expErr) {
    console.error("[syncAndReleaseExpiredEvents] expired query error:", expErr.message);
  }

  if (expiredEvents && expiredEvents.length > 0) {
    const fallbackActor = await resolveAuditActorId(
      admin,
      options?.actorId,
      options?.organizationId,
    );

    for (const ev of expiredEvents) {
      const { data: updated } = await admin
        .from("events")
        .update({ voting_status: "closed" })
        .eq("id", ev.id)
        .in("voting_status", ["active", "paused"])
        .select("id")
        .maybeSingle();

      if (!updated) continue;
      closedCount += 1;

      const actorId =
        fallbackActor ||
        (await resolveAuditActorId(admin, undefined, String(ev.organization_id)));

      if (actorId) {
        await admin.from("event_status_history").insert({
          event_id: ev.id,
          organization_id: ev.organization_id,
          dimension: "voting",
          from_status: ev.voting_status,
          to_status: "closed",
          reason: "Voting window ended; automatically closed for post-close settlement",
          actor_id: actorId,
        });
      }
    }
  }

  let pendingClosed = initialPendingClosed;
  let finalPendErr = pendErr;
  if (closedCount > 0) {
    const refreshed = await pendingClosedQuery;
    pendingClosed = refreshed.data;
    finalPendErr = refreshed.error;
  }

  if (finalPendErr) {
    console.error("[syncAndReleaseExpiredEvents] pending query error:", finalPendErr.message);
    return { closedCount, releasedMinor };
  }

  for (const row of pendingClosed ?? []) {
    const actorId = await resolveAuditActorId(
      admin,
      options?.actorId,
      String(row.organization_id),
    );
    if (!actorId) continue;

    const { data: amt, error: relErr } = await admin.rpc(
      "app_release_closed_event_funds",
      {
        p_event_id: row.event_id,
        p_actor: actorId,
      },
    );
    if (relErr) {
      console.error(
        `[syncAndReleaseExpiredEvents] release failed for event ${row.event_id}:`,
        relErr.message,
      );
      continue;
    }
    releasedMinor += Number(amt ?? 0);
  }

  return { closedCount, releasedMinor };
}
