"use client";

import { useMemo, useState } from "react";
import {
  computeAnalytics,
  type AnalyticsPayload,
  type DailyAnalyticsBucket,
} from "@/lib/analytics";
import { downloadCsv } from "@/lib/csv";
import {
  BarChart3,
  TrendingUp,
  Ticket,
  Flame,
  Clock,
  Download,
  Wallet,
  CheckCircle2,
  CreditCard,
  Trophy,
  Users,
  Building2,
} from "lucide-react";

const fmtGhs = (minor: number) =>
  `GHS ${(minor / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function AnalyticsDashboard({
  scope,
  data,
  hideFinancials = false,
}: {
  scope: "admin" | "org";
  data: AnalyticsPayload;
  hideFinancials?: boolean;
}) {
  const [days, setDays] = useState<number | null>(14);
  const [dateMode, setDateMode] = useState<"preset" | "custom">("preset");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [eventId, setEventId] = useState<string>("all");
  const [metric, setMetric] = useState<"revenue" | "votes" | "tickets">(
    hideFinancials ? "votes" : "revenue"
  );
  const [hoveredBucket, setHoveredBucket] = useState<DailyAnalyticsBucket | null>(null);

  const computed = useMemo(
    () =>
      computeAnalytics(data, {
        days,
        eventId,
        startDate: dateMode === "custom" ? startDate : null,
        endDate: dateMode === "custom" ? endDate : null,
      }),
    [data, days, eventId, dateMode, startDate, endDate]
  );

  const maxChartValue = useMemo(() => {
    let max = 1;
    for (const d of computed.daily) {
      const val =
        metric === "revenue"
          ? d.totalGrossMinor
          : metric === "votes"
          ? d.votesCast
          : d.ticketsSold;
      if (val > max) max = val;
    }
    return max;
  }, [computed.daily, metric]);

  const maxHourValue = useMemo(
    () => Math.max(1, ...computed.hourlyOrders),
    [computed.hourlyOrders]
  );

  const exportDailyCsv = () => {
    const rangeTag =
      dateMode === "custom" && (startDate || endDate)
        ? `${startDate || "start"}-to-${endDate || "today"}`
        : `${days ?? "all"}d`;
    downloadCsv(
      `tekvotes-${scope}-analytics-${rangeTag}.csv`,
      [
        "Date",
        "Vote Orders",
        "Votes Cast",
        ...(hideFinancials ? [] : ["Vote Gross (GHS)", "Vote Base (GHS)", "Vote Commission (GHS)"]),
        "Ticket Orders",
        "Tickets Sold",
        ...(hideFinancials ? [] : ["Ticket Gross (GHS)", "Total Gross (GHS)"]),
      ],
      computed.daily.map((d) => [
        d.date,
        d.voteOrders,
        d.votesCast,
        ...(hideFinancials
          ? []
          : [
              (d.voteGrossMinor / 100).toFixed(2),
              (d.voteBaseMinor / 100).toFixed(2),
              (d.voteCommissionMinor / 100).toFixed(2),
            ]),
        d.ticketOrders,
        d.ticketsSold,
        ...(hideFinancials
          ? []
          : [(d.ticketGrossMinor / 100).toFixed(2), (d.totalGrossMinor / 100).toFixed(2)]),
      ])
    );
  };

  const t = computed.totals;

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-heading font-bold text-base text-[#11131C]">
              {scope === "admin" ? "Platform Performance & Revenue Analytics" : "Organiser Analytics"}
            </h2>
            <p className="text-xs text-[#575B70]">
              Daily trends, payment rails, checkout conversion, and gate scan velocity (GMT).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#F7F6F2] p-1 border border-[#E2E0D8]">
            {(
              [
                { val: 7, label: "7D" },
                { val: 14, label: "14D" },
                { val: 30, label: "30D" },
                { val: null, label: "All" },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => {
                  setDateMode("preset");
                  setDays(opt.val);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  dateMode === "preset" && days === opt.val
                    ? "bg-[#2E269E] text-white"
                    : "text-[#575B70] hover:text-[#11131C]"
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setDateMode("custom");
                if (!startDate && !endDate) {
                  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
                  setStartDate(today);
                  setEndDate(today);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                dateMode === "custom"
                  ? "bg-[#2E269E] text-white"
                  : "text-[#575B70] hover:text-[#11131C]"
              }`}
            >
              Dates
            </button>
          </div>

          {dateMode === "custom" && (
            <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F6F2] px-2.5 py-1 rounded-xl border border-[#E2E0D8]">
              <input
                type="date"
                aria-label="From date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#11131C] focus:outline-none"
              />
              <span className="text-[11px] font-bold text-[#575B70]">to</span>
              <input
                type="date"
                aria-label="To date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#11131C] focus:outline-none"
              />
            </div>
          )}

          <select
            aria-label="Filter by event"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-semibold text-[#11131C] max-w-[220px]"
          >
            <option value="all">All Events ({data.events.length})</option>
            {data.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportDailyCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white hover:bg-[#F7F6F2] text-xs font-bold text-[#11131C] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {!hideFinancials && (
          <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[#575B70]">
              <span>Gross Volume</span>
              <TrendingUp className="w-4 h-4 text-[#2E269E]" />
            </div>
            <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-2">
              {fmtGhs(t.totalGrossMinor)}
            </div>
            <div className="text-[11px] text-[#575B70] mt-1">
              Votes {fmtGhs(t.voteGrossMinor)} · Tickets {fmtGhs(t.ticketGrossMinor)}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#575B70]">
            <span>Verified Votes</span>
            <Flame className="w-4 h-4 text-[#2E269E]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#2E269E] mt-2">
            {t.votesCast.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#575B70] mt-1">
            {t.voteOrdersCredited} credited orders ({t.voteConversionPct}% completion)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#575B70]">
            <span>Tickets &amp; Gate Scans</span>
            <Ticket className="w-4 h-4 text-[#C68A12]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-2">
            {t.ticketsSold.toLocaleString()} sold
          </div>
          <div className="text-[11px] text-[#0D8A5B] font-semibold mt-1">
            {t.checkedInTickets}/{t.issuedTicketsTotal} checked in ({t.checkInRatePct}%)
          </div>
        </div>

        {!hideFinancials && (
          <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[#575B70]">
              <span>{scope === "admin" ? "Platform Commission" : "Organiser Net Share"}</span>
              <Wallet className="w-4 h-4 text-[#0D8A5B]" />
            </div>
            <div className="font-heading font-extrabold text-2xl text-[#0D8A5B] mt-2">
              {fmtGhs(scope === "admin" ? t.totalCommissionMinor : t.totalOrgNetMinor)}
            </div>
            <div className="text-[11px] text-[#575B70] mt-1">
              Base volume: {fmtGhs(t.totalBaseMinor)}
            </div>
          </div>
        )}
      </div>

      {/* Daily Trend Bar Chart */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-heading font-bold text-base text-[#11131C]">
              Daily Activity Trend
            </h3>
            <p className="text-xs text-[#575B70]">
              {hoveredBucket
                ? `${hoveredBucket.label} (${hoveredBucket.date}): ${hoveredBucket.votesCast.toLocaleString()} votes, ${hoveredBucket.ticketsSold} tickets${hideFinancials ? "" : `, ${fmtGhs(hoveredBucket.totalGrossMinor)}`}`
                : "Hover any bar to inspect daily votes, ticket passes, and gross volume."}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#F7F6F2] p-1 border border-[#E2E0D8] self-start">
            {(
              [
                ...(!hideFinancials ? [{ id: "revenue" as const, label: "Revenue" }] : []),
                { id: "votes" as const, label: "Votes" },
                { id: "tickets" as const, label: "Tickets" },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  metric === m.id
                    ? "bg-[#11131C] text-white"
                    : "text-[#575B70] hover:text-[#11131C]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {computed.daily.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#575B70]">
            No transactions recorded for this selection yet.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="h-48 flex items-end gap-1.5 pt-4 border-b border-[#E2E0D8] overflow-x-auto">
              {computed.daily.map((d) => {
                const voteVal =
                  metric === "revenue"
                    ? d.voteGrossMinor
                    : metric === "votes"
                    ? d.votesCast
                    : 0;
                const ticketVal =
                  metric === "revenue"
                    ? d.ticketGrossMinor
                    : metric === "tickets"
                    ? d.ticketsSold
                    : 0;
                const total = voteVal + ticketVal;
                const totalPct = total > 0 ? Math.max(4, Math.round((total / maxChartValue) * 100)) : 0;
                const votePctOfBar = total > 0 ? Math.round((voteVal / total) * 100) : 0;
                const ticketPctOfBar = total > 0 ? 100 - votePctOfBar : 0;

                return (
                  <div
                    key={d.date}
                    onMouseEnter={() => setHoveredBucket(d)}
                    onMouseLeave={() => setHoveredBucket(null)}
                    className="flex-1 min-w-[16px] h-full flex flex-col justify-end items-center group cursor-pointer"
                    title={`${d.label}: ${d.votesCast} votes · ${d.ticketsSold} tickets`}
                  >
                    <div
                      style={{ height: `${totalPct}%` }}
                      className="w-full max-w-[30px] rounded-t-md overflow-hidden flex flex-col justify-end bg-[#ECEBFF]/40 group-hover:ring-2 group-hover:ring-[#2E269E]/40 transition-all"
                    >
                      {ticketPctOfBar > 0 && (
                        <div
                          style={{ height: `${ticketPctOfBar}%` }}
                          className="w-full bg-[#EAB338]"
                        />
                      )}
                      {votePctOfBar > 0 && (
                        <div
                          style={{ height: `${votePctOfBar}%` }}
                          className="w-full bg-[#2E269E]"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#575B70]">
              <span>{computed.daily[0]?.label}</span>
              <div className="flex items-center gap-4 font-sans font-semibold">
                {metric !== "tickets" && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#2E269E]" /> Votes
                  </span>
                )}
                {metric !== "votes" && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#EAB338]" /> Tickets
                  </span>
                )}
              </div>
              <span>{computed.daily[computed.daily.length - 1]?.label}</span>
            </div>
          </div>
        )}
      </div>

      {/* 3-Column Operational Breakdown */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Payment Channels */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C]">Payment Channels</h3>
            <CreditCard className="w-4 h-4 text-[#2E269E]" />
          </div>
          {computed.channels.length === 0 ? (
            <p className="text-xs text-[#575B70]">No completed payments in this window.</p>
          ) : (
            <div className="space-y-3">
              {computed.channels.map((ch) => (
                <div key={ch.channel} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#11131C]">{ch.label}</span>
                    <span className="font-mono text-[#575B70]">
                      {ch.orders} · {ch.sharePct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F7F6F2] overflow-hidden border border-[#E2E0D8]/60">
                    <div
                      style={{ width: `${Math.max(4, ch.sharePct)}%` }}
                      className="h-full bg-[#2E269E] rounded-full"
                    />
                  </div>
                  {!hideFinancials && (
                    <div className="text-[11px] font-mono text-[#575B70] text-right">
                      {fmtGhs(ch.grossMinor)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Conversion & Gate Check-In */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C]">
              Checkout &amp; Gate Health
            </h3>
            <CheckCircle2 className="w-4 h-4 text-[#0D8A5B]" />
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1">
              <div className="flex items-center justify-between font-bold text-[#11131C]">
                <span>Vote Checkout Rate</span>
                <span className="text-[#2E269E]">{t.voteConversionPct}%</span>
              </div>
              <div className="text-[11px] text-[#575B70]">
                {t.voteOrdersCredited} credited · {t.voteOrdersPending} pending · {t.voteOrdersFailed} failed
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1">
              <div className="flex items-center justify-between font-bold text-[#11131C]">
                <span>Ticket Checkout Rate</span>
                <span className="text-[#C68A12]">{t.ticketConversionPct}%</span>
              </div>
              <div className="text-[11px] text-[#575B70]">
                {t.ticketOrdersPaid} paid · {t.ticketOrdersPending} pending · {t.ticketOrdersFailed} failed
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#E6F6EF]/60 border border-[#0D8A5B]/25 space-y-1.5">
              <div className="flex items-center justify-between font-bold text-[#11131C]">
                <span>Venue Gate Check-In</span>
                <span className="text-[#0D8A5B]">{t.checkInRatePct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white overflow-hidden">
                <div
                  style={{ width: `${t.checkInRatePct}%` }}
                  className="h-full bg-[#0D8A5B] rounded-full"
                />
              </div>
              <div className="text-[11px] text-[#575B70]">
                {t.checkedInTickets} scanned of {t.issuedTicketsTotal} active passes
              </div>
            </div>
          </div>
        </div>

        {/* Peak Voting Hours */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C]">
              Peak Activity Hours (GMT)
            </h3>
            <Clock className="w-4 h-4 text-[#C68A12]" />
          </div>
          <div className="h-32 flex items-end gap-1 pt-2 border-b border-[#E2E0D8]">
            {computed.hourlyOrders.map((count, hour) => {
              const hPct = count > 0 ? Math.max(8, Math.round((count / maxHourValue) * 100)) : 4;
              const isPeak = hour === computed.peakHour && count > 0;
              return (
                <div
                  key={hour}
                  className="flex-1 h-full flex flex-col justify-end items-center"
                  title={`${String(hour).padStart(2, "0")}:00 GMT — ${count} completed orders`}
                >
                  <div
                    style={{ height: `${hPct}%` }}
                    className={`w-full rounded-t-xs ${
                      isPeak ? "bg-[#EAB338]" : count > 0 ? "bg-[#2E269E]/80" : "bg-[#E2E0D8]"
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-[#575B70]">
            <span>00:00</span>
            <span>12:00</span>
            <span>23:00</span>
          </div>
          <p className="text-xs text-[#575B70]">
            Peak hour:{" "}
            <strong className="font-mono text-[#11131C]">
              {String(computed.peakHour).padStart(2, "0")}:00 – {String(computed.peakHour).padStart(2, "0")}:59 GMT
            </strong>{" "}
            ({computed.hourlyOrders[computed.peakHour]} orders)
          </p>
        </div>
      </div>

      {/* Leaderboards */}
      <div className={`grid gap-6 ${scope === "admin" ? "lg:grid-cols-2" : "lg:grid-cols-2"}`}>
        {/* Top Events */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] overflow-hidden">
          <div className="p-5 border-b border-[#E2E0D8] flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#2E269E]" />
              Top Performing Events
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F6F2] text-[#575B70] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Event</th>
                  <th className="px-4 py-2.5 text-right">Votes</th>
                  <th className="px-4 py-2.5 text-right">Tickets</th>
                  {!hideFinancials && <th className="px-4 py-2.5 text-right">Gross</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]/70">
                {computed.topEvents.length === 0 ? (
                  <tr>
                    <td colSpan={hideFinancials ? 3 : 4} className="px-4 py-6 text-center text-[#575B70]">
                      No paid event activity in this range.
                    </td>
                  </tr>
                ) : (
                  computed.topEvents.map((ev) => (
                    <tr key={ev.eventId} className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#11131C]">{ev.eventName}</div>
                        {scope === "admin" && (
                          <div className="text-[11px] text-[#575B70]">{ev.orgName}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#2E269E]">
                        {ev.votesCast.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#11131C]">
                        {ev.ticketsSold.toLocaleString()}
                      </td>
                      {!hideFinancials && (
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#0D8A5B]">
                          {fmtGhs(ev.grossRevenueMinor)}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Contestants */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] overflow-hidden">
          <div className="p-5 border-b border-[#E2E0D8] flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#C68A12]" />
              Leading Contestants
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F6F2] text-[#575B70] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Contestant</th>
                  <th className="px-4 py-2.5">Event / Category</th>
                  <th className="px-4 py-2.5 text-right">Votes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]/70">
                {computed.topContestants.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-[#575B70]">
                      No contestant entries yet.
                    </td>
                  </tr>
                ) : (
                  computed.topContestants.map((c, idx) => (
                    <tr key={c.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#11131C]">
                          #{idx + 1} {c.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#2E269E]">{c.code}</div>
                      </td>
                      <td className="px-4 py-3 text-[#575B70]">
                        <div className="font-medium text-[#11131C]">{c.eventName}</div>
                        <div className="text-[11px]">{c.categoryName}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-extrabold text-[#2E269E]">
                        {c.votes.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Top Organisers (Admin Only) */}
      {scope === "admin" && !hideFinancials && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] overflow-hidden">
          <div className="p-5 border-b border-[#E2E0D8] flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[#11131C] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#2E269E]" />
              Top Organisers by Gross Volume
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F6F2] text-[#575B70] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Organiser</th>
                  <th className="px-4 py-2.5 text-right">Events</th>
                  <th className="px-4 py-2.5 text-right">Votes</th>
                  <th className="px-4 py-2.5 text-right">Tickets</th>
                  <th className="px-4 py-2.5 text-right">Gross Volume</th>
                  <th className="px-4 py-2.5 text-right">Platform Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]/70">
                {computed.topOrgs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[#575B70]">
                      No organiser activity in this range.
                    </td>
                  </tr>
                ) : (
                  computed.topOrgs.map((org) => (
                    <tr key={org.organizationId} className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3 font-bold text-[#11131C]">{org.orgName}</td>
                      <td className="px-4 py-3 text-right font-mono">{org.eventsCount}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#2E269E]">
                        {org.votesCast.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{org.ticketsSold.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#11131C]">
                        {fmtGhs(org.grossRevenueMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#0D8A5B]">
                        {fmtGhs(org.commissionMinor)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
