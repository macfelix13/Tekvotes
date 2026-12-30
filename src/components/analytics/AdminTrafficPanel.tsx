"use client";

import { Globe, MonitorSmartphone, MousePointerClick, Eye, Users, ExternalLink } from "lucide-react";

export interface AdminTrafficSummary {
  totalViews30d: number;
  uniqueVisitors30d: number;
  viewsToday: number;
  uniqueToday: number;
  conversionPct: number;
  mobilePct: number;
  topPages: Array<{ path: string; views: number }>;
  topSources: Array<{ source: string; views: number; pct: number }>;
  topCountries: Array<{ country: string; views: number }>;
}

export function AdminTrafficPanel({ traffic }: { traffic: AdminTrafficSummary }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E0D8]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
            First-Party Live Traffic (Last 30 Days)
          </span>
          <h3 className="font-heading font-bold text-base text-[#11131C]">
            Site Visitors, Sources &amp; Conversion
          </h3>
        </div>
        <a
          href="https://vercel.com/macfelix13/tekvotes/analytics"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-[#F7F6F2] text-xs font-bold text-[#11131C] hover:border-[#2E269E] self-start sm:self-auto"
        >
          <span>Open Vercel Analytics</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#2E269E]" />
        </a>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#575B70]">
            <span>Page Views (30d)</span>
            <Eye className="w-3.5 h-3.5 text-[#2E269E]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-1.5">
            {traffic.totalViews30d.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#575B70] mt-0.5">
            {traffic.viewsToday.toLocaleString()} views today
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#575B70]">
            <span>Unique Visitors</span>
            <Users className="w-3.5 h-3.5 text-[#2E269E]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#2E269E] mt-1.5">
            {traffic.uniqueVisitors30d.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#575B70] mt-0.5">
            {traffic.uniqueToday.toLocaleString()} unique today
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#575B70]">
            <span>Visitor → Order</span>
            <MousePointerClick className="w-3.5 h-3.5 text-[#0D8A5B]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#0D8A5B] mt-1.5">
            {traffic.conversionPct}%
          </div>
          <div className="text-[11px] text-[#575B70] mt-0.5">
            Paid votes &amp; tickets / visitors
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#575B70]">
            <span>Mobile Traffic</span>
            <MonitorSmartphone className="w-3.5 h-3.5 text-[#A36E0A]" />
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C] mt-1.5">
            {traffic.mobilePct}%
          </div>
          <div className="text-[11px] text-[#575B70] mt-0.5">
            {100 - traffic.mobilePct}% desktop / tablet
          </div>
        </div>
      </div>

      {/* 3 Breakdown Columns */}
      <div className="grid lg:grid-cols-3 gap-5 pt-1">
        {/* Top Pages */}
        <div className="space-y-2.5">
          <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-[#575B70]">
            Top Visited Pages
          </h4>
          {traffic.topPages.length === 0 ? (
            <p className="text-xs text-[#575B70]">Waiting for first live page views...</p>
          ) : (
            <div className="space-y-1.5">
              {traffic.topPages.map((p) => (
                <div
                  key={p.path}
                  className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-xl bg-[#F7F6F2]"
                >
                  <span className="font-mono text-[#11131C] truncate">{p.path}</span>
                  <span className="font-bold text-[#2E269E] shrink-0">{p.views}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Traffic Sources */}
        <div className="space-y-2.5">
          <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-[#575B70]">
            Traffic Sources
          </h4>
          {traffic.topSources.length === 0 ? (
            <p className="text-xs text-[#575B70]">No referrer data yet.</p>
          ) : (
            <div className="space-y-2">
              {traffic.topSources.map((s) => (
                <div key={s.source} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#11131C]">{s.source}</span>
                    <span className="font-mono text-[#575B70]">
                      {s.views} ({s.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F7F6F2] overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, s.pct)}%` }}
                      className="h-full bg-[#2E269E] rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Countries */}
        <div className="space-y-2.5">
          <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-[#575B70] flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" /> Top Countries
          </h4>
          {traffic.topCountries.length === 0 ? (
            <p className="text-xs text-[#575B70]">Country headers populate on live Vercel traffic.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {traffic.topCountries.map((c) => (
                <span
                  key={c.country}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-bold text-[#11131C]"
                >
                  <span className="font-mono text-[#2E269E]">{c.country}</span>
                  <span className="text-[#575B70]">{c.views}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
