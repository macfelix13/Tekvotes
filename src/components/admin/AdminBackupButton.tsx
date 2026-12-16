"use client";

import { useState } from "react";
import {
  Database,
  Download,
  Mail,
  Loader2,
  X,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Clock,
} from "lucide-react";

export function AdminBackupButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"download" | "email" | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const handleDownload = async () => {
    setBusy("download");
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/backups", {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setFeedback({
          kind: "err",
          text: data?.message || "Could not generate backup download.",
        });
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") ?? "";
      const match = disp.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] || `tekvotes-backup-${new Date().toISOString().slice(0, 10)}.json.gz`;
      const rows = res.headers.get("X-Backup-Rows");

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        kind: "ok",
        text: `Downloaded ${filename}${rows ? ` (${Number(rows).toLocaleString()} records)` : ""}.`,
      });
    } catch {
      setFeedback({ kind: "err", text: "Network error downloading backup snapshot." });
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSnapshot = async () => {
    setBusy("email");
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/backups", {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: data?.message || "Could not send off-site backup email.",
        });
        return;
      }

      const kb = data?.gzipByteLength
        ? `${(Number(data.gzipByteLength) / 1024).toFixed(1)} KB`
        : "";
      const recips = Array.isArray(data?.recipients) ? data.recipients.join(", ") : "Super Admin";
      setFeedback({
        kind: "ok",
        text: `Emailed ${data?.filename || "backup"} (${Number(data?.totalRows ?? 0).toLocaleString()} rows${kb ? ` · ${kb}` : ""}) to ${recips}.`,
      });
    } catch {
      setFeedback({ kind: "err", text: "Network error sending off-site backup email." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15 cursor-pointer"
        title="Download or email off-site database backups"
      >
        <Database className="w-3.5 h-3.5 text-[#EAB338]" />
        <span>Backups</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="bg-white text-[#11131C] rounded-2xl max-w-lg w-full p-6 border border-[#E2E0D8] shadow-2xl space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[#E2E0D8] pb-3.5">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
                  Disaster Recovery · Zero-Cost Suite
                </span>
                <h3 className="font-heading font-extrabold text-lg text-[#11131C] mt-0.5">
                  Platform &amp; Financial Ledger Backups
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close backups modal"
                className="p-1.5 rounded-full hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="w-4 h-4 text-[#575B70]" />
              </button>
            </div>

            {feedback ? (
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2 font-semibold ${
                  feedback.kind === "ok"
                    ? "bg-[#E6F6EF] border-[#0D8A5B]/30 text-[#0D8A5B]"
                    : "bg-[#C43232]/10 border-[#C43232]/30 text-[#C43232]"
                }`}
              >
                {feedback.kind === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{feedback.text}</span>
              </div>
            ) : null}

            <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#11131C]">
                <Clock className="w-4 h-4 text-[#0D8A5B]" />
                <span>Automated Daily Off-Site Backup Active (03:00 Africa/Accra)</span>
              </div>
              <p className="text-[11px] text-[#575B70] leading-relaxed">
                Every night at 3:00 AM Ghana time, TekVotes exports all 48 <code className="font-mono">public.*</code> and <code className="font-mono">fin.*</code> financial ledger tables into a compressed <code className="font-mono">.json.gz</code> archive with a SHA-256 integrity hash and emails it off-site to the Super Admin inbox.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDownload()}
                className="py-3 px-4 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy === "download" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{busy === "download" ? "Exporting..." : "Download .json.gz"}</span>
              </button>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleEmailSnapshot()}
                className="py-3 px-4 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C] font-bold hover:border-[#2E269E] hover:text-[#2E269E] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy === "email" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mail className="w-4 h-4" />
                )}
                <span>{busy === "email" ? "Sending..." : "Email Backup Now"}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#575B70] pt-1">
              <ShieldCheck className="w-4 h-4 text-[#0D8A5B] shrink-0" />
              <span>
                Local CLI dump also available anytime via <code className="font-mono font-bold text-[#11131C]">npm run db:backup</code>.
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
