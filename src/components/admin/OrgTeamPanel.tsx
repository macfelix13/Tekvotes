"use client";

import { useCallback, useEffect, useState } from "react";
import {
  UserPlus,
  Shield,
  Copy,
  Trash2,
  Loader2,
  Mail,
  CheckCircle2,
  Clock,
  Crown,
} from "lucide-react";

interface RoleAssignmentItem {
  id: string;
  roleKey: string;
  roleName: string;
  eventName: string | null;
  eventCode: string | null;
  contestantName: string | null;
  contestantCode: string | null;
  canDelegate: boolean;
  grantedAt: string;
}

interface OrgMemberRow {
  userId: string;
  email: string;
  displayName: string;
  isOwner: boolean;
  joinedAt: string;
  assignments: RoleAssignmentItem[];
}

interface OrgInvitationRow {
  id: string;
  email: string;
  roleKey: string;
  roleName: string;
  eventName: string | null;
  eventCode: string | null;
  contestantName: string | null;
  contestantCode: string | null;
  canDelegate: boolean;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  createdAt: string;
}

interface ContestantEntryOption {
  id: string;
  eventId: string;
  publicCode: string;
  displayName: string;
}

interface OrgTeamPanelProps {
  organizationId: string;
  isOwner: boolean;
  canInviteOrgAdmin?: boolean;
  events: Array<{ id: string; name: string; code: string }>;
  onNotice: (notice: { kind: "ok" | "err"; text: string }) => void;
}

