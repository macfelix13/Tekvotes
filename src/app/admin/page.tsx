import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Super Admin Console",
  robots: { index: false, follow: false },
};
import { connection } from "next/server";
import { requireSuperAdminPage } from "@/lib/auth";
import { syncAndReleaseExpiredEvents } from "@/lib/settlements";
import { createAdminClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/navigation/Navbar";
import { MfaChallengeGate } from "@/components/auth/MfaChallengeGate";
import {
  AdminConsoleClient,
  type AdminApplicationRow,
  type AdminCategoryRow,
  type AdminContestantRow,
  type AdminEventFundRow,
  type AdminOrgFundRow,
  type AdminOrganizationRecord,
  type AdminNominationRow,
  type AdminPaymentFeeRecord,
  type AdminSettlementRow,
  type AdminTicketOrderRow,
  type AdminUncreditedOrderRow,
} from "./AdminConsoleClient";
import { mapCmsRow, type PlatformMarqueeItemRow } from "@/lib/cms";
import type { AdminAuditLogRow } from "@/components/admin/AdminAuditLogPanel";
import type { AdminTrafficSummary } from "@/components/analytics/AdminTrafficPanel";
import type { AdminSpeedInsightsSummary } from "@/components/analytics/AdminSpeedInsightsPanel";
import type { AnalyticsPayload } from "@/lib/analytics";
import { ShieldAlert } from "lucide-react";

function maskPhone(raw: string | null | undefined): string {
  if (!raw) return "Unknown";
  if (raw.length <= 6) return "***";
  return `${raw.slice(0, 6)}•••${raw.slice(-3)}`;
}

export default async function SuperAdminPage() {
  await connection();
  const { user, authorized, mfa } = await requireSuperAdminPage();

  if (!authorized) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E0D8] p-8 text-center space-y-4 shadow-sm">
            <ShieldAlert className="w-10 h-10 text-[#C43232] mx-auto" />
            <h1 className="font-heading font-extrabold text-xl text-[#11131C]">Super Admin Access Required</h1>
            <p className="text-sm text-[#575B70]">
              Signed in as <strong>{user.email}</strong>, which does not hold <code className="font-mono">super_admin</code> authority.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/org"
                className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
              >
                Go to Organiser Portal
              </Link>
              <Link
                href="/"
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
              >
                Home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (mfa.mfaRequired) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <MfaChallengeGate
            userEmail={user.email ?? "super_admin"}
            portalLabel="Super Admin Console"
          />
        </main>
      </div>
    );
  }

  const admin = createAdminClient();
  await syncAndReleaseExpiredEvents(admin, { actorId: user.id });

  const [
    { data: eventFundRows },
    { data: eventRows },
    { data: orgFundRows },
    { data: allVoteOrders },
    { data: appRows },
    { data: uncreditedRows },
    { data: catRows },
    { data: ceRows },
    { data: socialRows },
    { data: settleReqRows },
    { data: brandingRows },
    { data: cmsRow },
    { data: marqueeRows },
    { data: ticketOrderRows },
    { data: issuedTicketRows },
    { data: auditLogRows },
    { data: profileRows },
    { data: orgRows },
    { data: paymentFeeRows },
    { data: nominationRows },
    { data: revenueRollupRows },
  ] = await Promise.all([
    admin.from("v_event_funds").select("*"),
    admin
      .from("events")
      .select("id, slug, public_code, name, description, venue, event_date, event_type, organization_id, approval_status, voting_status, voting_opens_at, voting_closes_at, currency, commission_bps, organizations(name)")
      .order("created_at", { ascending: false }),
    admin.from("v_org_funds").select("*"),
    admin
      .from("voting_orders")
      .select(
        "id, event_id, organization_id, status, snapshot_votes, snapshot_base_amount_minor, snapshot_amount_minor, commission_bps, created_at, credited_at"
      )
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("organization_applications")
      .select(
        "id, org_name, applicant_name, applicant_email, applicant_phone, org_type, description, website, status, rejection_reason, created_at, reviewed_at"
      )
      .order("created_at", { ascending: false }),
    admin
      .from("voting_orders")
      .select("id, reference, snapshot_amount_minor, snapshot_currency, created_at, events(name), voters(phone_e164)")
      .eq("status", "paid_uncredited")
      .order("created_at", { ascending: false }),
    admin.from("event_categories").select("id, event_id, organization_id, name, results_state, live_visibility, contestant_results_visible").order("sort_order"),
    admin
      .from("category_entries")
      .select(
        "id, event_id, organization_id, category_id, status, contestant_entries(public_code, event_bio, contestants(id, display_name, bio, gender, profile_public_id)), category_entry_tallies(total_votes)"
      )
      .order("created_at", { ascending: false }),
    admin.from("contestant_social_links").select("contestant_id, platform, url").order("sort_order"),
    admin.rpc("app_list_settlement_requests", { p_org_id: null }),
    admin.from("branding_settings").select("event_id, banner_public_id, ticket_flyer_public_id"),
    admin.from("platform_cms_settings").select("*").eq("id", 1).maybeSingle(),
    admin.from("platform_marquee_items").select("*").order("sort_order", { ascending: true }),
    admin
      .from("ticket_orders")
      .select(
        "id, reference, organization_id, event_id, buyer_name, buyer_phone_e164, buyer_email, quantity, base_amount_minor, surcharge_minor, total_amount_minor, currency, commission_bps, status, channel, paid_at, created_at, events(name), event_ticket_tiers(name)"
      )
      .order("created_at", { ascending: false })
      .limit(250),
    admin.from("issued_tickets").select("event_id, status").limit(2000),
    admin
      .from("audit_logs")
      .select("id, at, actor_id, actor_kind, action, resource_type, resource_id, organization_id, event_id, before, after, reason")
      .order("at", { ascending: false })
      .limit(250),
    admin.from("profiles").select("id, email, display_name").limit(500),
    admin
      .from("organizations")
      .select(
        "id, application_id, slug, name, status, owner_user_id, default_currency, contact_email, contact_phone, bio, created_at"
      )
      .order("created_at", { ascending: false }),
    admin.rpc("app_list_payment_commission_records", { p_limit: 200 }),
    admin
      .from("event_nominations")
      .select(
        "id, event_id, organization_id, category_id, nominee_name, nominee_bio, nominee_photo_url, nominee_phone, nominee_social_url, nominator_name, nominator_email, nominator_phone, status, rejection_reason, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    admin.rpc("app_get_event_revenue_rollups", { p_org_id: null }),
  ]);

  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: pageViewRows } = await admin
    .from("analytics_page_views")
    .select("path, visitor_hash, referrer_source, device_type, country, created_at")
    .gte("created_at", thirtyDaysAgoIso)
    .order("created_at", { ascending: false })
    .limit(10000);

  const pvRows = pageViewRows ?? [];
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const uniq30 = new Set<string>();
  const uniqToday = new Set<string>();
  let viewsToday = 0;
  let mobileViews = 0;
  const pageMap = new Map<string, number>();
  const sourceMap = new Map<string, number>();
  const countryMap = new Map<string, number>();

  for (const r of pvRows) {
    const vh = String(r.visitor_hash);
    uniq30.add(vh);
    if (String(r.created_at).startsWith(todayPrefix)) {
      viewsToday += 1;
      uniqToday.add(vh);
    }
    if (r.device_type === "mobile") mobileViews += 1;
    const p = String(r.path);
    pageMap.set(p, (pageMap.get(p) ?? 0) + 1);
    const s = String(r.referrer_source || "Direct");
    sourceMap.set(s, (sourceMap.get(s) ?? 0) + 1);
    if (r.country) {
      const c = String(r.country);
      countryMap.set(c, (countryMap.get(c) ?? 0) + 1);
    }
  }

  const { data: vitalRows } = await admin
    .from("analytics_web_vitals")
    .select("path, lcp_ms, fcp_ms, ttfb_ms, cls")
    .gte("created_at", thirtyDaysAgoIso)
    .order("created_at", { ascending: false })
    .limit(5000);

  const calcP75 = (vals: number[]): number | null => {
    if (vals.length === 0) return null;
    const sorted = [...vals].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75));
    return sorted[idx]!;
  };

  const lcpAll: number[] = [];
  const fcpAll: number[] = [];
  const ttfbAll: number[] = [];
  const clsAll: number[] = [];
  const vitalsByPath = new Map<string, { samples: number; lcps: number[] }>();

  for (const v of vitalRows ?? []) {
    if (v.lcp_ms != null) lcpAll.push(Number(v.lcp_ms));
    if (v.fcp_ms != null) fcpAll.push(Number(v.fcp_ms));
    if (v.ttfb_ms != null) ttfbAll.push(Number(v.ttfb_ms));
    if (v.cls != null) clsAll.push(Number(v.cls));
    const vp = String(v.path);
    const entry = vitalsByPath.get(vp) ?? { samples: 0, lcps: [] };
    entry.samples += 1;
    if (v.lcp_ms != null) entry.lcps.push(Number(v.lcp_ms));
    vitalsByPath.set(vp, entry);
  }

  const speedSummary: AdminSpeedInsightsSummary = {
    sampleCount: (vitalRows ?? []).length,
    p75LcpMs: calcP75(lcpAll),
    p75FcpMs: calcP75(fcpAll),
    p75TtfbMs: calcP75(ttfbAll),
    p75Cls: calcP75(clsAll),
    slowestPages: Array.from(vitalsByPath.entries())
      .map(([path, stats]) => ({
        path,
        samples: stats.samples,
        p75LcpMs: calcP75(stats.lcps),
      }))
      .sort((a, b) => (b.p75LcpMs ?? 0) - (a.p75LcpMs ?? 0))
      .slice(0, 6),
  };

  const paidOrders30d =
    (allVoteOrders ?? []).filter(
      (v) => v.status === "credited" && String(v.created_at) >= thirtyDaysAgoIso
    ).length +
    (ticketOrderRows ?? []).filter(
      (t) => t.status === "paid" && String(t.created_at) >= thirtyDaysAgoIso
    ).length;

  const totalViews30d = pvRows.length;
  const uniqueVisitors30d = uniq30.size;
  const trafficSummary: AdminTrafficSummary = {
    totalViews30d,
    uniqueVisitors30d,
    viewsToday,
    uniqueToday: uniqToday.size,
    conversionPct:
      uniqueVisitors30d > 0
        ? Math.min(100, Number(((paidOrders30d / uniqueVisitors30d) * 100).toFixed(1)))
        : 0,
    mobilePct: totalViews30d > 0 ? Math.round((mobileViews / totalViews30d) * 100) : 0,
    topPages: Array.from(pageMap.entries())
      .map(([path, views]) => ({ path, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6),
    topSources: Array.from(sourceMap.entries())
      .map(([source, views]) => ({
        source,
        views,
        pct: totalViews30d > 0 ? Math.round((views / totalViews30d) * 100) : 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 5),
    topCountries: Array.from(countryMap.entries())
      .map(([country, views]) => ({ country, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6),
  };

  type RevenueRollupRow = {
    event_id: string;
    organization_id: string;
    credited_votes: number | string;
    gross_vote_minor: number | string;
    base_vote_minor: number | string;
    vote_commission_minor: number | string;
    paid_tickets_qty: number | string;
    gross_ticket_minor: number | string;
    ticket_commission_minor: number | string;
  };

  const bannerByEventId = new Map((brandingRows ?? []).map((b) => [b.event_id as string, (b.banner_public_id as string | null) ?? ""]));
  const ticketFlyerByEventId = new Map((brandingRows ?? []).map((b) => [b.event_id as string, (b.ticket_flyer_public_id as string | null) ?? ""]));

  const fundByEventId = new Map((eventFundRows ?? []).map((f) => [f.event_id as string, f]));

  const orderTotalsByEvent = new Map<string, { gross: number; base: number; comm: number }>();
  const orderTotalsByOrg = new Map<string, { base: number; comm: number }>();

  for (const row of ((revenueRollupRows as RevenueRollupRow[] | null) ?? [])) {
    const base = Number(row.base_vote_minor ?? 0);
    const gross = Number(row.gross_vote_minor ?? 0);
    const comm = Number(row.vote_commission_minor ?? 0);

    orderTotalsByEvent.set(String(row.event_id), { gross, base, comm });

    const orgId = String(row.organization_id);
    const orgAgg = orderTotalsByOrg.get(orgId) ?? { base: 0, comm: 0 };
    orgAgg.base += base;
    orgAgg.comm += comm;
    orderTotalsByOrg.set(orgId, orgAgg);
  }

  type OrgNameEmbed = { name: string } | { name: string }[] | null;
  const readOrgName = (o: OrgNameEmbed) => (Array.isArray(o) ? o[0]?.name : o?.name) ?? "Organization";

  const eventCountByOrg = new Map<string, number>();
  const eventMetaById = new Map<string, { name: string; orgName: string }>();

  const eventFunds: AdminEventFundRow[] = (eventRows ?? []).map((ev) => {
    eventCountByOrg.set(ev.organization_id, (eventCountByOrg.get(ev.organization_id) ?? 0) + 1);
    const orgName = readOrgName(ev.organizations as OrgNameEmbed);
    eventMetaById.set(ev.id, { name: ev.name, orgName });

    const vf = fundByEventId.get(ev.id);
    const ord = orderTotalsByEvent.get(ev.id) ?? { gross: 0, base: 0, comm: 0 };
    return {
      id: ev.id,
      organizationId: ev.organization_id,
      slug: ev.slug,
      eventCode: ev.public_code,
      eventName: ev.name,
      eventType: ev.event_type ?? "beauty_pageant",
      description: ev.description ?? "",
      venue: ev.venue ?? "",
      eventDate: (ev.event_date as string | null) ?? null,
      bannerUrl: bannerByEventId.get(ev.id) ?? "",
      ticketFlyerUrl: ticketFlyerByEventId.get(ev.id) ?? "",
      orgName,
      approvalStatus: ev.approval_status,
      votingStatus: ev.voting_status,
      votingOpensAt: (ev.voting_opens_at as string | null) ?? null,
      votingClosesAt: (ev.voting_closes_at as string | null) ?? null,
      currency: ev.currency,
      commissionBps: Number(ev.commission_bps ?? 1000),
      grossCollectedMinor: ord.gross,
      baseVotesMinor: ord.base,
      commissionMinor: ord.comm,
      pendingEscrowMinor: Number(vf?.total_earned_pending_minor ?? 0),
      availableMinor: Number(vf?.available_to_settle_minor ?? 0),
    };
  });

  const orgFunds: AdminOrgFundRow[] = (orgFundRows ?? []).map((of) => {
    const ord = orderTotalsByOrg.get(of.organization_id) ?? { base: 0, comm: 0 };
    return {
      organizationId: of.organization_id,
      orgName: of.organization_name,
      currency: of.currency,
      eventsCount: eventCountByOrg.get(of.organization_id) ?? 0,
      totalBaseVotesMinor: ord.base,
      totalCommissionMinor: ord.comm,
      pendingEscrowMinor: Number(of.total_earned_pending_minor ?? 0),
      availablePostCloseMinor: Number(of.available_to_settle_minor ?? 0),
    };
  });

  const appById = new Map((appRows ?? []).map((a) => [a.id as string, a]));
  const profileById = new Map((profileRows ?? []).map((p) => [p.id as string, p]));

  const orgRecords: AdminOrganizationRecord[] = (orgRows ?? []).map((o) => {
    const app = o.application_id ? appById.get(o.application_id as string) : undefined;
    const ownerProfile = o.owner_user_id ? profileById.get(o.owner_user_id as string) : undefined;
    return {
      id: o.id as string,
      slug: String(o.slug),
      name: String(o.name),
      status: String(o.status ?? "approved"),
      orgType: String(app?.org_type ?? "other"),
      ownerName: String(app?.applicant_name ?? ownerProfile?.display_name ?? "Organization Owner"),
      contactEmail:
        (app?.applicant_email as string | null) ??
        (o.contact_email as string | null) ??
        (ownerProfile?.email as string | null) ??
        null,
      contactPhone:
        (app?.applicant_phone as string | null) ??
        (o.contact_phone as string | null) ??
        null,
      website: (app?.website as string | null) ?? null,
      bio: (o.bio as string | null) ?? (app?.description as string | null) ?? null,
      eventsCount: eventCountByOrg.get(o.id as string) ?? 0,
      createdAt: String(o.created_at),
    };
  });

  type PaymentFeeRpcRow = {
    id: string;
    kind: string;
    reference: string;
    event_id: string | null;
    event_name: string | null;
    organization_id: string | null;
    organization_name: string | null;
    channel: string | null;
    currency: string | null;
    gross_charged_minor: number;
    base_amount_minor: number;
    surcharge_minor: number;
    commission_bps: number;
    commission_minor: number;
    provider_fee_minor: number;
    net_platform_minor: number;
    organizer_net_minor: number;
    created_at: string;
  };

  const paymentFeeRecords: AdminPaymentFeeRecord[] = (
    (paymentFeeRows as PaymentFeeRpcRow[] | null) ?? []
  ).map((r) => ({
    id: r.id,
    kind: r.kind === "ticket" ? "ticket" : "vote",
    reference: r.reference,
    eventName: r.event_name || "Event",
    orgName: r.organization_name || "Organization",
    channel: r.channel || "mobile_money",
    currency: r.currency || "GHS",
    grossChargedMinor: Number(r.gross_charged_minor ?? 0),
    baseAmountMinor: Number(r.base_amount_minor ?? 0),
    surchargeMinor: Number(r.surcharge_minor ?? 0),
    commissionBps: Number(r.commission_bps ?? 1000),
    commissionMinor: Number(r.commission_minor ?? 0),
    providerFeeMinor: Number(r.provider_fee_minor ?? 0),
    netPlatformMinor: Number(r.net_platform_minor ?? 0),
    organizerNetMinor: Number(r.organizer_net_minor ?? 0),
    createdAt: r.created_at,
  }));

  const nomCatNameById = new Map((catRows ?? []).map((c) => [String(c.id), String(c.name)]));
  const nominations: AdminNominationRow[] = (nominationRows ?? []).map((n) => {
    const meta = eventMetaById.get(String(n.event_id));
    return {
      id: String(n.id),
      eventName: meta?.name ?? "Event",
      orgName: meta?.orgName ?? "Organization",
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
    };
  });

  const applications: AdminApplicationRow[] = (appRows ?? []).map((a) => ({
    id: a.id,
    orgName: a.org_name,
    applicantName: a.applicant_name,
    applicantEmail: a.applicant_email,
    applicantPhone: (a.applicant_phone as string | null) ?? null,
    orgType: a.org_type || "other",
    description: a.description,
    website: (a.website as string | null) ?? null,
    status: a.status,
    rejectionReason: a.rejection_reason,
    createdAt: a.created_at,
    reviewedAt: (a.reviewed_at as string | null) ?? null,
  }));

  type EvEmbed = { name: string } | { name: string }[] | null;
  type VoterEmbed = { phone_e164: string | null } | { phone_e164: string | null }[] | null;
  const pickEv = (x: EvEmbed) => (Array.isArray(x) ? x[0] : x);
  const pickVoter = (x: VoterEmbed) => (Array.isArray(x) ? x[0] : x);

  const uncreditedOrders: AdminUncreditedOrderRow[] = (uncreditedRows ?? []).map((r) => {
    const ev = pickEv(r.events as EvEmbed);
    const v = pickVoter(r.voters as VoterEmbed);
    return {
      id: r.id,
      reference: r.reference,
      maskedPhone: maskPhone(v?.phone_e164),
      eventName: ev?.name ?? "Event",
      amountMinor: Number(r.snapshot_amount_minor ?? 0),
      currency: r.snapshot_currency,
      createdAt: r.created_at,
    };
  });

  const categories: AdminCategoryRow[] = (catRows ?? []).map((c) => ({
    id: c.id,
    eventId: c.event_id,
    organizationId: c.organization_id,
    eventName: eventMetaById.get(c.event_id)?.name ?? "Event",
    name: c.name,
    resultsState: c.results_state as "hidden" | "live" | "final",
    liveVisibility: c.live_visibility as "ranks_only" | "counts" | "percent",
    contestantResultsVisible: c.contestant_results_visible !== false,
  }));
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const socialsByContestant = new Map<string, Record<string, string>>();
  for (const s of socialRows ?? []) {
    const cid = s.contestant_id as string;
    const map = socialsByContestant.get(cid) ?? {};
    map[String(s.platform)] = String(s.url);
    socialsByContestant.set(cid, map);
  }

  type TallyEmbed = { total_votes: number } | { total_votes: number }[] | null;
  type ContestantEmbed =
    | { id: string; display_name: string; bio: string | null; gender: string | null; profile_public_id: string | null }
    | { id: string; display_name: string; bio: string | null; gender: string | null; profile_public_id: string | null }[]
    | null;
  type EntryEmbed =
    | { public_code: string; event_bio: string | null; contestants: ContestantEmbed }
    | { public_code: string; event_bio: string | null; contestants: ContestantEmbed }[]
    | null;

  const contestants: AdminContestantRow[] = (ceRows ?? []).map((ce) => {
    const entryRaw = ce.contestant_entries as EntryEmbed;
    const entry = Array.isArray(entryRaw) ? entryRaw[0] : entryRaw;
    const conRaw = entry?.contestants ?? null;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
    const tallyRaw = ce.category_entry_tallies as TallyEmbed;
    const tally = Array.isArray(tallyRaw) ? tallyRaw[0] : tallyRaw;
    const contestantId = con?.id ?? "";
    const links = socialsByContestant.get(contestantId) ?? {};
    const evMeta = eventMetaById.get(ce.event_id);

    return {
      categoryEntryId: ce.id,
      contestantId,
      organizationId: ce.organization_id,
      eventId: ce.event_id,
      categoryId: ce.category_id,
      eventName: evMeta?.name ?? "Event",
      orgName: evMeta?.orgName ?? "Organization",
      categoryName: catNameById.get(ce.category_id) ?? "Category",
      code: entry?.public_code ?? "—",
      displayName: con?.display_name ?? "Contestant",
      gender: con?.gender ?? "",
      bio: con?.bio ?? entry?.event_bio ?? "",
      photoUrl: con?.profile_public_id ?? "",
      instagramUrl: links.instagram ?? "",
      tiktokUrl: links.tiktok ?? "",
      facebookUrl: links.facebook ?? "",
      status: ce.status,
      votes: Number(tally?.total_votes ?? 0),
    };
  });

  const orgNameById = new Map((orgFundRows ?? []).map((o) => [o.organization_id as string, o.organization_name as string]));

  type SettlementRpcRow = {
    id: string;
    organization_id: string;
    amount_minor: number;
    currency: string;
    status: string;
    masked_account: string | null;
    account_name: string | null;
    provider_transfer_ref: string | null;
    created_at: string;
  };

  const settlements: AdminSettlementRow[] = ((settleReqRows as SettlementRpcRow[] | null) ?? []).map((sr) => ({
    id: sr.id,
    organizationId: sr.organization_id,
    orgName: orgNameById.get(sr.organization_id) ?? "Organization",
    amountMinor: Number(sr.amount_minor),
    currency: sr.currency,
    status: sr.status,
    destinationLabel: sr.masked_account ?? "Destination",
    accountName: sr.account_name ?? "",
    transferRef: sr.provider_transfer_ref ?? null,
    createdAt: sr.created_at,
  }));

  const totals = {
    grossCollectedMinor: eventFunds.reduce((acc, e) => acc + e.grossCollectedMinor, 0),
    commissionMinor: eventFunds.reduce((acc, e) => acc + e.commissionMinor, 0),
    activeEscrowMinor: eventFunds.reduce((acc, e) => acc + e.pendingEscrowMinor, 0),
    closedAvailableMinor: eventFunds.reduce((acc, e) => acc + e.availableMinor, 0),
  };

  const cmsSettings = mapCmsRow(cmsRow as Record<string, unknown> | null);
  const marqueeItems: PlatformMarqueeItemRow[] = (marqueeRows ?? []).map((m) => ({
    id: String(m.id),
    name: String(m.name),
    subtitle: String(m.subtitle ?? ""),
    badge: (m.badge as "Event" | "Sponsor" | "Partner") || "Partner",
    logoUrl: String(m.logo_url ?? ""),
    websiteUrl: String(m.website_url ?? ""),
    sortOrder: Number(m.sort_order ?? 50),
    active: Boolean(m.active),
  }));

  type TicketEvJoin = { name: string } | { name: string }[] | null;
  type TicketTierJoin = { name: string } | { name: string }[] | null;

  const ticketOrders: AdminTicketOrderRow[] = (ticketOrderRows ?? []).map((o) => {
    const evJ = o.events as TicketEvJoin;
    const tierJ = o.event_ticket_tiers as TicketTierJoin;
    const evName = (Array.isArray(evJ) ? evJ[0]?.name : evJ?.name) ?? "Event";
    const tierName = (Array.isArray(tierJ) ? tierJ[0]?.name : tierJ?.name) ?? "Ticket";
    const base = Number(o.base_amount_minor ?? 0);
    const bps = Number(o.commission_bps ?? 1000);
    const comm = Math.floor((base * bps + 5000) / 10000);
    return {
      id: String(o.id),
      reference: String(o.reference),
      orgName: orgNameById.get(String(o.organization_id)) ?? "Organization",
      eventName: evName,
      tierName,
      buyerName: String(o.buyer_name),
      buyerPhone: String(o.buyer_phone_e164),
      buyerEmail: String(o.buyer_email ?? ""),
      quantity: Number(o.quantity ?? 1),
      baseAmountMinor: base,
      commissionMinor: comm,
      organizerNetMinor: base - comm,
      totalAmountMinor: Number(o.total_amount_minor ?? 0),
      currency: String(o.currency ?? "GHS"),
      status: String(o.status),
      paidAt: (o.paid_at as string | null) ?? null,
      createdAt: String(o.created_at),
    };
  });

  const profileEmailById = new Map(
    (profileRows ?? []).map((p) => [
      String(p.id),
      p.display_name ? `${String(p.display_name)} (${String(p.email)})` : String(p.email),
    ])
  );

  const auditLogs: AdminAuditLogRow[] = (auditLogRows ?? []).map((l) => {
    const actorId = l.actor_id ? String(l.actor_id) : null;
    const evMeta = l.event_id ? eventMetaById.get(String(l.event_id)) : undefined;
    const orgName = l.organization_id ? orgNameById.get(String(l.organization_id)) ?? null : null;
    const snap = l.after ?? l.before ?? null;
    const detailsSummary = snap ? JSON.stringify(snap).slice(0, 180) : "";

    return {
      id: Number(l.id),
      at: String(l.at),
      actorEmail: actorId ? profileEmailById.get(actorId) ?? actorId.slice(0, 8) : "System / Webhook",
      actorKind: String(l.actor_kind ?? "user"),
      action: String(l.action),
      resourceType: String(l.resource_type),
      resourceId: l.resource_id ? String(l.resource_id) : null,
      orgName,
      eventName: evMeta?.name ?? null,
      reason: l.reason ? String(l.reason) : null,
      detailsSummary,
    };
  });

  const voteChannelByOrderId = new Map<string, string>();
  for (const r of (paymentFeeRows ?? []) as Array<{ id?: string; kind?: string; channel?: string }>) {
    if (r.kind === "vote" && r.id && r.channel) {
      voteChannelByOrderId.set(String(r.id), String(r.channel));
    }
  }

  const analyticsData: AnalyticsPayload = {
    voteOrders: (allVoteOrders ?? []).map((o) => ({
      eventId: String(o.event_id),
      organizationId: String(o.organization_id),
      status: String(o.status),
      votes: Number(o.snapshot_votes ?? 0),
      baseAmountMinor: Number(o.snapshot_base_amount_minor ?? 0),
      grossAmountMinor: Number(o.snapshot_amount_minor ?? 0),
      commissionBps: Number(o.commission_bps ?? 1000),
      channel: voteChannelByOrderId.get(String(o.id)) ?? "mobile_money",
      createdAt: String(o.created_at),
      creditedAt: (o.credited_at as string | null) ?? null,
    })),
    ticketOrders: (ticketOrderRows ?? []).map((t) => ({
      eventId: String(t.event_id),
      organizationId: String(t.organization_id),
      status: String(t.status),
      quantity: Number(t.quantity ?? 1),
      baseAmountMinor: Number(t.base_amount_minor ?? 0),
      totalAmountMinor: Number(t.total_amount_minor ?? 0),
      commissionBps: Number(t.commission_bps ?? 1000),
      channel: String(t.channel ?? "paystack"),
      createdAt: String(t.created_at),
      paidAt: (t.paid_at as string | null) ?? null,
    })),
    issuedTickets: (issuedTicketRows ?? []).map((p) => ({
      eventId: String(p.event_id),
      status: String(p.status),
    })),
    events: eventFunds.map((e) => ({
      id: e.id,
      name: e.eventName,
      organizationId: e.organizationId,
      orgName: e.orgName,
    })),
    contestants: contestants.map((c) => ({
      id: c.categoryEntryId,
      name: c.displayName,
      code: c.code,
      eventId: c.eventId,
      eventName: c.eventName,
      categoryName: c.categoryName,
      votes: c.votes,
    })),
  };

  return (
    <AdminConsoleClient
      adminEmail={user.email ?? "super_admin"}
      mfaEnabled={mfa.hasVerifiedTotp}
      eventFunds={eventFunds}
      orgFunds={orgFunds}
      orgRecords={orgRecords}
      paymentFeeRecords={paymentFeeRecords}
      nominations={nominations}
      applications={applications}
      uncreditedOrders={uncreditedOrders}
      categories={categories}
      contestants={contestants}
      settlements={settlements}
      ticketOrders={ticketOrders}
      auditLogs={auditLogs}
      trafficSummary={trafficSummary}
      speedSummary={speedSummary}
      analyticsData={analyticsData}
      cmsSettings={cmsSettings}
      marqueeItems={marqueeItems}
      totals={totals}
    />
  );
}
