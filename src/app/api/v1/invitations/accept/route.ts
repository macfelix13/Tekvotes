import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { escapeIlikePattern, validateStrongPassword } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

const AcceptBodySchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token"),
  fullName: z.string().trim().max(120).optional(),
  password: z.string().min(8, "Password must be at least 8 characters").max(120).optional(),
});

export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") ?? "").trim();
  if (token.length < 16) {
    return NextResponse.json(
      { error: "INVALID_TOKEN", message: "Invalid or missing invitation token." },
      { status: 400 }
    );
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const admin = createAdminClient();
  const user = await getCurrentUser();

  const { data: inv } = await admin
    .from("organization_invitations")
    .select(
      "id, organization_id, email, expires_at, accepted_at, revoked_at, organizations(name, slug), role_templates(key, name), events(name, public_code), contestant_entries(public_code, contestants(display_name))"
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!inv) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Invitation not found or invalid link." },
      { status: 404 }
    );
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", escapeIlikePattern(String(inv.email)))
    .maybeSingle();

  type OrgEmbed = { name: string; slug: string } | { name: string; slug: string }[] | null;
  type TplEmbed = { key: string; name: string } | { key: string; name: string }[] | null;
  type EvEmbed = { name: string; public_code: string } | { name: string; public_code: string }[] | null;
  type ConEmbed = { display_name: string } | { display_name: string }[] | null;
  type EntryObj = { public_code: string; contestants: ConEmbed };
  type EntryEmbed = EntryObj | EntryObj[] | null;

  const org = Array.isArray(inv.organizations as OrgEmbed)
    ? (inv.organizations as OrgEmbed[])[0]
    : (inv.organizations as OrgEmbed);
  const tpl = Array.isArray(inv.role_templates as TplEmbed)
    ? (inv.role_templates as TplEmbed[])[0]
    : (inv.role_templates as TplEmbed);
  const ev = Array.isArray(inv.events as EvEmbed)
    ? (inv.events as EvEmbed[])[0]
    : (inv.events as EvEmbed);
  const ceRaw = inv.contestant_entries as EntryEmbed;
  const ce = (Array.isArray(ceRaw) ? ceRaw[0] : ceRaw) as EntryObj | null | undefined;
  const conRaw = ce?.contestants ?? null;
  const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;

  const expired = new Date(String(inv.expires_at)).getTime() <= Date.now();
  const status = inv.accepted_at
    ? "accepted"
    : inv.revoked_at
    ? "revoked"
    : expired
    ? "expired"
    : "pending";

  return NextResponse.json({
    invitation: {
      id: String(inv.id),
      organizationId: String(inv.organization_id),
      organizationName: (org as { name?: string } | null)?.name ?? "Organization",
      invitedEmail: String(inv.email),
      existingAccount: Boolean(existingProfile),
      roleKey: (tpl as { key?: string } | null)?.key ?? "member",
      roleName: (tpl as { name?: string } | null)?.name ?? "Team Member",
      eventName: (ev as { name?: string } | null)?.name ?? null,
      eventCode: (ev as { public_code?: string } | null)?.public_code ?? null,
      contestantName: (con as { display_name?: string } | null)?.display_name ?? null,
      contestantCode: (ce as { public_code?: string } | null)?.public_code ?? null,
      expiresAt: String(inv.expires_at),
      status,
    },
    viewer: user
      ? {
          id: user.id,
          email: user.email ?? "",
        }
      : null,
  });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`invite-accept:ip:${ip}`, 10, 900);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const body = await req.json().catch(() => null);
  const parsed = AcceptBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  if (parsed.data.password) {
    const pwErr = validateStrongPassword(parsed.data.password);
    if (pwErr) {
      return NextResponse.json(
        { error: "WEAK_PASSWORD", message: pwErr },
        { status: 400 }
      );
    }
  }

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const admin = createAdminClient();

  const { data: inv } = await admin
    .from("organization_invitations")
    .select("id, organization_id, email, accepted_at, revoked_at, expires_at, role_templates(key)")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!inv) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Invitation not found." },
      { status: 404 }
    );
  }

  if (inv.accepted_at || inv.revoked_at || new Date(String(inv.expires_at)).getTime() <= Date.now()) {
    return NextResponse.json(
      { error: "NOT_USABLE", message: "This invitation has already been accepted, revoked, or expired." },
      { status: 400 }
    );
  }

  let targetUserId: string | null = null;
  let createdNewUser = false;
  const currentUser = await getCurrentUser();

  if (currentUser) {
    targetUserId = currentUser.id;
  } else if (parsed.data.password) {
    // Provision brand-new user account for the invited email if no profile exists yet
    const invitedEmail = String(inv.email).toLowerCase();
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", escapeIlikePattern(invitedEmail))
      .maybeSingle();

    if (existingProfile) {
      return NextResponse.json(
        {
          error: "EXISTING_ACCOUNT",
          message: "An account already exists for this email. Sign in with your password first.",
        },
        { status: 409 }
      );
    }

    const { data: createdAuth, error: createErr } = await admin.auth.admin.createUser({
      email: invitedEmail,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName?.trim() || invitedEmail.split("@")[0],
      },
    });

    if (createErr || !createdAuth?.user) {
      return NextResponse.json(
        { error: "CREATE_USER_FAILED", message: createErr?.message || "Could not create user account." },
        { status: 400 }
      );
    }

    targetUserId = createdAuth.user.id;
    createdNewUser = true;
  } else {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sign in or set a password to accept this invitation." },
      { status: 401 }
    );
  }

  const { data: assignmentId, error } = await admin.rpc("app_accept_invitation", {
    p_token_hash: tokenHash,
    p_user: targetUserId,
  });

  if (error) {
    const friendly = error.message.includes("INVITATION_EMAIL_MISMATCH")
      ? `Please sign in as ${String(inv.email)} to accept this invitation.`
      : error.message.includes("INVITATION_NOT_USABLE")
      ? "This invitation has already been accepted, revoked, or expired."
      : error.message;
    return NextResponse.json({ error: "ACCEPT_FAILED", message: friendly }, { status: 400 });
  }

  type TplKeyEmbed = { key: string } | { key: string }[] | null;
  const tpl = Array.isArray(inv.role_templates as TplKeyEmbed)
    ? (inv.role_templates as TplKeyEmbed[])[0]
    : (inv.role_templates as TplKeyEmbed);

  return NextResponse.json({
    ok: true,
    createdNewUser,
    invitedEmail: String(inv.email).toLowerCase(),
    assignmentId,
    organizationId: String(inv.organization_id),
    roleKey: (tpl as { key?: string } | null)?.key ?? "member",
  });
}
