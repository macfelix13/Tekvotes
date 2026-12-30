"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { PortalSecurityButton } from "@/components/auth/PortalSecurityButton";
import { downloadCsv } from "@/lib/csv";
import type { OrgMembership } from "@/lib/auth";
import {
  ContestantProfileModal,
  type EditableContestantProfile,
} from "@/components/admin/ContestantProfileModal";
import {
  EventProfileModal,
  type EditableEventProfile,
} from "@/components/admin/EventProfileModal";
import { OrgJudgingPanel } from "@/components/admin/OrgJudgingPanel";
import { OrgTeamPanel } from "@/components/admin/OrgTeamPanel";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";
import type { AnalyticsPayload } from "@/lib/analytics";
import {
  inspectImageFile,
  type ImageInspectionResult,
} from "@/lib/image-specs";
import { ImageSpecHint } from "@/components/admin/ImageSpecHint";
import {
  OrgTicketingPanel,
  type OrgTicketTierRow,
  type OrgTicketOrderRow,
  type OrgIssuedTicketRow,
} from "@/components/admin/OrgTicketingPanel";
import {
  Trophy,
  BarChart3,
  Users,
  Wallet,
  Scale,
  Ticket,
  UserPlus,
  Plus,
  Eye,
  Lock,
  CheckCircle2,
  Clock,
  Share2,
  ArrowUpRight,
  X,
  LogOut,
  Send,
  AlertCircle,
  Loader2,
  Upload,
  Pencil,
  User,
  Download,
} from "lucide-react";

export interface OrgEventRow {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  code: string;
  eventType: string;
  description: string;
  venue: string;
  eventDate: string | null;
  bannerUrl: string;
  ticketFlyerUrl: string;
  approvalStatus: string;
  votingStatus: string;
  votingOpensAt: string | null;
  votingClosesAt: string | null;
  nominationsEnabled?: boolean;
  totalVotes: number;
  pendingEscrowMinor: number;
  availableMinor: number;
  currency: string;
}

export interface OrgCategoryRow {
  id: string;
  eventId: string;
  eventName: string;
  name: string;
  unitPriceMinor: number;
  resultsState: "hidden" | "live" | "final";
  liveVisibility: "ranks_only" | "counts" | "percent";
  contestantResultsVisible: boolean;
}

export interface OrgContestantRow {
  categoryEntryId: string;
  contestantId: string;
  organizationId: string;
  eventId: string;
  categoryId: string;
  code: string;
  name: string;
  gender: string;
  bio: string;
  photoUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  facebookUrl: string;
  eventName: string;
  categoryName: string;
  status: string;
  votes: number;
}

export interface OrgSettlementRow {
  id: string;
  amountMinor: number;
  currency: string;
  status: string;
  destinationLabel: string;
  accountName: string;
  transferRef: string | null;
  createdAt: string;
}

interface OrgPortalProps {
  userEmail: string;
  mfaEnabled?: boolean;
  org: OrgMembership;
  orgBio?: string;
  orgLogoUrl?: string;
  canManageOrgProfile?: boolean;
  availableOrgs?: OrgMembership[];
  viewerMode?: "org_staff" | "contestant_manager";
  canViewFinance?: boolean;
  canRequestSettlement?: boolean;
  canCreateEvents?: boolean;
  canManageTeam?: boolean;
  canInviteOrgAdmin?: boolean;
  canManageVisibility?: boolean;
  canManageJudging?: boolean;
  canManageTickets?: boolean;
  canSubmitForApproval?: boolean;
  initialTab?: string;
  highlightedNominationId?: string | null;
  events: OrgEventRow[];
  categories: OrgCategoryRow[];
  contestants: OrgContestantRow[];
  nominations?: OrgNominationRow[];
  settlements: OrgSettlementRow[];
  ticketTiers?: OrgTicketTierRow[];
  ticketOrders?: OrgTicketOrderRow[];
  issuedTickets?: OrgIssuedTicketRow[];
  analyticsData?: AnalyticsPayload;
  totals: {
    totalVotes: number;
    pendingEscrowMinor: number;
    availableMinor: number;
    inFlightMinor: number;
  };
}

