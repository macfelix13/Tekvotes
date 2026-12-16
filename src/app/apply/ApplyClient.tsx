"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";

export function ApplyClient({ authSignupImageUrl }: { authSignupImageUrl: string }) {
  const [formData, setFormData] = useState({
    applicantName: "",
    applicantEmail: "",
    applicantPhone: "",
    password: "",
    confirmPassword: "",
    orgName: "",
    orgType: "beauty_pageant",
    description: "",
    website: "",
    _hp: "",
  });

  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [oauthUserEmail, setOauthUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      const u = data?.user;
      if (u?.email) {
        const meta = u.user_metadata as { full_name?: string; name?: string } | undefined;
        const fullName = (meta?.full_name || meta?.name || "").trim();
        setOauthUserEmail(u.email);
        setFormData((prev) => ({
          ...prev,
          applicantEmail: u.email ?? prev.applicantEmail,
          applicantName: prev.applicantName || fullName,
        }));
      }
    }).catch(() => {});
  }, []);

  const handleSignOutOAuth = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setOauthUserEmail(null);
    setFormData((prev) => ({ ...prev, applicantEmail: "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!oauthUserEmail) {
      if (formData.password.length < 8) {
        setStatus("error");
        setErrorMessage("Password must be at least 8 characters.");
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setStatus("error");
        setErrorMessage("Passwords do not match.");
        return;
      }
    }

    setStatus("submitting");

    try {
      const res = await fetch("/api/v1/public/org-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantName: formData.applicantName,
          applicantEmail: formData.applicantEmail,
          applicantPhone: formData.applicantPhone,
          ...(oauthUserEmail ? {} : { password: formData.password }),
          orgName: formData.orgName,
          orgType: formData.orgType,
          description: formData.description,
          website: formData.website,
          _hp: formData._hp,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error?.message || data?.message || "Failed to submit application");
      }

      setStatus("success");
    } catch (err: unknown) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "An unexpected error occurred");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center py-6 sm:py-10 px-4 sm:px-6">
        <div className="w-full max-w-5xl bg-white rounded-3xl border border-[#E2E0D8] shadow-xl overflow-hidden grid lg:grid-cols-12">
          <section className="lg:col-span-5 bg-[#11131C] text-white p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#181B28] aspect-[16/10] lg:aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={authSignupImageUrl}
                alt="Host verified voting competitions and ticketed events on TekVotes"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-[#EAB338]">
                Organiser Sign Up
              </span>
              <h1 className="font-heading text-xl sm:text-2xl font-extrabold leading-snug text-white">
                Apply to host events on TekVotes
              </h1>
              <p className="text-xs sm:text-sm text-[#D9DBEA] leading-relaxed">
                Account setup and event creation are free. TekVotes deducts commission only from paid votes and tickets collected.
              </p>
              <div className="hidden sm:flex flex-wrap gap-3 pt-1 text-[11px] text-[#D9DBEA]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0D8A5B]" /> MoMo, Card &amp; USSD
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0D8A5B]" /> QR Gate Check-In
                </span>
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 p-6 sm:p-8 flex items-center">
            <div className="w-full">
            {status === "success" ? (
              <div className="text-center py-8 space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#0D8A5B]/10 text-[#0D8A5B] flex items-center justify-center mx-auto">
                  <CheckCircle className="w-8 h-8" />
                </div>
                <h2 className="font-heading font-bold text-xl text-[#11131C]">Application Submitted!</h2>
                <p className="text-sm text-[#575B70] max-w-md mx-auto">
                  Your application for <strong className="text-[#11131C]">{formData.orgName}</strong> has been
                  received for Super Admin review. Check your inbox at{" "}
                  <strong className="text-[#11131C]">{formData.applicantEmail}</strong> to verify your email, then sign
                  in at <code className="font-mono text-[#2E269E]">/auth/login</code> once approved.
                </p>
                <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/auth/login?redirectTo=/org"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] transition-colors"
                  >
                    Sign In to Workspace →
                  </Link>
                  <Link
                    href="/competitions"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E2E0D8] text-[#11131C] text-xs font-bold hover:bg-[#F7F6F2] transition-colors"
                  >
                    Browse Competitions
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E0D8]">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
                      Create Organiser Account
                    </span>
                    <h2 className="font-heading font-extrabold text-xl text-[#11131C]">
                      Event &amp; Account Details
                    </h2>
                  </div>
                  <Link href="/auth/login" className="text-xs font-semibold text-[#2E269E] hover:underline">
                    Already registered? Sign In →
                  </Link>
                </div>

                {oauthUserEmail ? (
                  <div className="p-3.5 rounded-xl bg-[#E6F6EF] border border-[#0D8A5B]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#0D8A5B]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Signed in with Google ({oauthUserEmail}) — no password needed
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOutOAuth()}
                      className="text-[11px] font-bold text-[#11131C] underline hover:text-[#2E269E] cursor-pointer"
                    >
                      Use another account
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <GoogleOAuthButton
                      nextPath="/apply"
                      label="Sign up with Google (No password needed)"
                      onError={(msg) => {
                        setStatus("error");
                        setErrorMessage(msg);
                      }}
                    />
                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-[#E2E0D8]" />
                      <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                        Or fill out with email &amp; password
                      </span>
                      <div className="flex-grow border-t border-[#E2E0D8]" />
                    </div>
                  </div>
                )}

                <div className="hidden" aria-hidden="true">
                  <label htmlFor="apply_company_fax">Fax</label>
                  <input
                    id="apply_company_fax"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={formData._hp}
                    onChange={(e) => setFormData({ ...formData, _hp: e.target.value })}
                  />
                </div>
                {status === "error" && (
                  <div className="p-4 rounded-xl bg-[#C43232]/10 border border-[#C43232]/20 flex items-start gap-3 text-sm text-[#C43232]">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <h3 className="text-xs font-bold uppercase text-[#575B70] tracking-wider border-b border-[#E2E0D8] pb-2">
                    Organization Information
                  </h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                      Organization Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Miss Campus Media Ltd"
                      value={formData.orgName}
                      onChange={(e) => setFormData({ ...formData, orgName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] focus:border-transparent bg-[#F7F6F2]/50"
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Competition Type *
                      </label>
                      <select
                        value={formData.orgType}
                        onChange={(e) => setFormData({ ...formData, orgType: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                      >
                        <option value="beauty_pageant">Beauty Pageant</option>
                        <option value="award_show">Award Show</option>
                        <option value="talent_show">Talent Show / Competition</option>
                        <option value="campus_contest">Campus / Student Election</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Website / Social Page
                      </label>
                      <input
                        type="url"
                        placeholder="https://instagram.com/pageant"
                        value={formData.website}
                        onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                      Description / Past Events
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Briefly tell us about your competition history or goals..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                    />
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <h3 className="text-xs font-bold uppercase text-[#575B70] tracking-wider border-b border-[#E2E0D8] pb-2">
                    Primary Contact / Owner
                  </h3>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Your Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Kofi Mensah"
                        value={formData.applicantName}
                        onChange={(e) => setFormData({ ...formData, applicantName: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Phone Number (WhatsApp) *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+233 24 123 4567"
                        value={formData.applicantPhone}
                        onChange={(e) => setFormData({ ...formData, applicantPhone: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      readOnly={Boolean(oauthUserEmail)}
                      placeholder="kofi@organization.com"
                      value={formData.applicantEmail}
                      onChange={(e) => setFormData({ ...formData, applicantEmail: e.target.value })}
                      className={`w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] ${
                        oauthUserEmail ? "bg-[#F7F6F2] text-[#575B70] cursor-not-allowed" : "bg-[#F7F6F2]/50"
                      }`}
                    />
                  </div>

                  {!oauthUserEmail ? (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                          Create Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          placeholder="At least 8 characters"
                          value={formData.password}
                          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                          Confirm Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          placeholder="Repeat password"
                          value={formData.confirmPassword}
                          onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={status === "submitting"}
                  className="w-full py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] disabled:opacity-50 transition-all flex items-center justify-center gap-2 mt-6 cursor-pointer"
                >
                  {status === "submitting" ? "Submitting Application..." : "Submit Application for Review"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
