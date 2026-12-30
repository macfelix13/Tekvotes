"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { PortalSecurityButton } from "@/components/auth/PortalSecurityButton";
import { AdminBackupButton } from "@/components/admin/AdminBackupButton";
import { downloadCsv } from "@/lib/csv";
import {
  ContestantProfileModal,
  type EditableContestantProfile,
} from "@/components/admin/ContestantProfileModal";
import {
  EventProfileModal,
  type EditableEventProfile,
} from "@/components/admin/EventProfileModal";
import { AdminCmsPanel } from "@/components/admin/AdminCmsPanel";
import { AdminPushBroadcastPanel } from "@/components/admin/AdminPushBroadcastPanel";
import { AdminSecurityShieldPanel } from "@/components/admin/AdminSecurityShieldPanel";
import { AdminAuditLogPanel, type AdminAuditLogRow } from "@/components/admin/AdminAuditLogPanel";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";
import { AdminTrafficPanel, type AdminTrafficSummary } from "@/components/analytics/AdminTrafficPanel";
import { AdminSpeedInsightsPanel, type AdminSpeedInsightsSummary } from "@/components/analytics/AdminSpeedInsightsPanel";
import type { AnalyticsPayload } from "@/lib/analytics";
import type { PlatformCmsSettings, PlatformMarqueeItemRow } from "@/lib/cms";
import {
  Award,
  Building2,
  BarChart3,
  Landmark,
  CheckCircle2,
  Lock,
  FileSpreadsheet,
  ClipboardCheck,
  RotateCcw,
  Power,
  PauseCircle,
  PlayCircle,
  XCircle,
  LogOut,
  Loader2,
  AlertCircle,
  Users,
  Plus,
  Pencil,
  Search,
  User,
  Download,
  Sliders,
  Ticket,
  Trash2,
  ScrollText,
  ShieldAlert,
} from "lucide-react";

export interface AdminEventFundRow {
  id: string;
  organizationId: string;
  slug: string;
  eventCode: string;
  eventName: string;
  eventType: string;
  description: string;
  venue: string;
  eventDate: string | null;
  bannerUrl: string;
  ticketFlyerUrl: string;
  orgName: string;
  approvalStatus: string;
  votingStatus: string;
  votingOpensAt: string | null;
  votingClosesAt: string | null;
  currency: string;
  commissionBps: number;
  grossCollectedMinor: number;
  baseVotesMinor: number;
  commissionMinor: number;
  pendingEscrowMinor: number;
  availableMinor: number;
}

export interface AdminSettlementRow {
  id: string;
  organizationId: string;
  orgName: string;
  amountMinor: number;
  currency: string;
  status: string;
  destinationLabel: string;
  accountName: string;
  transferRef: string | null;
  createdAt: string;
}

export interface AdminOrgFundRow {
  organizationId: string;
  orgName: string;
  currency: string;
  eventsCount: number;
  totalBaseVotesMinor: number;
  totalCommissionMinor: number;
  pendingEscrowMinor: number;
  availablePostCloseMinor: number;
}

export interface AdminOrganizationRecord {
  id: string;
  slug: string;
  name: string;
  status: string;
  orgType: string;
  ownerName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  bio: string | null;
  eventsCount: number;
  createdAt: string;
}

export interface AdminPaymentFeeRecord {
  id: string;
  kind: "vote" | "ticket";
  reference: string;
  eventName: string;
  orgName: string;
  channel: string;
  currency: string;
  grossChargedMinor: number;
  baseAmountMinor: number;
  surchargeMinor: number;
  commissionBps: number;
  commissionMinor: number;
  providerFeeMinor: number;
  netPlatformMinor: number;
  organizerNetMinor: number;
  createdAt: string;
}

export interface AdminNominationRow {
  id: string;
  eventName: string;
  orgName: string;
  categoryName: string;
  nomineeName: string;
  nomineeBio: string | null;
  nomineePhotoUrl: string | null;
  nomineePhone: string | null;
  nomineeSocialUrl: string | null;
  nominatorName: string;
  nominatorEmail: string;
  nominatorPhone: string | null;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  createdAt: string;
}

