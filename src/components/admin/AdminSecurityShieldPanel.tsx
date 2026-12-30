"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Download,
  Loader2,
  Ban,
} from "lucide-react";

interface ThreatEventRow {
  id: string;
  event_kind: string;
  severity: "low" | "medium" | "high" | "critical";
  status: "open" | "auto_blocked" | "blocked" | "cleared";
  ip_address: string | null;
  target_type: "ip" | "phone" | "email" | null;
  target_value: string | null;
  route: string;
  created_at: string;
}

interface BlocklistRow {
  id: string;
  target_type: "ip" | "phone" | "email";
  target_value: string;
  reason: string;
  source: string;
  expires_at: string | null;
  created_at: string;
}

interface TrustShieldCheck {
  id: string;
  label: string;
  passed: boolean;
  anomalies: number;
}

interface TrustShieldReport {
  checkedAt: string;
  allPassed: boolean;
  digest: string;
  metrics: {
    totalLedgerVotes: number;
    totalFinancialJournals: number;
    totalIssuedPasses: number;
  };
  checks: TrustShieldCheck[];
}

export function AdminSecurityShieldPanel({
  onNotice,
}: {
  onNotice?: (n: { kind: "ok" | "err"; text: string }) => void;
}) {
  const [subView, setSubView] = useState<"threat" | "trust">("threat");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [threats, setThreats] = useState<ThreatEventRow[]>([]);
  const [blocklist, setBlocklist] = useState<BlocklistRow[]>([]);
  const [integrity, setIntegrity] = useState<TrustShieldReport | null>(null);

  // Manual block form
  const [targetType, setTargetType] = useState<"ip" | "phone" | "email">("ip");
  const [targetValue, setTargetValue] = useState("");
  const [reason, setReason] = useState("");
  const [durationHours, setDurationHours] = useState("24");

  const loadShield = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/security/shield", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        threats?: ThreatEventRow[];
        blocklist?: BlocklistRow[];
        integrity?: TrustShieldReport;
      };
      setThreats(data.threats ?? []);
      setBlocklist(data.blocklist ?? []);
      if (data.integrity) setIntegrity(data.integrity);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShield();
  }, [loadShield]);

  const runAction = async (payload: Record<string, unknown>, okMessage: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/security/shield", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotice?.({ kind: "err", text: data?.message || "Security action failed." });
        return;
      }
      if (data?.integrity) {
        setIntegrity(data.integrity as TrustShieldReport);
      }
      onNotice?.({ kind: "ok", text: okMessage });
      await loadShield();
    } finally {
      setBusy(false);
    }
  };

  const handleManualBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetValue.trim() || !reason.trim()) return;
    const hrs = durationHours === "permanent" ? null : Number(durationHours);
    await runAction(
      {
        action: "block_target",
        targetType,
        targetValue: targetValue.trim(),
        reason: reason.trim(),
        hours: hrs,
      },
      `Blocked ${targetType.toUpperCase()} ${targetValue.trim()}.`
    );
    setTargetValue("");
    setReason("");
  };

  const openThreatsCount = threats.filter((t) => t.status === "open").length;
  const autoBlockedCount = threats.filter((t) => t.status === "auto_blocked").length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation & KPI Summary */}
      <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              Super Admin Security Operations
            </span>
            <h2 className="font-heading font-extrabold text-xl text-[#11131C]">
              ThreatShield &amp; TrustShield
            </h2>
            <p className="text-xs text-[#575B70] mt-0.5">
              OWASP / NIST-aligned live attack blocking and cryptographic ledger integrity verification.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] self-start">
            <button
              type="button"
              onClick={() => setSubView("threat")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                subView === "threat"
                  ? "bg-[#11131C] text-white"
                  : "text-[#575B70] hover:text-[#11131C]"
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#EAB338]" />
              ThreatShield ({threats.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView("trust")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                subView === "trust"
                  ? "bg-[#2E269E] text-white"
                  : "text-[#575B70] hover:text-[#11131C]"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              TrustShield ({integrity?.allPassed ? "PASS" : "CHECK"})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
            <span className="text-[10px] font-bold uppercase text-[#575B70]">Needs Review</span>
            <p className="font-heading font-extrabold text-xl text-[#11131C] mt-0.5">
              {openThreatsCount}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
            <span className="text-[10px] font-bold uppercase text-[#575B70]">Auto-Blocked</span>
            <p className="font-heading font-extrabold text-xl text-[#A36E0A] mt-0.5">
              {autoBlockedCount}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
            <span className="text-[10px] font-bold uppercase text-[#575B70]">Active Deny-List</span>
            <p className="font-heading font-extrabold text-xl text-[#C43232] mt-0.5">
              {blocklist.length}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
            <span className="text-[10px] font-bold uppercase text-[#575B70]">Ledger Integrity</span>
            <p
              className={`font-heading font-extrabold text-xl mt-0.5 ${
                integrity?.allPassed ? "text-[#0D8A5B]" : "text-[#C43232]"
              }`}
            >
              {loading ? "..." : integrity?.allPassed ? "VERIFIED" : "ALERT"}
            </p>
          </div>
        </div>
      </div>

      {subView === "threat" ? (
        <div className="space-y-6">
          {/* Manual Block Form */}
          <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading font-bold text-base text-[#11131C] flex items-center gap-2">
                <Ban className="w-4 h-4 text-[#C43232]" />
                Add IP, Phone, or Email to ThreatShield Blocklist
              </h3>
              <a
                href="/api/v1/admin/security/shield?format=csv"
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E]"
              >
                <Download className="w-3.5 h-3.5" /> Export Threat CSV
              </a>
            </div>

            <form onSubmit={handleManualBlock} className="grid sm:grid-cols-12 gap-2.5">
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as "ip" | "phone" | "email")}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold bg-white"
              >
                <option value="ip">IP Address</option>
                <option value="phone">Phone (E.164)</option>
                <option value="email">Email</option>
              </select>
              <input
                type="text"
                required
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder={
                  targetType === "ip"
                    ? "e.g. 41.215.10.22"
                    : targetType === "phone"
                    ? "+233241234567"
                    : "fraud@example.com"
                }
                className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-mono"
              />
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (e.g. Bot spam / chargeback)"
                className="sm:col-span-4 px-3 py-2.5 rounded-xl border border-[#E2E0D8] text-xs"
              />
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="sm:col-span-1 px-2 py-2.5 rounded-xl border border-[#E2E0D8] text-xs bg-white"
              >
                <option value="1">1h</option>
                <option value="24">24h</option>
                <option value="168">7d</option>
                <option value="permanent">Perm</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-[#C43232] text-white text-xs font-bold hover:bg-[#A62828] disabled:opacity-50 cursor-pointer"
              >
                Block Target
              </button>
            </form>
          </div>

          {/* Active Blocklist */}
          <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-3">
            <h3 className="font-heading font-bold text-base text-[#11131C]">
              Active Blocklist ({blocklist.length})
            </h3>
            {blocklist.length === 0 ? (
              <p className="text-xs text-[#575B70]">No active blocks right now.</p>
            ) : (
              <div className="space-y-2">
                {blocklist.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#C43232]/15 text-[#C43232] font-bold uppercase text-[10px]">
                          {b.target_type}
                        </span>
                        <span className="font-mono font-bold text-[#11131C]">{b.target_value}</span>
                        <span className="text-[10px] text-[#575B70] uppercase">({b.source})</span>
                      </div>
                      <p className="text-[#575B70]">{b.reason}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          { action: "unblock_target", blockId: b.id },
                          `Unblocked ${b.target_value}.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] self-start sm:self-auto cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Threat Telemetry */}
          <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-base text-[#11131C]">
                Recent Threat &amp; Anomaly Events
              </h3>
              <button
                type="button"
                onClick={() => void loadShield()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E0D8] text-xs font-bold hover:border-[#2E269E] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            {threats.length === 0 ? (
              <p className="text-xs text-[#575B70]">No threat events recorded yet. All traffic is clean.</p>
            ) : (
              <div className="space-y-2">
                {threats.map((t) => (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            t.severity === "critical"
                              ? "bg-[#C43232] text-white"
                              : t.severity === "high"
                              ? "bg-[#FDF5E2] text-[#A36E0A]"
                              : "bg-[#ECEBFF] text-[#2E269E]"
                          }`}
                        >
                          {t.severity}
                        </span>
                        <strong className="font-mono text-[#11131C]">{t.event_kind}</strong>
                        <span className="text-[#575B70] font-mono">{t.route}</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E2E0D8] text-[10px] font-bold uppercase">
                          {t.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#575B70]">
                        IP: <span className="font-mono text-[#11131C]">{t.ip_address || "—"}</span>
                        {t.target_value ? (
                          <>
                            {" · "}Target ({t.target_type}):{" "}
                            <span className="font-mono text-[#11131C]">{t.target_value}</span>
                          </>
                        ) : null}
                        {" · "}
                        {new Date(t.created_at).toLocaleString()}
                      </p>
                    </div>
                    {t.status === "open" ? (
                      <div className="flex items-center gap-2 shrink-0">
                        {t.target_type && t.target_value ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "block_target",
                                  targetType: t.target_type,
                                  targetValue: t.target_value,
                                  reason: `Blocked from ThreatShield (${t.event_kind})`,
                                  hours: 24,
                                  threatEventId: t.id,
                                },
                                `Blocked ${t.target_value} for 24h.`
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#C43232] text-white font-bold hover:bg-[#A62828] cursor-pointer"
                          >
                            Block 24h
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              { action: "clear_threat", threatEventId: t.id },
                              "Threat marked cleared."
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D8] font-bold text-[#11131C] hover:border-[#0D8A5B] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TrustShield View */
        <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E0D8]">
            <div>
              <h3 className="font-heading font-bold text-base text-[#11131C] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#2E269E]" />
                Automated Vote &amp; Financial Ledger Verification
              </h3>
              <p className="text-xs text-[#575B70]">
                Verifies zero vote tampering, double-entry financial balance, and ticket issuance parity.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(
                    { action: "run_integrity_check" },
                    "TrustShield integrity verification completed."
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Run Verification Now
              </button>
              <a
                href="/api/v1/admin/security/shield?format=certificate"
                download
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E]"
              >
                <Download className="w-3.5 h-3.5" />
                Certificate PDF
              </a>
            </div>
          </div>

          {integrity ? (
            <div className="space-y-3">
              {integrity.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    {chk.passed ? (
                      <CheckCircle2 className="w-5 h-5 text-[#0D8A5B] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-[#C43232] shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-bold text-[#11131C]">{chk.label}</span>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
                      chk.passed
                        ? "bg-[#E6F6EF] text-[#0D8A5B]"
                        : "bg-[#C43232] text-white"
                    }`}
                  >
                    {chk.passed ? "PASS (0)" : `FAIL (${chk.anomalies})`}
                  </span>
                </div>
              ))}

              <div className="p-4 rounded-2xl bg-[#11131C] text-white text-xs space-y-1">
                <div className="text-[#EAB338] font-bold uppercase text-[10px]">
                  TrustShield Cryptographic Digest
                </div>
                <div className="font-mono break-all text-white/90">{integrity.digest}</div>
                <div className="text-[11px] text-white/60">
                  Last Verified: {new Date(integrity.checkedAt).toLocaleString()} · Ledger Votes:{" "}
                  {integrity.metrics.totalLedgerVotes.toLocaleString()} · Journals:{" "}
                  {integrity.metrics.totalFinancialJournals.toLocaleString()}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
