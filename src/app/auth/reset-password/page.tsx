"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { createClient } from "@/lib/supabase/client";
import { Lock, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.push("/auth/login");
      }, 1500);
    } catch {
      setErrorMsg("Unable to update password. Please request a fresh reset link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="w-full max-w-md bg-white rounded-2xl p-8 border border-[#E2E0D8] shadow-xl space-y-6">
          <div className="text-center space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
              Account Security
            </span>
            <h1 className="font-heading font-extrabold text-2xl text-[#11131C]">
              Set a new password
            </h1>
            <p className="text-xs text-[#575B70]">
              Choose a strong password for your TekVotes Organiser or Admin account.
            </p>
          </div>

          {done ? (
            <div className="p-5 rounded-2xl bg-[#E6F6EF] border border-[#0D8A5B]/30 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-[#0D8A5B] mx-auto" />
              <h2 className="font-heading font-bold text-base text-[#11131C]">Password updated!</h2>
              <p className="text-xs text-[#575B70]">
                Redirecting you to the sign-in page...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg ? (
                <div className="p-3.5 rounded-xl bg-[#C43232]/10 border border-[#C43232]/20 flex items-start gap-2.5 text-xs font-medium text-[#C43232]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-bold uppercase text-[#575B70] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                  />
                  <Lock className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#575B70] mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                  />
                  <Lock className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] shadow-md shadow-[#2E269E]/20 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{loading ? "Saving..." : "Save Password"}</span>
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#E2E0D8] text-center">
            <Link href="/auth/login" className="text-xs font-semibold text-[#2E269E] hover:underline">
              ← Back to Sign In
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
