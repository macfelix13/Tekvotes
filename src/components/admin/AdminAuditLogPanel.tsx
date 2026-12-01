"use client";

import { useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { ScrollText, Search, Download } from "lucide-react";

export interface AdminAuditLogRow {
  id: number;
  at: string;
  actorEmail: string;
  actorKind: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  orgName: string | null;
  eventName: string | null;
  reason: string | null;
  detailsSummary: string;
}

type AuditFilter = "all" | "events" | "roles" | "finance" | "deletions";

function classifyAction(action: string): Exclude<AuditFilter, "all"> | "other" {
  const lower = action.toLowerCase();
  if (lower.includes("delete") || lower.includes("reject") || lower.includes("revoke")) return "deletions";
  if (lower.includes("refund") || lower.includes("settlement") || lower.includes("fund") || lower.includes("payment")) {
    return "finance";
  }
  if (lower.includes("role") || lower.includes("invitation") || lower.includes("staff")) return "roles";
  if (lower.includes("event") || lower.includes("organization") || lower.includes("result")) return "events";
  return "other";
}

function badgeClass(action: string): string {
  const lower = action.toLowerCase();
  if (lower.includes("delete") || lower.includes("reject") || lower.includes("revoke")) {
    return "bg-[#FDECEC] text-[#C43232]";
  }
  if (lower.includes("refund") || lower.includes("pause")) {
    return "bg-[#FDF5E2] text-[#A36E0A]";
  }
  if (lower.includes("approve") || lower.includes("release") || lower.includes("accept")) {
    return "bg-[#E6F6EF] text-[#0D8A5B]";
  }
  return "bg-[#ECEBFF] text-[#2E269E]";
}

export function AdminAuditLogPanel({ logs }: { logs: AdminAuditLogRow[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AuditFilter>("all");

  const filtered = logs.filter((row) => {
    if (category !== "all" && classifyAction(row.action) !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.action.toLowerCase().includes(q) ||
      row.actorEmail.toLowerCase().includes(q) ||
      row.resourceType.toLowerCase().includes(q) ||
      (row.resourceId ?? "").toLowerCase().includes(q) ||
      (row.orgName ?? "").toLowerCase().includes(q) ||
      (row.eventName ?? "").toLowerCase().includes(q) ||
      (row.reason ?? "").toLowerCase().includes(q) ||
      row.detailsSummary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-4">
        <div>
          <span className="text-xs font-bold uppercase text-[#2E269E] inline-flex items-center gap-1.5">
            <ScrollText className="w-3.5 h-3.5" /> Immutable Governance Ledger (public.audit_logs)
          </span>
          <h2 className="font-heading font-bold text-lg text-[#11131C] mt-0.5">
            Platform Audit Trail ({filtered.length} of {logs.length} records)
          </h2>
          <p className="text-xs text-[#575B70]">
            Tamper-proof log of approvals, pauses, settlements, refunds, role grants/revocations, and event deletions.
          </p>
        </div>
        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() =>
            downloadCsv(
              `tekvotes-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
              ["ID", "Timestamp (UTC)", "Actor", "Action", "Resource Type", "Resource ID", "Organization", "Event", "Reason", "Details"],
              filtered.map((l) => [
                l.id,
                l.at,
                l.actorEmail,
                l.action,
                l.resourceType,
                l.resourceId ?? "",
                l.orgName ?? "",
                l.eventName ?? "",
                l.reason ?? "",
                l.detailsSummary,
              ])
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] disabled:opacity-50 shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export Audit CSV
        </button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by action, email, event, reason, or ID..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C]"
          />
          <Search className="w-4 h-4 text-[#575B70] absolute left-3 top-2.5 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: "all", label: "All" },
              { id: "events", label: "Events & Approvals" },
              { id: "finance", label: "Finance & Refunds" },
              { id: "roles", label: "Roles & Invites" },
              { id: "deletions", label: "Deletions & Revokes" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategory(f.id)}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                category === f.id
                  ? "bg-[#11131C] text-white"
                  : "bg-[#F7F6F2] text-[#575B70] hover:text-[#11131C]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
              <th className="py-3 px-3">Timestamp (UTC)</th>
              <th className="py-3 px-3">Actor</th>
              <th className="py-3 px-3">Action</th>
              <th className="py-3 px-3">Target / Scope</th>
              <th className="py-3 px-3">Reason &amp; Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E0D8]">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-[#F7F6F2] align-top">
                <td className="py-3 px-3 font-mono text-[11px] text-[#575B70] whitespace-nowrap">
                  {row.at.replace("T", " ").slice(0, 19)}
                </td>
                <td className="py-3 px-3">
                  <div className="font-semibold text-[#11131C]">{row.actorEmail}</div>
                  <div className="text-[10px] uppercase text-[#575B70]">{row.actorKind}</div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold ${badgeClass(row.action)}`}>
                    {row.action}
                  </span>
                </td>
                <td className="py-3 px-3">
                  <div className="font-semibold text-[#11131C]">
                    {row.eventName || row.orgName || row.resourceType}
                  </div>
                  <div className="text-[11px] text-[#575B70]">
                    {row.resourceType}
                    {row.resourceId ? ` · ${row.resourceId.slice(0, 8)}…` : ""}
                  </div>
                </td>
                <td className="py-3 px-3 max-w-sm">
                  {row.reason ? (
                    <div className="font-semibold text-[#11131C]">{row.reason}</div>
                  ) : null}
                  {row.detailsSummary ? (
                    <div className="font-mono text-[10px] text-[#575B70] break-all mt-0.5">
                      {row.detailsSummary}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#575B70]">
                  No audit entries match your current filter.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
