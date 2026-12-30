"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, KeyRound, Loader2, LogOut, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function MfaChallengeGate({
  userEmail,
  portalLabel,
}: {
  userEmail: string;
  portalLabel: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\s+/g, "");
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setErrorMsg("Enter the 6-digit code from your Authenticator app.");
      return;
    }

    setVerifying(true);
    setErrorMsg("");

    try {
      const supabase = createClient();
      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) {
        setErrorMsg(listErr.message || "Could not load your 2FA configuration.");
        return;
      }

      const verifiedTotp = factors?.totp?.find((f) => f.status === "verified");
      if (!verifiedTotp) {
        setErrorMsg("No verified Authenticator factor found on this account.");
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: verifiedTotp.id,
        code: cleaned,
      });

      if (verifyErr) {
        setErrorMsg("Invalid or expired 6-digit code. Check your Authenticator app and try again.");
        return;
      }

      router.refresh();
    } catch {
      setErrorMsg("Network error verifying your 2FA code. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleSignOut = async () => {
    const currentPath = typeof window !== "undefined" ? window.location.pathname : "/org";
    await fetch("/api/auth/signout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "local", portalPath: currentPath }),
    }).catch(() => null);
    router.push(`/auth/login?redirectTo=${encodeURIComponent(currentPath)}`);
    router.refresh();
  };

  return (
    <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E0D8] p-7 sm:p-8 shadow-sm space-y-5">
      <div className="w-12 h-12 rounded-2xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center mx-auto">
        <ShieldCheck className="w-6 h-6" />
      </div>

      <div className="text-center space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
          Two-Factor Authentication Required
        </span>
        <h1 className="font-heading font-extrabold text-xl text-[#11131C]">
          Unlock {portalLabel}
        </h1>
        <p className="text-xs text-[#575B70]">
          Signed in as <strong>{userEmail}</strong>. Enter the 6-digit code from your Authenticator app to continue.
        </p>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-xl bg-[#C43232]/10 border border-[#C43232]/25 text-xs font-semibold text-[#C43232] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label
            htmlFor="mfa_totp_code"
            className="block text-[11px] font-bold uppercase text-[#575B70] mb-1.5"
          >
            6-Digit Authenticator Code
          </label>
          <div className="relative">
            <input
              id="mfa_totp_code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
              placeholder="000000"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-lg tracking-[0.3em] font-bold text-[#11131C]"
            />
            <KeyRound className="w-4 h-4 text-[#575B70] absolute left-3.5 top-4" />
          </div>
        </div>

        <button
          type="submit"
          disabled={verifying || code.length < 6}
          className="w-full py-3 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>{verifying ? "Verifying Code..." : "Verify & Continue"}</span>
        </button>
      </form>

      <div className="pt-2 border-t border-[#E2E0D8] text-center">
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#575B70] hover:text-[#11131C] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign out of this account
        </button>
      </div>
    </div>
  );
}
