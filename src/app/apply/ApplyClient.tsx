"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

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

    setStatus("submitting");

    try {
      const res = await fetch("/api/v1/public/org-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantName: formData.applicantName,
          applicantEmail: formData.applicantEmail,
          applicantPhone: formData.applicantPhone,
          password: formData.password,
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

      <main className="flex-1 grid lg:grid-cols-12">
        <section className="lg:col-span-5 relative bg-[#11131C] text-white overflow-hidden min-h-[240px] lg:min-h-[calc(100vh-4rem)] flex flex-col justify-end p-6 sm:p-10 lg:p-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={authSignupImageUrl}
            alt="Host verified voting competitions and ticketed events on TekVotes"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/75 to-[#11131C]/30" />

          <div className="relative z-10 max-w-md space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold uppercase tracking-wider text-[#EAB338]">
              Organiser Sign Up
            </span>
            <h1 className="font-heading text-2xl sm:text-4xl font-extrabold leading-tight text-white">
              Apply to host events on TekVotes
            </h1>
            <p className="text-sm text-[#D9DBEA] leading-relaxed hidden sm:block">
              Account setup and event creation are free. TekVotes deducts a percentage commission only from paid votes and tickets collected.
            </p>
            <div className="hidden sm:flex flex-wrap gap-4 pt-2 text-xs text-[#D9DBEA]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0D8A5B]" /> MoMo, Card &amp; USSD Rails
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0D8A5B]" /> QR Gate Check-In Included
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 flex items-center justify-center py-8 sm:py-12 px-4 sm:px-8 lg:px-12">
          <div className="w-full max-w-2xl bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-[#E2E0D8]">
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
                      placeholder="kofi@organization.com"
                      value={formData.applicantEmail}
                      onChange={(e) => setFormData({ ...formData, applicantEmail: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E269E] bg-[#F7F6F2]/50"
                    />
                  </div>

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
      </main>
    </div>
  );
}