export function OrgTeamPanel({
  organizationId,
  isOwner,
  canInviteOrgAdmin = true,
  events,
  onNotice,
}: OrgTeamPanelProps) {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<OrgMemberRow[]>([]);
  const [invitations, setInvitations] = useState<OrgInvitationRow[]>([]);
  const [contestantEntries, setContestantEntries] = useState<ContestantEntryOption[]>([]);

  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState<"org_admin" | "event_manager" | "contestant_manager">(
    canInviteOrgAdmin ? "org_admin" : "contestant_manager"
  );
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id ?? "");
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [canDelegate, setCanDelegate] = useState(false);
  const [allowFinanceView, setAllowFinanceView] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [latestInvite, setLatestInvite] = useState<{
    email: string;
    roleName: string;
    inviteUrl: string;
    emailSent: boolean;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [revokingRa, setRevokingRa] = useState<{
    assignmentId: string;
    memberEmail: string;
    roleLabel: string;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  const loadTeam = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/v1/org/team?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setMembers((data.members ?? []) as OrgMemberRow[]);
        setInvitations((data.invitations ?? []) as OrgInvitationRow[]);
        setContestantEntries((data.contestantEntries ?? []) as ContestantEntryOption[]);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/v1/org/team?organizationId=${encodeURIComponent(organizationId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json().catch(() => null))
      .then((data) => {
        if (!active || !data) return;
        setMembers((data.members ?? []) as OrgMemberRow[]);
        setInvitations((data.invitations ?? []) as OrgInvitationRow[]);
        setContestantEntries((data.contestantEntries ?? []) as ContestantEntryOption[]);
      })
      .catch(() => null)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organizationId]);

  const entriesForSelectedEvent = contestantEntries.filter(
    (ce) => ce.eventId === selectedEventId
  );

  const activeEntryId =
    entriesForSelectedEvent.some((e) => e.id === selectedEntryId)
      ? selectedEntryId
      : entriesForSelectedEvent[0]?.id ?? "";

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    if (roleKey === "contestant_manager" && !activeEntryId) {
      onNotice({
        kind: "err",
        text: "Register at least one contestant in the selected event before inviting a Contestant Manager.",
      });
      return;
    }

    setBusyId("create-invite");
    try {
      const res = await fetch("/api/v1/org/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          email: email.trim(),
          roleKey,
          eventId: roleKey === "org_admin" ? null : selectedEventId,
          entryId: roleKey === "contestant_manager" ? activeEntryId : null,
          canDelegate: roleKey !== "contestant_manager" ? canDelegate : false,
          allowFinanceView: roleKey === "org_admin" && isOwner ? allowFinanceView : false,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.inviteUrl) {
        onNotice({ kind: "err", text: data?.message || "Failed to create invitation." });
        return;
      }

      setLatestInvite({
        email: email.trim().toLowerCase(),
        roleName: String(data.roleName ?? roleKey),
        inviteUrl: String(data.inviteUrl),
        emailSent: Boolean(data.emailSent),
      });
      setEmail("");
      onNotice({
        kind: "ok",
        text: data.emailSent
          ? `Invitation emailed to ${email.trim().toLowerCase()}!`
          : `Invitation created for ${email.trim().toLowerCase()} — copy the invite link below to share.`,
      });
      await loadTeam();
    } catch {
      onNotice({ kind: "err", text: "Network error sending invitation." });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      onNotice({ kind: "ok", text: "Invitation link copied to clipboard!" });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotice({ kind: "err", text: "Browser blocked clipboard copy." });
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    setBusyId(`inv-${invitationId}`);
    try {
      const res = await fetch("/api/v1/org/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke_invitation",
          organizationId,
          invitationId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Could not revoke invitation." });
        return;
      }
      onNotice({ kind: "ok", text: "Pending invitation revoked." });
      await loadTeam();
    } catch {
      onNotice({ kind: "err", text: "Network error revoking invitation." });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRevokeRole = async () => {
    if (!revokingRa) return;
    setBusyId(`ra-${revokingRa.assignmentId}`);
    try {
      const res = await fetch("/api/v1/org/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke_assignment",
          organizationId,
          assignmentId: revokingRa.assignmentId,
          reason: revokeReason.trim() || "Revoked by organisation manager",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Failed to revoke role." });
        return;
      }
      onNotice({
        kind: "ok",
        text: `Revoked ${revokingRa.roleLabel} from ${revokingRa.memberEmail}.`,
      });
      setRevokingRa(null);
      setRevokeReason("");
      await loadTeam();
    } catch {
      onNotice({ kind: "err", text: "Network error revoking role." });
    } finally {
      setBusyId(null);
    }
  };

  const pendingInvites = invitations.filter((i) => i.status === "pending");

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Invite Co-Admin / Event Manager / Contestant Manager */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#2E269E] inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" /> Role Delegation &amp; Invitations
            </span>
            <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
              Invite Co-Admins, Event Managers &amp; Contestant Managers
            </h2>
            <p className="text-xs text-[#575B70]">
              Delegate scoped permissions safely. Contestant Managers can only edit their assigned nominee&apos;s bio, photos, and social links.
            </p>
          </div>

          <form onSubmit={handleSendInvite} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">
                Invitee Email Address *
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. manager@example.com"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
                <Mail className="w-4 h-4 text-[#575B70] absolute left-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">
                Delegated Role *
              </label>
              <select
                value={roleKey}
                onChange={(e) =>
                  setRoleKey(e.target.value as "org_admin" | "event_manager" | "contestant_manager")
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-semibold text-[#11131C]"
              >
                {canInviteOrgAdmin ? (
                  <option value="org_admin">
                    Organization Co-Admin (All Events, Contestants &amp; Ticketing)
                  </option>
                ) : null}
                <option value="event_manager">
                  Event Manager (Single Selected Event)
                </option>
                <option value="contestant_manager">
                  Contestant Manager (Single Assigned Nominee / Contestant Only)
                </option>
              </select>
            </div>

            {roleKey !== "org_admin" ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <div className={roleKey === "event_manager" ? "sm:col-span-2" : ""}>
                  <label className="block font-bold text-[#575B70] uppercase mb-1">
                    Scoped Event *
                  </label>
                  <select
                    value={selectedEventId}
                    onChange={(e) => {
                      setSelectedEventId(e.target.value);
                      setSelectedEntryId("");
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name} ({ev.code})
                      </option>
                    ))}
                  </select>
                </div>

                {roleKey === "contestant_manager" ? (
                  <div>
                    <label className="block font-bold text-[#575B70] uppercase mb-1">
                      Assigned Contestant *
                    </label>
                    {entriesForSelectedEvent.length === 0 ? (
                      <div className="px-3 py-2.5 rounded-xl bg-[#FDF5E2] border border-[#A36E0A]/30 text-[11px] font-semibold text-[#A36E0A]">
                        No contestants in this event yet.
                      </div>
                    ) : (
                      <select
                        value={activeEntryId}
                        onChange={(e) => setSelectedEntryId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
                      >
                        {entriesForSelectedEvent.map((ce) => (
                          <option key={ce.id} value={ce.id}>
                            {ce.displayName} ({ce.publicCode})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {roleKey !== "contestant_manager" ? (
              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canDelegate}
                    onChange={(e) => setCanDelegate(e.target.checked)}
                    className="rounded border-[#E2E0D8] text-[#2E269E]"
                  />
                  <span className="font-semibold text-[#11131C]">
                    Allow inviting sub-managers within their scope (<code className="font-mono">can_delegate</code>)
                  </span>
                </label>

                {roleKey === "org_admin" && isOwner ? (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowFinanceView}
                      onChange={(e) => setAllowFinanceView(e.target.checked)}
                      className="rounded border-[#E2E0D8] text-[#2E269E]"
                    />
                    <span className="font-semibold text-[#11131C]">
                      Allow viewing financial escrow &amp; payout balances (<code className="font-mono">organization.finance.view</code>)
                    </span>
                  </label>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={
                busyId === "create-invite" ||
                !email.trim() ||
                (roleKey !== "org_admin" && events.length === 0)
              }
              className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-bold text-xs hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busyId === "create-invite" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>{busyId === "create-invite" ? "Creating Invitation..." : "Send Invitation & Generate Link"}</span>
            </button>
          </form>

          {latestInvite ? (
            <div className="p-4 rounded-2xl bg-[#11131C] text-white space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase text-[#EAB338] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Invitation Ready · {latestInvite.roleName}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink(latestInvite.inviteUrl)}
                  className="px-2.5 py-1 rounded-lg bg-[#EAB338] text-[#11131C] font-bold text-[11px] hover:bg-[#D49C1F] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedLink ? "Copied!" : "Copy Invite Link"}</span>
                </button>
              </div>
              <p className="text-[11px] text-white/80">
                Share with <strong>{latestInvite.email}</strong> (WhatsApp or email):
              </p>
              <div className="p-2 rounded-lg bg-white/10 font-mono text-[11px] break-all text-white/90">
                {latestInvite.inviteUrl}
              </div>
            </div>
          ) : null}
        </div>

        {/* Pending Invitations */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#A36E0A] inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Pending Acceptance
              </span>
              <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                Open Invitations ({pendingInvites.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-[#575B70]">Loading invitations...</div>
          ) : pendingInvites.length === 0 ? (
            <p className="text-xs text-[#575B70] py-4">
              No pending invitations. Sent invites expire automatically after 7 days if unused.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#11131C] truncate">{inv.email}</div>
                    <div className="text-[11px] text-[#2E269E] font-semibold">
                      {inv.roleName}
                      {inv.eventName ? ` · ${inv.eventName}` : ""}
                      {inv.contestantName ? ` → ${inv.contestantName} (${inv.contestantCode})` : ""}
                    </div>
                    <div className="text-[10px] text-[#575B70]">
                      Expires {inv.expiresAt.slice(0, 10)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `inv-${inv.id}`}
                    onClick={() => void handleRevokeInvitation(inv.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#C43232]/30 bg-white text-[#C43232] font-bold hover:bg-[#C43232]/10 shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Team Members & Assigned Roles */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
        <div className="border-b border-[#E2E0D8] pb-3">
          <span className="text-xs font-bold uppercase text-[#0D8A5B] inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" /> Active Workspace Roster
          </span>
          <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
            Team Members &amp; Delegated Roles ({members.length})
          </h2>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[#575B70]">Loading team roster...</div>
        ) : (
          <div className="space-y-3">
            {members.map((m) => (
              <div
                key={m.userId}
                className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading font-bold text-sm text-[#11131C]">
                      {m.displayName}
                    </span>
                    <span className="text-[#575B70]">{m.email}</span>
                    {m.isOwner ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAB338] text-[#11131C] text-[10px] font-extrabold uppercase">
                        <Crown className="w-3 h-3" /> Organization Owner
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-[#575B70] mt-0.5">
                    Joined {m.joinedAt.slice(0, 10)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {m.assignments
                    .filter((ra) => ra.roleKey !== "org_owner")
                    .map((ra) => {
                      const scopeText = ra.contestantName
                        ? `${ra.roleName}: ${ra.contestantName} (${ra.contestantCode})`
                        : ra.eventName
                        ? `${ra.roleName}: ${ra.eventName}`
                        : ra.roleName;
                      return (
                        <div
                          key={ra.id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D8]"
                        >
                          <span className="font-semibold text-[#2E269E]">{scopeText}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeReason("");
                              setRevokingRa({
                                assignmentId: ra.id,
                                memberEmail: m.email,
                                roleLabel: scopeText,
                              });
                            }}
                            className="text-[#C43232] hover:underline font-bold cursor-pointer"
                            title="Revoke role"
                          >
                            Revoke
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {revokingRa ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-4 text-xs">
            <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
              Revoke Delegated Role?
            </h3>
            <p className="text-[#575B70]">
              Revoking <strong>{revokingRa.roleLabel}</strong> from{" "}
              <strong>{revokingRa.memberEmail}</strong>. This action is recorded in the audit log.
            </p>
            <div>
              <label className="block font-bold uppercase text-[#575B70] mb-1">
                Audit Reason *
              </label>
              <input
                type="text"
                required
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g. Campaign ended / Role reassigned"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevokingRa(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E0D8] font-bold text-[#11131C] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `ra-${revokingRa.assignmentId}` || revokeReason.trim().length < 2}
                onClick={() => void handleConfirmRevokeRole()}
                className="px-4 py-2 rounded-xl bg-[#C43232] text-white font-bold hover:bg-[#B32D2D] disabled:opacity-50 cursor-pointer"
              >
                {busyId === `ra-${revokingRa.assignmentId}` ? "Revoking..." : "Confirm Revoke"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
