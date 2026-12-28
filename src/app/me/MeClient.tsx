"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { PushNotificationToggle } from "@/components/pwa/PushNotificationToggle";
import type {
  VoterHistoryTicketItem,
  VoterHistoryVoteItem,
} from "@/app/api/v1/public/history/route";
import {
  loadFavouriteContestants,
  removeFavouriteContestant,
  subscribeFavouritesChanged,
  type SavedFavouriteContestant,
} from "@/lib/favourites";
import {
  Search,
  Ticket,
  Flame,
  Heart,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  QrCode,
  Calendar,
  MapPin,
  Trash2,
  Lock,
} from "lucide-react";

const fmtMoney = (minor: number, currency = "GHS") =>
  `${currency} ${(minor / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDate = (iso: string | null) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

function StatusBadge({ status }: { status: string }) {
  const ok = status === "credited" || status === "paid" || status === "valid";
  const pending = status === "pending" || status === "payment_initiated";
  const checkedIn = status === "checked_in";
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E6F6EF] text-[#0D8A5B]">
        <CheckCircle2 className="w-3 h-3" /> {status.replace("_", " ")}
      </span>
    );
  }
  if (checkedIn) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECEBFF] text-[#2E269E]">
        <CheckCircle2 className="w-3 h-3" /> Checked In
      </span>
    );
  }
  if (pending) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF5E2] text-[#A36E0A]">
        <Clock className="w-3 h-3" /> {status.replace("_", " ")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
      {status.replace("_", " ")}
    </span>
  );
}

export function MeClient({
  signedInEmail,
  initialTab = "tickets",
}: {
  signedInEmail: string | null;
  initialTab?: "tickets" | "votes" | "favourites";
}) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"tickets" | "votes" | "favourites">(initialTab);
  const [loading, setLoading] = useState(Boolean(signedInEmail));
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [matchedBy, setMatchedBy] = useState<"phone" | "email" | "account" | null>(null);
  const [votes, setVotes] = useState<VoterHistoryVoteItem[]>([]);
  const [tickets, setTickets] = useState<VoterHistoryTicketItem[]>([]);
  const [favourites, setFavourites] = useState<SavedFavouriteContestant[]>([]);

  const runLookup = useCallback(async (lookupValue?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/public/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: lookupValue ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unable to look up history.");
      }
      setVotes(data.votes ?? []);
      setTickets(data.tickets ?? []);
      setMatchedBy(data.matchedBy ?? null);
      setHasSearched(true);
      if ((data.tickets?.length ?? 0) === 0 && (data.votes?.length ?? 0) > 0) {
        setActiveTab("votes");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const syncFavs = () => setFavourites(loadFavouriteContestants());
    syncFavs();
    return subscribeFavouritesChanged(syncFavs);
  }, []);

  useEffect(() => {
    if (!signedInEmail) return;
    let cancelled = false;
    fetch("/api/v1/public/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "" }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Unable to look up history.");
        if (cancelled) return;
        setVotes(data.votes ?? []);
        setTickets(data.tickets ?? []);
        setMatchedBy(data.matchedBy ?? null);
        setHasSearched(true);
        if (
          initialTab === "tickets" &&
          (data.tickets?.length ?? 0) === 0 &&
          (data.votes?.length ?? 0) > 0
        ) {
          setActiveTab("votes");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Lookup failed.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [signedInEmail, initialTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(query);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <section className="bg-[#11131C] text-white py-12 sm:py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-2">
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-white">
              My Votes, Tickets &amp; Favourites
            </h1>
            <p className="text-sm text-[#C9CBD6] max-w-2xl">
              Enter the mobile number or email address you used at checkout to retrieve your{" "}
              <span className="font-mono text-[#EAB338]">TV-...</span> voting receipts and{" "}
              <span className="font-mono text-[#EAB338]">TT-...</span> event passes.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2 shadow-xl max-w-2xl"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#575B70] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Mobile (024...) or email address"
                className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-[#11131C] placeholder:text-[#575B70] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-6 py-3 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? "Searching..." : "Find My History"}</span>
            </button>
          </form>

          {signedInEmail ? (
            <p className="text-xs text-white/65">
              Signed in as <strong className="text-white">{signedInEmail}</strong> — showing orders linked to your account, or search any phone/email above.
            </p>
          ) : null}
        </div>
      </section>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <PushNotificationToggle />

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E0D8] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("tickets")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === "tickets"
                ? "bg-[#2E269E] text-white shadow-xs"
                : "bg-white text-[#575B70] border border-[#E2E0D8] hover:text-[#11131C]"
            }`}
          >
            <Ticket className="w-4 h-4" />
            <span>Tickets ({tickets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("votes")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === "votes"
                ? "bg-[#2E269E] text-white shadow-xs"
                : "bg-white text-[#575B70] border border-[#E2E0D8] hover:text-[#11131C]"
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Voting Receipts ({votes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("favourites")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === "favourites"
                ? "bg-[#2E269E] text-white shadow-xs"
                : "bg-white text-[#575B70] border border-[#E2E0D8] hover:text-[#11131C]"
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>Saved Favourites ({favourites.length})</span>
          </button>
        </div>

        {/* Tickets Tab */}
        {activeTab === "tickets" && (
          <section className="space-y-4">
            {!hasSearched && !loading ? (
              <div className="bg-white rounded-2xl p-8 border border-[#E2E0D8] text-center space-y-2">
                <Ticket className="w-10 h-10 text-[#2E269E] mx-auto opacity-80" />
                <h2 className="font-heading font-bold text-lg text-[#11131C]">
                  Look up your event passes
                </h2>
                <p className="text-sm text-[#575B70] max-w-md mx-auto">
                  Enter your mobile number or email above to view all{" "}
                  <span className="font-mono font-semibold">TT-...</span> ticket orders and QR passes.
                </p>
              </div>
            ) : tickets.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-[#E2E0D8] text-center space-y-3">
                <p className="text-sm text-[#575B70]">
                  No ticket orders found{matchedBy ? ` for that ${matchedBy}` : ""}.
                </p>
                <Link
                  href="/tickets"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                >
                  Browse Ticketed Events
                </Link>
              </div>
            ) : (
              tickets.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E2E0D8] shadow-xs space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2E269E] bg-[#ECEBFF] px-2.5 py-1 rounded-lg">
                          {t.reference}
                        </span>
                        <StatusBadge status={t.status} />
                      </div>
                      <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
                        {t.eventName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#575B70]">
                        <span>
                          Tier: <strong className="text-[#11131C]">{t.tierName}</strong> × {t.quantity}
                        </span>
                        {t.venue ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> {t.venue}
                          </span>
                        ) : null}
                        {t.eventDate ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> {fmtDate(t.eventDate)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="sm:text-right space-y-1.5">
                      <div className="font-heading font-extrabold text-lg text-[#11131C]">
                        {fmtMoney(t.totalAmountMinor, t.currency)}
                      </div>
                      <div className="text-[11px] text-[#575B70]">
                        Ordered {fmtDate(t.createdAt)}
                      </div>
                      {t.passesLocked ? (
                        <Link
                          href="/auth/login?redirectTo=/me"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Sign in to reveal QR pass</span>
                        </Link>
                      ) : (
                        <Link
                          href={`/verify?ref=${encodeURIComponent(t.reference)}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
                        >
                          <span>View Pass &amp; Receipt</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {t.passes.length > 0 && (
                    <div className="pt-3 border-t border-[#E2E0D8]/80 grid sm:grid-cols-2 gap-2.5">
                      {t.passes.map((p) => {
                        const isInaccessible = p.status !== "valid";
                        const maskedCode =
                          p.ticketCode.length > 6
                            ? `${p.ticketCode.slice(0, 3)}••••••${p.ticketCode.slice(-2)}`
                            : "••••••";

                        return (
                          <div
                            key={p.id}
                            className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${
                              isInaccessible
                                ? "bg-[#ECEAE2]/70 border-[#D5D2C8] opacity-75"
                                : "bg-[#F7F6F2] border-[#E2E0D8]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div
                                className={`font-mono text-xs font-bold truncate ${
                                  isInaccessible
                                    ? "line-through text-[#575B70] select-none"
                                    : "text-[#11131C]"
                                }`}
                              >
                                {isInaccessible ? maskedCode : p.ticketCode}
                              </div>
                              <div className="text-[11px] text-[#575B70] truncate">{p.holderName}</div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <StatusBadge status={p.status} />
                              {t.passesLocked || isInaccessible ? (
                                <span
                                  title={
                                    isInaccessible
                                      ? p.status === "checked_in"
                                        ? "Pass already scanned and used"
                                        : "Pass cancelled"
                                      : "Sign in to unlock QR code"
                                  }
                                  className="p-1.5 rounded-lg bg-white border border-[#E2E0D8] text-[#575B70]"
                                >
                                  <Lock className="w-4 h-4" />
                                </span>
                              ) : (
                                <a
                                  href={`/api/v1/tickets/qr?code=${encodeURIComponent(p.ticketCode)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Open QR Code"
                                  className="p-1.5 rounded-lg bg-white border border-[#E2E0D8] text-[#2E269E] hover:bg-[#ECEBFF]"
                                >
                                  <QrCode className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {/* Votes Tab */}
        {activeTab === "votes" && (
          <section className="space-y-4">
            {!hasSearched && !loading ? (
              <div className="bg-white rounded-2xl p-8 border border-[#E2E0D8] text-center space-y-2">
                <Flame className="w-10 h-10 text-[#2E269E] mx-auto opacity-80" />
                <h2 className="font-heading font-bold text-lg text-[#11131C]">
                  Look up your voting receipts
                </h2>
                <p className="text-sm text-[#575B70] max-w-md mx-auto">
                  Enter your mobile number or email above to view all{" "}
                  <span className="font-mono font-semibold">TV-...</span> vote orders and audit receipts.
                </p>
              </div>
            ) : votes.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-[#E2E0D8] text-center space-y-3">
                <p className="text-sm text-[#575B70]">
                  No voting receipts found{matchedBy ? ` for that ${matchedBy}` : ""}.
                </p>
                <Link
                  href="/competitions"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                >
                  Explore Competitions
                </Link>
              </div>
            ) : (
              <div className="grid gap-4">
                {votes.map((v) => (
                  <div
                    key={v.id}
                    className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E2E0D8] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2E269E] bg-[#ECEBFF] px-2.5 py-1 rounded-lg">
                          {v.reference}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <h3 className="font-heading font-extrabold text-lg text-[#11131C]">
                        {v.contestantName}{" "}
                        <span className="font-mono text-xs font-bold text-[#575B70]">
                          ({v.contestantCode})
                        </span>
                      </h3>
                      <p className="text-xs text-[#575B70]">
                        {v.eventName} · <strong className="text-[#11131C]">{v.categoryName}</strong>
                      </p>
                    </div>
                    <div className="sm:text-right space-y-1.5">
                      <div className="font-heading font-extrabold text-lg text-[#11131C]">
                        {v.votes.toLocaleString()} {v.votes === 1 ? "vote" : "votes"} ·{" "}
                        {fmtMoney(v.totalAmountMinor, v.currency)}
                      </div>
                      <div className="text-[11px] text-[#575B70]">{fmtDate(v.createdAt)}</div>
                      <Link
                        href={`/verify?ref=${encodeURIComponent(v.reference)}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
                      >
                        <span>Verify Audit Receipt</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Saved Favourites Tab */}
        {activeTab === "favourites" && (
          <section className="space-y-4">
            {favourites.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-[#E2E0D8] text-center space-y-3">
                <Heart className="w-10 h-10 text-rose-400 mx-auto" />
                <h2 className="font-heading font-bold text-lg text-[#11131C]">
                  No saved favourites yet
                </h2>
                <p className="text-sm text-[#575B70] max-w-md mx-auto">
                  Tap the heart icon on any contestant card in a competition to bookmark them here for quick voting.
                </p>
                <Link
                  href="/competitions"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                >
                  Browse Competitions
                </Link>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {favourites.map((fav) => (
                  <div
                    key={fav.categoryEntryId}
                    className="bg-white rounded-2xl p-4 border border-[#E2E0D8] shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-[#11131C] overflow-hidden flex items-center justify-center shrink-0">
                        {fav.photoUrl ? (
                          <img
                            src={fav.photoUrl}
                            alt={fav.name}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="font-heading font-bold text-sm text-white">
                            {fav.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#2E269E]">
                          {fav.code}
                        </span>
                        <h3 className="font-heading font-bold text-sm text-[#11131C] truncate">
                          {fav.name}
                        </h3>
                        <p className="text-[11px] text-[#575B70] truncate">
                          {fav.eventName} · {fav.categoryName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#E2E0D8]/80">
                      <Link
                        href={`/competitions/${fav.eventSlug}?code=${encodeURIComponent(fav.code)}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                      >
                        <Flame className="w-3.5 h-3.5 fill-[#EAB338] text-[#EAB338]" />
                        <span>Vote</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setFavourites(removeFavouriteContestant(fav.categoryEntryId))}
                        aria-label={`Remove ${fav.name} from favourites`}
                        className="p-2 rounded-xl border border-[#E2E0D8] text-[#575B70] hover:text-red-600 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
