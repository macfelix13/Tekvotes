"use client";

import { useState } from "react";
import Link from "next/link";
import { Vote, Loader2, AlertCircle, ArrowRight } from "lucide-react";
import {
  VotingDrawer,
  type Contestant,
  type VotePackageOption,
} from "@/components/voting/VotingDrawer";

interface NomineeLookupMatch {
  categoryEntryId: string;
  code: string;
  name: string;
  photo: string | null;
  eventId: string;
  eventSlug: string;
  eventName: string;
  categoryName: string;
  unitPriceGhs: number;
  votes: number;
  votingOpen: boolean;
  packages: VotePackageOption[];
}

export function HeroQuickVote() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [multiMatches, setMultiMatches] = useState<NomineeLookupMatch[]>([]);
  const [activeMatch, setActiveMatch] = useState<NomineeLookupMatch | null>(null);

  const openMatch = (m: NomineeLookupMatch) => {
    if (!m.votingOpen) {
      setErrorMsg(
        `Voting for ${m.name} (${m.code}) in "${m.eventName}" is currently closed.`,
      );
      return;
    }
    setMultiMatches([]);
    setErrorMsg("");
    setActiveMatch(m);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;

    setLoading(true);
    setErrorMsg("");
    setMultiMatches([]);

    try {
      const res = await fetch(
        `/api/v1/public/nominee-lookup?code=${encodeURIComponent(cleaned)}`,
        { cache: "no-store" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.message || "Could not look up that nominee code.");
        return;
      }

      const matches = (data?.matches ?? []) as NomineeLookupMatch[];
      if (matches.length === 0) {
        setErrorMsg(`No active nominee found with code "${cleaned}".`);
        return;
      }

      if (matches.length === 1) {
        openMatch(matches[0]);
        return;
      }

      const openOnly = matches.filter((m) => m.votingOpen);
      if (openOnly.length === 1) {
        openMatch(openOnly[0]);
        return;
      }

      setMultiMatches(matches);
    } catch {
      setErrorMsg("Network error looking up nominee code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const drawerContestant: Contestant | null = activeMatch
    ? {
        id: activeMatch.categoryEntryId,
        name: activeMatch.name,
        code: activeMatch.code,
        photo: activeMatch.photo,
        categoryName: activeMatch.categoryName,
        votes: activeMatch.votes,
      }
    : null;

  return (
    <>
      <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 sm:p-4 space-y-2.5 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#EAB338]">
          <span className="inline-flex items-center gap-1.5">
            <Vote className="w-3.5 h-3.5" /> Quick Vote by Nominee Code
          </span>
          <span className="text-white/60 font-normal normal-case">
            Instant MoMo &amp; Card checkout
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (errorMsg) setErrorMsg("");
            }}
            placeholder="Enter nominee code (e.g. ROY-01)"
            aria-label="Enter nominee voting code"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white text-[#11131C] placeholder-[#575B70] font-mono text-sm font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#EAB338]"
          />
          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="px-5 py-2.5 rounded-xl bg-[#EAB338] text-[#11131C] font-bold text-sm hover:bg-[#D49C1F] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Vote className="w-4 h-4" />
            )}
            <span>{loading ? "Finding..." : "Vote Now"}</span>
          </button>
        </form>

        {errorMsg ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FCA5A5] bg-[#C43232]/20 border border-[#C43232]/40 rounded-xl px-3 py-2">
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </span>
            <Link
              href={`/competitions?q=${encodeURIComponent(code.trim())}`}
              className="inline-flex items-center gap-1 font-bold text-[#EAB338] hover:underline shrink-0"
            >
              Browse Events <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        ) : null}

        {multiMatches.length > 1 ? (
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] text-white/80 font-semibold">
              Multiple entries found for {code.trim().toUpperCase()} — select one to vote:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {multiMatches.map((m) => (
                <button
                  key={m.categoryEntryId}
                  type="button"
                  onClick={() => openMatch(m)}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-[#EAB338] hover:text-[#11131C] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {m.name} · {m.eventName} ({m.categoryName})
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {activeMatch && drawerContestant ? (
        <VotingDrawer
          contestant={drawerContestant}
          eventName={activeMatch.eventName}
          unitPriceGhs={activeMatch.unitPriceGhs}
          packages={activeMatch.packages}
          onClose={() => setActiveMatch(null)}
        />
      ) : null}
    </>
  );
}
