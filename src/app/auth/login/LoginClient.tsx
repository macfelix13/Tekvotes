"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { createClient } from "@/lib/supabase/client";
import { resolvePortalScopeFromPath } from "@/lib/supabase/portal-scope";
import {
  ShieldCheck,
  Lock,
  Mail,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function sanitizeRedirect(raw: string | null): string {
  if (!raw) return "/org";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return "/org";
  }
  return trimmed;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirectTo");
  const redirectTo = sanitizeRedirect(rawRedirect);
  const urlError = searchParams.get("error");
  const urlReason = searchParams.get("reason");

  const [mode, setMode] = useState<"password" | "magic" | "reset">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [websiteTrap, setWebsiteTrap] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(
    urlError === "auth_callback_failed"
      ? "Sign-in link expired or invalid. Please request a fresh link."
      : ""
  );
  const [sentMessage, setSentMessage] = useState(
    urlReason === "idle_timeout"
      ? "Your session was automatically locked after 30 minutes of inactivity. Please sign in again."
      : ""
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSentMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg("Enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient(resolvePortalScopeFromPath(redirectTo));

      if (mode === "magic" || mode === "reset") {
        const res = await fetch("/api/auth/send-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: trimmedEmail,
            purpose: mode,
            redirectTo,
            _hp: websiteTrap,
          }),
        });
        const data = await res.json().catch(() => null);

        if (res.ok && data?.ok) {
          setSentMessage(
            mode === "reset"
              ? `We sent a password reset link to ${trimmedEmail}. Open the link to set your new password.`
              : `We sent a one-time sign-in link to ${trimmedEmail}. Open the link to continue to ${redirectTo}.`
          );
          return;
        }

        if (res.ok && data?.fallbackRequired) {
          if (mode === "magic") {
            const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`;
            const { error } = await supabase.auth.signInWithOtp({
              email: trimmedEmail,
              options: {
                shouldCreateUser: false,
                emailRedirectTo: callbackUrl,
              },
            });
            if (error) {
              setErrorMsg(error.message);
              return;
            }
            setSentMessage(`We sent a one-time sign-in link to ${trimmedEmail}. Open the link to continue to ${redirectTo}.`);
            return;
          }

          const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth/reset-password")}`;
          const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
            redirectTo: callbackUrl,
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          setSentMessage(`We sent a password reset link to ${trimmedEmail}. Open the link to set your new password.`);
          return;
        }

        setErrorMsg(data?.error || "Could not send sign-in link.");
        return;
      }

      if (!password) {
        setErrorMsg("Enter your password.");
        return;
      }

      const loginRes = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          redirectTo: rawRedirect ? redirectTo : undefined,
          _hp: websiteTrap,
        }),
      });
      const loginData = await loginRes.json().catch(() => null);
      if (!loginRes.ok) {
        setErrorMsg(loginData?.message || "Invalid email or password.");
        return;
      }

      const target = sanitizeRedirect(loginData?.redirectTo || redirectTo);
      router.push(target);
      router.refresh();
    } catch {
      setErrorMsg("Unable to complete sign-in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E0D8]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
            Account Access
          </span>
          <h1 className="font-heading font-extrabold text-2xl text-[#11131C]">
            Sign in to TekVotes
          </h1>
          <p className="text-xs text-[#575B70]">
            Organisers, Judges, and Platform Administrators
          </p>
        </div>
        <Link href="/apply" className="text-xs font-semibold text-[#2E269E] hover:underline">
          New Organiser? Sign Up →
        </Link>
      </div>

      <GoogleOAuthButton
        nextPath={redirectTo}
        label="Continue with Google"
        onError={(msg) => setErrorMsg(msg)}
      />

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-[#E2E0D8]" />
        <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
          Or sign in with email
        </span>
        <div className="flex-grow border-t border-[#E2E0D8]" />
      </div>

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8]">
        <button
          type="button"
          onClick={() => {
            setMode("password");
            setErrorMsg("");
            setSentMessage("");
          }}
          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            mode === "password" ? "bg-[#2E269E] text-white shadow-xs" : "text-[#575B70] hover:text-[#11131C]"
          }`}
        >
          Password
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("magic");
            setErrorMsg("");
            setSentMessage("");
          }}
          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            mode === "magic" ? "bg-[#2E269E] text-white shadow-xs" : "text-[#575B70] hover:text-[#11131C]"
          }`}
        >
          Email Magic Link
        </button>
      </div>

      {sentMessage ? (
        <div className="p-5 rounded-2xl bg-[#E6F6EF] border border-[#0D8A5B]/30 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-[#0D8A5B] mx-auto" />
          <h2 className="font-heading font-bold text-base text-[#11131C]">Check your inbox</h2>
          <p className="text-xs text-[#575B70]">{sentMessage}</p>
          <button
            type="button"
            onClick={() => {
              setSentMessage("");
              setMode("password");
            }}
            className="mt-2 text-xs font-semibold text-[#2E269E] hover:underline cursor-pointer"
          >
            Back to Password Sign-In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="hidden" aria-hidden="true">
            <label htmlFor="login_company_site">Website</label>
            <input
              id="login_company_site"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={websiteTrap}
              onChange={(e) => setWebsiteTrap(e.target.value)}
            />
          </div>
          {errorMsg ? (
            <div className="p-3.5 rounded-xl bg-[#C43232]/10 border border-[#C43232]/20 flex items-start gap-2.5 text-xs font-medium text-[#C43232]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-bold uppercase text-[#575B70] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organization.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
              />
              <Mail className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
            </div>
          </div>

          {mode === "password" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold uppercase text-[#575B70]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("reset");
                    setErrorMsg("");
                  }}
                  className="text-[11px] font-semibold text-[#2E269E] hover:underline cursor-pointer"
                >
                  Forgot / Set Password?
                </button>
              </div>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                />
                <Lock className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
              </div>
            </div>
          ) : mode === "reset" ? (
            <p className="text-[11px] text-[#575B70] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2E269E] shrink-0" />
              Enter your email and we will send a password setup/reset link.
            </p>
          ) : (
            <p className="text-[11px] text-[#575B70] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2E269E] shrink-0" />
              Receive a one-time email link for Super Admin or Organisers.
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] shadow-md shadow-[#2E269E]/20 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>
              {loading
                ? "Submitting..."
                : mode === "magic"
                ? "Send Magic Sign-In Link"
                : mode === "reset"
                ? "Send Password Reset Link"
                : "Sign In"}
            </span>
          </button>
        </form>
      )}

      <div className="pt-4 border-t border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#575B70]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#0D8A5B]" /> Encrypted Session
        </span>
        <Link href="/competitions" className="font-semibold text-[#575B70] hover:text-[#11131C]">
          Browse Competitions →
        </Link>
      </div>
    </div>
  );
}

