"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogOut,
  Lock,
  UserPlus,
} from "lucide-react";

interface InvitationPreview {
  id: string;
  organizationId: string;
  organizationName: string;
  invitedEmail: string;
  existingAccount: boolean;
  roleKey: string;
  roleName: string;
  eventName: string | null;
  eventCode: string | null;
  contestantName: string | null;
  contestantCode: string | null;
  expiresAt: string;
  status: "pending" | "accepted" | "revoked" | "expired";
}

export function InviteAcceptClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") ?? "").trim();

  const [loading, setLoading] = useState(Boolean(token));
  const [invitation, setInvitation] = useState<InvitationPreview | null>(null);
  const [viewerEmail, setViewerEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState(token ? "" : "Missing invitation token in URL.");

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;

    let active = true;
    fetch(`/api/v1/invitations/accept?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !data?.invitation) {
          setErrorMsg(data?.message || "Invitation not found or invalid.");
          return;
        }
        setInvitation(data.invitation as InvitationPreview);
        setViewerEmail(data.viewer?.email ? String(data.viewer.email) : null);
      })
      .catch(() => {
        if (active) setErrorMsg("Network error loading invitation.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleAcceptSignedIn = async () => {
    if (!invitation) return;
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/v1/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.message || "Could not accept invitation.");
        return;
      }
      router.push(`/org?orgId=${encodeURIComponent(invitation.organizationId)}`);
      router.refresh();
    } catch {
      setErrorMsg("Network error accepting invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthAndAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitation || !password) return;
    setSubmitting(true);
    setErrorMsg("");

    try {
      const supabase = createClient();

      if (invitation.existingAccount) {
        const { error: signErr } = await supabase.auth.signInWithPassword({
          email: invitation.invitedEmail,
          password,
        });
        if (signErr) {
          setErrorMsg(signErr.message);
          return;
        }

        const res = await fetch("/api/v1/invitations/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(data?.message || "Could not accept invitation.");
          return;
        }
      } else {
        const res = await fetch("/api/v1/invitations/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            fullName: fullName.trim(),
            password,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(data?.message || "Could not create account and accept invitation.");
          return;
        }

        await supabase.auth.signInWithPassword({
          email: invitation.invitedEmail,
          password,
        });
      }

      router.push(`/org?orgId=${encodeURIComponent(invitation.organizationId)}`);
      router.refresh();
    } catch {
      setErrorMsg("Network error completing invitation acceptance.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => null);
    setViewerEmail(null);
    router.refresh();
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#D9DBEA] shadow-xl max-w-md w-full text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#4B35E0] mx-auto" />
        <p className="text-sm font-semibold text-[#0E1030]">Verifying invitation...</p>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#D13A3A]/30 shadow-xl max-w-md w-full text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[#D13A3A] mx-auto" />
        <h1 className="font-heading font-extrabold text-xl text-[#0E1030]">
          Invitation Unavailable
        </h1>
        <p className="text-sm text-[#5B5F85]">{errorMsg || "Invalid invitation link."}</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-xl bg-[#4B35E0] text-white text-xs font-bold hover:bg-[#3B28B8]"
        >
          Return Home
        </Link>
      </div>
    );
  }

  const emailMatches =
    viewerEmail && viewerEmail.toLowerCase() === invitation.invitedEmail.toLowerCase();

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#D9DBEA] shadow-xl max-w-md w-full space-y-5">
      <div className="text-center space-y-1.5">
        <div className="w-12 h-12 rounded-2xl bg-[#E8E5FD] text-[#4B35E0] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#4B35E0] block">
          TekVotes Team Delegation
        </span>
        <h1 className="font-heading font-extrabold text-2xl text-[#0E1030]">
          Join {invitation.organizationName}
        </h1>
      </div>

      <div className="p-4 rounded-2xl bg-[#F6F7FC] border border-[#D9DBEA] space-y-2 text-xs">
        <div className="flex justify-between">
          <span className="text-[#5B5F85]">Invited Email</span>
          <strong className="text-[#0E1030]">{invitation.invitedEmail}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-[#5B5F85]">Assigned Role</span>
          <strong className="text-[#4B35E0]">{invitation.roleName}</strong>
        </div>
        {invitation.eventName ? (
          <div className="flex justify-between">
            <span className="text-[#5B5F85]">Scoped Event</span>
            <strong className="text-[#0E1030]">{invitation.eventName}</strong>
          </div>
        ) : null}
        {invitation.contestantName ? (
          <div className="flex justify-between">
            <span className="text-[#5B5F85]">Assigned Nominee</span>
            <strong className="text-[#0F9D6B]">
              {invitation.contestantName} ({invitation.contestantCode})
            </strong>
          </div>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-xl bg-[#FDECEC] border border-[#D13A3A]/30 text-xs font-semibold text-[#D13A3A]">
          {errorMsg}
        </div>
      ) : null}

      {invitation.status !== "pending" ? (
        <div className="p-4 rounded-2xl bg-[#FDF3D6] border border-[#C77700]/30 text-center space-y-3 text-xs">
          <p className="font-bold text-[#C77700]">
            This invitation is {invitation.status.toUpperCase()}.
          </p>
          <Link
            href="/org"
            className="inline-block px-5 py-2.5 rounded-xl bg-[#4B35E0] text-white font-bold hover:bg-[#3B28B8]"
          >
            Go to Workspace
          </Link>
        </div>
      ) : emailMatches ? (
        <div className="space-y-3">
          <p className="text-xs text-[#5B5F85] text-center">
            Signed in as <strong>{viewerEmail}</strong>.
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleAcceptSignedIn()}
            className="w-full py-3.5 rounded-xl bg-[#0F9D6B] text-white font-bold text-sm hover:bg-[#0C8258] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{submitting ? "Accepting..." : "Accept Invitation & Open Portal"}</span>
          </button>
        </div>
      ) : viewerEmail ? (
        <div className="space-y-3 text-xs text-center">
          <p className="text-[#5B5F85]">
            You are currently signed in as <strong>{viewerEmail}</strong>, but this invite was sent to{" "}
            <strong>{invitation.invitedEmail}</strong>.
          </p>
          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            className="w-full py-3 rounded-xl border border-[#D9DBEA] bg-[#F6F7FC] text-[#0E1030] font-bold hover:border-[#4B35E0] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out &amp; Continue as {invitation.invitedEmail}</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleAuthAndAccept} className="space-y-3.5 text-xs">
          {!invitation.existingAccount ? (
            <div>
              <label className="block font-bold uppercase text-[#5B5F85] mb-1">
                Your Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kofi Boateng"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-sm text-[#0E1030]"
              />
            </div>
          ) : null}

          <div>
            <label className="block font-bold uppercase text-[#5B5F85] mb-1">
              {invitation.existingAccount
                ? "Enter Your TekVotes Password *"
                : "Create Password (8+ characters) *"}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] text-sm text-[#0E1030]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || password.length < 8}
            className="w-full py-3.5 rounded-xl bg-[#4B35E0] text-white font-bold text-sm hover:bg-[#3B28B8] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : invitation.existingAccount ? (
              <Lock className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? "Activating Access..."
                : invitation.existingAccount
                ? "Sign In & Accept Invitation"
                : "Create Account & Accept Invitation"}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
