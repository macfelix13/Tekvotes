import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import type { AuthPortalScope } from "@/lib/supabase/portal-scope";

export interface OrgMembership {
  id: string;
  slug: string;
  name: string;
  status: string;
  defaultCurrency: string;
  isOwner: boolean;
}

export interface UserAccess {
  isSuperAdmin: boolean;
  platformRoles: string[];
  organizations: OrgMembership[];
}

export interface MfaAssuranceStatus {
  hasVerifiedTotp: boolean;
  mfaRequired: boolean;
}

export async function getMfaAssuranceStatus(): Promise<MfaAssuranceStatus> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) {
      return { hasVerifiedTotp: false, mfaRequired: false };
    }
    const hasVerifiedTotp = data.nextLevel === "aal2" || data.currentLevel === "aal2";
    const mfaRequired = data.nextLevel === "aal2" && data.currentLevel !== "aal2";
    return { hasVerifiedTotp, mfaRequired };
  } catch {
    return { hasVerifiedTotp: false, mfaRequired: false };
  }
}

export async function getCurrentUser(scope?: AuthPortalScope): Promise<User | null> {
  const supabase = await createClient(scope);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}

export async function getUserAccess(userId: string): Promise<UserAccess> {
  const admin = createAdminClient();

  const [{ data: staffRows }, { data: memberRows }] = await Promise.all([
    admin
      .from("platform_staff")
      .select("platform_role")
      .eq("user_id", userId)
      .is("revoked_at", null),
    admin
      .from("organization_members")
      .select("is_owner, organizations(id, slug, name, status, default_currency)")
      .eq("user_id", userId)
      .eq("status", "active"),
  ]);

  const platformRoles = (staffRows ?? []).map((r) => String(r.platform_role));
  const isSuperAdmin = platformRoles.includes("super_admin");

  type OrgRow = {
    id: string;
    slug: string;
    name: string;
    status: string;
    default_currency: string;
  };

  const organizations: OrgMembership[] = [];
  for (const row of memberRows ?? []) {
    const raw = row.organizations as OrgRow | OrgRow[] | null;
    const org = Array.isArray(raw) ? raw[0] : raw;
    if (!org) continue;
    organizations.push({
      id: org.id,
      slug: org.slug,
      name: org.name,
      status: org.status,
      defaultCurrency: org.default_currency,
      isOwner: Boolean(row.is_owner),
    });
  }

  return { isSuperAdmin, platformRoles, organizations };
}

export async function requireSuperAdminPage(): Promise<{
  user: User;
  access: UserAccess;
  authorized: boolean;
  mfa: MfaAssuranceStatus;
}> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?redirectTo=/admin");
  }
  const [access, mfa] = await Promise.all([
    getUserAccess(user.id),
    getMfaAssuranceStatus(),
  ]);
  return { user, access, authorized: access.isSuperAdmin, mfa };
}

export async function requireOrgPage(requestedOrgId?: string): Promise<{
  user: User;
  access: UserAccess;
  activeOrg: OrgMembership | null;
  availableOrgs: OrgMembership[];
  mfa: MfaAssuranceStatus;
}> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?redirectTo=/org");
  }
  const [access, mfa] = await Promise.all([
    getUserAccess(user.id),
    getMfaAssuranceStatus(),
  ]);
  let availableOrgs = access.organizations;

  if (access.isSuperAdmin) {
    const admin = createAdminClient();
    const { data: allApproved } = await admin
      .from("organizations")
      .select("id, slug, name, status, default_currency")
      .eq("status", "approved")
      .order("created_at", { ascending: true });

    if (allApproved && allApproved.length > 0) {
      availableOrgs = allApproved.map((o) => ({
        id: o.id as string,
        slug: o.slug as string,
        name: o.name as string,
        status: o.status as string,
        defaultCurrency: o.default_currency as string,
        isOwner: true,
      }));
    }
  }

  const activeOrg =
    (requestedOrgId ? availableOrgs.find((o) => o.id === requestedOrgId) : null) ??
    availableOrgs[0] ??
    null;

  return { user, access, activeOrg, availableOrgs, mfa };
}

