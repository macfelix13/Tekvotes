"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  Clock,
  LogOut,
  Loader2,
  X,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const IDLE_WARN_MS = 28 * 60 * 1000; // Warn at 28 minutes (2 min remaining)
const ACTIVITY_THROTTLE_MS = 15_000;

interface PendingEnrollment {
  factorId: string;
  qrCodeDataUri: string;
  secret: string;
}

export function PortalSecurityButton({
  initialMfaEnabled,
  portalLabel,
}: {
  initialMfaEnabled: boolean;
  portalLabel: string;
}) {
  const router = useRouter();
  const [mfaEnabled, setMfaEnabled] = useState(initialMfaEnabled);
  const [modalOpen, setModalOpen] = useState(false);
  const [enrollment, setEnrollment] = useState<PendingEnrollment | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Idle auto-lock state
  const lastActivityRef = useRef<number>(0);
  const [idleRemainingSec, setIdleRemainingSec] = useState<number | null>(null);

  const performLocalSignOut = useCallback(
    async (reason?: string) => {
      const currentPath = typeof window !== "undefined" ? window.location.pathname : "/org";
      await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "local", portalPath: currentPath }),
      }).catch(() => null);
      const loginUrl = new URL("/auth/login", window.location.origin);
      loginUrl.searchParams.set("redirectTo", currentPath);
      if (reason) loginUrl.searchParams.set("reason", reason);
      router.push(`${loginUrl.pathname}${loginUrl.search}`);
      router.refresh();
    },
    [router],
  );

  const resetIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIdleRemainingSec(null);
  }, []);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    let lastWrite = lastActivityRef.current;

    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastWrite < ACTIVITY_THROTTLE_MS) return;
      lastWrite = now;
      lastActivityRef.current = now;
    };

    const events: Array<keyof WindowEventMap> = [
      "mousedown",
      "mousemove",
      "keydown",
      "touchstart",
      "scroll",
    ];
    for (const ev of events) {
      window.addEventListener(ev, onUserActivity, { passive: true });
    }

    const checker = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        clearInterval(checker);
        void performLocalSignOut("idle_timeout");
        return;
      }
      if (elapsed >= IDLE_WARN_MS) {
        const leftSec = Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000));
        setIdleRemainingSec(leftSec);
      } else {
        setIdleRemainingSec((prev) => (prev !== null ? null : prev));
      }
    }, 5000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onUserActivity);
      }
      clearInterval(checker);
    };
  }, [performLocalSignOut]);

  const handleStartEnroll = async () => {
    setBusyAction("enroll");
    setFeedback(null);
    try {
      const supabase = createClient();
      const { data: existing } = await supabase.auth.mfa.listFactors();
      // Clean up any unfinished unverified TOTP factors so enrollment never collides
      for (const f of existing?.all ?? []) {
        if (f.factor_type === "totp" && f.status === "unverified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => null);
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `TekVotes (${portalLabel})`,
      });

      if (error || !data) {
        setFeedback({
          kind: "err",
          text: error?.message || "Could not start 2FA setup.",
        });
        return;
      }

      setEnrollment({
        factorId: data.id,
        qrCodeDataUri: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setVerifyCode("");
    } catch {
      setFeedback({ kind: "err", text: "Network error starting 2FA enrollment." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    const cleaned = verifyCode.replace(/\s+/g, "");
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setFeedback({ kind: "err", text: "Enter the 6-digit code from your Authenticator app." });
      return;
    }

    setBusyAction("verify");
    setFeedback(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.factorId,
        code: cleaned,
      });

      if (error) {
        setFeedback({
          kind: "err",
          text: "Invalid 6-digit code. Confirm your phone time is automatic and try again.",
        });
        return;
      }

      setMfaEnabled(true);
      setEnrollment(null);
      setVerifyCode("");
      setFeedback({
        kind: "ok",
        text: "Two-Factor Authentication (2FA) is now active on your account!",
      });
      router.refresh();
    } catch {
      setFeedback({ kind: "err", text: "Network error verifying 2FA code." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisableMfa = async () => {
    setBusyAction("unenroll");
    setFeedback(null);
    try {
      const supabase = createClient();
      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) {
        setFeedback({ kind: "err", text: listErr.message });
        return;
      }

      const verified = factors?.totp?.filter((f) => f.status === "verified") ?? [];
      for (const f of verified) {
        const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (unErr) {
          setFeedback({
            kind: "err",
            text: unErr.message || "Could not remove 2FA factor.",
          });
          return;
        }
      }

      setMfaEnabled(false);
      setEnrollment(null);
      setFeedback({
        kind: "ok",
        text: "Authenticator 2FA has been removed. You can enroll a new device anytime.",
      });
      router.refresh();
    } catch {
      setFeedback({ kind: "err", text: "Network error disabling 2FA." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeOtherDevices = async () => {
    setBusyAction("others");
    setFeedback(null);
    try {
      const res = await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "others" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: data?.message || "Could not revoke other active sessions.",
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: "All other signed-in browsers and devices have been signed out immediately.",
      });
    } catch {
      setFeedback({ kind: "err", text: "Network error revoking other devices." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOutEverywhere = async () => {
    setBusyAction("global");
    await fetch("/api/auth/signout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "global" }),
    }).catch(() => null);
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setModalOpen(true);
        }}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
          mfaEnabled
            ? "bg-[#0D8A5B]/20 hover:bg-[#0D8A5B]/30 text-[#7CF2C2] border-[#0D8A5B]/40"
            : "bg-white/10 hover:bg-white/15 text-white border-white/15"
        }`}
        title="Manage 2FA, session auto-lock, and signed-in devices"
      >
        {mfaEnabled ? (
          <ShieldCheck className="w-3.5 h-3.5 text-[#7CF2C2]" />
        ) : (
          <ShieldAlert className="w-3.5 h-3.5 text-[#EAB338]" />
        )}
        <span>{mfaEnabled ? "Security · 2FA On" : "Security & 2FA"}</span>
      </button>

      {idleRemainingSec !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-[#E2E0D8] shadow-2xl text-center space-y-4 text-[#11131C]">
            <div className="w-12 h-12 rounded-2xl bg-[#FDF5E2] text-[#A36E0A] flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-extrabold text-lg">
                Session Locking Soon
              </h3>
              <p className="text-xs text-[#575B70]">
                For your security, {portalLabel} auto-locks after 30 minutes of inactivity. Signing out in{" "}
                <strong className="font-mono text-[#C43232]">{idleRemainingSec}s</strong>.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetIdleTimer}
                className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] cursor-pointer"
              >
                Stay Signed In
              </button>
              <button
                type="button"
                onClick={() => void performLocalSignOut()}
                className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#575B70] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Sign Out Now
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="bg-white text-[#11131C] rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 border border-[#E2E0D8] shadow-2xl space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[#E2E0D8] pb-3.5">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
                  Account Protection · {portalLabel}
                </span>
                <h3 className="font-heading font-extrabold text-lg text-[#11131C] mt-0.5">
                  2FA &amp; Active Session Security
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEnrollment(null);
                }}
                aria-label="Close security settings"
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

            {/* 1. Authenticator App 2FA */}
            <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-[#11131C]">
                      Authenticator App (2FA)
                    </div>
                    <p className="text-[11px] text-[#575B70] mt-0.5">
                      Free TOTP protection via Google Authenticator, Apple Passwords, or Authy — zero SMS fees.
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                    mfaEnabled
                      ? "bg-[#E6F6EF] text-[#0D8A5B]"
                      : "bg-[#FDF5E2] text-[#A36E0A]"
                  }`}
                >
                  {mfaEnabled ? "Enabled" : "Not Set"}
                </span>
              </div>

              {mfaEnabled ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E0D8]">
                  <span className="text-[11px] text-[#575B70]">
                    Every new sign-in requires your 6-digit Authenticator code.
                  </span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDisableMfa()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C43232]/30 bg-white text-[#C43232] font-bold hover:bg-[#FDECEC] disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === "unenroll" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Remove / Reset 2FA</span>
                  </button>
                </div>
              ) : enrollment ? (
                <form
                  onSubmit={handleVerifyEnrollment}
                  className="bg-white rounded-xl p-4 border border-[#E2E0D8] space-y-3.5"
                >
                  <p className="text-[11px] text-[#575B70] leading-relaxed">
                    <strong>Step 1:</strong> Open <strong>Google Authenticator</strong> (or Apple Passwords / Authy), tap <strong>+</strong> → <strong>Scan QR code</strong>:
                  </p>
                  <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={enrollment.qrCodeDataUri}
                      alt="Scan this 2FA QR code in your Authenticator app"
                      className="w-40 h-40 rounded-xl border border-[#E2E0D8] bg-white p-2"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8]">
                    <div className="truncate">
                      <span className="text-[10px] uppercase font-bold text-[#575B70] block">
                        Manual Setup Key
                      </span>
                      <code className="font-mono font-bold text-[11px] text-[#11131C]">
                        {enrollment.secret}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(enrollment.secret);
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#E2E0D8] font-semibold text-[11px] hover:border-[#2E269E] cursor-pointer shrink-0"
                    >
                      {copiedSecret ? (
                        <Check className="w-3 h-3 text-[#0D8A5B]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedSecret ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#11131C] mb-1">
                      Step 2: Enter 6-Digit Code to Activate
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={verifyCode}
                        onChange={(e) =>
                          setVerifyCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                        }
                        placeholder="000000"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-sm tracking-[0.25em] font-bold text-[#11131C]"
                      />
                      <button
                        type="submit"
                        disabled={busyAction !== null || verifyCode.length < 6}
                        className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
                      >
                        {busyAction === "verify" ? "Activating..." : "Activate 2FA"}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleStartEnroll()}
                  className="w-full py-2.5 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busyAction === "enroll" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>Enable Authenticator 2FA</span>
                </button>
              )}
            </div>

            {/* 2. Idle Timeout & Active-Device Revocation */}
            <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-[#2E269E]" />
                </div>
                <div>
                  <div className="font-bold text-sm text-[#11131C]">
                    Idle Timeout &amp; Active Devices
                  </div>
                  <p className="text-[11px] text-[#575B70] mt-0.5">
                    Auto-lock is active (signs out after <strong>30 minutes</strong> of inactivity). Used a shared venue laptop? Revoke other devices below.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRevokeOtherDevices()}
                  className="py-2.5 px-3 rounded-xl bg-white border border-[#E2E0D8] font-bold text-[#11131C] hover:border-[#2E269E] hover:text-[#2E269E] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busyAction === "others" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>Sign Out Other Devices</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSignOutEverywhere()}
                  className="py-2.5 px-3 rounded-xl bg-[#FDECEC] border border-[#C43232]/25 font-bold text-[#C43232] hover:bg-[#FBD8D8] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busyAction === "global" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span>Sign Out Everywhere</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