export interface OrgNominationRow {
  id: string;
  eventId: string;
  eventName: string;
  categoryId: string;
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

const fmtGhs = (minor: number, currency = "GHS") =>
  `${currency} ${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function OrgPortalClient({
  userEmail,
  mfaEnabled = false,
  org,
  orgBio = "",
  orgLogoUrl = "",
  canManageOrgProfile = false,
  availableOrgs = [],
  viewerMode = "org_staff",
  canViewFinance = true,
  canRequestSettlement = true,
  canCreateEvents = true,
  canManageTeam = true,
  canInviteOrgAdmin = true,
  canManageVisibility = true,
  canManageJudging = true,
  canManageTickets = true,
  canSubmitForApproval = true,
  initialTab,
  highlightedNominationId = null,
  events,
  categories,
  contestants,
  nominations = [],
  settlements,
  ticketTiers = [],
  ticketOrders = [],
  issuedTickets = [],
  analyticsData,
  totals,
}: OrgPortalProps) {
  const router = useRouter();
  const isContestantManager = viewerMode === "contestant_manager";
  const validOrgTabs = [
    "events",
    "analytics",
    "contestants",
    "nominations",
    "ticketing",
    "judging",
    "team",
    "funds",
  ] as const;
  type OrgTab = (typeof validOrgTabs)[number];
  const resolvedInitialTab: OrgTab =
    initialTab && (validOrgTabs as readonly string[]).includes(initialTab)
      ? (initialTab as OrgTab)
      : isContestantManager
        ? "contestants"
        : "events";
  const [activeTab, setActiveTab] = useState<OrgTab>(resolvedInitialTab);

  useEffect(() => {
    if (highlightedNominationId && activeTab === "nominations") {
      const el = document.getElementById(
        `nomination-${highlightedNominationId}`,
      );
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [highlightedNominationId, activeTab]);
  const [nominationCodes, setNominationCodes] = useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  // Create Event modal state
  const [showNewEventModal, setShowNewEventModal] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventCode, setNewEventCode] = useState("");
  const [newEventType, setNewEventType] = useState<
    | "beauty_pageant"
    | "award_show"
    | "talent_show"
    | "campus_contest"
    | "ticketed_event"
    | "other"
  >("beauty_pageant");
  const [newCategoryName, setNewCategoryName] = useState("Main Category");
  const [newEventPrice, setNewEventPrice] = useState("1.00");

  // Edit Org Profile modal state
  const [showOrgProfileModal, setShowOrgProfileModal] = useState(false);
  const [orgProfileName, setOrgProfileName] = useState(org.name);
  const [orgProfileBio, setOrgProfileBio] = useState(orgBio);
  const [orgProfileLogo, setOrgProfileLogo] = useState(orgLogoUrl);
  const [orgLogoUploading, setOrgLogoUploading] = useState(false);
  const [newBannerCheck, setNewBannerCheck] =
    useState<ImageInspectionResult | null>(null);
  const [orgLogoCheck, setOrgLogoCheck] =
    useState<ImageInspectionResult | null>(null);
  const [newTicketTierName, setNewTicketTierName] = useState("Regular Ticket");
  const [newTicketPriceGhs, setNewTicketPriceGhs] = useState("50.00");
  const [newEventDateLocal, setNewEventDateLocal] = useState("");
  const [newDurationMode, setNewDurationMode] = useState<"tba" | "scheduled">(
    "tba",
  );
  const [newOpensLocal, setNewOpensLocal] = useState("");
  const [newClosesLocal, setNewClosesLocal] = useState("");
  const [newBannerUrl, setNewBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Contestant profile modal state (create or edit)
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [defaultModalEventId, setDefaultModalEventId] = useState<string>("");
  const [contestantEventFilter, setContestantEventFilter] =
    useState<string>("all");
  const [editingProfile, setEditingProfile] =
    useState<EditableContestantProfile | null>(null);
  const [editingEvent, setEditingEvent] = useState<EditableEventProfile | null>(
    null,
  );

  // Add Category modal state
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [catEventId, setCatEventId] = useState(events[0]?.id ?? "");
  const [catName, setCatName] = useState("");
  const [catPriceGhs, setCatPriceGhs] = useState("1.00");

  // Payout request form state
  const settledMinor = settlements
    .filter((s) => s.status === "completed")
    .reduce((acc, s) => acc + s.amountMinor, 0);
  const pendingReservedMinor = settlements
    .filter((s) =>
      [
        "requested",
        "under_finance_review",
        "finance_approved",
        "super_admin_approved",
        "payout_initiated",
        "payout_processing",
      ].includes(s.status),
    )
    .reduce((acc, s) => acc + s.amountMinor, 0);
  const requestableMinor = Math.max(
    0,
    totals.availableMinor - pendingReservedMinor,
  );
  const [payoutAmountGhs, setPayoutAmountGhs] = useState(() =>
    requestableMinor > 0 ? (requestableMinor / 100).toFixed(2) : "",
  );
  const [payoutType, setPayoutType] = useState<"mobile_money" | "bank">(
    "mobile_money",
  );
  const [payoutProvider, setPayoutProvider] = useState("MTN MoMo");
  const [payoutAccountNumber, setPayoutAccountNumber] = useState("");
  const [payoutAccountName, setPayoutAccountName] = useState("");

  // Leaderboard visibility editor state
  const [editCatId, setEditCatId] = useState(categories[0]?.id ?? "");
  const activeCat = categories.find((c) => c.id === editCatId) ?? categories[0];
  const [visState, setVisState] = useState<"hidden" | "live" | "final">(
    activeCat?.resultsState ?? "live",
  );
  const [visMode, setVisMode] = useState<"ranks_only" | "counts" | "percent">(
    activeCat?.liveVisibility ?? "counts",
  );
  const [visContestant, setVisContestant] = useState<boolean>(
    activeCat?.contestantResultsVisible ?? true,
  );

  const handleSelectEditCategory = (catId: string) => {
    setEditCatId(catId);
    const cat = categories.find((c) => c.id === catId);
    if (cat) {
      setVisState(cat.resultsState);
      setVisMode(cat.liveVisibility);
      setVisContestant(cat.contestantResultsVisible);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    const check = await inspectImageFile(
      file,
      newEventType === "ticketed_event" ? "ticketFlyer" : "eventFlyer",
    );
    setNewBannerCheck(check);
    if (check.blockedReason) {
      e.target.value = "";
      return;
    }
    setUploadingBanner(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("bucket", "event-media");
      form.append("organizationId", org.id);

      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.publicUrl) {
        setNotice({
          kind: "err",
          text: data?.message || "Failed to upload event banner.",
        });
        return;
      }
      setNewBannerUrl(data.publicUrl as string);
    } catch {
      setNotice({ kind: "err", text: "Network error uploading event banner." });
    } finally {
      setUploadingBanner(false);
      e.target.value = "";
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newDurationMode === "scheduled" && newOpensLocal && newClosesLocal) {
      if (
        new Date(newClosesLocal).getTime() <= new Date(newOpensLocal).getTime()
      ) {
        setNotice({
          kind: "err",
          text: "Voting closing date/time must be after the opening date/time.",
        });
        return;
      }
    }
    if (newEventType === "ticketed_event" && !newEventDateLocal) {
      setNotice({
        kind: "err",
        text: "Please select the specific event date and time for this ticketed event.",
      });
      return;
    }
    setBusyId("create-event");
    setNotice(null);
    try {
      const opensIso =
        newDurationMode === "scheduled" && newOpensLocal
          ? new Date(newOpensLocal).toISOString()
          : null;
      const closesIso =
        newDurationMode === "scheduled" && newClosesLocal
          ? new Date(newClosesLocal).toISOString()
          : null;
      const eventDateIso = newEventDateLocal
        ? new Date(newEventDateLocal).toISOString()
        : null;
      const res = await fetch("/api/v1/org/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: org.id,
          name: newEventName.trim(),
          publicCode: newEventCode.trim(),
          eventType: newEventType,
          categoryName: newCategoryName.trim() || "Main Category",
          unitPriceGhs: Number(newEventPrice) || 1,
          ticketTierName:
            newEventType === "ticketed_event"
              ? newTicketTierName.trim() || "Regular Ticket"
              : undefined,
          ticketPriceGhs:
            newEventType === "ticketed_event"
              ? Number(newTicketPriceGhs) || 50
              : undefined,
          eventDate: eventDateIso,
          votingOpensAt: opensIso,
          votingClosesAt: closesIso,
          bannerUrl:
            newEventType === "ticketed_event" ? "" : newBannerUrl.trim(),
          ticketFlyerUrl:
            newEventType === "ticketed_event" ? newBannerUrl.trim() : "",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Failed to create event.",
        });
        return;
      }
      setShowNewEventModal(false);
      setNewEventName("");
      setNewEventCode("");
      setNewEventDateLocal("");
      setNewOpensLocal("");
      setNewClosesLocal("");
      setNewDurationMode("tba");
      setNewBannerUrl("");
      setNotice({
        kind: "ok",
        text: `Created event "${data.event.name}" (${data.event.public_code}).`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error creating event." });
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("request-payout");
    setNotice(null);
    try {
      const res = await fetch("/api/v1/org/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: org.id,
          amountGhs: Number(payoutAmountGhs),
          destinationType: payoutType,
          provider: payoutProvider.trim(),
          accountNumber: payoutAccountNumber.trim(),
          accountName: payoutAccountName.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Failed to submit payout request.",
        });
        return;
      }
      setPayoutAccountNumber("");
      setPayoutAccountName("");
      setNotice({
        kind: "ok",
        text: "Payout request submitted to Super Admin for settlement.",
      });
      router.refresh();
    } catch {
      setNotice({
        kind: "err",
        text: "Network error submitting payout request.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catEventId || !catName.trim()) return;
    setBusyId("create-category");
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/org/events/${catEventId}/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          unitPriceGhs: Number(catPriceGhs) || 1,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Failed to add category.",
        });
        return;
      }
      setShowAddCategoryModal(false);
      setCatName("");
      setNotice({
        kind: "ok",
        text: `Added category "${data.category.name}".`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error creating category." });
    } finally {
      setBusyId(null);
    }
  };

  const openCreateProfile = (forEventId?: string) => {
    setEditingProfile(null);
    setDefaultModalEventId(
      forEventId ||
        (contestantEventFilter !== "all"
          ? contestantEventFilter
          : (events[0]?.id ?? "")),
    );
    setProfileModalOpen(true);
  };

  const openEditProfile = (c: OrgContestantRow) => {
    setEditingProfile({
      contestantId: c.contestantId,
      organizationId: c.organizationId,
      eventId: c.eventId,
      categoryId: c.categoryId,
      eventName: c.eventName,
      categoryName: c.categoryName,
      code: c.code,
      displayName: c.name,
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

  const handleSubmitForApproval = async (eventId: string) => {
    setBusyId(eventId);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/org/events/${eventId}/submit`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Unable to submit event for approval.",
        });
        return;
      }
      setNotice({
        kind: "ok",
        text: "Event submitted to Super Admin for voting approval.",
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error submitting event." });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveVisibility = async () => {
    if (!activeCat) return;
    setBusyId("save-visibility");
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/org/categories/${activeCat.id}/visibility`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            organizationId: org.id,
            resultsState: visState,
            liveVisibility: visMode,
            contestantResultsVisible: visContestant,
          }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "err",
          text: data?.message || "Failed to update visibility.",
        });
        return;
      }
      setNotice({
        kind: "ok",
        text: `Updated leaderboard visibility for "${activeCat.name}".`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "Network error saving visibility." });
    } finally {
      setBusyId(null);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/auth/login");
    router.refresh();
  };

  const handleUploadOrgLogo = async (file: File) => {
    setNotice(null);
    const check = await inspectImageFile(file, "orgLogo");
    setOrgLogoCheck(check);
    if (check.blockedReason) return;
    setOrgLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("bucket", "event-media");
      fd.append("organizationId", org.id);
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message ?? data.error ?? "Upload failed");
      setOrgProfileLogo(data.publicUrl as string);
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Logo upload failed",
      });
    } finally {
      setOrgLogoUploading(false);
    }
  };

  const handleSaveOrgProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("org-profile");
    setNotice(null);
    try {
      const res = await fetch("/api/v1/org/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: org.id,
          name: orgProfileName.trim(),
          bio: orgProfileBio.trim() || null,
          logoUrl: orgProfileLogo.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.message ?? data.error ?? "Failed to update organiser profile",
        );
      setShowOrgProfileModal(false);
      setNotice({ kind: "ok", text: "Public organiser profile updated." });
      router.refresh();
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Update failed",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-[#11131C] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
                {org.name}
              </h1>
              <p className="text-xs text-[#EAB338] font-mono">
                Organiser Portal · {userEmail}
              </p>
              <p className="text-xs sm:text-sm text-[#C9CBD6] max-w-2xl pt-1">
                Manage events, contestant profiles, ticket tiers, team
                delegation, leaderboard visibility, and post-close settlements.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {availableOrgs.length > 1 ? (
                <select
                  value={org.id}
                  onChange={(e) => router.push(`/org?orgId=${e.target.value}`)}
                  aria-label="Switch organization workspace"
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold border border-white/15 cursor-pointer"
                >
                  {availableOrgs.map((o) => (
                    <option key={o.id} value={o.id} className="text-[#11131C]">
                      Workspace: {o.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <Link
                href={`/organisers/${org.slug}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15"
              >
                <Eye className="w-4 h-4" /> Public Organiser Page
              </Link>
              {!isContestantManager && canManageOrgProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setOrgProfileName(org.name);
                    setOrgProfileBio(orgBio);
                    setOrgProfileLogo(orgLogoUrl);
                    setShowOrgProfileModal(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" /> Edit Org Profile
                </button>
              ) : null}
              {events[0] ? (
                <Link
                  href={`/competitions/${events[0].slug}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15"
                >
                  <Eye className="w-4 h-4" /> Public Event Page
                </Link>
              ) : null}
              <PortalSecurityButton
                initialMfaEnabled={mfaEnabled}
                portalLabel="Organiser Portal"
              />
              {!isContestantManager && canCreateEvents ? (
                <button
                  type="button"
                  onClick={() => setShowNewEventModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EAB338] text-[#11131C] font-bold text-xs hover:bg-[#D49C1F] cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Create New Event
                </button>
              ) : null}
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

          {canViewFinance ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
                <span className="text-xs font-semibold text-[#575B70]">
                  Total Credited Votes
                </span>
                <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-1">
                  {totals.totalVotes.toLocaleString()}
                </div>
                <span className="text-[11px] text-[#0D8A5B] font-semibold mt-1 block">
                  Ledger-verified whole votes
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
                <span className="text-xs font-semibold text-[#575B70]">
                  Held Escrow (L-ORG-PEND)
                </span>
                <div className="font-heading font-extrabold text-2xl text-[#2E269E] mt-1">
                  {fmtGhs(totals.pendingEscrowMinor, org.defaultCurrency)}
                </div>
                <span className="text-[11px] text-[#575B70] mt-1 block">
                  Unlocks after voting closes
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
                <span className="text-xs font-semibold text-[#575B70]">
                  Available Post-Close (L-ORG-AVAIL)
                </span>
                <div className="font-heading font-extrabold text-2xl text-[#0D8A5B] mt-1">
                  {fmtGhs(totals.availableMinor, org.defaultCurrency)}
                </div>
                <span className="text-[11px] text-[#0D8A5B] font-semibold mt-1 block">
                  Ready for Super Admin settlement
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E2E0D8] shadow-xs">
                <span className="text-xs font-semibold text-[#575B70]">
                  Published Competitions
                </span>
                <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-1">
                  {events.length}
                </div>
                <span className="text-[11px] text-[#575B70] mt-1 block">
                  {contestants.length} registered profiles
                </span>
              </div>
            </div>
          ) : null}

          <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6 space-y-6 lg:space-y-0">
            <aside className="lg:sticky lg:top-24">
              <nav
                aria-label="Organiser portal navigation"
                className="bg-white rounded-2xl border border-[#E2E0D8] p-2.5 shadow-xs flex flex-row flex-wrap lg:flex-col gap-1.5"
              >
                {(isContestantManager
                  ? [
                      {
                        id: "contestants" as const,
                        label: `Assigned Nominee Profile (${contestants.length})`,
                        Icon: Users,
                      },
                    ]
                  : [
                      {
                        id: "events" as const,
                        label: `Events & Visibility (${events.length})`,
                        Icon: Trophy,
                      },
                      {
                        id: "analytics" as const,
                        label: "Analytics",
                        Icon: BarChart3,
                      },
                      {
                        id: "contestants" as const,
                        label: `Contestants & Profiles (${contestants.length})`,
                        Icon: Users,
                      },
                      {
                        id: "nominations" as const,
                        label: `Nominations (${nominations.filter((n) => n.status === "pending").length})`,
                        Icon: Trophy,
                      },
                      ...(canManageTickets
                        ? [
                            {
                              id: "ticketing" as const,
                              label: `Ticketing & Check-In (${ticketTiers.length})`,
                              Icon: Ticket,
                            },
                          ]
                        : []),
                      ...(canManageJudging
                        ? [
                            {
                              id: "judging" as const,
                              label: "Judging & Results",
                              Icon: Scale,
                            },
                          ]
                        : []),
                      ...(canManageTeam
                        ? [
                            {
                              id: "team" as const,
                              label: "Team & Role Delegation",
                              Icon: UserPlus,
                            },
                          ]
                        : []),
                      ...(canViewFinance
                        ? [
                            {
                              id: "funds" as const,
                              label: "Event Funds & Post-Close Payouts",
                              Icon: Wallet,
                            },
                          ]
                        : []),
                    ]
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
              {activeTab === "events" && (
                <div className="grid lg:grid-cols-12 gap-6">
                  <div
                    className={`${canManageVisibility ? "lg:col-span-8" : "lg:col-span-12"} bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4`}
                  >
                    <h2 className="font-heading font-bold text-lg text-[#11131C]">
                      Your Competitions
                    </h2>
                    {events.length === 0 ? (
                      <p className="text-sm text-[#575B70]">
                        No events yet. Click <strong>Create New Event</strong>{" "}
                        above to start.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {events.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#ECEBFF] text-[#2E269E]">
                                  {ev.code}
                                </span>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#E2E0D8] text-[#11131C]">
                                  Approval: {ev.approvalStatus}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                    ev.votingStatus === "active"
                                      ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                      : ev.votingStatus === "closed"
                                        ? "bg-[#E2E0D8] text-[#11131C]"
                                        : "bg-[#FDF5E2] text-[#A36E0A]"
                                  }`}
                                >
                                  Voting: {ev.votingStatus.toUpperCase()}
                                </span>
                              </div>
                              <h3 className="font-heading font-bold text-base text-[#11131C]">
                                {ev.name}
                              </h3>
                              <p className="text-xs text-[#575B70]">
                                {ev.totalVotes.toLocaleString()} votes
                                {canViewFinance ? (
                                  <>
                                    {" "}
                                    · Pending Escrow:{" "}
                                    <strong className="text-[#11131C]">
                                      {fmtGhs(
                                        ev.pendingEscrowMinor,
                                        ev.currency,
                                      )}
                                    </strong>{" "}
                                    · Available:{" "}
                                    <strong className="text-[#0D8A5B]">
                                      {fmtGhs(ev.availableMinor, ev.currency)}
                                    </strong>
                                  </>
                                ) : null}
                              </p>
                              <p className="text-[11px] text-[#575B70]">
                                Duration:{" "}
                                <strong className="text-[#11131C]">
                                  {ev.votingOpensAt || ev.votingClosesAt
                                    ? `${ev.votingOpensAt ? ev.votingOpensAt.slice(0, 10) : "Now"} → ${
                                        ev.votingClosesAt
                                          ? ev.votingClosesAt.slice(0, 10)
                                          : "Open-Ended"
                                      }`
                                    : "TBA / Open-Ended"}
                                </strong>
                              </p>
                            </div>

                            <div className="flex flex-col sm:items-end gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingEvent({
                                      eventId: ev.id,
                                      organizationId: ev.organizationId,
                                      name: ev.name,
                                      code: ev.code,
                                      eventType: ev.eventType,
                                      description: ev.description,
                                      venue: ev.venue,
                                      eventDate: ev.eventDate,
                                      bannerUrl: ev.bannerUrl,
                                      ticketFlyerUrl: ev.ticketFlyerUrl,
                                      votingOpensAt: ev.votingOpensAt,
                                      votingClosesAt: ev.votingClosesAt,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> Edit Event
                                  &amp; Gallery
                                </button>
                                {canManageTickets ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab("ticketing")}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
                                  >
                                    <Ticket className="w-3 h-3" /> Manage
                                    Tickets
                                  </button>
                                ) : null}
                                {ev.eventType !== "ticketed_event" ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setContestantEventFilter(ev.id);
                                        setActiveTab("contestants");
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
                                    >
                                      <Users className="w-3 h-3" /> Manage
                                      Nominees
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        busyId === `nom-toggle-${ev.id}`
                                      }
                                      onClick={async () => {
                                        setBusyId(`nom-toggle-${ev.id}`);
                                        try {
                                          const nextVal =
                                            !ev.nominationsEnabled;
                                          const res = await fetch(
                                            `/api/v1/org/events/${ev.id}`,
                                            {
                                              method: "PATCH",
                                              headers: {
                                                "Content-Type":
                                                  "application/json",
                                              },
                                              body: JSON.stringify({
                                                nominationsEnabled: nextVal,
                                              }),
                                            },
                                          );
                                          const d = await res
                                            .json()
                                            .catch(() => null);
                                          if (!res.ok) {
                                            setNotice({
                                              kind: "err",
                                              text:
                                                d?.message ||
                                                "Could not update nominations setting.",
                                            });
                                            return;
                                          }
                                          setNotice({
                                            kind: "ok",
                                            text: nextVal
                                              ? `Public nominations opened for ${ev.name}!`
                                              : `Public nominations closed for ${ev.name}.`,
                                          });
                                          router.refresh();
                                        } finally {
                                          setBusyId(null);
                                        }
                                      }}
                                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                                        ev.nominationsEnabled
                                          ? "bg-[#E6F6EF] border-[#0D8A5B]/40 text-[#0D8A5B]"
                                          : "bg-white border-[#E2E0D8] text-[#575B70] hover:border-[#2E269E]"
                                      }`}
                                    >
                                      <Trophy className="w-3 h-3" />
                                      {ev.nominationsEnabled
                                        ? "Nominations Open"
                                        : "Open Nominations"}
                                    </button>
                                    {ev.nominationsEnabled ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const url = `${window.location.origin}/nominate/${ev.slug}`;
                                          void navigator.clipboard?.writeText(
                                            url,
                                          );
                                          setNotice({
                                            kind: "ok",
                                            text: `Copied direct nomination link for ${ev.name}: ${url}`,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#2E269E]/25 bg-[#ECEBFF] text-[#2E269E] text-xs font-bold hover:bg-[#E0DEFF] cursor-pointer"
                                        title="Copy shareable nomination link"
                                      >
                                        <Share2 className="w-3 h-3" /> Copy Nom.
                                        Link
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => openCreateProfile(ev.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#ECEBFF] text-[#2E269E] text-xs font-bold hover:bg-[#DBD5FC] cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" /> Add Nominee
                                    </button>
                                  </>
                                ) : null}
                                {canViewFinance ? (
                                  <a
                                    href={`/api/v1/org/events/${ev.id}/audit-pdf`}
                                    download
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-bold hover:border-[#2E269E] hover:text-[#2E269E]"
                                    title="Download Post-Event Audit PDF Report"
                                  >
                                    <Download className="w-3 h-3" /> Audit PDF
                                  </a>
                                ) : null}
                                {canSubmitForApproval &&
                                  (ev.approvalStatus === "not_submitted" ||
                                    ev.approvalStatus === "rejected") && (
                                    <button
                                      type="button"
                                      disabled={busyId === ev.id}
                                      onClick={() =>
                                        void handleSubmitForApproval(ev.id)
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                                    >
                                      {busyId === ev.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Send className="w-3.5 h-3.5" />
                                      )}
                                      Submit for Approval
                                    </button>
                                  )}
                              </div>
                              <Link
                                href={
                                  ev.eventType === "ticketed_event"
                                    ? `/tickets/${ev.slug}`
                                    : `/competitions/${ev.slug}`
                                }
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#2E269E] hover:underline"
                              >
                                {ev.eventType === "ticketed_event"
                                  ? "View Ticket Purchase Page"
                                  : "View Public Page"}{" "}
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {canManageVisibility ? (
                    <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold uppercase text-[#2E269E]">
                            Rule OD-11 / ND-06
                          </span>
                          <h3 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
                            Category Leaderboard Visibility
                          </h3>
                        </div>
                        {events.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCatEventId(events[0]?.id ?? "");
                              setShowAddCategoryModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECEBFF] text-[#2E269E] text-[11px] font-bold hover:bg-[#DBD5FC] shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add Category
                          </button>
                        ) : null}
                      </div>

                      {activeCat ? (
                        <>
                          <div>
                            <label className="block text-xs font-bold text-[#11131C] mb-1.5">
                              Category
                            </label>
                            <select
                              value={activeCat.id}
                              onChange={(e) =>
                                handleSelectEditCategory(e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
                            >
                              {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.eventName} — {c.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-[#11131C]">
                              Results State
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                              {(["hidden", "live", "final"] as const).map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => setVisState(st)}
                                    className={`py-2 px-3 rounded-xl text-xs font-bold capitalize border transition-all cursor-pointer ${
                                      visState === st
                                        ? "bg-[#11131C] text-white border-[#11131C]"
                                        : "bg-[#F7F6F2] text-[#575B70] border-[#E2E0D8]"
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ),
                              )}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-[#11131C]">
                              Public Display Mode
                            </label>
                            {(
                              [
                                {
                                  id: "counts",
                                  label: "Exact Vote Counts & Ranks",
                                },
                                {
                                  id: "percent",
                                  label: "Percentage Share Only (%)",
                                },
                                {
                                  id: "ranks_only",
                                  label: "Ranks Only (Hide Counts)",
                                },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setVisMode(m.id)}
                                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-between ${
                                  visMode === m.id
                                    ? "bg-[#ECEBFF] text-[#2E269E] border-[#2E269E]"
                                    : "bg-[#F7F6F2] text-[#11131C] border-[#E2E0D8]"
                                }`}
                              >
                                <span>{m.label}</span>
                                {visMode === m.id ? (
                                  <CheckCircle2 className="w-4 h-4 text-[#2E269E]" />
                                ) : null}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-2 pt-2 border-t border-[#E2E0D8]">
                            <label className="block text-xs font-bold text-[#11131C]">
                              Contestant / Nominee Vote Tracker Visibility
                            </label>
                            <button
                              type="button"
                              onClick={() => setVisContestant((prev) => !prev)}
                              className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-between ${
                                visContestant
                                  ? "bg-[#E6F6EF] text-[#0D8A5B] border-[#0D8A5B]/40"
                                  : "bg-[#F7F6F2] text-[#575B70] border-[#E2E0D8]"
                              }`}
                            >
                              <span>
                                {visContestant
                                  ? "Nominees CAN track own votes & rank"
                                  : "Nominee vote totals are HIDDEN"}
                              </span>
                              <CheckCircle2
                                className={`w-4 h-4 ${visContestant ? "text-[#0D8A5B]" : "text-[#E2E0D8]"}`}
                              />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={busyId === "save-visibility"}
                            onClick={() => void handleSaveVisibility()}
                            className="w-full py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === "save-visibility"
                              ? "Saving..."
                              : "Save Visibility Settings"}
                          </button>
                        </>
                      ) : (
                        <p className="text-xs text-[#575B70]">
                          Create an event first to configure category
                          visibility.
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {activeTab === "contestants" && (
                <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading font-bold text-lg text-[#11131C]">
                        Contestant Profiles &amp; Short Codes
                      </h2>
                      <p className="text-xs text-[#575B70]">
                        Edit nominee names, short codes, categories, portraits,
                        bios &amp; social links anytime (before or after
                        approval).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={contestantEventFilter}
                        onChange={(e) =>
                          setContestantEventFilter(e.target.value)
                        }
                        aria-label="Filter nominees by event"
                        className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-semibold text-[#11131C]"
                      >
                        <option value="all">
                          All events ({events.length})
                        </option>
                        {events.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.name} ({ev.code})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={contestants.length === 0}
                        onClick={() =>
                          downloadCsv(
                            `${org.slug}-contestant-tallies-${new Date().toISOString().slice(0, 10)}.csv`,
                            [
                              "Short Code",
                              "Name",
                              "Event",
                              "Category",
                              "Status",
                              "Votes",
                            ],
                            contestants.map((c) => [
                              c.code,
                              c.name,
                              c.eventName,
                              c.categoryName,
                              c.status,
                              c.votes,
                            ]),
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-bold hover:border-[#2E269E] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Tallies CSV
                      </button>
                      {!isContestantManager ? (
                        <button
                          type="button"
                          disabled={events.length === 0}
                          onClick={() => openCreateProfile()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Contestant
                          Profile
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                          <th className="py-3 px-4">Profile</th>
                          <th className="py-3 px-4">Short Code</th>
                          <th className="py-3 px-4">Event &amp; Category</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Votes</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E0D8]">
                        {contestants
                          .filter(
                            (c) =>
                              contestantEventFilter === "all" ||
                              c.eventId === contestantEventFilter,
                          )
                          .map((c) => (
                            <tr
                              key={c.categoryEntryId}
                              className="hover:bg-[#F7F6F2]"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  {c.photoUrl ? (
                                    <img
                                      src={c.photoUrl}
                                      alt={c.name}
                                      className="w-10 h-10 rounded-xl object-cover border border-[#E2E0D8] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-xl bg-[#11131C] text-white flex items-center justify-center shrink-0">
                                      <User className="w-4 h-4 text-white/70" />
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-bold text-[#11131C]">
                                      {c.name}
                                    </div>
                                    {c.bio ? (
                                      <p className="text-[11px] text-[#575B70] line-clamp-1 max-w-xs">
                                        {c.bio}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono font-bold text-[#2E269E]">
                                {c.code}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#11131C]">
                                  {c.eventName}
                                </div>
                                <div className="text-[11px] text-[#575B70]">
                                  {c.categoryName}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded-full bg-[#E6F6EF] text-[#0D8A5B] font-bold">
                                  {c.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-[#11131C]">
                                {c.votes.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openEditProfile(c)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold hover:border-[#2E269E] hover:text-[#2E269E] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> Edit Profile
                                  &amp; Gallery
                                </button>
                              </td>
                            </tr>
                          ))}
                        {contestants.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-8 text-center text-[#575B70]"
                            >
                              No contestants registered yet.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === "analytics" &&
                !isContestantManager &&
                analyticsData && (
                  <AnalyticsDashboard
                    scope="org"
                    data={analyticsData}
                    hideFinancials={!canViewFinance}
                  />
                )}

              {activeTab === "ticketing" && canManageTickets && (
                <OrgTicketingPanel
                  organizationId={org.id}
                  defaultCurrency={org.defaultCurrency}
                  events={events.map((e) => ({
                    id: e.id,
                    name: e.name,
                    code: e.code,
                  }))}
                  tiers={ticketTiers}
                  ticketOrders={ticketOrders}
                  issuedTickets={issuedTickets}
                  onNotice={setNotice}
                />
              )}

              {activeTab === "judging" && canManageJudging && (
                <OrgJudgingPanel categories={categories} />
              )}

              {activeTab === "team" && canManageTeam && (
                <OrgTeamPanel
                  organizationId={org.id}
                  isOwner={org.isOwner}
                  canInviteOrgAdmin={canInviteOrgAdmin}
                  events={events.map((e) => ({
                    id: e.id,
                    name: e.name,
                    code: e.code,
                  }))}
                  onNotice={setNotice}
                />
              )}

              {activeTab === "nominations" && (
                <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E0D8]">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
                        Public Nominations Queue
                      </span>
                      <h2 className="font-heading font-bold text-lg text-[#11131C]">
                        Event Nominations ({nominations.length})
                      </h2>
                      <p className="text-xs text-[#575B70] mt-0.5">
                        Approve a nomination with one click to automatically add
                        them as an active contestant.
                      </p>
                    </div>
                  </div>

                  {events.some((ev) => ev.nominationsEnabled) ? (
                    <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs">
                      <span className="font-bold text-[#575B70]">
                        Shareable Nomination Links:
                      </span>
                      {events
                        .filter((ev) => ev.nominationsEnabled)
                        .map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/nominate/${ev.slug}`;
                              void navigator.clipboard?.writeText(url);
                              setNotice({
                                kind: "ok",
                                text: `Copied nomination link for ${ev.name}: ${url}`,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E2E0D8] text-[#2E269E] font-bold hover:border-[#2E269E] cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>{ev.name}</span>
                          </button>
                        ))}
                    </div>
                  ) : null}

                  {nominations.length === 0 ? (
                    <p className="text-sm text-[#575B70]">
                      No nominations submitted yet. Enable &ldquo;Open
                      Nominations&rdquo; on any event in the Events tab to start
                      receiving public nominations.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {nominations.map((nom) => {
                        const isBusy = busyId === nom.id;
                        const isHighlighted =
                          highlightedNominationId === nom.id;
                        const safeSocial =
                          nom.nomineeSocialUrl &&
                          /^https?:\/\//i.test(nom.nomineeSocialUrl)
                            ? nom.nomineeSocialUrl
                            : null;
                        return (
                          <div
                            key={nom.id}
                            id={`nomination-${nom.id}`}
                            className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-xs transition ${
                              isHighlighted
                                ? "bg-[#ECEBFF]/45 border-[#2E269E] ring-2 ring-[#2E269E]/25"
                                : "bg-[#F7F6F2] border-[#E2E0D8]"
                            }`}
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
                                  <strong className="text-sm text-[#11131C]">
                                    {nom.nomineeName}
                                  </strong>
                                  {isHighlighted ? (
                                    <span className="px-2 py-0.5 rounded-full bg-[#2E269E] text-white text-[10px] font-bold uppercase">
                                      From Notification
                                    </span>
                                  ) : null}
                                  <span className="px-2 py-0.5 rounded-full bg-[#ECEBFF] text-[#2E269E] text-[10px] font-bold">
                                    {nom.eventName} · {nom.categoryName}
                                  </span>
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
                                  <p className="text-[#575B70] whitespace-pre-line">
                                    {nom.nomineeBio}
                                  </p>
                                ) : null}
                                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#575B70]">
                                  <span>
                                    Nominated by{" "}
                                    <strong className="text-[#11131C]">
                                      {nom.nominatorName}
                                    </strong>{" "}
                                    ({nom.nominatorEmail})
                                  </span>
                                  {nom.nomineePhone ? (
                                    <span>Nominee Tel: {nom.nomineePhone}</span>
                                  ) : null}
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
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <input
                                  type="text"
                                  placeholder="Optional code (auto)"
                                  value={nominationCodes[nom.id] ?? ""}
                                  onChange={(e) =>
                                    setNominationCodes((prev) => ({
                                      ...prev,
                                      [nom.id]: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  className="w-36 px-2.5 py-2 rounded-xl bg-white border border-[#E2E0D8] font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyId(nom.id);
                                    try {
                                      const res = await fetch(
                                        `/api/v1/org/nominations/${nom.id}/decision`,
                                        {
                                          method: "POST",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            decision: "approve",
                                            publicCode:
                                              nominationCodes[nom.id] ||
                                              undefined,
                                          }),
                                        },
                                      );
                                      const d = await res
                                        .json()
                                        .catch(() => null);
                                      if (!res.ok) {
                                        setNotice({
                                          kind: "err",
                                          text:
                                            d?.message || "Approval failed.",
                                        });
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
                                      const res = await fetch(
                                        `/api/v1/org/nominations/${nom.id}/decision`,
                                        {
                                          method: "POST",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            decision: "reject",
                                          }),
                                        },
                                      );
                                      if (res.ok) {
                                        setNotice({
                                          kind: "ok",
                                          text: `Nomination for ${nom.nomineeName} rejected.`,
                                        });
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

              {activeTab === "funds" && canViewFinance && (
                <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E0D8]">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
                        Central Paystack Ledger
                      </span>
                      <h2 className="font-heading font-bold text-lg text-[#11131C]">
                        Event Escrow &amp; Post-Close Payout Balances
                      </h2>
                      <p className="text-xs text-[#575B70] mt-0.5">
                        Net balances after platform commission unlock
                        automatically when an event&apos;s voting window closes.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#575B70]">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0D8A5B]" />
                        Settled Paid Out:{" "}
                        {fmtGhs(settledMinor, org.defaultCurrency)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#A36E0A]" />
                        In-Flight Settlement:{" "}
                        {fmtGhs(totals.inFlightMinor, org.defaultCurrency)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#2E269E] mr-2">
                            {ev.code}
                          </span>
                          <strong className="text-sm text-[#11131C]">
                            {ev.name}
                          </strong>
                          <p className="text-[#575B70] mt-0.5">
                            Voting status: {ev.votingStatus.toUpperCase()}
                          </p>
                        </div>
                        <div className="flex items-center gap-6">
                          <div>
                            <span className="text-[#575B70] block">
                              Escrow Held
                            </span>
                            <span className="font-mono font-bold text-[#A36E0A]">
                              {fmtGhs(ev.pendingEscrowMinor, ev.currency)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#575B70] block">
                              Available Post-Close
                            </span>
                            <span className="font-mono font-extrabold text-[#0D8A5B]">
                              {fmtGhs(ev.availableMinor, ev.currency)}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#575B70]">
                            {ev.votingStatus === "closed" ? (
                              <CheckCircle2 className="w-4 h-4 text-[#0D8A5B]" />
                            ) : (
                              <Lock className="w-4 h-4 text-[#A36E0A]" />
                            )}
                            {ev.votingStatus === "closed"
                              ? "Post-Close"
                              : "Locked Active"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid lg:grid-cols-12 gap-6 pt-4 border-t border-[#E2E0D8]">
                    <div className="lg:col-span-5 bg-[#F7F6F2] rounded-2xl border border-[#E2E0D8] p-5 space-y-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-[#2E269E]">
                          Post-Close Withdrawal
                        </span>
                        <h3 className="font-heading font-bold text-base text-[#11131C]">
                          Request Payout (MoMo / Bank)
                        </h3>
                        <p className="text-xs text-[#575B70] mt-0.5">
                          Available to request (net after commission &amp; prior
                          payouts):{" "}
                          <strong className="text-[#0D8A5B]">
                            {fmtGhs(requestableMinor, org.defaultCurrency)}
                          </strong>
                        </p>
                        {requestableMinor <= 0 ? (
                          <p className="text-[11px] text-[#A36E0A] mt-1">
                            Funds in active escrow unlock automatically once the
                            event&apos;s closing date passes.
                          </p>
                        ) : null}
                      </div>

                      {canRequestSettlement ? (
                        <form
                          onSubmit={handleRequestPayout}
                          className="space-y-3 text-xs"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            {(["mobile_money", "bank"] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => {
                                  setPayoutType(t);
                                  setPayoutProvider(
                                    t === "mobile_money"
                                      ? "MTN MoMo"
                                      : "GCB Bank",
                                  );
                                }}
                                className={`py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                                  payoutType === t
                                    ? "bg-[#2E269E] text-white border-[#2E269E]"
                                    : "bg-white text-[#575B70] border-[#E2E0D8]"
                                }`}
                              >
                                {t === "mobile_money"
                                  ? "Mobile Money"
                                  : "Bank Transfer"}
                              </button>
                            ))}
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-[#575B70] uppercase mb-1">
                                {payoutType === "mobile_money"
                                  ? "Network *"
                                  : "Bank Name *"}
                              </label>
                              <input
                                type="text"
                                required
                                value={payoutProvider}
                                onChange={(e) =>
                                  setPayoutProvider(e.target.value)
                                }
                                placeholder={
                                  payoutType === "mobile_money"
                                    ? "MTN MoMo / Telecel"
                                    : "GCB Bank / Ecobank"
                                }
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-[#575B70] uppercase mb-1">
                                Amount ({org.defaultCurrency}) *
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={payoutAmountGhs}
                                onChange={(e) =>
                                  setPayoutAmountGhs(e.target.value)
                                }
                                placeholder="0.00"
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] font-mono font-bold text-[#11131C]"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-[#575B70] uppercase mb-1">
                                {payoutType === "mobile_money"
                                  ? "MoMo Number *"
                                  : "Account Number *"}
                              </label>
                              <input
                                type="text"
                                required
                                value={payoutAccountNumber}
                                onChange={(e) =>
                                  setPayoutAccountNumber(e.target.value)
                                }
                                placeholder={
                                  payoutType === "mobile_money"
                                    ? "0241234567"
                                    : "101112131415"
                                }
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-[#575B70] uppercase mb-1">
                                Account Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={payoutAccountName}
                                onChange={(e) =>
                                  setPayoutAccountName(e.target.value)
                                }
                                placeholder="Registered Name"
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={
                              busyId === "request-payout" ||
                              requestableMinor <= 0
                            }
                            className="w-full py-2.5 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === "request-payout"
                              ? "Submitting..."
                              : "Submit Payout Request"}
                          </button>
                        </form>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-white border border-[#E2E0D8] text-xs text-[#575B70]">
                          View-only finance access — only the Organization Owner
                          can submit payout requests.
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-7 bg-[#F7F6F2] rounded-2xl border border-[#E2E0D8] p-5 space-y-3">
                      <h3 className="font-heading font-bold text-base text-[#11131C]">
                        Payout Request History
                      </h3>
                      {settlements.length === 0 ? (
                        <p className="text-xs text-[#575B70]">
                          No payout requests submitted yet.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {settlements.map((sr) => (
                            <div
                              key={sr.id}
                              className="p-3.5 rounded-xl bg-white border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-[#11131C]">
                                  {fmtGhs(sr.amountMinor, sr.currency)} ·{" "}
                                  {sr.destinationLabel}
                                </div>
                                <div className="text-[11px] text-[#575B70]">
                                  {sr.accountName} · {sr.createdAt.slice(0, 10)}
                                  {sr.transferRef
                                    ? ` · Ref: ${sr.transferRef}`
                                    : ""}
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-full font-bold text-[11px] uppercase w-fit ${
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
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {showNewEventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-extrabold text-xl text-[#11131C]">
                Create Competition
              </h3>
              <button
                type="button"
                onClick={() => setShowNewEventModal(false)}
                className="p-1.5 rounded-full hover:bg-[#F7F6F2]"
              >
                <X className="w-5 h-5 text-[#575B70]" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">
                  Event Title *
                </label>
                <input
                  type="text"
                  required
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  placeholder="e.g. TekVotes Campus Awards 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#575B70] uppercase mb-1">
                    Short Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={newEventCode}
                    onChange={(e) => setNewEventCode(e.target.value)}
                    placeholder="e.g. TCA26"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-mono text-[#11131C]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#575B70] uppercase mb-1">
                    Event Format / Type
                  </label>
                  <select
                    value={newEventType}
                    onChange={(e) =>
                      setNewEventType(e.target.value as typeof newEventType)
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                  >
                    <option value="ticketed_event">
                      Ticket-Only Event (Movie Premiere / Show / Concert)
                    </option>
                    <option value="beauty_pageant">
                      Beauty Pageant (Voting &amp; Tickets)
                    </option>
                    <option value="award_show">
                      Award Show (Voting &amp; Tickets)
                    </option>
                    <option value="talent_show">
                      Talent Show (Voting &amp; Tickets)
                    </option>
                    <option value="campus_contest">
                      Campus Contest (Voting &amp; Tickets)
                    </option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              {newEventType === "ticketed_event" ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#575B70] uppercase mb-1">
                        First Ticket Tier *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTicketTierName}
                        onChange={(e) => setNewTicketTierName(e.target.value)}
                        placeholder="e.g. Regular / VIP"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#575B70] uppercase mb-1">
                        Ticket Price (GHS) *
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={newTicketPriceGhs}
                        onChange={(e) => setNewTicketPriceGhs(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-mono text-[#11131C]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-[#575B70] uppercase mb-1">
                      Specific Event Date &amp; Time *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={newEventDateLocal}
                      onChange={(e) => setNewEventDateLocal(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#575B70] uppercase mb-1">
                      First Voting Category *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#575B70] uppercase mb-1">
                      Price / Vote (GHS) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={newEventPrice}
                      onChange={(e) => setNewEventPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#11131C]">
                    Voting Duration
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-white p-0.5 rounded-lg border border-[#E2E0D8]">
                    {(
                      [
                        { id: "tba", label: "TBA / Open" },
                        { id: "scheduled", label: "Scheduled" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setNewDurationMode(m.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          newDurationMode === m.id
                            ? "bg-[#2E269E] text-white"
                            : "text-[#575B70]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                {newDurationMode === "scheduled" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#575B70] uppercase mb-1">
                        Opens At
                      </label>
                      <input
                        type="datetime-local"
                        value={newOpensLocal}
                        onChange={(e) => setNewOpensLocal(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E0D8] text-[11px] text-[#11131C]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#575B70] uppercase mb-1">
                        Closes At
                      </label>
                      <input
                        type="datetime-local"
                        value={newClosesLocal}
                        onChange={(e) => setNewClosesLocal(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E0D8] text-[11px] text-[#11131C]"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#575B70]">
                    Open-ended / TBA duration (you can set a closing date
                    anytime in Edit Event).
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {newBannerUrl ? (
                      <img
                        src={newBannerUrl}
                        alt="Event flyer preview"
                        className="w-12 h-15 rounded-lg object-cover object-top border border-[#E2E0D8]"
                      />
                    ) : null}
                    <div>
                      <span className="block font-bold text-[#11131C]">
                        {newEventType === "ticketed_event"
                          ? "Ticket Event Flyer (For /tickets Page)"
                          : "Voting Event Flyer (For Events Page)"}
                      </span>
                      <span className="text-[11px] text-[#575B70]">
                        JPEG / PNG / WebP
                      </span>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] cursor-pointer shrink-0">
                    {uploadingBanner ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {uploadingBanner
                        ? "Uploading..."
                        : newBannerUrl
                          ? "Replace"
                          : "Upload"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingBanner}
                      onChange={handleBannerUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <ImageSpecHint
                  kind={
                    newEventType === "ticketed_event"
                      ? "ticketFlyer"
                      : "eventFlyer"
                  }
                  inspection={newBannerCheck}
                />
              </div>

              <button
                type="submit"
                disabled={busyId === "create-event" || uploadingBanner}
                className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
              >
                {busyId === "create-event"
                  ? "Creating Event..."
                  : "Publish Event Preview"}
              </button>
            </form>
          </div>
        </div>
      )}

      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-extrabold text-xl text-[#11131C]">
                Add Event Category
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(false)}
                className="p-1.5 rounded-full hover:bg-[#F7F6F2]"
              >
                <X className="w-5 h-5 text-[#575B70]" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">
                  Event *
                </label>
                <select
                  value={catEventId}
                  onChange={(e) => setCatEventId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} — {ev.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Best Talent"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">
                  Price per Vote ({org.defaultCurrency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.10"
                  required
                  value={catPriceGhs}
                  onChange={(e) => setCatPriceGhs(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === "create-category"}
                className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
              >
                {busyId === "create-category"
                  ? "Adding Category..."
                  : "Create Category"}
              </button>
            </form>
          </div>
        </div>
      )}

      {profileModalOpen && (
        <ContestantProfileModal
          events={events.map((e) => ({
            id: e.id,
            organizationId: e.organizationId,
            name: e.name,
            code: e.code,
          }))}
          categories={categories.map((c) => ({
            id: c.id,
            eventId: c.eventId,
            name: c.name,
          }))}
          defaultEventId={defaultModalEventId}
          editing={editingProfile}
          restrictedToProfileOnly={isContestantManager}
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
      {showOrgProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-lg text-[#11131C]">
                Edit Public Organiser Profile
              </h2>
              <button
                type="button"
                onClick={() => setShowOrgProfileModal(false)}
                className="p-2 rounded-full hover:bg-[#F7F6F2] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOrgProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#575B70] mb-1">
                  Organiser Display Name
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={140}
                  value={orgProfileName}
                  onChange={(e) => setOrgProfileName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#575B70] mb-1">
                  Organiser Logo
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl border border-[#E2E0D8] bg-[#F7F6F2] overflow-hidden flex items-center justify-center shrink-0">
                    {orgProfileLogo ? (
                      <img
                        src={orgProfileLogo}
                        alt="Organiser logo preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#575B70]">
                        Logo
                      </span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E2E0D8] text-xs font-semibold text-[#11131C] hover:bg-[#F7F6F2] cursor-pointer">
                      {orgLogoUploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      {orgLogoUploading ? "Uploading..." : "Upload Logo"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={orgLogoUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadOrgLogo(file);
                        }}
                      />
                    </label>
                    {orgProfileLogo ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOrgProfileLogo("");
                          setOrgLogoCheck(null);
                        }}
                        className="ml-2 text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
                <ImageSpecHint kind="orgLogo" inspection={orgLogoCheck} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#575B70] mb-1">
                  Public Bio / About Organiser
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={orgProfileBio}
                  onChange={(e) => setOrgProfileBio(e.target.value)}
                  placeholder="Tell voters and ticket buyers about your events, pageants, or shows..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm"
                />
                <p className="text-[11px] text-[#575B70] mt-1">
                  Shown on your public page at{" "}
                  <span className="font-mono">/organisers/{org.slug}</span>.
                </p>
              </div>

              <button
                type="submit"
                disabled={busyId === "org-profile" || orgLogoUploading}
                className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
              >
                {busyId === "org-profile" ? "Saving..." : "Save Public Profile"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
