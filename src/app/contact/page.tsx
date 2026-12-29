"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { Reveal } from "@/components/ui/Reveal";
import {
  ShieldCheck,
  Mail,
  MapPin,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [websiteTrap, setWebsiteTrap] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [supportEmail, setSupportEmail] = useState("support@tekvotes.com");
  const [supportAddress, setSupportAddress] = useState(
    "Accra, Ghana (Remote & Event Operations)",
  );

  useEffect(() => {
    fetch("/api/v1/admin/cms")
      .then((r) => r.json())
      .then((d) => {
        if (d?.settings?.supportEmail) setSupportEmail(d.settings.supportEmail);
        if (d?.settings?.supportAddress)
          setSupportAddress(d.settings.supportAddress);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch("/api/v1/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          _hp: websiteTrap,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setStatus({
          kind: "err",
          text: data?.message || "Could not send message.",
        });
        return;
      }
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      setStatus({
        kind: "ok",
        text: "Message sent. Our team will reply to your email.",
      });
    } catch {
      setStatus({
        kind: "err",
        text: `Network error sending message. Email ${supportEmail} directly.`,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#11131C]">
      <Navbar />
      <main className="flex-1 py-14 sm:py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <Reveal className="max-w-2xl space-y-2">
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-[#11131C]">
              Contact TekVotes
            </h1>
            <p className="text-sm sm:text-base text-[#575B70]">
              Reach our operations desk for event onboarding, payout inquiries,
              or help verifying a vote, ticket, or Mobile Money debit reference.
            </p>
          </Reveal>

          <Reveal delayMs={60}>
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              {/* Contact Channels Ledger */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E0D8] divide-y divide-[#E2E0D8]">
                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#0D8A5B] font-heading font-bold text-sm">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Receipt &amp; Pass Lookup</span>
                  </div>
                  <p className="text-xs text-[#575B70] leading-relaxed">
                    Check any{" "}
                    <span className="font-mono font-semibold text-[#11131C]">
                      TV-...
                    </span>{" "}
                    vote or{" "}
                    <span className="font-mono font-semibold text-[#11131C]">
                      TT-...
                    </span>{" "}
                    ticket immediately without waiting for a reply.
                  </p>
                  <Link
                    href="/verify"
                    className="inline-block text-xs font-bold text-[#2E269E] hover:underline pt-1"
                  >
                    Open Receipt Verifier →
                  </Link>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#2E269E] font-heading font-bold text-sm">
                    <Mail className="w-4 h-4" />
                    <span>Support Email</span>
                  </div>
                  <p className="text-xs text-[#575B70]">
                    Organiser onboarding and settlement desk.
                  </p>
                  <a
                    href={`mailto:${supportEmail}`}
                    className="block font-mono text-xs font-bold text-[#11131C] hover:text-[#2E269E] pt-1"
                  >
                    {supportEmail}
                  </a>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#A36E0A] font-heading font-bold text-sm">
                    <MapPin className="w-4 h-4" />
                    <span>Operations</span>
                  </div>
                  <p className="text-xs text-[#575B70] leading-relaxed">
                    {supportAddress}
                  </p>
                </div>

                <div className="p-5 space-y-2 bg-[#F7F6F2]/70">
                  <p className="font-heading font-bold text-xs uppercase tracking-wider text-[#11131C]">
                    MoMo Debit / Receipt Trace
                  </p>
                  <p className="text-xs text-[#575B70] leading-relaxed">
                    Debited after a network timeout? First check{" "}
                    <Link href="/verify" className="font-semibold text-[#2E269E] hover:underline">
                      /verify
                    </Link>{" "}
                    with your <span className="font-mono text-[#11131C]">TV-...</span> or{" "}
                    <span className="font-mono text-[#11131C]">TT-...</span> code. If still unresolved, include that reference plus your{" "}
                    <strong className="text-[#11131C]">MoMo Transaction ID</strong> in the form so we can trace it with Paystack.
                  </p>
                  <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold text-[#2E269E]">
                    <Link href="/terms" className="hover:underline">
                      Terms &amp; Reversals
                    </Link>
                    <span className="text-[#D5D2C8]">•</span>
                    <Link href="/privacy" className="hover:underline">
                      Privacy (Act 843)
                    </Link>
                  </div>
                </div>
              </div>

              {/* Support Form */}
              <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E0D8] p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-heading font-bold text-xl text-[#11131C]">
                    Send a message
                  </h2>
                  <p className="text-xs text-[#575B70] mt-1">
                    Include your event name or reference code (
                    <span className="font-mono">TV-...</span> /{" "}
                    <span className="font-mono">TT-...</span>) so we can pull up
                    the record right away.
                  </p>
                </div>

                {status ? (
                  <div
                    className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      status.kind === "ok"
                        ? "bg-[#E6F6EF] border-[#0D8A5B]/30 text-[#0D8A5B]"
                        : "bg-red-50 border-red-200 text-[#C43232]"
                    }`}
                  >
                    {status.kind === "ok" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{status.text}</span>
                  </div>
                ) : null}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="contact_company_url">Company URL</label>
                    <input
                      id="contact_company_url"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={websiteTrap}
                      onChange={(e) => setWebsiteTrap(e.target.value)}
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ama Serwaa"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ama@example.com"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                      Subject *
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Event onboarding, receipt check, or payout question"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131C] mb-1.5">
                      Message *
                    </label>
                    <textarea
                      rows={4}
                      required
                      minLength={10}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe what you need help with and include any TV-... or TT-... reference..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sending ? "Sending..." : "Send Message"}</span>
                  </button>
                </form>
              </div>
            </div>
          </Reveal>
        </div>
      </main>
    </div>
  );
}