export interface AdminApplicationRow {
  id: string;
  orgName: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string | null;
  orgType: string;
  description: string | null;
  website: string | null;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminUncreditedOrderRow {
  id: string;
  reference: string;
  maskedPhone: string;
  eventName: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export interface AdminCategoryRow {
  id: string;
  eventId: string;
  organizationId: string;
  eventName: string;
  name: string;
  resultsState: "hidden" | "live" | "final";
  liveVisibility: "ranks_only" | "counts" | "percent";
  contestantResultsVisible: boolean;
}

export interface AdminContestantRow {
  categoryEntryId: string;
  contestantId: string;
  organizationId: string;
  eventId: string;
  categoryId: string;
  eventName: string;
  orgName: string;
  categoryName: string;
  code: string;
  displayName: string;
  gender: string;
  bio: string;
  photoUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  facebookUrl: string;
  status: string;
  votes: number;
}

export interface AdminTicketOrderRow {
  id: string;
  reference: string;
  orgName: string;
  eventName: string;
  tierName: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  quantity: number;
  baseAmountMinor: number;
  commissionMinor: number;
  organizerNetMinor: number;
  totalAmountMinor: number;
  currency: string;
  status: string;
  paidAt: string | null;
  createdAt: string;
}

interface AdminConsoleProps {
  adminEmail: string;
  mfaEnabled?: boolean;
  eventFunds: AdminEventFundRow[];
  orgFunds: AdminOrgFundRow[];
  orgRecords?: AdminOrganizationRecord[];
  paymentFeeRecords?: AdminPaymentFeeRecord[];
  nominations?: AdminNominationRow[];
  applications: AdminApplicationRow[];
  uncreditedOrders: AdminUncreditedOrderRow[];
  categories: AdminCategoryRow[];
  contestants: AdminContestantRow[];
  settlements: AdminSettlementRow[];
  ticketOrders?: AdminTicketOrderRow[];
  auditLogs?: AdminAuditLogRow[];
  trafficSummary?: AdminTrafficSummary;
  speedSummary?: AdminSpeedInsightsSummary;
  analyticsData?: AnalyticsPayload;
  cmsSettings: PlatformCmsSettings;
  marqueeItems: PlatformMarqueeItemRow[];
  totals: {
    grossCollectedMinor: number;
    commissionMinor: number;
    activeEscrowMinor: number;
    closedAvailableMinor: number;
  };
}

const fmtGhs = (minor: number, currency = "GHS") =>
  `${currency} ${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function AdminConsoleClient({
  adminEmail,
  mfaEnabled = false,
  eventFunds,
  orgFunds,
  orgRecords = [],
  paymentFeeRecords = [],
  nominations = [],
  applications,
  uncreditedOrders,
  categories,
  contestants,
  settlements,
  ticketOrders = [],
  auditLogs = [],
  trafficSummary,
  speedSummary,
  analyticsData,
  cmsSettings,
  marqueeItems,
  totals,
}: AdminConsoleProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "treasury" | "analytics" | "tickets" | "contestants" | "orgs" | "nominations" | "approvals" | "refunds" | "audit" | "security" | "cms"
  >("treasury");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [commissionInputs, setCommissionInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(eventFunds.map((e) => [e.id, (e.commissionBps / 100).toFixed(1)]))
  );
  const [transferRefs, setTransferRefs] = useState<Record<string, string>>({});

  const [visCatId, setVisCatId] = useState(categories[0]?.id ?? "");
  const activeVisCat = categories.find((c) => c.id === visCatId) ?? categories[0];
  const [visState, setVisState] = useState<"hidden" | "live" | "final">(activeVisCat?.resultsState ?? "live");
  const [visMode, setVisMode] = useState<"ranks_only" | "counts" | "percent">(activeVisCat?.liveVisibility ?? "counts");
  const [visContestant, setVisContestant] = useState<boolean>(activeVisCat?.contestantResultsVisible ?? true);

  const handleSelectVisCat = (id: string) => {
    setVisCatId(id);
    const cat = categories.find((c) => c.id === id);
    if (cat) {
      setVisState(cat.resultsState);
      setVisMode(cat.liveVisibility);
      setVisContestant(cat.contestantResultsVisible);
    }
  };

  const handleSaveCategoryVisibility = async () => {
    if (!activeVisCat) return;
    setBusyId("admin-vis");
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/org/categories/${activeVisCat.id}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: activeVisCat.organizationId,
          resultsState: visState,
          liveVisibility: visMode,
          contestantResultsVisible: visContestant,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ kind: "err", text: data?.message || "Failed to update visibility settings." });
        return;
      }
      setNotice({
        kind: "ok",
        text: `Updated public & contestant visibility for "${activeVisCat.eventName} — ${activeVisCat.name}".`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error updating visibility." });
    } finally {
      setBusyId(null);
    }
  };

  const [contestantSearch, setContestantSearch] = useState("");
  const [contestantEventFilter, setContestantEventFilter] = useState("all");
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<EditableContestantProfile | null>(null);
  const [editingEvent, setEditingEvent] = useState<EditableEventProfile | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<AdminEventFundRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deletingContestant, setDeletingContestant] = useState<AdminContestantRow | null>(null);
  const [deleteContestantReason, setDeleteContestantReason] = useState("");
  const [refundingOrder, setRefundingOrder] = useState<AdminUncreditedOrderRow | null>(null);
  const [refundReason, setRefundReason] = useState("");

  const handleConfirmDeleteContestant = async () => {
    if (!deletingContestant) return;
    const target = deletingContestant;
    setBusyId(`del-con-${target.contestantId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/contestants/${target.contestantId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: deleteContestantReason.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Could not delete contestant profile.",
        });
        return;
      }
      setDeletingContestant(null);
      setDeleteContestantReason("");
      setNotice({
        kind: "ok",
        text: `Contestant profile "${target.displayName}" (${target.code}) was permanently deleted.`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error deleting contestant profile." });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundingOrder) return;
    const target = refundingOrder;
    setBusyId(`refund-${target.id}`);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: target.id,
          reason: refundReason.trim() || "Post-close uncredited late payment refund (ND-01)",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || `Failed to execute Paystack refund for ${target.reference}.`,
        });
        return;
      }
      setRefundingOrder(null);
      setRefundReason("");
      setNotice({
        kind: "ok",
        text: `Executed Paystack refund for ${target.reference} (Refund Ref: ${data.providerRefundId}).`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error executing Paystack refund." });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!deletingEvent) return;
    const target = deletingEvent;
    setBusyId(`del-${target.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/events/${target.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: deleteReason.trim() || "Deleted by Super Admin",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || `Failed to delete event "${target.eventName}".`,
        });
        return;
      }
      setDeletingEvent(null);
      setDeleteReason("");
      setNotice({
        kind: "ok",
        text: `Permanently deleted event "${target.eventName}" (${target.eventCode}).`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error deleting event." });
    } finally {
      setBusyId(null);
    }
  };

  const pendingApps = applications.filter((a) => a.status === "pending");
  const eventsNeedingAttention = eventFunds.filter(
    (e) => e.approvalStatus !== "approved" || e.votingStatus === "not_started"
  );

  const filteredContestants = contestants.filter((c) => {
    const matchesEvent = contestantEventFilter === "all" || c.eventId === contestantEventFilter;
    const q = contestantSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      c.displayName.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.eventName.toLowerCase().includes(q) ||
      c.orgName.toLowerCase().includes(q);
    return matchesEvent && matchesQ;
  });

  const saveEventCommission = async (eventId: string) => {
    const raw = Number(commissionInputs[eventId]);
    if (!Number.isFinite(raw) || raw < 0 || raw > 50) {
      setNotice({ kind: "err", text: "Commission must be between 0% and 50%." });
      return;
    }
    setBusyId(`comm-${eventId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/events/${eventId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_commission", commissionPct: raw }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ kind: "err", text: data?.message || "Could not update commission." });
        return;
      }
      setNotice({ kind: "ok", text: `Updated event commission to ${raw.toFixed(1)}%.` });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error updating commission." });
    } finally {
      setBusyId(null);
    }
  };

  const processSettlement = async (requestId: string, action: "complete" | "reject") => {
    setBusyId(`settle-${requestId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/settlements/${requestId}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          transferRef: transferRefs[requestId]?.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ kind: "err", text: data?.message || "Could not process payout request." });
        return;
      }
      setNotice({
        kind: "ok",
        text: action === "complete" ? "Payout marked completed & posted to ledger." : "Payout request rejected.",
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error processing payout." });
    } finally {
      setBusyId(null);
    }
  };

  const runEventAction = async (
    eventId: string,
    action: "approve" | "revoke" | "open_voting" | "pause" | "resume" | "close" | "release_funds",
    reason?: string
  ) => {
    setBusyId(eventId);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = { action, reason };
      if (action === "approve" && commissionInputs[eventId] !== undefined) {
        const pct = Number(commissionInputs[eventId]);
        if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
          setNotice({ kind: "err", text: "Commission percentage must be between 0% and 50% before approving." });
          return;
        }
        payload.commissionPct = pct;
      }

      const res = await fetch(`/api/v1/admin/events/${eventId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ kind: "err", text: data?.message || "Action failed." });
        return;
      }
      if (action === "release_funds") {
        setNotice({
          kind: "ok",
          text: `Released ${fmtGhs(Number(data?.releasedMinor ?? 0))} from escrow to organizer available balance.`,
        });
      } else {
        setNotice({ kind: "ok", text: `Updated event (${action.replace(/_/g, " ")}).` });
      }
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error performing action." });
    } finally {
      setBusyId(null);
    }
  };

  const decideApplication = async (appId: string, decision: "approve" | "reject") => {
    let reason: string | undefined;
    if (decision === "reject") {
      const input = window.prompt("Enter rejection reason (required):");
      if (!input || !input.trim()) return;
      reason = input.trim();
    }

    setBusyId(appId);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/applications/${appId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ kind: "err", text: data?.message || "Failed to update application." });
        return;
      }
      setNotice({
        kind: "ok",
        text:
          decision === "approve"
            ? `Approved application and provisioned organization (${data?.slug}).`
            : "Application rejected and audited.",
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error updating application." });
    } finally {
      setBusyId(null);
    }
  };

  const openCreateProfile = () => {
    setEditingProfile(null);
    setProfileModalOpen(true);
  };

  const openEditProfile = (c: AdminContestantRow) => {
    setEditingProfile({
      contestantId: c.contestantId,
      organizationId: c.organizationId,
      eventId: c.eventId,
      categoryId: c.categoryId,
      eventName: c.eventName,
      categoryName: c.categoryName,
      code: c.code,
      displayName: c.displayName,
      gender: c.gender,
      bio: c.bio,
      photoUrl: c.photoUrl,
      status: c.status,
      instagramUrl: c.instagramUrl,
      tiktokUrl: c.tiktokUrl,
      facebookUrl: c.facebookUrl,
    });
    setProfileModalOpen(true);
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-[#11131C] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
                Super Admin Treasury &amp; Governance
              </h1>
              <p className="text-xs font-mono text-[#EAB338]">
                Signed in as {adminEmail}
              </p>
              <p className="text-xs sm:text-sm text-[#C9CBD6] max-w-3xl pt-1">
                Review organiser applications, approve or pause events, release escrow funds, execute Paystack refunds, and inspect the audit log.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={eventFunds.length === 0}
                onClick={openCreateProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EAB338] text-[#11131C] font-bold text-xs hover:bg-[#D49C1F] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Contestant Profile
              </button>
              <Link
                href="/org"
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15"
              >
                Organiser View
              </Link>
              <AdminBackupButton />
              <PortalSecurityButton
                initialMfaEnabled={mfaEnabled}
                portalLabel="Super Admin Console"
              />
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>

          {notice ? (
            <div
              className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                notice.kind === "ok"
                  ? "bg-[#E6F6EF] border-[#0D8A5B]/30 text-[#0D8A5B]"
                  : "bg-[#C43232]/10 border-[#C43232]/30 text-[#C43232]"
              }`}
            >
              {notice.kind === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
          ) : null}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
              <span className="text-xs font-semibold text-[#575B70]">Credited Collections</span>
              <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-1">
                {fmtGhs(totals.grossCollectedMinor)}
              </div>
              <span className="text-[11px] text-[#575B70] mt-1 block">
                Gross collected (1.95% Paystack fee absorbed by platform)
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
              <span className="text-xs font-semibold text-[#575B70]">Platform Commission (10%)</span>
              <div className="font-heading font-extrabold text-2xl text-[#2E269E] mt-1">
                {fmtGhs(totals.commissionMinor)}
              </div>
              <span className="text-[11px] text-[#0D8A5B] font-semibold mt-1 block">
                Earned on base vote amount (OD-01)
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
              <span className="text-xs font-semibold text-[#575B70]">Held Escrow (L-ORG-PEND)</span>
              <div className="font-heading font-extrabold text-2xl text-[#A36E0A] mt-1">
                {fmtGhs(totals.activeEscrowMinor)}
              </div>
              <span className="text-[11px] text-[#575B70] mt-1 block">
                Locked until event closes &amp; funds release
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
              <span className="text-xs font-semibold text-[#575B70]">Available Post-Close (L-ORG-AVAIL)</span>
              <div className="font-heading font-extrabold text-2xl text-[#0D8A5B] mt-1">
                {fmtGhs(totals.closedAvailableMinor)}
              </div>
              <span className="text-[11px] text-[#0D8A5B] font-semibold mt-1 block">
                Eligible for post-close settlement
              </span>
            </div>
          </div>

          <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6 space-y-6 lg:space-y-0">
            <aside className="lg:sticky lg:top-24">
              <nav
                aria-label="Super Admin navigation"
                className="bg-white rounded-2xl border border-[#E2E0D8] p-2.5 shadow-xs flex flex-row flex-wrap lg:flex-col gap-1.5"
              >
                {(
                  [
                    { id: "treasury", label: "Event & Org Fund Ledgers", Icon: Landmark },
                    { id: "analytics", label: "Platform Analytics", Icon: BarChart3 },
                    { id: "tickets", label: `Ticket Sales Ledger (${ticketOrders.length})`, Icon: Ticket },
                    { id: "contestants", label: `Contestants & Profiles (${contestants.length})`, Icon: Users },
                    { id: "orgs", label: `Organisers & Records (${orgRecords.length})`, Icon: Building2 },
                    {
                      id: "nominations",
                      label: `Nominations (${nominations.filter((n) => n.status === "pending").length})`,
                      Icon: Award,
                    },
                    {
                      id: "approvals",
                      label: `Approvals (${pendingApps.length + eventsNeedingAttention.length})`,
                      Icon: ClipboardCheck,
                    },
                    {
                      id: "refunds",
                      label: `Uncredited Orders (${uncreditedOrders.length})`,
                      Icon: RotateCcw,
                    },
                    {
                      id: "audit",
                      label: `Audit Trail (${auditLogs.length})`,
                      Icon: ScrollText,
                    },
                    {
                      id: "security",
                      label: "Security · Shields",
                      Icon: ShieldAlert,
                    },
                    {
                      id: "cms",
                      label: "Site CMS & Marquee",
                      Icon: Sliders,
                    },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex lg:w-full items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-left transition-all cursor-pointer ${
                      activeTab === id
                        ? "bg-[#2E269E] text-white shadow-sm"
                        : "text-[#575B70] hover:text-[#11131C] hover:bg-[#F7F6F2]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="leading-snug">{label}</span>
                  </button>
                ))}
              </nav>
            </aside>

            <div className="min-w-0 space-y-6">

          {activeTab === "treasury" && (
            <>
              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E0D8] pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4" /> Ledger View: public.v_event_funds
                    </span>
                    <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                      Per-Event Fund Records &amp; Lifecycle Controls
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#0D8A5B] bg-[#E6F6EF] px-3 py-1 rounded-full">
                      Double-Entry Balanced (SUM Debit = SUM Credit)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `tekvotes-treasury-${new Date().toISOString().slice(0, 10)}.csv`,
                          [
                            "Event Code",
                            "Event Name",
                            "Organization",
                            "Approval",
                            "Voting",
                            "Fee %",
                            "Gross Collected",
                            "Commission",
                            "Pending Escrow",
                            "Available",
                            "Currency",
                          ],
                          eventFunds.map((e) => [
                            e.eventCode,
                            e.eventName,
                            e.orgName,
                            e.approvalStatus,
                            e.votingStatus,
                            (e.commissionBps / 100).toFixed(1),
                            (e.grossCollectedMinor / 100).toFixed(2),
                            (e.commissionMinor / 100).toFixed(2),
                            (e.pendingEscrowMinor / 100).toFixed(2),
                            (e.availableMinor / 100).toFixed(2),
                            e.currency,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                        <th className="py-3 px-3">Event</th>
                        <th className="py-3 px-3">Organization</th>
                        <th className="py-3 px-3">State</th>
                        <th className="py-3 px-3">Fee %</th>
                        <th className="py-3 px-3">Gross Collected</th>
                        <th className="py-3 px-3">Commission</th>
                        <th className="py-3 px-3">Pending Escrow</th>
                        <th className="py-3 px-3">Available</th>
                        <th className="py-3 px-3 text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8]">
                      {eventFunds.map((ef) => {
                        const isBusy = busyId === ef.id;
                        return (
                          <tr key={ef.id} className="hover:bg-[#F7F6F2]">
                            <td className="py-3.5 px-3">
                              <span className="font-mono font-bold text-[#2E269E] mr-1.5">{ef.eventCode}</span>
                              <Link href={`/competitions/${ef.slug}`} className="font-semibold text-[#11131C] hover:underline">
                                {ef.eventName}
                              </Link>
                            </td>
                            <td className="py-3.5 px-3 text-[#575B70]">{ef.orgName}</td>
                            <td className="py-3.5 px-3 space-x-1.5">
                              <span className="px-2 py-0.5 rounded-full font-bold bg-[#ECEBFF] text-[#2E269E]">
                                {ef.approvalStatus}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  ef.votingStatus === "active"
                                    ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                    : ef.votingStatus === "closed"
                                    ? "bg-[#E2E0D8] text-[#11131C]"
                                    : "bg-[#FDF5E2] text-[#A36E0A]"
                                }`}
                              >
                                {ef.votingStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-3">
                              {ef.votingStatus === "not_started" ? (
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max="50"
                                    aria-label={`Commission percentage for ${ef.eventName}`}
                                    value={commissionInputs[ef.id] ?? (ef.commissionBps / 100).toFixed(1)}
                                    onChange={(e) =>
                                      setCommissionInputs((prev) => ({ ...prev, [ef.id]: e.target.value }))
                                    }
                                    className="w-16 px-2 py-1 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-xs text-[#11131C]"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyId === `comm-${ef.id}`}
                                    onClick={() => void saveEventCommission(ef.id)}
                                    className="px-2 py-1 rounded-lg bg-[#ECEBFF] text-[#2E269E] font-bold hover:bg-[#DBD5FC] disabled:opacity-50 cursor-pointer"
                                  >
                                    {busyId === `comm-${ef.id}` ? "..." : "Save"}
                                  </button>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#575B70]">
                                  <Lock className="w-3 h-3" /> {(ef.commissionBps / 100).toFixed(1)}%
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 font-mono">{fmtGhs(ef.grossCollectedMinor, ef.currency)}</td>
                            <td className="py-3.5 px-3 font-mono text-[#2E269E] font-semibold">
                              {fmtGhs(ef.commissionMinor, ef.currency)}
                            </td>
                            <td className="py-3.5 px-3 font-mono text-[#A36E0A] font-semibold">
                              {fmtGhs(ef.pendingEscrowMinor, ef.currency)}
                            </td>
                            <td className="py-3.5 px-3 font-mono font-bold text-[#0D8A5B]">
                              {fmtGhs(ef.availableMinor, ef.currency)}
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingEvent({
                                      eventId: ef.id,
                                      organizationId: ef.organizationId,
                                      name: ef.eventName,
                                      code: ef.eventCode,
                                      eventType: ef.eventType,
                                      description: ef.description,
                                      venue: ef.venue,
                                      eventDate: ef.eventDate,
                                      bannerUrl: ef.bannerUrl,
                                      ticketFlyerUrl: ef.ticketFlyerUrl,
                                      votingOpensAt: ef.votingOpensAt,
                                      votingClosesAt: ef.votingClosesAt,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-bold hover:border-[#2E269E] hover:text-[#2E269E] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> Edit
                                </button>
                                <a
                                  href={`/api/v1/org/events/${ef.id}/audit-pdf`}
                                  download
                                  className="px-2.5 py-1 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-bold hover:border-[#2E269E] hover:text-[#2E269E] inline-flex items-center gap-1"
                                  title="Download Post-Event Audit PDF Report"
                                >
                                  <Download className="w-3 h-3" /> PDF
                                </a>
                                {ef.approvalStatus !== "approved" ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void runEventAction(ef.id, "approve")}
                                    className="px-2.5 py-1 rounded-lg bg-[#0D8A5B] text-white font-bold hover:bg-[#0C8258] disabled:opacity-50 cursor-pointer"
                                  >
                                    {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : "Approve"}
                                  </button>
                                ) : ef.votingStatus === "not_started" ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void runEventAction(ef.id, "open_voting")}
                                    className="px-2.5 py-1 rounded-lg bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                                  >
                                    Open Voting
                                  </button>
                                ) : ef.votingStatus === "active" ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void runEventAction(ef.id, "pause", "Admin review pause")}
                                      className="px-2.5 py-1 rounded-lg bg-[#FDF5E2] text-[#A36E0A] font-bold hover:bg-[#FCE8B2] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <PauseCircle className="w-3 h-3" /> Pause
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void runEventAction(ef.id, "close")}
                                      className="px-2.5 py-1 rounded-lg bg-[#11131C] text-white font-bold hover:bg-[#1C1F2E] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Power className="w-3 h-3 text-[#EAB338]" /> End Event
                                    </button>
                                  </>
                                ) : ef.votingStatus === "paused" ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void runEventAction(ef.id, "resume", "Admin resumed voting")}
                                      className="px-2.5 py-1 rounded-lg bg-[#0D8A5B] text-white font-bold hover:bg-[#0C8258] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <PlayCircle className="w-3 h-3" /> Resume
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void runEventAction(ef.id, "close")}
                                      className="px-2.5 py-1 rounded-lg bg-[#11131C] text-white font-bold hover:bg-[#1C1F2E] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Power className="w-3 h-3 text-[#EAB338]" /> End Event
                                    </button>
                                  </>
                                ) : ef.pendingEscrowMinor > 0 ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void runEventAction(ef.id, "release_funds")}
                                    className="px-3 py-1.5 rounded-lg bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                                  >
                                    Release Closed Funds
                                  </button>
                                ) : ef.availableMinor > 0 ? (
                                  <span className="inline-flex items-center gap-1 text-[#0D8A5B] font-bold">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Available to Settle
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[#575B70] font-semibold">
                                    <Lock className="w-3.5 h-3.5" /> Closed
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy || busyId === `del-${ef.id}`}
                                  onClick={() => {
                                    setDeleteReason("");
                                    setDeletingEvent(ef);
                                  }}
                                  title={`Delete ${ef.eventName}`}
                                  className="px-2.5 py-1 rounded-lg border border-[#C43232]/30 bg-white text-[#C43232] font-bold hover:bg-[#C43232]/10 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {eventFunds.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-[#575B70]">
                            No events created yet.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E0D8] pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase text-[#2E269E]">Organiser Withdrawals</span>
                    <h2 className="font-heading font-bold text-lg text-[#11131C]">
                      Payout Requests &amp; Settlement Processing
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-[#575B70]">
                    {settlements.filter((s) => s.status === "requested").length} awaiting payout
                  </span>
                </div>

                {settlements.length === 0 ? (
                  <p className="text-xs text-[#575B70]">No organizer payout requests submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {settlements.map((sr) => {
                      const isPending = ["requested", "under_finance_review", "finance_approved", "super_admin_approved"].includes(
                        sr.status
                      );
                      const isSettleBusy = busyId === `settle-${sr.id}`;
                      return (
                        <div
                          key={sr.id}
                          className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <strong className="text-sm text-[#11131C]">{sr.orgName}</strong>
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${
                                  sr.status === "completed"
                                    ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                    : sr.status === "rejected"
                                    ? "bg-[#C43232]/10 text-[#C43232]"
                                    : "bg-[#FDF5E2] text-[#A36E0A]"
                                }`}
                              >
                                {sr.status}
                              </span>
                            </div>
                            <p className="text-[#575B70] mt-1">
                              Amount: <strong className="font-mono text-[#11131C]">{fmtGhs(sr.amountMinor, sr.currency)}</strong> ·{" "}
                              {sr.destinationLabel} ({sr.accountName})
                              {sr.transferRef ? ` · Ref: ${sr.transferRef}` : ""}
                            </p>
                          </div>

                          {isPending ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={transferRefs[sr.id] ?? ""}
                                onChange={(e) =>
                                  setTransferRefs((prev) => ({ ...prev, [sr.id]: e.target.value }))
                                }
                                placeholder="Transfer Ref (optional)"
                                className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D8] text-xs text-[#11131C]"
                              />
                              <button
                                type="button"
                                disabled={isSettleBusy}
                                onClick={() => void processSettlement(sr.id, "complete")}
                                className="px-3 py-1.5 rounded-xl bg-[#0D8A5B] text-white font-bold hover:bg-[#0C8258] disabled:opacity-50 cursor-pointer"
                              >
                                {isSettleBusy ? "Processing..." : "Approve & Mark Paid"}
                              </button>
                              <button
                                type="button"
                                disabled={isSettleBusy}
                                onClick={() => void processSettlement(sr.id, "reject")}
                                className="px-3 py-1.5 rounded-xl border border-[#C43232]/30 text-[#C43232] font-bold hover:bg-[#C43232]/10 disabled:opacity-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <div className="border-b border-[#E2E0D8] pb-4">
                  <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                    <Landmark className="w-4 h-4" /> Ledger View: public.v_org_funds
                  </span>
                  <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                    Per-Organization Cumulative Fund Statements
                  </h2>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                        <th className="py-3 px-4">Organization</th>
                        <th className="py-3 px-4">Events</th>
                        <th className="py-3 px-4">Credited Base Votes</th>
                        <th className="py-3 px-4">Platform Commission</th>
                        <th className="py-3 px-4">Active Escrow (L-ORG-PEND)</th>
                        <th className="py-3 px-4 text-right">Available (L-ORG-AVAIL)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8]">
                      {orgFunds.map((of) => {
                        const rec = orgRecords.find((r) => r.id === of.organizationId);
                        return (
                          <tr key={of.organizationId} className="hover:bg-[#F7F6F2]">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#11131C] flex items-center gap-2">
                                <Building2 className="w-4 h-4 text-[#2E269E] shrink-0" />
                                <span>{of.orgName}</span>
                              </div>
                              {rec ? (
                                <div className="text-[11px] text-[#575B70] mt-0.5 pl-6">
                                  {rec.ownerName}
                                  {rec.contactEmail ? ` · ${rec.contactEmail}` : ""}
                                  {rec.contactPhone ? ` · ${rec.contactPhone}` : ""}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-3.5 px-4">{of.eventsCount}</td>
                            <td className="py-3.5 px-4 font-mono">{fmtGhs(of.totalBaseVotesMinor, of.currency)}</td>
                            <td className="py-3.5 px-4 font-mono text-[#2E269E] font-semibold">
                              {fmtGhs(of.totalCommissionMinor, of.currency)}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[#A36E0A] font-semibold">
                              {fmtGhs(of.pendingEscrowMinor, of.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-extrabold text-[#0D8A5B]">
                              {fmtGhs(of.availablePostCloseMinor, of.currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                      <Landmark className="w-4 h-4" /> Commission &amp; Paystack Fee Ledger
                    </span>
                    <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                      Per-Payment Commission (%) &amp; Paystack Fee Records ({paymentFeeRecords.length})
                    </h2>
                  </div>
                </div>

                {(() => {
                  const totalGross = paymentFeeRecords.reduce((a, r) => a + r.grossChargedMinor, 0);
                  const totalComm = paymentFeeRecords.reduce((a, r) => a + r.commissionMinor, 0);
                  const totalFees = paymentFeeRecords.reduce((a, r) => a + r.providerFeeMinor, 0);
                  const totalNet = paymentFeeRecords.reduce((a, r) => a + r.netPlatformMinor, 0);
                  const avgCommPct = totalGross > 0 ? ((totalComm / totalGross) * 100).toFixed(2) : "0.00";
                  const avgFeePct = totalGross > 0 ? ((totalFees / totalGross) * 100).toFixed(2) : "0.00";
                  return (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8]">
                        <span className="text-[11px] font-semibold text-[#575B70]">Gross Processed</span>
                        <div className="font-mono font-bold text-base text-[#11131C] mt-0.5">{fmtGhs(totalGross)}</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8]">
                        <span className="text-[11px] font-semibold text-[#575B70]">Platform Commission ({avgCommPct}%)</span>
                        <div className="font-mono font-bold text-base text-[#2E269E] mt-0.5">{fmtGhs(totalComm)}</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8]">
                        <span className="text-[11px] font-semibold text-[#575B70]">Paystack Fees ({avgFeePct}%)</span>
                        <div className="font-mono font-bold text-base text-[#C43232] mt-0.5">{fmtGhs(totalFees)}</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#E6F6EF] border border-[#0D8A5B]/30">
                        <span className="text-[11px] font-semibold text-[#0D8A5B]">Net Platform Revenue</span>
                        <div className="font-mono font-extrabold text-base text-[#0D8A5B] mt-0.5">{fmtGhs(totalNet)}</div>
                      </div>
                    </div>
                  );
                })()}

                {paymentFeeRecords.length === 0 ? (
                  <p className="text-sm text-[#575B70]">No credited payments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                          <th className="py-3 px-3">Date &amp; Ref</th>
                          <th className="py-3 px-3">Event / Org</th>
                          <th className="py-3 px-3">Channel</th>
                          <th className="py-3 px-3 text-right">Gross</th>
                          <th className="py-3 px-3 text-right">Commission %</th>
                          <th className="py-3 px-3 text-right">Paystack Fee %</th>
                          <th className="py-3 px-3 text-right">Net Platform</th>
                          <th className="py-3 px-3 text-right">Organiser Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E0D8]">
                        {paymentFeeRecords.map((r) => {
                          const commPct = (r.commissionBps / 100).toFixed(1);
                          const feePct =
                            r.grossChargedMinor > 0
                              ? ((r.providerFeeMinor / r.grossChargedMinor) * 100).toFixed(2)
                              : "0.00";
                          return (
                            <tr key={r.id} className="hover:bg-[#F7F6F2]">
                              <td className="py-3 px-3">
                                <span className="font-mono font-bold text-[#11131C] block">{r.reference}</span>
                                <span className="text-[10px] text-[#575B70]">
                                  {r.kind.toUpperCase()} ·{" "}
                                  {new Date(r.createdAt).toLocaleDateString("en-GB", {
                                    day: "2-digit",
                                    month: "short",
                                  })}
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                <span className="font-semibold text-[#11131C] block">{r.eventName}</span>
                                <span className="text-[10px] text-[#575B70]">{r.orgName}</span>
                              </td>
                              <td className="py-3 px-3 uppercase font-mono text-[11px] text-[#575B70]">
                                {r.channel.replace(/_/g, " ")}
                              </td>
                              <td className="py-3 px-3 text-right font-mono">
                                {fmtGhs(r.grossChargedMinor, r.currency)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-[#2E269E] font-semibold">
                                {commPct}% · {fmtGhs(r.commissionMinor, r.currency)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-[#C43232]">
                                {feePct}% · {fmtGhs(r.providerFeeMinor, r.currency)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-[#0D8A5B]">
                                {fmtGhs(r.netPlatformMinor, r.currency)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-semibold text-[#11131C]">
                                {fmtGhs(r.organizerNetMinor, r.currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "tickets" && (
            <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                    <Ticket className="w-4 h-4" /> Separate Box Office Ledger (public.ticket_orders)
                  </span>
                  <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                    All Platform Ticket Purchases &amp; Revenue Split ({ticketOrders.length})
                  </h2>
                  <p className="text-xs text-[#575B70]">
                    All ticket payments settle into the central Paystack treasury first, with platform commission deducted and organiser net share held in escrow until post-event release.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={ticketOrders.length === 0}
                  onClick={() =>
                    downloadCsv(
                      `tekvotes-ticket-sales-${new Date().toISOString().slice(0, 10)}.csv`,
                      ["Order Ref", "Org", "Event", "Tier", "Buyer", "Phone", "Email", "Qty", "Ticket Value", "Commission", "Org Net", "Status", "Date"],
                      ticketOrders.map((o) => [
                        o.reference,
                        o.orgName,
                        o.eventName,
                        o.tierName,
                        o.buyerName,
                        o.buyerPhone,
                        o.buyerEmail,
                        o.quantity,
                        (o.baseAmountMinor / 100).toFixed(2),
                        (o.commissionMinor / 100).toFixed(2),
                        (o.organizerNetMinor / 100).toFixed(2),
                        o.status,
                        o.paidAt ?? o.createdAt,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> Export Ticket Ledger CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                      <th className="py-3 px-3">Ticket Ref</th>
                      <th className="py-3 px-3">Buyer</th>
                      <th className="py-3 px-3">Event &amp; Tier</th>
                      <th className="py-3 px-3">Org</th>
                      <th className="py-3 px-3">Qty</th>
                      <th className="py-3 px-3">Ticket Value</th>
                      <th className="py-3 px-3">Commission</th>
                      <th className="py-3 px-3">Org Net</th>
                      <th className="py-3 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {ticketOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#F7F6F2]">
                        <td className="py-3 px-3 font-mono font-bold text-[#2E269E]">{o.reference}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#11131C]">{o.buyerName}</div>
                          <div className="text-[11px] text-[#575B70]">{o.buyerPhone}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#11131C]">{o.eventName}</div>
                          <div className="text-[11px] text-[#575B70]">{o.tierName}</div>
                        </td>
                        <td className="py-3 px-3 text-[#575B70]">{o.orgName}</td>
                        <td className="py-3 px-3 font-mono font-bold">{o.quantity}</td>
                        <td className="py-3 px-3 font-mono">{fmtGhs(o.baseAmountMinor, o.currency)}</td>
                        <td className="py-3 px-3 font-mono text-[#2E269E] font-semibold">
                          {fmtGhs(o.commissionMinor, o.currency)}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#0D8A5B] font-bold">
                          {fmtGhs(o.organizerNetMinor, o.currency)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                              o.status === "paid"
                                ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                : "bg-[#FDF5E2] text-[#A36E0A]"
                            }`}
                          >
                            {o.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {ticketOrders.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-[#575B70]">
                          No ticket purchases recorded yet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "contestants" && (
            <div className="space-y-6">
              {activeVisCat ? (
                <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
                    <div>
                      <span className="text-xs font-bold uppercase text-[#2E269E]">Rule OD-11 · Super Admin Controls</span>
                      <h2 className="font-heading font-bold text-base text-[#11131C]">
                        Public &amp; Contestant Leaderboard Visibility
                      </h2>
                    </div>
                    <select
                      value={activeVisCat.id}
                      onChange={(e) => handleSelectVisCat(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-semibold text-[#11131C]"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.eventName} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-[#575B70] uppercase mb-1.5">Public Results State</label>
                      <select
                        value={visState}
                        onChange={(e) => setVisState(e.target.value as "hidden" | "live" | "final")}
                        className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C] font-semibold"
                      >
                        <option value="live">Live (Public Visible)</option>
                        <option value="hidden">Hidden (Public Hidden)</option>
                        <option value="final">Final (Official Published)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-[#575B70] uppercase mb-1.5">Public Display Mode</label>
                      <select
                        value={visMode}
                        onChange={(e) => setVisMode(e.target.value as "ranks_only" | "counts" | "percent")}
                        className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C] font-semibold"
                      >
                        <option value="counts">Exact Votes &amp; Ranks</option>
                        <option value="percent">Percentage Share (%)</option>
                        <option value="ranks_only">Ranks Only (Hide Counts)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-[#575B70] uppercase mb-1.5">Contestant Tracker</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVisContestant((p) => !p)}
                          className={`flex-1 px-3 py-2 rounded-xl border font-bold text-left cursor-pointer ${
                            visContestant
                              ? "bg-[#E6F6EF] text-[#0D8A5B] border-[#0D8A5B]/40"
                              : "bg-[#F7F6F2] text-[#575B70] border-[#E2E0D8]"
                          }`}
                        >
                          {visContestant ? "Nominees Visible" : "Nominees Hidden"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === "admin-vis"}
                          onClick={() => void handleSaveCategoryVisibility()}
                          className="px-4 py-2 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === "admin-vis" ? "..." : "Save"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2E0D8] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase text-[#2E269E]">Platform Roster Management</span>
                  <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                    Contestant Profiles &amp; Portraits Across All Events
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={contestantEventFilter}
                    onChange={(e) => setContestantEventFilter(e.target.value)}
                    aria-label="Filter contestants by event"
                    className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
                  >
                    <option value="all">All events ({eventFunds.length})</option>
                    {eventFunds.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.eventName} ({ev.eventCode})
                      </option>
                    ))}
                  </select>
                  <div className="relative">
                    <input
                      type="text"
                      value={contestantSearch}
                      onChange={(e) => setContestantSearch(e.target.value)}
                      placeholder="Search name or code..."
                      className="pl-9 pr-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C] w-56"
                    />
                    <Search className="w-3.5 h-3.5 text-[#575B70] absolute left-3 top-2.5 pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    disabled={eventFunds.length === 0}
                    onClick={openCreateProfile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Contestant Profile
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                      <th className="py-3 px-3">Contestant Profile</th>
                      <th className="py-3 px-3">Code</th>
                      <th className="py-3 px-3">Event &amp; Category</th>
                      <th className="py-3 px-3">Organization</th>
                      <th className="py-3 px-3 text-right">Votes</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {filteredContestants.map((c) => (
                      <tr key={c.categoryEntryId} className="hover:bg-[#F7F6F2]">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            {c.photoUrl ? (
                              <img
                                src={c.photoUrl}
                                alt={c.displayName}
                                className="w-10 h-10 rounded-xl object-cover border border-[#E2E0D8] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-[#11131C] text-white flex items-center justify-center shrink-0">
                                <User className="w-4 h-4 text-white/70" />
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-[#11131C]">{c.displayName}</div>
                              {c.bio ? (
                                <p className="text-[11px] text-[#575B70] line-clamp-1 max-w-xs">{c.bio}</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#2E269E]">{c.code}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#11131C]">{c.eventName}</div>
                          <div className="text-[11px] text-[#575B70]">{c.categoryName}</div>
                        </td>
                        <td className="py-3 px-3 text-[#575B70]">{c.orgName}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#11131C]">
                          {c.votes.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProfile(c)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> Edit Profile
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingContestant(c);
                                setDeleteContestantReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E0D8] bg-white text-[#C43232] font-semibold hover:bg-[#FDECEC] hover:border-[#C43232]/40 cursor-pointer"
                              title="Delete contestant profile"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredContestants.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#575B70]">
                          No contestant profiles match this filter.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          )}

          {activeTab === "orgs" && (
            <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
              <div className="border-b border-[#E2E0D8] pb-4">
                <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" /> Tenant Directory (public.organizations)
                </span>
                <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                  Organizations &amp; Organiser Records ({orgRecords.length})
                </h2>
              </div>

              {orgRecords.length === 0 ? (
                <p className="text-sm text-[#575B70]">No organizations registered yet.</p>
              ) : (
                <div className="space-y-3">
                  {orgRecords.map((orgRec) => {
                    const safeWebsite =
                      orgRec.website && /^https?:\/\//i.test(orgRec.website) ? orgRec.website : null;
                    return (
                      <div
                        key={orgRec.id}
                        className="p-4 sm:p-5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading font-bold text-base text-[#11131C]">
                              {orgRec.name}
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#ECEBFF] text-[#2E269E] text-[10px] font-bold uppercase tracking-wider">
                              {orgRec.orgType.replace(/_/g, " ")}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                orgRec.status === "approved"
                                  ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                  : "bg-[#FDF5E2] text-[#A36E0A]"
                              }`}
                            >
                              {orgRec.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="font-mono text-[#575B70]">
                              {orgRec.eventsCount} event{orgRec.eventsCount === 1 ? "" : "s"}
                            </span>
                            <Link
                              href={`/organisers/${orgRec.slug}`}
                              target="_blank"
                              className="font-semibold text-[#2E269E] hover:underline"
                            >
                              Public Page →
                            </Link>
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs bg-white rounded-xl p-3 border border-[#E2E0D8]">
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                              Organiser / Owner
                            </span>
                            <span className="font-semibold text-[#11131C]">{orgRec.ownerName}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                              Email Address
                            </span>
                            {orgRec.contactEmail ? (
                              <a
                                href={`mailto:${orgRec.contactEmail}`}
                                className="font-mono text-[#2E269E] hover:underline break-all"
                              >
                                {orgRec.contactEmail}
                              </a>
                            ) : (
                              <span className="text-[#575B70]">Not set</span>
                            )}
                          </div>
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                              Phone / WhatsApp
                            </span>
                            {orgRec.contactPhone ? (
                              <a
                                href={`tel:${orgRec.contactPhone}`}
                                className="font-mono font-semibold text-[#11131C] hover:text-[#2E269E]"
                              >
                                {orgRec.contactPhone}
                              </a>
                            ) : (
                              <span className="text-[#575B70]">Not set</span>
                            )}
                          </div>
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                              Registered
                            </span>
                            <span className="font-mono text-[#11131C]">
                              {new Date(orgRec.createdAt).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          {safeWebsite ? (
                            <div className="sm:col-span-2 lg:col-span-4 pt-1 border-t border-[#E2E0D8]/70">
                              <span className="text-[10px] font-bold uppercase text-[#575B70] mr-2">
                                Website / Social:
                              </span>
                              <a
                                href={safeWebsite}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-[#2E269E] hover:underline break-all"
                              >
                                {safeWebsite}
                              </a>
                            </div>
                          ) : null}
                        </div>

                        {orgRec.bio ? (
                          <p className="text-xs text-[#575B70] bg-white/70 rounded-xl p-3 border border-[#E2E0D8]/80 whitespace-pre-line">
                            {orgRec.bio}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "nominations" && (
            <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
              <div className="border-b border-[#E2E0D8] pb-4">
                <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> Public Nominations Channel (public.event_nominations)
                </span>
                <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                  All Event Nominations ({nominations.length})
                </h2>
              </div>

              {nominations.length === 0 ? (
                <p className="text-sm text-[#575B70]">No nominations submitted across events yet.</p>
              ) : (
                <div className="space-y-3">
                  {nominations.map((nom) => {
                    const isBusy = busyId === nom.id;
                    const safeSocial =
                      nom.nomineeSocialUrl && /^https?:\/\//i.test(nom.nomineeSocialUrl)
                        ? nom.nomineeSocialUrl
                        : null;
                    return (
                      <div
                        key={nom.id}
                        className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-xs"
                      >
                        <div className="flex items-start gap-3.5 flex-1 min-w-0">
                          {nom.nomineePhotoUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={nom.nomineePhotoUrl}
                              alt={nom.nomineeName}
                              className="w-14 h-14 rounded-xl object-cover border border-[#E2E0D8] shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-[#11131C] text-white font-heading font-bold flex items-center justify-center shrink-0">
                              {nom.nomineeName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm text-[#11131C]">{nom.nomineeName}</strong>
                              <span className="px-2 py-0.5 rounded-full bg-[#ECEBFF] text-[#2E269E] text-[10px] font-bold">
                                {nom.eventName} · {nom.categoryName}
                              </span>
                              <span className="text-[11px] text-[#575B70]">({nom.orgName})</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  nom.status === "approved"
                                    ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                    : nom.status === "rejected"
                                    ? "bg-[#C43232]/10 text-[#C43232]"
                                    : "bg-[#FDF5E2] text-[#A36E0A]"
                                }`}
                              >
                                {nom.status}
                              </span>
                            </div>
                            {nom.nomineeBio ? (
                              <p className="text-[#575B70] whitespace-pre-line">{nom.nomineeBio}</p>
                            ) : null}
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#575B70]">
                              <span>
                                Nominated by <strong className="text-[#11131C]">{nom.nominatorName}</strong> ({nom.nominatorEmail})
                              </span>
                              {nom.nomineePhone ? <span>Nominee Tel: {nom.nomineePhone}</span> : null}
                              {safeSocial ? (
                                <a
                                  href={safeSocial}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#2E269E] hover:underline"
                                >
                                  Social Link →
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {nom.status === "pending" ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(nom.id);
                                try {
                                  const res = await fetch(`/api/v1/admin/nominations/${nom.id}/decision`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ decision: "approve" }),
                                  });
                                  const d = await res.json().catch(() => null);
                                  if (!res.ok) {
                                    setNotice({ kind: "err", text: d?.message || "Approval failed." });
                                    return;
                                  }
                                  setNotice({
                                    kind: "ok",
                                    text: `${nom.nomineeName} approved and added as contestant (${d.publicCode})!`,
                                  });
                                  router.refresh();
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#0D8A5B] text-white font-bold hover:bg-[#0B744D] disabled:opacity-50 cursor-pointer"
                            >
                              Approve &amp; Add
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(nom.id);
                                try {
                                  const res = await fetch(`/api/v1/admin/nominations/${nom.id}/decision`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ decision: "reject" }),
                                  });
                                  if (res.ok) {
                                    setNotice({ kind: "ok", text: `Nomination for ${nom.nomineeName} rejected.` });
                                    router.refresh();
                                  }
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="px-3 py-2 rounded-xl bg-white border border-[#C43232]/30 text-[#C43232] font-bold hover:bg-[#C43232]/10 disabled:opacity-50 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "approvals" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <div>
                  <span className="text-xs font-bold uppercase text-[#2E269E]">Tenant Onboarding</span>
                  <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                    Organizer Applications ({applications.length})
                  </h2>
                </div>

                {applications.length === 0 ? (
                  <p className="text-sm text-[#575B70]">No organizer applications submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {applications.map((app) => {
                      const isBusy = busyId === app.id;
                      const safeWebsite =
                        app.website && /^https?:\/\//i.test(app.website) ? app.website : null;
                      return (
                        <div
                          key={app.id}
                          className="p-4 sm:p-5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                        >
                          <div className="space-y-3 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-heading font-bold text-base text-[#11131C]">
                                {app.orgName}
                              </h3>
                              <span className="px-2.5 py-0.5 rounded-full bg-[#ECEBFF] text-[#2E269E] text-[10px] font-bold uppercase tracking-wider">
                                {app.orgType.replace(/_/g, " ")}
                              </span>
                              <span className="text-[11px] font-mono text-[#575B70]">
                                Applied {new Date(app.createdAt).toLocaleDateString("en-GB", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </span>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs bg-white rounded-xl p-3 border border-[#E2E0D8]">
                              <div>
                                <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                                  Organiser / Contact
                                </span>
                                <span className="font-semibold text-[#11131C]">{app.applicantName}</span>
                              </div>
                              <div>
                                <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                                  Email Address
                                </span>
                                <a
                                  href={`mailto:${app.applicantEmail}`}
                                  className="font-mono text-[#2E269E] hover:underline break-all"
                                >
                                  {app.applicantEmail}
                                </a>
                              </div>
                              <div>
                                <span className="block text-[10px] font-bold uppercase text-[#575B70]">
                                  Phone / WhatsApp
                                </span>
                                {app.applicantPhone ? (
                                  <a
                                    href={`tel:${app.applicantPhone}`}
                                    className="font-mono font-semibold text-[#11131C] hover:text-[#2E269E]"
                                  >
                                    {app.applicantPhone}
                                  </a>
                                ) : (
                                  <span className="text-[#575B70]">Not provided</span>
                                )}
                              </div>
                              {safeWebsite ? (
                                <div className="sm:col-span-2 lg:col-span-3 pt-1 border-t border-[#E2E0D8]/70">
                                  <span className="text-[10px] font-bold uppercase text-[#575B70] mr-2">
                                    Website / Social:
                                  </span>
                                  <a
                                    href={safeWebsite}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[#2E269E] hover:underline break-all"
                                  >
                                    {safeWebsite}
                                  </a>
                                </div>
                              ) : null}
                            </div>

                            {app.description ? (
                              <div className="text-xs text-[#575B70] bg-white/70 rounded-xl p-3 border border-[#E2E0D8]/80">
                                <span className="block text-[10px] font-bold uppercase text-[#575B70] mb-0.5">
                                  Organization &amp; Event Background
                                </span>
                                <p className="whitespace-pre-line">{app.description}</p>
                              </div>
                            ) : null}

                            {app.rejectionReason ? (
                              <p className="text-xs font-semibold text-[#C43232]">
                                Rejection reason: {app.rejectionReason}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {app.status === "pending" ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void decideApplication(app.id, "approve")}
                                  className="px-4 py-2 rounded-xl bg-[#0D8A5B] text-white text-xs font-bold hover:bg-[#0C8258] disabled:opacity-50 cursor-pointer"
                                >
                                  Approve &amp; Provision
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void decideApplication(app.id, "reject")}
                                  className="px-3 py-2 rounded-xl bg-white border border-[#C43232]/30 text-[#C43232] text-xs font-bold hover:bg-[#C43232]/10 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Reject
                                </button>
                              </>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-bold ${
                                  app.status === "approved" ? "text-[#0D8A5B]" : "text-[#C43232]"
                                }`}
                              >
                                <CheckCircle2 className="w-4 h-4" /> {app.status.toUpperCase()}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <div>
                  <span className="text-xs font-bold uppercase text-[#2E269E]">Rule OD-14 Gate</span>
                  <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                    Events Awaiting Approval or Voting Activation ({eventsNeedingAttention.length})
                  </h2>
                </div>

                {eventsNeedingAttention.length === 0 ? (
                  <p className="text-sm text-[#575B70]">All events are approved and activated.</p>
                ) : (
                  <div className="space-y-3">
                    {eventsNeedingAttention.map((ev) => {
                      const isBusy = busyId === ev.id;
                      return (
                        <div
                          key={ev.id}
                          className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#2E269E]">{ev.eventCode}</span>
                              <span className="text-xs font-semibold text-[#575B70]">{ev.orgName}</span>
                            </div>
                            <h3 className="font-heading font-bold text-base text-[#11131C]">{ev.eventName}</h3>
                            <p className="text-xs text-[#575B70]">
                              Approval: <strong>{ev.approvalStatus}</strong> · Voting: <strong>{ev.votingStatus}</strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="text-[11px] font-bold text-[#575B70] uppercase">
                              Fee %
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="50"
                              aria-label={`Commission percentage for ${ev.eventName}`}
                              value={commissionInputs[ev.id] ?? (ev.commissionBps / 100).toFixed(1)}
                              onChange={(e) =>
                                setCommissionInputs((prev) => ({ ...prev, [ev.id]: e.target.value }))
                              }
                              className="w-20 px-2.5 py-1.5 rounded-xl bg-white border border-[#E2E0D8] font-mono text-xs font-bold text-[#11131C]"
                            />
                            {ev.approvalStatus !== "approved" ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runEventAction(ev.id, "approve")}
                                className="px-4 py-2 rounded-xl bg-[#0D8A5B] text-white text-xs font-bold hover:bg-[#0C8258] disabled:opacity-50 cursor-pointer"
                              >
                                Approve &amp; Lock Fee
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === `comm-${ev.id}`}
                                  onClick={() => void saveEventCommission(ev.id)}
                                  className="px-3 py-2 rounded-xl bg-[#ECEBFF] text-[#2E269E] text-xs font-bold hover:bg-[#DBD5FC] disabled:opacity-50 cursor-pointer"
                                >
                                  {busyId === `comm-${ev.id}` ? "Saving..." : "Save Fee"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void runEventAction(ev.id, "open_voting")}
                                  className="px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                                >
                                  Activate Live Voting
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={isBusy || busyId === `del-${ev.id}`}
                              onClick={() => {
                                setDeleteReason("");
                                setDeletingEvent(ev);
                              }}
                              className="px-3 py-2 rounded-xl border border-[#C43232]/30 bg-white text-[#C43232] text-xs font-bold hover:bg-[#C43232]/10 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "refunds" && (
            <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
              <div>
                <span className="text-xs font-bold uppercase text-[#2E269E]">Rule ND-01 · Late Payment Governance</span>
                <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                  Uncredited Paid Orders Eligible for Post-Close Refund
                </h2>
                <p className="text-xs text-[#575B70]">
                  Orders paid after voting paused or past the 180-second grace window are marked{" "}
                  <code className="font-mono">paid_uncredited</code> in <code className="font-mono">public.voting_orders</code>.
                </p>
              </div>

              {uncreditedOrders.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] text-center text-sm text-[#575B70]">
                  No <code className="font-mono">paid_uncredited</code> orders at this time.
                </div>
              ) : (
                <div className="space-y-3">
                  {uncreditedOrders.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#2E269E]">{r.reference}</span>
                          <span className="text-xs font-semibold text-[#11131C]">Voter: {r.maskedPhone}</span>
                        </div>
                        <p className="text-xs font-bold text-[#11131C]">{r.eventName}</p>
                        <p className="text-[11px] text-[#575B70]">{r.createdAt.replace("T", " ").slice(0, 19)} UTC</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono font-bold text-sm text-[#11131C]">
                          {fmtGhs(r.amountMinor, r.currency)}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#FDF5E2] text-[#A36E0A] text-xs font-bold">
                          paid_uncredited
                        </span>
                        <button
                          type="button"
                          disabled={busyId === `refund-${r.id}`}
                          onClick={() => {
                            setRefundReason("Post-close uncredited late payment refund (ND-01)");
                            setRefundingOrder(r);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C43232] text-white text-xs font-bold hover:bg-[#B32D2D] disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Execute Paystack Refund</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "analytics" && analyticsData && (
            <div className="space-y-6">
              {trafficSummary ? <AdminTrafficPanel traffic={trafficSummary} /> : null}
              {speedSummary ? <AdminSpeedInsightsPanel speed={speedSummary} /> : null}
              <AnalyticsDashboard scope="admin" data={analyticsData} />
            </div>
          )}

          {activeTab === "audit" && <AdminAuditLogPanel logs={auditLogs} />}

          {activeTab === "security" && <AdminSecurityShieldPanel onNotice={setNotice} />}

          {activeTab === "cms" && (
            <div className="space-y-6">
              <AdminPushBroadcastPanel onNotice={setNotice} />
              <AdminCmsPanel
                initialSettings={cmsSettings}
                initialMarqueeItems={marqueeItems}
                onNotice={setNotice}
              />
            </div>
          )}
            </div>
          </div>
        </div>
      </main>

      {profileModalOpen && (
        <ContestantProfileModal
          events={eventFunds.map((e) => ({
            id: e.id,
            organizationId: e.organizationId,
            name: e.eventName,
            code: e.eventCode,
          }))}
          categories={categories}
          editing={editingProfile}
          onClose={() => {
            setProfileModalOpen(false);
            setEditingProfile(null);
          }}
          onSaved={(msg) => {
            setProfileModalOpen(false);
            setEditingProfile(null);
            setNotice({ kind: "ok", text: msg });
            router.refresh();
          }}
        />
      )}
      {editingEvent && (
        <EventProfileModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSaved={(msg) => {
            setEditingEvent(null);
            setNotice({ kind: "ok", text: msg });
            router.refresh();
          }}
        />
      )}
      {deletingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FDECEC] text-[#C43232] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-[#C43232] block">
                  Super Admin Permanent Action
                </span>
                <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
                  Delete Event Permanently?
                </h3>
                <p className="text-xs text-[#575B70] mt-1">
                  You are deleting <strong>{deletingEvent.eventName}</strong> (
                  <code className="font-mono font-bold text-[#2E269E]">{deletingEvent.eventCode}</code>) under{" "}
                  <strong>{deletingEvent.orgName}</strong> (Status:{" "}
                  <span className="font-bold">{deletingEvent.approvalStatus}</span> /{" "}
                  <span className="font-bold">{deletingEvent.votingStatus}</span>).
                </p>
              </div>
            </div>

            {deletingEvent.grossCollectedMinor > 0 ? (
              <div className="p-3 rounded-xl bg-[#FDF5E2] border border-[#A36E0A]/30 text-xs font-semibold text-[#A36E0A]">
                Warning: This event has {fmtGhs(deletingEvent.grossCollectedMinor, deletingEvent.currency)} in recorded collections. Deleting it will permanently remove its categories, contestants, vote tallies, ticket passes, and event ledger entries.
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#575B70]">
                This removes the event, its categories, contestant entries, ticket tiers, and flyers from public and organiser pages immediately.
              </div>
            )}

            <div className="text-xs">
              <label className="block font-bold uppercase text-[#575B70] mb-1">
                Audit Reason (Optional)
              </label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Duplicate test submission / Organiser requested removal"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyId === `del-${deletingEvent.id}`}
                onClick={() => {
                  setDeletingEvent(null);
                  setDeleteReason("");
                }}
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `del-${deletingEvent.id}`}
                onClick={() => void handleConfirmDeleteEvent()}
                className="px-4 py-2.5 rounded-xl bg-[#C43232] text-white text-xs font-bold hover:bg-[#B32D2D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busyId === `del-${deletingEvent.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {busyId === `del-${deletingEvent.id}` ? "Deleting..." : "Permanently Delete Event"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {deletingContestant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FDECEC] text-[#C43232] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-[#C43232] block">
                  Super Admin Permanent Action
                </span>
                <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
                  Delete Contestant Profile?
                </h3>
                <p className="text-xs text-[#575B70] mt-1">
                  You are permanently deleting <strong>{deletingContestant.displayName}</strong> (
                  <code className="font-mono font-bold text-[#2E269E]">{deletingContestant.code}</code>) from{" "}
                  <strong>{deletingContestant.eventName}</strong> — {deletingContestant.categoryName}.
                </p>
              </div>
            </div>

            {deletingContestant.votes > 0 ? (
              <div className="p-3 rounded-xl bg-[#FDF5E2] border border-[#A36E0A]/30 text-xs font-semibold text-[#A36E0A]">
                Note: This contestant currently shows {deletingContestant.votes.toLocaleString()} votes. Contestants with paid vote orders cannot be hard-deleted; suspend/withdraw them via Edit Profile instead.
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#575B70]">
                This removes the contestant profile, category entries, portraits, and social links immediately.
              </div>
            )}

            <div className="text-xs">
              <label className="block font-bold uppercase text-[#575B70] mb-1">
                Audit Reason (Optional)
              </label>
              <input
                type="text"
                value={deleteContestantReason}
                onChange={(e) => setDeleteContestantReason(e.target.value)}
                placeholder="e.g. Duplicate profile / Withdrawn contestant"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyId === `del-con-${deletingContestant.contestantId}`}
                onClick={() => {
                  setDeletingContestant(null);
                  setDeleteContestantReason("");
                }}
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `del-con-${deletingContestant.contestantId}`}
                onClick={() => void handleConfirmDeleteContestant()}
                className="px-4 py-2.5 rounded-xl bg-[#C43232] text-white text-xs font-bold hover:bg-[#B32D2D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busyId === `del-con-${deletingContestant.contestantId}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {busyId === `del-con-${deletingContestant.contestantId}`
                    ? "Deleting..."
                    : "Permanently Delete"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {refundingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FDECEC] text-[#C43232] flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-[#C43232] block">
                  Live Paystack Refund Execution
                </span>
                <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
                  Refund {fmtGhs(refundingOrder.amountMinor, refundingOrder.currency)}?
                </h3>
                <p className="text-[#575B70] mt-1">
                  Order <code className="font-mono font-bold text-[#2E269E]">{refundingOrder.reference}</code> for{" "}
                  <strong>{refundingOrder.eventName}</strong> (Voter: {refundingOrder.maskedPhone}).
                </p>
              </div>
            </div>

            <div>
              <label className="block font-bold uppercase text-[#575B70] mb-1">
                Refund Audit Reason *
              </label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === `refund-${refundingOrder.id}`}
                onClick={() => setRefundingOrder(null)}
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] font-bold text-[#11131C] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `refund-${refundingOrder.id}`}
                onClick={() => void handleConfirmRefund()}
                className="px-4 py-2.5 rounded-xl bg-[#C43232] text-white font-bold hover:bg-[#B32D2D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busyId === `refund-${refundingOrder.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>
                  {busyId === `refund-${refundingOrder.id}` ? "Executing Refund..." : "Confirm Paystack Refund"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