export function LoginClient({ authLoginImageUrl }: { authLoginImageUrl: string }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center py-6 sm:py-10 px-4 sm:px-6">
        <div className="w-full max-w-4xl bg-white rounded-3xl border border-[#E2E0D8] shadow-xl overflow-hidden grid md:grid-cols-12">
          <section className="md:col-span-5 bg-[#11131C] text-white p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#181B28] aspect-[16/10] md:aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={authLoginImageUrl}
                alt="TekVotes Ghana events and live awards"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-[#EAB338]">
                TekVotes Operations Portal
              </span>
              <h2 className="font-heading font-extrabold text-lg sm:text-xl leading-snug text-white">
                Manage live votes, QR box office &amp; post-close payouts.
              </h2>
              <div className="hidden sm:flex flex-wrap gap-3 pt-1 text-[11px] text-[#D9DBEA]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0D8A5B]" /> Audited Ledger
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0D8A5B]" /> Role-Based Access
                </span>
              </div>
            </div>
          </section>

          <section className="md:col-span-7 p-6 sm:p-8 flex items-center">
            <Suspense fallback={<div className="text-sm text-[#575B70]">Loading sign-in form...</div>}>
              <LoginFormContent />
            </Suspense>
          </section>
        </div>
      </main>
    </div>
  );
}
