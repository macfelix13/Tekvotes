export interface AnalyticsVoteOrderInput {
  eventId: string;
  organizationId: string;
  status: string;
  votes: number;
  baseAmountMinor: number;
  grossAmountMinor: number;
  commissionBps: number;
  channel: string;
  createdAt: string;
  creditedAt: string | null;
}

export interface AnalyticsTicketOrderInput {
  eventId: string;
  organizationId: string;
  status: string;
  quantity: number;
  baseAmountMinor: number;
  totalAmountMinor: number;
  commissionBps: number;
  channel: string;
  createdAt: string;
  paidAt: string | null;
}

export interface AnalyticsIssuedTicketInput {
  eventId: string;
  status: string;
}

export interface AnalyticsEventMeta {
  id: string;
  name: string;
  organizationId: string;
  orgName?: string;
}

export interface AnalyticsContestantInput {
  id: string;
  name: string;
  code: string;
  eventId: string;
  eventName: string;
  categoryName: string;
  votes: number;
}

export interface AnalyticsPayload {
  voteOrders: AnalyticsVoteOrderInput[];
  ticketOrders: AnalyticsTicketOrderInput[];
  issuedTickets: AnalyticsIssuedTicketInput[];
  events: AnalyticsEventMeta[];
  contestants: AnalyticsContestantInput[];
}

export interface DailyAnalyticsBucket {
  date: string;
  label: string;
  voteOrders: number;
  votesCast: number;
  voteBaseMinor: number;
  voteGrossMinor: number;
  voteCommissionMinor: number;
  ticketOrders: number;
  ticketsSold: number;
  ticketBaseMinor: number;
  ticketGrossMinor: number;
  ticketCommissionMinor: number;
  totalGrossMinor: number;
}

export interface ChannelBreakdownRow {
  channel: string;
  label: string;
  orders: number;
  grossMinor: number;
  sharePct: number;
}

export interface EventLeaderboardRow {
  eventId: string;
  eventName: string;
  orgName: string;
  votesCast: number;
  ticketsSold: number;
  baseRevenueMinor: number;
  grossRevenueMinor: number;
  commissionMinor: number;
}

export interface OrgLeaderboardRow {
  organizationId: string;
  orgName: string;
  eventsCount: number;
  votesCast: number;
  ticketsSold: number;
  baseRevenueMinor: number;
  grossRevenueMinor: number;
  commissionMinor: number;
}

export interface ComputedAnalytics {
  daily: DailyAnalyticsBucket[];
  channels: ChannelBreakdownRow[];
  hourlyOrders: number[];
  peakHour: number;
  totals: {
    voteOrdersTotal: number;
    voteOrdersCredited: number;
    voteOrdersPending: number;
    voteOrdersFailed: number;
    voteConversionPct: number;
    votesCast: number;
    voteBaseMinor: number;
    voteGrossMinor: number;
    voteCommissionMinor: number;
    ticketOrdersTotal: number;
    ticketOrdersPaid: number;
    ticketOrdersPending: number;
    ticketOrdersFailed: number;
    ticketConversionPct: number;
    ticketsSold: number;
    ticketBaseMinor: number;
    ticketGrossMinor: number;
    ticketCommissionMinor: number;
    issuedTicketsTotal: number;
    checkedInTickets: number;
    checkInRatePct: number;
    totalGrossMinor: number;
    totalBaseMinor: number;
    totalCommissionMinor: number;
    totalOrgNetMinor: number;
  };
  topEvents: EventLeaderboardRow[];
  topContestants: AnalyticsContestantInput[];
  topOrgs: OrgLeaderboardRow[];
}

function toAccraDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  return d.toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
}

function toAccraHour(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 0;
  const h = Number(
    d.toLocaleString("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Accra",
    })
  );
  return Number.isFinite(h) ? h % 24 : 0;
}

function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function normalizeChannel(raw: string | null | undefined): { key: string; label: string } {
  const lower = (raw || "mobile_money").trim().toLowerCase();
  if (lower.includes("ussd")) return { key: "ussd", label: "USSD Offline" };
  if (lower.includes("card")) return { key: "card", label: "Visa / Mastercard" };
  if (lower.includes("mobile") || lower.includes("momo")) {
    return { key: "mobile_money", label: "Mobile Money (MoMo)" };
  }
  if (lower.includes("bank")) return { key: "bank", label: "Bank Transfer" };
  return { key: "paystack", label: "Paystack Checkout" };
}

