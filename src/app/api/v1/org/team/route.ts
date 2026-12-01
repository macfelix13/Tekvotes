import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const ORG_ADMIN_DEFAULT_GRANTS = [
  "organization.profile.manage",
  "organization.events.create",
  "event.settings.manage",
  "event.submit_for_approval",
  "event.publish",
  "event.categories.manage",
  "event.pricing.manage",
  "event.limits.manage",
  "event.contestants.register",
  "event.contestants.manage",
  "event.managers.assign",
  "event.sponsors.manage",
  "event.branding.manage",
  "event.voting.pause",
  "event.voting.resume",
  "event.voting.close",
  "event.judges.manage",
  "event.results.view_internal",
  "event.results.publish",
  "event.leaderboard.set_state",
  "event.announcements.send",
  "event.reports.export",
  "entry.profile.edit",
  "entry.media.manage",
  "entry.social.manage",
  "entry.stats.view",
];

const CreateInviteSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  email: z.string().trim().email("Enter a valid email address").max(160),
  roleKey: z.enum(["org_admin", "event_manager", "contestant_manager"]),
  eventId: z.string().uuid().nullable().optional(),
  entryId: z.string().uuid().nullable().optional(),
  canDelegate: z.boolean().optional(),
  allowFinanceView: z.boolean().optional(),
});

const PatchTeamSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("revoke_assignment"),
    organizationId: z.string().uuid(),
    assignmentId: z.string().uuid(),
    reason: z.string().trim().min(2, "Provide a brief revocation reason").max(240),
  }),
  z.object({
    action: z.literal("revoke_invitation"),
    organizationId: z.string().uuid(),
    invitationId: z.string().uuid(),
  }),
]);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(req: NextRequest) {
  const organizationId = req.nextUrl.searchParams.get("organizationId") ?? "";
  if (!z.string().uuid().safeParse(organizationId).success) {
    return NextResponse.json(
      { error: "INVALID_ORG", message: "Valid organizationId required." },
      { status: 400 }
    );
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["organization.roles.delegate", "organization.members.manage"],
    undefined,
    { anyScope: true }
  );
  if (!auth.ok) return auth.response;

  const isEventScopedViewer = !auth.roleCtx.hasOrgWideAccess;

  const admin = createAdminClient();
  const [
    { data: memberRows },
    { data: raRows },
    { data: invRows },
    { data: entryRows },
  ] = await Promise.all([
    admin
      .from("organization_members")
      .select("user_id, is_owner, status, joined_at, profiles(id, email, display_name)")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .order("joined_at", { ascending: true }),
    admin
      .from("role_assignments")
      .select(
        "id, user_id, event_id, entry_id, can_delegate, status, granted_at, role_templates(key, name), events(name, public_code), contestant_entries(public_code, contestants(display_name))"
      )
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .order("granted_at", { ascending: false }),
    admin
      .from("organization_invitations")
      .select(
        "id, email, event_id, entry_id, can_delegate, expires_at, accepted_at, revoked_at, created_at, role_templates(key, name), events(name, public_code), contestant_entries(public_code, contestants(display_name))"
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("contestant_entries")
      .select("id, event_id, public_code, contestants(display_name)")
      .eq("organization_id", organizationId)
      .order("contestant_number", { ascending: true }),
  ]);

  type ProfileEmbed =
    | { id: string; email: string; display_name: string | null }
    | { id: string; email: string; display_name: string | null }[]
    | null;
  type TplEmbed = { key: string; name: string } | { key: string; name: string }[] | null;
  type EvEmbed = { name: string; public_code: string } | { name: string; public_code: string }[] | null;
  type ConNameEmbed = { display_name: string } | { display_name: string }[] | null;
  type EntryEmbed =
    | { public_code: string; contestants: ConNameEmbed }
    | { public_code: string; contestants: ConNameEmbed }[]
    | null;

  const assignmentsByUser = new Map<
    string,
    Array<{
      id: string;
      roleKey: string;
      roleName: string;
      eventName: string | null;
      eventCode: string | null;
      contestantName: string | null;
      contestantCode: string | null;
      canDelegate: boolean;
      grantedAt: string;
    }>
  >();

  for (const ra of raRows ?? []) {
    const tplRaw = ra.role_templates as TplEmbed;
    const tpl = Array.isArray(tplRaw) ? tplRaw[0] : tplRaw;
    const evRaw = ra.events as EvEmbed;
    const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
    const ceRaw = ra.contestant_entries as EntryEmbed;
    const ce = Array.isArray(ceRaw) ? ceRaw[0] : ceRaw;
    const conRaw = ce?.contestants ?? null;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;

    if (isEventScopedViewer && (!ra.event_id || !auth.roleCtx.assignedEventIds.has(String(ra.event_id)))) {
      continue;
    }

    const uid = String(ra.user_id);
    const list = assignmentsByUser.get(uid) ?? [];
    list.push({
      id: String(ra.id),
      roleKey: tpl?.key ?? "member",
      roleName: tpl?.name ?? "Member",
      eventName: ev?.name ?? null,
      eventCode: ev?.public_code ?? null,
      contestantName: con?.display_name ?? null,
      contestantCode: ce?.public_code ?? null,
      canDelegate: Boolean(ra.can_delegate),
      grantedAt: String(ra.granted_at),
    });
    assignmentsByUser.set(uid, list);
  }

  const members = (memberRows ?? [])
    .filter((m) => {
      if (!isEventScopedViewer) return true;
      return Boolean(m.is_owner) || (assignmentsByUser.get(String(m.user_id))?.length ?? 0) > 0;
    })
    .map((m) => {
      const pRaw = m.profiles as ProfileEmbed;
      const p = Array.isArray(pRaw) ? pRaw[0] : pRaw;
      const uid = String(m.user_id);
      return {
        userId: uid,
        email: p?.email ?? "Unknown",
        displayName: p?.display_name || (p?.email ? p.email.split("@")[0] : "Member"),
        isOwner: Boolean(m.is_owner),
        joinedAt: String(m.joined_at),
        assignments: assignmentsByUser.get(uid) ?? [],
      };
    });

  const nowMs = Date.now();
  const visibleInvRows = (invRows ?? []).filter((inv) => {
    if (!isEventScopedViewer) return true;
    return Boolean(inv.event_id) && auth.roleCtx.assignedEventIds.has(String(inv.event_id));
  });

  const invitations = visibleInvRows.map((inv) => {
    const tplRaw = inv.role_templates as TplEmbed;
    const tpl = Array.isArray(tplRaw) ? tplRaw[0] : tplRaw;
    const evRaw = inv.events as EvEmbed;
    const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
    const ceRaw = inv.contestant_entries as EntryEmbed;
    const ce = Array.isArray(ceRaw) ? ceRaw[0] : ceRaw;
    const conRaw = ce?.contestants ?? null;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;

    const status = inv.accepted_at
      ? "accepted"
      : inv.revoked_at
      ? "revoked"
      : new Date(String(inv.expires_at)).getTime() <= nowMs
      ? "expired"
      : "pending";

    return {
      id: String(inv.id),
      email: String(inv.email),
      roleKey: tpl?.key ?? "member",
      roleName: tpl?.name ?? "Member",
      eventName: ev?.name ?? null,
      eventCode: ev?.public_code ?? null,
      contestantName: con?.display_name ?? null,
      contestantCode: ce?.public_code ?? null,
      canDelegate: Boolean(inv.can_delegate),
      status,
      expiresAt: String(inv.expires_at),
      createdAt: String(inv.created_at),
    };
  });

  const visibleEntryRows = (entryRows ?? []).filter((e) => {
    if (!isEventScopedViewer) return true;
    return auth.roleCtx.assignedEventIds.has(String(e.event_id));
  });

  const contestantEntries = visibleEntryRows.map((e) => {
    const conRaw = e.contestants as ConNameEmbed;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
    return {
      id: String(e.id),
      eventId: String(e.event_id),
      publicCode: String(e.public_code),
      displayName: con?.display_name ?? "Contestant",
    };
  });

  return NextResponse.json({ members, invitations, contestantEntries });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid invitation input." },
      { status: 400 }
    );
  }

  const { organizationId, email, roleKey, eventId, entryId, canDelegate, allowFinanceView } =
    parsed.data;

  if (roleKey === "event_manager" && !eventId) {
    return NextResponse.json(
      { error: "EVENT_REQUIRED", message: "Select an event for an Event Manager invitation." },
      { status: 400 }
    );
  }

  if (roleKey === "contestant_manager" && (!eventId || !entryId)) {
    return NextResponse.json(
      {
        error: "ENTRY_REQUIRED",
        message: "Select both an event and a contestant entry for a Contestant Manager invitation.",
      },
      { status: 400 }
    );
  }

  const scopedEventId = roleKey === "org_admin" ? null : eventId ?? null;
  const scopedEntryId = roleKey === "contestant_manager" ? entryId ?? null : null;

  const auth = await requireApiOrgPerm(organizationId, "organization.roles.delegate", {
    eventId: scopedEventId,
    entryId: scopedEntryId,
  });
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const [{ data: tpl }, { data: orgRow }] = await Promise.all([
    admin
      .from("role_templates")
      .select("id, key, name")
      .eq("key", roleKey)
      .is("organization_id", null)
      .maybeSingle(),
    admin.from("organizations").select("id, name").eq("id", organizationId).maybeSingle(),
  ]);

  if (!tpl || !orgRow) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Role template or organization not found." },
      { status: 404 }
    );
  }

  const grants: string[] = [];
  if (roleKey === "org_admin") {
    grants.push(...ORG_ADMIN_DEFAULT_GRANTS);
    if (canDelegate) {
      grants.push("organization.roles.delegate", "organization.members.manage");
    }
    if (allowFinanceView) grants.push("organization.finance.view");
  } else if (roleKey === "event_manager" && canDelegate) {
    grants.push("organization.roles.delegate");
  }

  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  const { data: invitationId, error: rpcErr } = await admin.rpc("app_create_invitation", {
    p_actor: auth.user.id,
    p_org: organizationId,
    p_email: email.toLowerCase(),
    p_template_id: tpl.id,
    p_token_hash: tokenHash,
    p_event: scopedEventId,
    p_category: null,
    p_entry: scopedEntryId,
    p_grants: grants,
    p_denies: [],
    p_can_delegate: Boolean(canDelegate),
  });

  if (rpcErr) {
    return NextResponse.json(
      { error: "INVITE_FAILED", message: rpcErr.message },
      { status: 400 }
    );
  }

  const appOrigin = (
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin ||
    "https://tekvotes-macfelix13.vercel.app"
  ).replace(/\/$/, "");
  const inviteUrl = `${appOrigin}/invite?token=${encodeURIComponent(rawToken)}`;

  let emailSent = false;
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";
      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email.toLowerCase()],
          subject: `You're invited to join ${orgRow.name} on TekVotes (${tpl.name})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #D9DBEA; border-radius: 16px; background: #FFFFFF;">
              <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: #4B35E0;">
                TekVotes Team Invitation
              </div>
              <h2 style="color: #0E1030; margin: 8px 0;">Join ${escapeHtml(String(orgRow.name))}</h2>
              <p style="color: #5B5F85; font-size: 14px; line-height: 1.5;">
                You have been invited as <strong>${escapeHtml(String(tpl.name))}</strong> for <strong>${escapeHtml(String(orgRow.name))}</strong> on TekVotes.
              </p>
              <div style="text-align: center; margin: 24px 0;">
                <a href="${inviteUrl}" style="display: inline-block; background: #4B35E0; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
                  Accept Invitation
                </a>
              </div>
              <p style="color: #8A8EAE; font-size: 12px;">
                Sign in or create a TekVotes account using <strong>${escapeHtml(email.toLowerCase())}</strong> to accept this invitation. Expires in 7 days.
              </p>
            </div>
          `,
        }),
      });
      emailSent = mailRes.ok;
    } catch {
      emailSent = false;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      invitationId,
      inviteUrl,
      emailSent,
      roleName: tpl.name,
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = PatchTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid action." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const auth = await requireApiOrgPerm(data.organizationId, "organization.members.manage");
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  if (data.action === "revoke_assignment") {
    const { data: targetRa } = await admin
      .from("role_assignments")
      .select("id, user_id, organization_id")
      .eq("id", data.assignmentId)
      .eq("organization_id", data.organizationId)
      .maybeSingle();

    if (!targetRa) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Role assignment not found." }, { status: 404 });
    }

    const { error: revErr } = await admin.rpc("app_revoke_role", {
      p_assignment: data.assignmentId,
      p_actor: auth.user.id,
      p_reason: data.reason,
    });

    if (revErr) {
      return NextResponse.json({ error: "REVOKE_FAILED", message: revErr.message }, { status: 400 });
    }

    // If user has no remaining active assignments and is not org owner, mark membership removed
    const { count: remainingCount } = await admin
      .from("role_assignments")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", data.organizationId)
      .eq("user_id", targetRa.user_id)
      .eq("status", "active");

    if (Number(remainingCount ?? 0) === 0) {
      await admin
        .from("organization_members")
        .update({ status: "removed" })
        .eq("organization_id", data.organizationId)
        .eq("user_id", targetRa.user_id)
        .eq("is_owner", false);
    }

    return NextResponse.json({ ok: true });
  }

  // revoke_invitation (permission already verified via requireApiOrgPerm above)
  const { error: updErr } = await admin
    .from("organization_invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", data.invitationId)
    .eq("organization_id", data.organizationId)
    .is("accepted_at", null);

  if (updErr) {
    return NextResponse.json({ error: "REVOKE_FAILED", message: updErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