export async function requireApiSuperAdmin(): Promise<
  | { ok: true; user: User; access: UserAccess }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "UNAUTHENTICATED", message: "Sign in required." }, { status: 401 }),
    };
  }
  const [access, mfa] = await Promise.all([
    getUserAccess(user.id),
    getMfaAssuranceStatus(),
  ]);
  if (!access.isSuperAdmin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "FORBIDDEN", message: "Super Admin permission required." }, { status: 403 }),
    };
  }
  if (mfa.mfaRequired) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "MFA_REQUIRED",
          message: "Two-factor authentication (2FA) verification is required for Super Admin actions.",
        },
        { status: 403 },
      ),
    };
  }
  return { ok: true, user, access };
}

export async function requireApiOrgMember(organizationId: string): Promise<
  | { ok: true; user: User; access: UserAccess }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "UNAUTHENTICATED", message: "Sign in required." }, { status: 401 }),
    };
  }
  const [access, mfa] = await Promise.all([
    getUserAccess(user.id),
    getMfaAssuranceStatus(),
  ]);
  const isMember = access.organizations.some((o) => o.id === organizationId && o.status === "approved");
  if (!access.isSuperAdmin && !isMember) {
    return {
      ok: false,
      response: NextResponse.json({ error: "FORBIDDEN", message: "Organization access required." }, { status: 403 }),
    };
  }
  if (mfa.mfaRequired) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "MFA_REQUIRED",
          message: "Two-factor authentication (2FA) verification is required.",
        },
        { status: 403 },
      ),
    };
  }
  return { ok: true, user, access };
}

export interface OrgScope {
  eventId?: string | null;
  categoryId?: string | null;
  entryId?: string | null;
}

export interface OrgRoleContext {
  isSuperAdmin: boolean;
  isOwner: boolean;
  hasOrgWideAccess: boolean;
  roleKeys: Set<string>;
  assignedEventIds: Set<string>;
  assignedEntryIds: Set<string>;
  hasPerm: (permKey: string, scope?: OrgScope) => boolean;
  hasAnyPerm: (permKeys: string[], scope?: OrgScope) => boolean;
  hasPermInAnyScope: (permKeys: string[]) => boolean;
}

interface ActiveRoleAssignmentRow {
  id: string;
  role_template_id: string;
  event_id: string | null;
  category_id: string | null;
  entry_id: string | null;
  can_delegate: boolean;
  expires_at: string | null;
  role_templates: { key: string } | { key: string }[] | null;
  role_assignment_overrides: Array<{ permission_key: string; effect: string }> | null;
}

