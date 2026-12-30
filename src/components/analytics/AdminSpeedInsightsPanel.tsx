"use client";

import { Gauge, ExternalLink } from "lucide-react";

export interface AdminSpeedInsightsSummary {
  sampleCount: number;
  p75LcpMs: number | null;
  p75FcpMs: number | null;
  p75TtfbMs: number | null;
  p75Cls: number | null;
  slowestPages: Array<{
    path: string;
    samples: number;
    p75LcpMs: number | null;
  }>;
}

function gradeMetric(
  value: number | null,
  goodMax: number,
  poorMin: number
): { label: string; badgeClass: string } {
  if (value == null) {
    return { label: "Waiting", badgeClass: "bg-slate-100 text-slate-600" };
  }
  if (value <= goodMax) {
    return { label: "Good", badgeClass: "bg-[#E6F6EF] text-[#0D8A5B]" };
  }
  if (value <= poorMin) {
    return { label: "Needs Work", badgeClass: "bg-[#FDF5E2] text-[#A36E0A]" };
  }
  return { label: "Poor", badgeClass: "bg-[#C43232]/15 text-[#C43232]" };
}

function fmtSec(ms: number | null): string {
  if (ms == null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

export function AdminSpeedInsightsPanel({ speed }: { speed: AdminSpeedInsightsSummary }) {
  const lcpGrade = gradeMetric(speed.p75LcpMs, 2500, 4000);
  const fcpGrade = gradeMetric(speed.p75FcpMs, 1800, 3000);
  const ttfbGrade = gradeMetric(speed.p75TtfbMs, 800, 1800);
  const clsGrade = gradeMetric(speed.p75Cls, 0.1, 0.25);

  return (
    <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E0D8]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
            Vercel Speed Insights &amp; Core Web Vitals (p75 · 30d)
          </span>
          <h3 className="font-heading font-bold text-base text-[#11131C] flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#2E269E]" />
            Real-User Page Speed &amp; Vitals ({speed.sampleCount.toLocaleString()} samples)
          </h3>
        </div>
        <a
          href="https://vercel.com/macfelix13/tekvotes/speed-insights"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-[#F7F6F2] text-xs font-bold text-[#11131C] hover:border-[#2E269E] self-start sm:self-auto"
        >
          <span>Open Vercel Speed Insights</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#2E269E]" />
        </a>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#575B70]">LCP (Load)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lcpGrade.badgeClass}`}>
              {lcpGrade.label}
            </span>
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C]">
            {fmtSec(speed.p75LcpMs)}
          </div>
          <div className="text-[11px] text-[#575B70]">Target ≤ 2.50s</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#575B70]">FCP (Paint)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${fcpGrade.badgeClass}`}>
              {fcpGrade.label}
            </span>
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C]">
            {fmtSec(speed.p75FcpMs)}
          </div>
          <div className="text-[11px] text-[#575B70]">Target ≤ 1.80s</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#575B70]">TTFB (Server)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ttfbGrade.badgeClass}`}>
              {ttfbGrade.label}
            </span>
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C]">
            {fmtSec(speed.p75TtfbMs)}
          </div>
          <div className="text-[11px] text-[#575B70]">Target ≤ 800ms</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#575B70]">CLS (Stability)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${clsGrade.badgeClass}`}>
              {clsGrade.label}
            </span>
          </div>
          <div className="font-heading font-extrabold text-2xl text-[#11131C]">
            {speed.p75Cls != null ? speed.p75Cls.toFixed(3) : "—"}
          </div>
          <div className="text-[11px] text-[#575B70]">Target ≤ 0.100</div>
        </div>
      </div>

      {speed.slowestPages.length > 0 && (
        <div className="space-y-2 pt-1">
          <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-[#575B70]">
            Route Speed Breakdown (p75 LCP)
          </h4>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {speed.slowestPages.map((p) => {
              const g = gradeMetric(p.p75LcpMs, 2500, 4000);
              return (
                <div
                  key={p.path}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs"
                >
                  <span className="font-mono text-[#11131C] truncate">{p.path}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#575B70]">({p.samples})</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${g.badgeClass}`}>
                      {fmtSec(p.p75LcpMs)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