export function computeAnalytics(
  payload: AnalyticsPayload,
  opts: {
    days: number | null;
    eventId: string;
    startDate?: string | null;
    endDate?: string | null;
  }
): ComputedAnalytics {
  const nowMs = Date.now();
  const cleanStart = opts.startDate?.trim() || null;
  const cleanEnd = opts.endDate?.trim() || null;
  const hasCustomRange = Boolean(cleanStart || cleanEnd);
  const cutoffMs = !hasCustomRange && opts.days != null ? nowMs - opts.days * 86_400_000 : null;
  const eventFilter = opts.eventId !== "all" ? opts.eventId : null;

  const eventMap = new Map(payload.events.map((e) => [e.id, e]));

  const inScopeTime = (iso: string) => {
    if (hasCustomRange) {
      const dayKey = toAccraDateKey(iso);
      if (cleanStart && dayKey < cleanStart) return false;
      if (cleanEnd && dayKey > cleanEnd) return false;
      return true;
    }
    if (cutoffMs == null) return true;
    const t = new Date(iso).getTime();
    return Number.isFinite(t) && t >= cutoffMs;
  };

  const voteOrders = payload.voteOrders.filter(
    (o) => (!eventFilter || o.eventId === eventFilter) && inScopeTime(o.createdAt)
  );
  const ticketOrders = payload.ticketOrders.filter(
    (o) => (!eventFilter || o.eventId === eventFilter) && inScopeTime(o.createdAt)
  );
  const issuedTickets = payload.issuedTickets.filter(
    (t) => (!eventFilter || t.eventId === eventFilter) && t.status !== "cancelled"
  );

  const dailyMap = new Map<string, DailyAnalyticsBucket>();

  if (hasCustomRange) {
    const startStr = cleanStart || cleanEnd!;
    const endStr = cleanEnd || new Date(nowMs).toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
    const startDt = new Date(`${startStr}T00:00:00Z`);
    const endDt = new Date(`${endStr}T00:00:00Z`);
    if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime()) && startDt <= endDt) {
      const maxSpanDays = 365;
      let cursor = startDt.getTime();
      let count = 0;
      while (cursor <= endDt.getTime() && count < maxSpanDays) {
        const key = new Date(cursor).toISOString().slice(0, 10);
        dailyMap.set(key, {
          date: key,
          label: formatShortDate(key),
          voteOrders: 0,
          votesCast: 0,
          voteBaseMinor: 0,
          voteGrossMinor: 0,
          voteCommissionMinor: 0,
          ticketOrders: 0,
          ticketsSold: 0,
          ticketBaseMinor: 0,
          ticketGrossMinor: 0,
          ticketCommissionMinor: 0,
          totalGrossMinor: 0,
        });
        cursor += 86_400_000;
        count += 1;
      }
    }
  } else if (opts.days != null) {
    for (let i = opts.days - 1; i >= 0; i--) {
      const dt = new Date(nowMs - i * 86_400_000);
      const key = dt.toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
      dailyMap.set(key, {
        date: key,
        label: formatShortDate(key),
        voteOrders: 0,
        votesCast: 0,
        voteBaseMinor: 0,
        voteGrossMinor: 0,
        voteCommissionMinor: 0,
        ticketOrders: 0,
        ticketsSold: 0,
        ticketBaseMinor: 0,
        ticketGrossMinor: 0,
        ticketCommissionMinor: 0,
        totalGrossMinor: 0,
      });
    }
  }

  const getOrCreateDay = (dateKey: string): DailyAnalyticsBucket => {
    const existing = dailyMap.get(dateKey);
    if (existing) return existing;
    const created: DailyAnalyticsBucket = {
      date: dateKey,
      label: formatShortDate(dateKey),
      voteOrders: 0,
      votesCast: 0,
      voteBaseMinor: 0,
      voteGrossMinor: 0,
      voteCommissionMinor: 0,
      ticketOrders: 0,
      ticketsSold: 0,
      ticketBaseMinor: 0,
      ticketGrossMinor: 0,
      ticketCommissionMinor: 0,
      totalGrossMinor: 0,
    };
    dailyMap.set(dateKey, created);
    return created;
  };

  const channelAgg = new Map<string, { label: string; orders: number; grossMinor: number }>();
  const hourlyOrders = new Array<number>(24).fill(0);
  const evAgg = new Map<string, EventLeaderboardRow>();
  const orgAgg = new Map<string, OrgLeaderboardRow>();

  const ensureEventRow = (evId: string): EventLeaderboardRow => {
    const found = evAgg.get(evId);
    if (found) return found;
    const meta = eventMap.get(evId);
    const created: EventLeaderboardRow = {
      eventId: evId,
      eventName: meta?.name ?? "Event",
      orgName: meta?.orgName ?? "Organiser",
      votesCast: 0,
      ticketsSold: 0,
      baseRevenueMinor: 0,
      grossRevenueMinor: 0,
      commissionMinor: 0,
    };
    evAgg.set(evId, created);
    return created;
  };

  const ensureOrgRow = (orgId: string, orgName?: string): OrgLeaderboardRow => {
    const found = orgAgg.get(orgId);
    if (found) return found;
    const eventsCount = payload.events.filter((e) => e.organizationId === orgId).length;
    const created: OrgLeaderboardRow = {
      organizationId: orgId,
      orgName: orgName ?? "Organiser",
      eventsCount,
      votesCast: 0,
      ticketsSold: 0,
      baseRevenueMinor: 0,
      grossRevenueMinor: 0,
      commissionMinor: 0,
    };
    orgAgg.set(orgId, created);
    return created;
  };

  let voteOrdersCredited = 0;
  let voteOrdersPending = 0;
  let voteOrdersFailed = 0;
  let votesCast = 0;
  let voteBaseMinor = 0;
  let voteGrossMinor = 0;
  let voteCommissionMinor = 0;

  for (const o of voteOrders) {
    if (o.status === "credited") {
      voteOrdersCredited += 1;
      const comm = Math.floor((o.baseAmountMinor * o.commissionBps + 5000) / 10000);
      votesCast += o.votes;
      voteBaseMinor += o.baseAmountMinor;
      voteGrossMinor += o.grossAmountMinor;
      voteCommissionMinor += comm;

      const dayKey = toAccraDateKey(o.creditedAt || o.createdAt);
      const day = getOrCreateDay(dayKey);
      day.voteOrders += 1;
      day.votesCast += o.votes;
      day.voteBaseMinor += o.baseAmountMinor;
      day.voteGrossMinor += o.grossAmountMinor;
      day.voteCommissionMinor += comm;
      day.totalGrossMinor += o.grossAmountMinor;

      const ch = normalizeChannel(o.channel);
      const chRow = channelAgg.get(ch.key) ?? { label: ch.label, orders: 0, grossMinor: 0 };
      chRow.orders += 1;
      chRow.grossMinor += o.grossAmountMinor;
      channelAgg.set(ch.key, chRow);

      hourlyOrders[toAccraHour(o.creditedAt || o.createdAt)] += 1;

      const evRow = ensureEventRow(o.eventId);
      evRow.votesCast += o.votes;
      evRow.baseRevenueMinor += o.baseAmountMinor;
      evRow.grossRevenueMinor += o.grossAmountMinor;
      evRow.commissionMinor += comm;

      const meta = eventMap.get(o.eventId);
      const orgRow = ensureOrgRow(o.organizationId, meta?.orgName);
      orgRow.votesCast += o.votes;
      orgRow.baseRevenueMinor += o.baseAmountMinor;
      orgRow.grossRevenueMinor += o.grossAmountMinor;
      orgRow.commissionMinor += comm;
    } else if (o.status === "pending" || o.status === "payment_initiated") {
      voteOrdersPending += 1;
    } else {
      voteOrdersFailed += 1;
    }
  }

  let ticketOrdersPaid = 0;
  let ticketOrdersPending = 0;
  let ticketOrdersFailed = 0;
  let ticketsSold = 0;
  let ticketBaseMinor = 0;
  let ticketGrossMinor = 0;
  let ticketCommissionMinor = 0;

  for (const t of ticketOrders) {
    if (t.status === "paid") {
      ticketOrdersPaid += 1;
      const comm = Math.floor((t.baseAmountMinor * t.commissionBps + 5000) / 10000);
      ticketsSold += t.quantity;
      ticketBaseMinor += t.baseAmountMinor;
      ticketGrossMinor += t.totalAmountMinor;
      ticketCommissionMinor += comm;

      const dayKey = toAccraDateKey(t.paidAt || t.createdAt);
      const day = getOrCreateDay(dayKey);
      day.ticketOrders += 1;
      day.ticketsSold += t.quantity;
      day.ticketBaseMinor += t.baseAmountMinor;
      day.ticketGrossMinor += t.totalAmountMinor;
      day.ticketCommissionMinor += comm;
      day.totalGrossMinor += t.totalAmountMinor;

      const ch = normalizeChannel(t.channel);
      const chRow = channelAgg.get(ch.key) ?? { label: ch.label, orders: 0, grossMinor: 0 };
      chRow.orders += 1;
      chRow.grossMinor += t.totalAmountMinor;
      channelAgg.set(ch.key, chRow);

      hourlyOrders[toAccraHour(t.paidAt || t.createdAt)] += 1;

      const evRow = ensureEventRow(t.eventId);
      evRow.ticketsSold += t.quantity;
      evRow.baseRevenueMinor += t.baseAmountMinor;
      evRow.grossRevenueMinor += t.totalAmountMinor;
      evRow.commissionMinor += comm;

      const meta = eventMap.get(t.eventId);
      const orgRow = ensureOrgRow(t.organizationId, meta?.orgName);
      orgRow.ticketsSold += t.quantity;
      orgRow.baseRevenueMinor += t.baseAmountMinor;
      orgRow.grossRevenueMinor += t.totalAmountMinor;
      orgRow.commissionMinor += comm;
    } else if (t.status === "pending" || t.status === "payment_initiated") {
      ticketOrdersPending += 1;
    } else {
      ticketOrdersFailed += 1;
    }
  }

  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const totalChannelGross = Array.from(channelAgg.values()).reduce((s, r) => s + r.grossMinor, 0);
  const channels: ChannelBreakdownRow[] = Array.from(channelAgg.entries())
    .map(([channel, v]) => ({
      channel,
      label: v.label,
      orders: v.orders,
      grossMinor: v.grossMinor,
      sharePct: totalChannelGross > 0 ? Math.round((v.grossMinor / totalChannelGross) * 100) : 0,
    }))
    .sort((a, b) => b.grossMinor - a.grossMinor);

  let peakHour = 0;
  let peakCount = -1;
  hourlyOrders.forEach((c, h) => {
    if (c > peakCount) {
      peakCount = c;
      peakHour = h;
    }
  });

  const issuedTicketsTotal = issuedTickets.length;
  const checkedInTickets = issuedTickets.filter((t) => t.status === "checked_in").length;
  const checkInRatePct =
    issuedTicketsTotal > 0 ? Math.round((checkedInTickets / issuedTicketsTotal) * 100) : 0;

  const totalBaseMinor = voteBaseMinor + ticketBaseMinor;
  const totalGrossMinor = voteGrossMinor + ticketGrossMinor;
  const totalCommissionMinor = voteCommissionMinor + ticketCommissionMinor;
  const totalOrgNetMinor = Math.max(0, totalBaseMinor - totalCommissionMinor);

  const voteOrdersTotal = voteOrders.length;
  const ticketOrdersTotal = ticketOrders.length;

  return {
    daily,
    channels,
    hourlyOrders,
    peakHour,
    totals: {
      voteOrdersTotal,
      voteOrdersCredited,
      voteOrdersPending,
      voteOrdersFailed,
      voteConversionPct:
        voteOrdersTotal > 0 ? Math.round((voteOrdersCredited / voteOrdersTotal) * 100) : 0,
      votesCast,
      voteBaseMinor,
      voteGrossMinor,
      voteCommissionMinor,
      ticketOrdersTotal,
      ticketOrdersPaid,
      ticketOrdersPending,
      ticketOrdersFailed,
      ticketConversionPct:
        ticketOrdersTotal > 0 ? Math.round((ticketOrdersPaid / ticketOrdersTotal) * 100) : 0,
      ticketsSold,
      ticketBaseMinor,
      ticketGrossMinor,
      ticketCommissionMinor,
      issuedTicketsTotal,
      checkedInTickets,
      checkInRatePct,
      totalGrossMinor,
      totalBaseMinor,
      totalCommissionMinor,
      totalOrgNetMinor,
    },
    topEvents: Array.from(evAgg.values())
      .sort((a, b) => b.grossRevenueMinor - a.grossRevenueMinor)
      .slice(0, 8),
    topContestants: payload.contestants
      .filter((c) => !eventFilter || c.eventId === eventFilter)
      .sort((a, b) => b.votes - a.votes)
      .slice(0, 10),
    topOrgs: Array.from(orgAgg.values())
      .sort((a, b) => b.grossRevenueMinor - a.grossRevenueMinor)
      .slice(0, 8),
  };
}
