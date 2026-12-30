import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Organiser Portal",
  robots: { index: false, follow: false },
};
import { connection } from "next/server";
import { getOrgRoleContext, requireOrgPage } from "@/lib/auth";
import {
  needsPostCloseEscrowSync,
  syncAndReleaseExpiredEvents,
} from "@/lib/settlements";
import { createAdminClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/navigation/Navbar";
import { MfaChallengeGate } from "@/components/auth/MfaChallengeGate";
import {
  OrgPortalClient,
  type OrgCategoryRow,
  type OrgContestantRow,
  type OrgEventRow,
  type OrgNominationRow,
  type OrgSettlementRow,
} from "./OrgPortalClient";
import type {
  OrgTicketTierRow,
  OrgTicketOrderRow,
  OrgIssuedTicketRow,
} from "@/components/admin/OrgTicketingPanel";
import type { AnalyticsPayload } from "@/lib/analytics";
import { Building2 } from "lucide-react";

export default async function OrganiserPortalPage({
  searchParams,
}: {
  searchParams: Promise<{
    orgId?: string;
    tab?: string;
    nominationId?: string;
  }>;
}) {
  await connection();
  const params = await searchParams;
  const { user, access, activeOrg, availableOrgs, mfa } = await requireOrgPage(
    params.orgId,
  );

  if (mfa.mfaRequired) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <MfaChallengeGate
            userEmail={user.email ?? ""}
            portalLabel="Organiser Portal"
          />
        </main>
      </div>
    );
  }

  const admin = createAdminClient();

  if (!activeOrg) {
    const { data: latestApp } = await admin
      .from("organization_applications")
      .select("org_name, status, rejection_reason, created_at")
      .eq("applicant_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return (
      <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E0D8] p-8 text-center space-y-4 shadow-sm">
            <Building2 className="w-10 h-10 text-[#2E269E] mx-auto" />
            <h1 className="font-heading font-extrabold text-xl text-[#11131C]">
              {latestApp?.status === "pending"
                ? "Application Under Review"
                : latestApp?.status === "rejected"
                  ? "Application Not Approved"
                  : "No Active Organization Workspace"}
            </h1>
            <p className="text-sm text-[#575B70]">
              Signed in as <strong>{user.email}</strong>.{" "}
              {latestApp?.status === "pending" ? (
                <>
                  Your application for <strong>{latestApp.org_name}</strong> is
                  pending Super Admin approval. Once approved in{" "}
                  <code className="font-mono text-[#2E269E]">/admin</code>,
                  refresh this page to open your workspace.
                </>
              ) : latestApp?.status === "rejected" ? (
                <>
                  Your application for <strong>{latestApp.org_name}</strong> was
                  not approved
                  {latestApp.rejection_reason
                    ? `: ${latestApp.rejection_reason}`
                    : "."}
                </>
              ) : (
                "Apply to host an event or wait for Super Admin approval to unlock your organizer workspace."
              )}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {!latestApp || latestApp.status === "rejected" ? (
                <Link
                  href="/apply"
                  className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                >
                  Apply as Organiser
                </Link>
              ) : null}
              <Link
                href="/competitions"
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
              >
                Browse Events
              </Link>
              <form action="/api/auth/signout" method="post">
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#575B70] hover:bg-[#F7F6F2] cursor-pointer"
                >
                  Sign Out
                </button>
              </form>
            </div>
          </div>
        </main>
      </div>
    );
  }
  const [
    { data: initialEvRows },
    { data: catRows },
    { data: initialFundRows },
    { data: initialOrgFundRow },
    { data: ceRows },
    { data: socialRows },
    { data: settleReqRows },
    { data: brandingRows },
    { data: tierRows },
    { data: ticketOrderRows },
    { data: issuedTicketRows },
    { data: voteOrderRows },
    { data: orgProfileRow },
    { data: nominationRows },
    roleCtx,
  ] = await Promise.all([
    admin
      .from("events")
      .select(
        "id, slug, public_code, name, description, venue, event_date, event_type, approval_status, voting_status, voting_opens_at, voting_closes_at, nominations_enabled, currency",
      )
      .eq("organization_id", activeOrg.id)
      .order("created_at", { ascending: false }),
    admin
      .from("event_categories")
      .select(
        "id, event_id, name, unit_price_minor, results_state, live_visibility, contestant_results_visible, sort_order",
      )
      .eq("organization_id", activeOrg.id)
      .order("sort_order"),
    admin.from("v_event_funds").select("*").eq("organization_id", activeOrg.id),
    admin
      .from("v_org_funds")
      .select("*")
      .eq("organization_id", activeOrg.id)
      .maybeSingle(),
    admin
      .from("category_entries")
      .select(
        "id, entry_id, event_id, category_id, status, contestant_entries(public_code, event_bio, contestants(id, display_name, bio, gender, profile_public_id)), category_entry_tallies(total_votes)",
      )
      .eq("organization_id", activeOrg.id),
    admin
      .from("contestant_social_links")
      .select("contestant_id, platform, url")
      .eq("organization_id", activeOrg.id)
      .order("sort_order"),
    admin.rpc("app_list_settlement_requests", { p_org_id: activeOrg.id }),
    admin
      .from("branding_settings")
      .select("event_id, banner_public_id, ticket_flyer_public_id")
      .eq("organization_id", activeOrg.id),
    admin
      .from("event_ticket_tiers")
      .select(
        "id, event_id, name, description, price_minor, currency, capacity, sold_count, active",
      )
      .eq("organization_id", activeOrg.id)
      .eq("active", true)
      .order("created_at", { ascending: false }),
    admin
      .from("ticket_orders")
      .select(
        "id, reference, event_id, tier_id, buyer_name, buyer_phone_e164, buyer_email, quantity, base_amount_minor, surcharge_minor, total_amount_minor, currency, commission_bps, status, channel, paid_at, created_at",
      )
      .eq("organization_id", activeOrg.id)
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("issued_tickets")
      .select(
        "id, ticket_code, holder_name, holder_phone_e164, event_id, tier_id, status, checked_in_at, checked_in_gate_label, created_at",
      )
      .eq("organization_id", activeOrg.id)
      .order("created_at", { ascending: false })
      .limit(500),
    admin
      .from("voting_orders")
      .select(
        "id, event_id, status, snapshot_votes, snapshot_base_amount_minor, snapshot_amount_minor, commission_bps, created_at, credited_at",
      )
      .eq("organization_id", activeOrg.id)
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("organizations")
      .select("bio, logo_public_id")
      .eq("id", activeOrg.id)
      .maybeSingle(),
    admin
      .from("event_nominations")
      .select(
        "id, event_id, category_id, nominee_name, nominee_bio, nominee_photo_url, nominee_phone, nominee_social_url, nominator_name, nominator_email, nominator_phone, status, rejection_reason, created_at",
      )
      .eq("organization_id", activeOrg.id)
      .order("created_at", { ascending: false })
      .limit(200),
    getOrgRoleContext(user.id, activeOrg.id, access),
  ]);

  let evRows = initialEvRows;
  let fundRows = initialFundRows;
  let orgFundRow = initialOrgFundRow;

  if (needsPostCloseEscrowSync(evRows, fundRows)) {
    await syncAndReleaseExpiredEvents(admin, {
      organizationId: activeOrg.id,
      actorId: user.id,
    });
    const [refreshedEvents, refreshedFunds, refreshedOrgFund] =
      await Promise.all([
        admin
          .from("events")
          .select(
            "id, slug, public_code, name, description, venue, event_date, event_type, approval_status, voting_status, voting_opens_at, voting_closes_at, nominations_enabled, currency",
          )
          .eq("organization_id", activeOrg.id)
          .order("created_at", { ascending: false }),
        admin
          .from("v_event_funds")
          .select("*")
          .eq("organization_id", activeOrg.id),
        admin
          .from("v_org_funds")
          .select("*")
          .eq("organization_id", activeOrg.id)
          .maybeSingle(),
      ]);
    if (refreshedEvents.data) evRows = refreshedEvents.data;
    if (refreshedFunds.data) fundRows = refreshedFunds.data;
    if (refreshedOrgFund.data) orgFundRow = refreshedOrgFund.data;
  }

  const bannerByEvent = new Map(
    (brandingRows ?? []).map((b) => [
      b.event_id as string,
      (b.banner_public_id as string | null) ?? "",
    ]),
  );
  const ticketFlyerByEvent = new Map(
    (brandingRows ?? []).map((b) => [
      b.event_id as string,
      (b.ticket_flyer_public_id as string | null) ?? "",
    ]),
  );

  const fundByEvent = new Map(
    (fundRows ?? []).map((f) => [f.event_id as string, f]),
  );
  const eventNameById = new Map(
    (evRows ?? []).map((e) => [e.id as string, e.name as string]),
  );
  const catNameById = new Map(
    (catRows ?? []).map((c) => [c.id as string, c.name as string]),
  );

  const socialsByContestant = new Map<string, Record<string, string>>();
  for (const s of socialRows ?? []) {
    const cid = s.contestant_id as string;
    const map = socialsByContestant.get(cid) ?? {};
    map[String(s.platform)] = String(s.url);
    socialsByContestant.set(cid, map);
  }

  const votesByEvent = new Map<string, number>();

  type TallyEmbed = { total_votes: number } | { total_votes: number }[] | null;
  type ContestantEmbed =
    | {
        id: string;
        display_name: string;
        bio: string | null;
        gender: string | null;
        profile_public_id: string | null;
      }
    | {
        id: string;
        display_name: string;
        bio: string | null;
        gender: string | null;
        profile_public_id: string | null;
      }[]
    | null;
  type EntryEmbed =
    | {
        public_code: string;
        event_bio: string | null;
        contestants: ContestantEmbed;
      }
    | {
        public_code: string;
        event_bio: string | null;
        contestants: ContestantEmbed;
      }[]
    | null;

  const isContestantManagerOnly =
    !roleCtx.hasOrgWideAccess &&
    !roleCtx.roleKeys.has("event_manager") &&
    roleCtx.roleKeys.has("contestant_manager");

  const isEventManagerOnly =
    !roleCtx.hasOrgWideAccess && roleCtx.roleKeys.has("event_manager");

  const assignedEntryIds = roleCtx.assignedEntryIds;
  const assignedEventIds = roleCtx.assignedEventIds;

  const canViewFinance = roleCtx.hasPerm("organization.finance.view");
  const canRequestSettlement = roleCtx.hasPerm("settlement.request");
  const canCreateEvents = roleCtx.hasPerm("organization.events.create");
  const canManageTeam = roleCtx.hasPermInAnyScope([
    "organization.roles.delegate",
  ]);
  const canInviteOrgAdmin = roleCtx.hasPerm("organization.roles.delegate");
  const canManageVisibility = roleCtx.hasPermInAnyScope([
    "event.leaderboard.set_state",
  ]);
  const canManageJudging = roleCtx.hasPermInAnyScope([
    "event.judges.manage",
    "event.results.publish",
  ]);
  const canManageTickets = roleCtx.hasPermInAnyScope([
    "event.settings.manage",
    "event.pricing.manage",
  ]);
  const canSubmitForApproval = roleCtx.hasPermInAnyScope([
    "event.submit_for_approval",
  ]);
  const canManageOrgProfile = roleCtx.hasPerm("organization.profile.manage");

  const filteredCeRows = (ceRows ?? []).filter((ce) => {
    if (isContestantManagerOnly)
      return assignedEntryIds.has(String(ce.entry_id));
    if (isEventManagerOnly) return assignedEventIds.has(String(ce.event_id));
    return true;
  });

  const contestants: OrgContestantRow[] = filteredCeRows.map((ce) => {
    const entryRaw = ce.contestant_entries as EntryEmbed;
    const entry = Array.isArray(entryRaw) ? entryRaw[0] : entryRaw;
    const conRaw = entry?.contestants ?? null;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
    const tallyRaw = ce.category_entry_tallies as TallyEmbed;
    const tally = Array.isArray(tallyRaw) ? tallyRaw[0] : tallyRaw;
    const votes = Number(tally?.total_votes ?? 0);
    const contestantId = con?.id ?? "";
    const links = socialsByContestant.get(contestantId) ?? {};

    votesByEvent.set(ce.event_id, (votesByEvent.get(ce.event_id) ?? 0) + votes);

    return {
      categoryEntryId: ce.id,
      contestantId,
      organizationId: activeOrg.id,
      eventId: ce.event_id,
      categoryId: ce.category_id,
      code: entry?.public_code ?? "—",
      name: con?.display_name ?? "Contestant",
      gender: con?.gender ?? "",
      bio: con?.bio ?? entry?.event_bio ?? "",
      photoUrl: con?.profile_public_id ?? "",
      instagramUrl: links.instagram ?? "",
      tiktokUrl: links.tiktok ?? "",
      facebookUrl: links.facebook ?? "",
      eventName: eventNameById.get(ce.event_id) ?? "Event",
      categoryName: catNameById.get(ce.category_id) ?? "Category",
      status: ce.status,
      votes,
    };
  });

  const filteredEvRows = (evRows ?? []).filter((ev) => {
    if (isContestantManagerOnly || isEventManagerOnly) {
      return assignedEventIds.has(String(ev.id));
    }
    return true;
  });

  const events: OrgEventRow[] = filteredEvRows.map((ev) => {
    const vf = fundByEvent.get(ev.id);
    return {
      id: ev.id,
      organizationId: activeOrg.id,
      slug: ev.slug,
      name: ev.name,
      code: ev.public_code,
      eventType: ev.event_type,
      description: ev.description ?? "",
      venue: ev.venue ?? "",
      eventDate: (ev.event_date as string | null) ?? null,
      bannerUrl: bannerByEvent.get(ev.id) ?? "",
      ticketFlyerUrl: ticketFlyerByEvent.get(ev.id) ?? "",
      approvalStatus: ev.approval_status,
      votingStatus: ev.voting_status,
      votingOpensAt: (ev.voting_opens_at as string | null) ?? null,
      votingClosesAt: (ev.voting_closes_at as string | null) ?? null,
      nominationsEnabled: Boolean(
        (ev as { nominations_enabled?: boolean }).nominations_enabled,
      ),
      totalVotes: votesByEvent.get(ev.id) ?? 0,
      pendingEscrowMinor: canViewFinance
        ? Number(vf?.total_earned_pending_minor ?? 0)
        : 0,
      availableMinor: canViewFinance
        ? Number(vf?.available_to_settle_minor ?? 0)
        : 0,
      currency: ev.currency,
    };
  });

  const filteredCatRows = (catRows ?? []).filter((c) => {
    if (isContestantManagerOnly || isEventManagerOnly) {
      return assignedEventIds.has(String(c.event_id));
    }
    return true;
  });

  const categories: OrgCategoryRow[] = filteredCatRows.map((c) => ({
    id: c.id,
    eventId: c.event_id,
    eventName: eventNameById.get(c.event_id) ?? "Event",
    name: c.name,
    unitPriceMinor: Number(c.unit_price_minor),
    resultsState: c.results_state as "hidden" | "live" | "final",
    liveVisibility: c.live_visibility as "ranks_only" | "counts" | "percent",
    contestantResultsVisible: c.contestant_results_visible !== false,
  }));

  const totals = {
    totalVotes: events.reduce((acc, e) => acc + e.totalVotes, 0),
    pendingEscrowMinor: Number(orgFundRow?.total_earned_pending_minor ?? 0),
    availableMinor: Number(orgFundRow?.available_to_settle_minor ?? 0),
    inFlightMinor: Number(orgFundRow?.in_flight_settlement_minor ?? 0),
  };

  type SettlementRpcRow = {
    id: string;
    amount_minor: number;
    currency: string;
    status: string;
    masked_account: string | null;
    account_name: string | null;
    provider_transfer_ref: string | null;
    created_at: string;
  };

  const settlements: OrgSettlementRow[] = (
    (settleReqRows as SettlementRpcRow[] | null) ?? []
  ).map((sr) => ({
    id: sr.id,
    amountMinor: Number(sr.amount_minor),
    currency: sr.currency,
    status: sr.status,
    destinationLabel: sr.masked_account ?? "Destination",
    accountName: sr.account_name ?? "",
    transferRef: sr.provider_transfer_ref ?? null,
    createdAt: sr.created_at,
  }));

  const filteredTierRows = isContestantManagerOnly
    ? []
    : (tierRows ?? []).filter((t) =>
        isEventManagerOnly ? assignedEventIds.has(String(t.event_id)) : true,
      );

  const ticketTiers: OrgTicketTierRow[] = filteredTierRows.map((t) => ({
    id: t.id as string,
    eventId: t.event_id as string,
    eventName: eventNameById.get(t.event_id as string) ?? "Event",
    name: String(t.name),
    description: String(t.description ?? ""),
    priceMinor: Number(t.price_minor),
    currency: String(t.currency ?? "GHS"),
    capacity: t.capacity != null ? Number(t.capacity) : null,
    soldCount: Number(t.sold_count ?? 0),
    active: Boolean(t.active),
  }));
  const tierNameById = new Map(ticketTiers.map((t) => [t.id, t.name]));

  const filteredTicketOrderRows =
    !canViewFinance || isContestantManagerOnly
      ? []
      : (ticketOrderRows ?? []).filter((o) =>
          isEventManagerOnly ? assignedEventIds.has(String(o.event_id)) : true,
        );

  const ticketOrders: OrgTicketOrderRow[] = filteredTicketOrderRows.map(
    (o) => ({
      id: o.id as string,
      reference: String(o.reference),
      eventName: eventNameById.get(o.event_id as string) ?? "Event",
      tierName: tierNameById.get(o.tier_id as string) ?? "Ticket",
      buyerName: String(o.buyer_name),
      buyerPhone: String(o.buyer_phone_e164),
      buyerEmail: String(o.buyer_email ?? ""),
      quantity: Number(o.quantity ?? 1),
      baseAmountMinor: Number(o.base_amount_minor ?? 0),
      surchargeMinor: Number(o.surcharge_minor ?? 0),
      totalAmountMinor: Number(o.total_amount_minor ?? 0),
      currency: String(o.currency ?? "GHS"),
      status: String(o.status),
      channel: String(o.channel ?? "paystack"),
      paidAt: (o.paid_at as string | null) ?? null,
      createdAt: String(o.created_at),
    }),
  );

  const filteredIssuedTicketRows = isContestantManagerOnly
    ? []
    : (issuedTicketRows ?? []).filter((p) =>
        isEventManagerOnly ? assignedEventIds.has(String(p.event_id)) : true,
      );

  const issuedTickets: OrgIssuedTicketRow[] = filteredIssuedTicketRows.map(
    (p) => ({
      id: p.id as string,
      ticketCode: String(p.ticket_code),
      holderName: String(p.holder_name),
      holderPhone: String(p.holder_phone_e164),
      eventName: eventNameById.get(p.event_id as string) ?? "Event",
      tierName: tierNameById.get(p.tier_id as string) ?? "Ticket",
      status: String(p.status),
      checkedInAt: (p.checked_in_at as string | null) ?? null,
      checkedInGateLabel: (p.checked_in_gate_label as string | null) ?? null,
      createdAt: String(p.created_at),
    }),
  );

  const filteredVoteOrderRows = isContestantManagerOnly
    ? []
    : (voteOrderRows ?? []).filter((v) =>
        isEventManagerOnly ? assignedEventIds.has(String(v.event_id)) : true,
      );

  const filteredTicketOrderRowsForAnalytics = isContestantManagerOnly
    ? []
    : (ticketOrderRows ?? []).filter((o) =>
        isEventManagerOnly ? assignedEventIds.has(String(o.event_id)) : true,
      );

  const analyticsData: AnalyticsPayload = {
    voteOrders: filteredVoteOrderRows.map((v) => ({
      eventId: String(v.event_id),
      organizationId: activeOrg.id,
      status: String(v.status),
      votes: Number(v.snapshot_votes ?? 0),
      baseAmountMinor: canViewFinance
        ? Number(v.snapshot_base_amount_minor ?? 0)
        : 0,
      grossAmountMinor: canViewFinance
        ? Number(v.snapshot_amount_minor ?? 0)
        : 0,
      commissionBps: Number(v.commission_bps ?? 1000),
      channel: "mobile_money",
      createdAt: String(v.created_at),
      creditedAt: (v.credited_at as string | null) ?? null,
    })),
    ticketOrders: filteredTicketOrderRowsForAnalytics.map((o) => ({
      eventId: String(o.event_id),
      organizationId: activeOrg.id,
      status: String(o.status),
      quantity: Number(o.quantity ?? 1),
      baseAmountMinor: canViewFinance ? Number(o.base_amount_minor ?? 0) : 0,
      totalAmountMinor: canViewFinance ? Number(o.total_amount_minor ?? 0) : 0,
      commissionBps: Number(o.commission_bps ?? 1000),
      channel: String(o.channel ?? "paystack"),
      createdAt: String(o.created_at),
      paidAt: (o.paid_at as string | null) ?? null,
    })),
    issuedTickets: filteredIssuedTicketRows.map((p) => ({
      eventId: String(p.event_id),
      status: String(p.status),
    })),
    events: events.map((e) => ({
      id: e.id,
      name: e.name,
      organizationId: activeOrg.id,
      orgName: activeOrg.name,
    })),
    contestants: contestants.map((c) => ({
      id: c.categoryEntryId,
      name: c.name,
      code: c.code,
      eventId: c.eventId,
      eventName: c.eventName,
      categoryName: c.categoryName,
      votes: c.votes,
    })),
  };

  const nomCatNameById = new Map(categories.map((c) => [c.id, c.name]));
  const nominations: OrgNominationRow[] = (nominationRows ?? []).map((n) => ({
    id: String(n.id),
    eventId: String(n.event_id),
    eventName: eventNameById.get(String(n.event_id)) ?? "Event",
    categoryId: String(n.category_id),
    categoryName: nomCatNameById.get(String(n.category_id)) ?? "Category",
    nomineeName: String(n.nominee_name),
    nomineeBio: (n.nominee_bio as string | null) ?? null,
    nomineePhotoUrl: (n.nominee_photo_url as string | null) ?? null,
    nomineePhone: (n.nominee_phone as string | null) ?? null,
    nomineeSocialUrl: (n.nominee_social_url as string | null) ?? null,
    nominatorName: String(n.nominator_name),
    nominatorEmail: String(n.nominator_email),
    nominatorPhone: (n.nominator_phone as string | null) ?? null,
    status: String(n.status) as "pending" | "approved" | "rejected",
    rejectionReason: (n.rejection_reason as string | null) ?? null,
    createdAt: String(n.created_at),
  }));

  return (
    <OrgPortalClient
      initialTab={params.tab}
      highlightedNominationId={params.nominationId ?? null}
      userEmail={user.email ?? ""}
      mfaEnabled={mfa.hasVerifiedTotp}
      org={activeOrg}
      orgBio={(orgProfileRow?.bio as string | null) ?? ""}
      orgLogoUrl={(orgProfileRow?.logo_public_id as string | null) ?? ""}
      canManageOrgProfile={canManageOrgProfile}
      availableOrgs={availableOrgs}
      viewerMode={isContestantManagerOnly ? "contestant_manager" : "org_staff"}
      canViewFinance={canViewFinance}
      canRequestSettlement={canRequestSettlement}
      canCreateEvents={canCreateEvents}
      canManageTeam={canManageTeam}
      canInviteOrgAdmin={canInviteOrgAdmin}
      canManageVisibility={canManageVisibility}
      canManageJudging={canManageJudging}
      canManageTickets={canManageTickets}
      canSubmitForApproval={canSubmitForApproval}
      events={events}
      categories={categories}
      contestants={contestants}
      nominations={nominations}
      settlements={canViewFinance ? settlements : []}
      ticketTiers={ticketTiers}
      ticketOrders={ticketOrders}
      issuedTickets={issuedTickets}
      analyticsData={analyticsData}
      totals={
        canViewFinance
          ? totals
          : {
              totalVotes: totals.totalVotes,
              pendingEscrowMinor: 0,
              availableMinor: 0,
              inFlightMinor: 0,
            }
      }
    />
  );
}