export async function getOrgRoleContext(
  userId: string,
  organizationId: string,
  existingAccess?: UserAccess
): Promise<OrgRoleContext> {
  const access = existingAccess ?? (await getUserAccess(userId));
  const isSuperAdmin = access.isSuperAdmin;
  const orgMembership = access.organizations.find(
    (o) => o.id === organizationId && o.status === "approved"
  );
  const isOwner = Boolean(orgMembership?.isOwner);

  if (isSuperAdmin || isOwner) {
    return {
      isSuperAdmin,
      isOwner,
      hasOrgWideAccess: true,
      roleKeys: new Set(isOwner ? ["org_owner"] : []),
      assignedEventIds: new Set<string>(),
      assignedEntryIds: new Set<string>(),
      hasPerm: () => true,
      hasAnyPerm: () => true,
      hasPermInAnyScope: () => true,
    };
  }

  const admin = createAdminClient();
  const { data: raRows } = await admin
    .from("role_assignments")
    .select(
      "id, role_template_id, event_id, category_id, entry_id, can_delegate, expires_at, role_templates(key), role_assignment_overrides(permission_key, effect)"
    )
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("status", "active");

  const nowMs = Date.now();
  const activeAssignments = ((raRows ?? []) as ActiveRoleAssignmentRow[]).filter(
    (ra) => !ra.expires_at || new Date(ra.expires_at).getTime() > nowMs
  );

  const templateIds = Array.from(
    new Set(activeAssignments.map((ra) => ra.role_template_id).filter(Boolean))
  );

  const templatePermsById = new Map<string, Set<string>>();
  if (templateIds.length > 0) {
    const { data: rtpRows } = await admin
      .from("role_template_permissions")
      .select("role_template_id, permission_key")
      .in("role_template_id", templateIds);

    for (const rtp of rtpRows ?? []) {
      const tid = String(rtp.role_template_id);
      const set = templatePermsById.get(tid) ?? new Set<string>();
      set.add(String(rtp.permission_key));
      templatePermsById.set(tid, set);
    }
  }

  const roleKeys = new Set<string>();
  const assignedEventIds = new Set<string>();
  const assignedEntryIds = new Set<string>();

  for (const ra of activeAssignments) {
    const tplRaw = ra.role_templates;
    const tpl = Array.isArray(tplRaw) ? tplRaw[0] : tplRaw;
    if (tpl?.key) roleKeys.add(String(tpl.key));
    if (ra.event_id) assignedEventIds.add(String(ra.event_id));
    if (ra.entry_id) assignedEntryIds.add(String(ra.entry_id));
  }

  const hasOrgWideAccess = roleKeys.has("org_admin");

  const matchesScope = (ra: ActiveRoleAssignmentRow, scope?: OrgScope): boolean => {
    const evOk = ra.event_id == null || (scope?.eventId != null && ra.event_id === scope.eventId);
    const catOk =
      ra.category_id == null || (scope?.categoryId != null && ra.category_id === scope.categoryId);
    const entryOk =
      ra.entry_id == null || (scope?.entryId != null && ra.entry_id === scope.entryId);
    return evOk && catOk && entryOk;
  };

  const hasPerm = (permKey: string, scope?: OrgScope): boolean => {
    const matching = activeAssignments.filter((ra) => matchesScope(ra, scope));
    if (matching.length === 0) return false;

    let granted = false;
    for (const ra of matching) {
      const overrides = ra.role_assignment_overrides ?? [];
      if (overrides.some((o) => o.permission_key === permKey && o.effect === "deny")) {
        return false;
      }
      const tplPerms = templatePermsById.get(ra.role_template_id);
      if (
        tplPerms?.has(permKey) ||
        overrides.some((o) => o.permission_key === permKey && o.effect === "grant")
      ) {
        granted = true;
      }
    }
    return granted;
  };

  const hasAnyPerm = (permKeys: string[], scope?: OrgScope): boolean =>
    permKeys.some((k) => hasPerm(k, scope));

  const hasPermInAnyScope = (permKeys: string[]): boolean =>
    activeAssignments.some((ra) =>
      hasAnyPerm(permKeys, {
        eventId: ra.event_id,
        categoryId: ra.category_id,
        entryId: ra.entry_id,
      })
    );

  return {
    isSuperAdmin,
    isOwner,
    hasOrgWideAccess,
    roleKeys,
    assignedEventIds,
    assignedEntryIds,
    hasPerm,
    hasAnyPerm,
    hasPermInAnyScope,
  };
}

export async function requireApiOrgPerm(
  organizationId: string,
  requiredPerms: string | string[],
  scope?: OrgScope,
  options?: { anyScope?: boolean }
): Promise<
  | { ok: true; user: User; access: UserAccess; roleCtx: OrgRoleContext }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireApiOrgMember(organizationId);
  if (!auth.ok) return auth;

  const roleCtx = await getOrgRoleContext(auth.user.id, organizationId, auth.access);
  const perms = Array.isArray(requiredPerms) ? requiredPerms : [requiredPerms];
  const allowed = options?.anyScope
    ? roleCtx.hasPermInAnyScope(perms)
    : roleCtx.hasAnyPerm(perms, scope);

  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: "Your role does not have permission for this action." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: auth.user, access: auth.access, roleCtx };
}
