"use client";

import { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { VotingDrawer } from "@/components/voting/VotingDrawer";
import type { ContestantTrackerDetail } from "@/lib/public-events";
import {
  ArrowLeft,
  Flame,
  Lock,
  Share2,
  Check,
  Trophy,
  BarChart3,
  Building2,
  ExternalLink,
  User,
  Download,
  Image as ImageIcon,
  X,
  Loader2,
} from "lucide-react";

export function ContestantTrackerClient({ tracker }: { tracker: ContestantTrackerDetail }) {
  const [votingOpen, setVotingOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const [sharingPoster, setSharingPoster] = useState(false);
  const [copied, setCopied] = useState(false);

  const { event, category, contestant } = tracker;
  const posterUrl = `/api/v1/public/poster?event=${encodeURIComponent(event.slug)}&code=${encodeURIComponent(
    contestant.code
  )}`;
  const posterDownloadUrl = `${posterUrl}&download=1`;
  const sharePct =
    contestant.votes != null && contestant.totalCategoryVotes && contestant.totalCategoryVotes > 0
      ? ((contestant.votes / contestant.totalCategoryVotes) * 100).toFixed(1)
      : "0.0";

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/competitions/${event.slug}/contestants/${encodeURIComponent(
      contestant.code
    )}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Vote for ${contestant.name} (${contestant.code})`,
          text: `Support ${contestant.name} in ${event.name}!`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSharePosterFile = async () => {
    setSharingPoster(true);
    try {
      const res = await fetch(posterUrl);
      if (!res.ok) throw new Error("Poster unavailable");
      const blob = await res.blob();
      const fileName = `vote-${contestant.code}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      const voteUrl = `${window.location.origin}/competitions/${event.slug}?code=${encodeURIComponent(
        contestant.code
      )}`;

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `Vote for ${contestant.name} (${contestant.code})`,
          text: `Support ${contestant.name} in ${event.name}! Vote here: ${voteUrl}`,
          files: [file],
        });
        return;
      }

      // Fallback: trigger direct download on desktop browsers
      const a = document.createElement("a");
      a.href = posterDownloadUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // Ignore user-cancelled share dialog
    } finally {
      setSharingPoster(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={`/competitions/${event.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to {event.name}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPosterLoaded(false);
                  setPosterOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FDF5E2] border border-[#EAB338]/40 text-xs font-bold text-[#A36E0A] hover:bg-[#FCE8B2] cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Campaign Poster</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:border-[#2E269E] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#0D8A5B]" /> : <Share2 className="w-3.5 h-3.5 text-[#2E269E]" />}
                <span>{copied ? "Tracker Link Copied!" : "Share Link"}</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E0D8] shadow-lg overflow-hidden grid md:grid-cols-12 animate-hero-in">
            <div className="md:col-span-5 bg-[#11131C] relative aspect-[3/4] md:aspect-auto min-h-[280px]">
              {contestant.photoUrl ? (
                <img
                  src={contestant.photoUrl}
                  alt={contestant.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white/70">
                  <User className="w-16 h-16" />
                </div>
              )}
              <span className="absolute top-4 left-4 font-mono font-bold text-xs bg-[#11131C]/85 text-white px-3 py-1.5 rounded-lg border border-white/20">
                Code: {contestant.code}
              </span>
            </div>

            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
                    {category.name}
                  </span>
                  <span className="text-xs text-[#575B70] inline-flex items-center gap-1">
                    · <Building2 className="w-3.5 h-3.5" /> {event.organizerName}
                  </span>
                </div>

                <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
                  {contestant.name}
                </h1>

                {contestant.bio ? (
                  <p className="text-sm text-[#575B70] leading-relaxed">{contestant.bio}</p>
                ) : null}

                {contestant.socials.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {contestant.socials.map((s) => (
                      <a
                        key={s.platform}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-xs font-semibold text-[#11131C] hover:border-[#2E269E] capitalize"
                      >
                        {s.platform} <ExternalLink className="w-3 h-3 text-[#575B70]" />
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Nominee / Contestant Vote Tracker Card */}
              <div className="p-5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E] flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" /> Contestant Vote Tracker
                  </span>
                  <span className="text-xs font-semibold text-[#575B70]">
                    GHS {(category.unitPriceMinor / 100).toFixed(2)} / vote
                  </span>
                </div>

                {category.contestantResultsVisible ? (
                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <div className="bg-white p-3 rounded-xl border border-[#E2E0D8]">
                      <span className="text-[11px] text-[#575B70] block">Total Votes</span>
                      <span className="font-heading font-extrabold text-xl text-[#2E269E]">
                        {(contestant.votes ?? 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-[#E2E0D8]">
                      <span className="text-[11px] text-[#575B70] block">Current Rank</span>
                      <span className="font-heading font-extrabold text-xl text-[#11131C] inline-flex items-center gap-1">
                        <Trophy className="w-4 h-4 text-[#EAB338]" />
                        {contestant.rank ? `#${contestant.rank}` : "—"}
                        <span className="text-xs font-normal text-[#575B70]">
                          /{contestant.totalContestantsInCategory}
                        </span>
                      </span>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-[#E2E0D8]">
                      <span className="text-[11px] text-[#575B70] block">Category Share</span>
                      <span className="font-heading font-extrabold text-xl text-[#0D8A5B]">
                        {sharePct}%
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-white border border-[#E2E0D8] flex items-center gap-2.5 text-xs text-[#575B70]">
                    <Lock className="w-4 h-4 text-[#A36E0A] shrink-0" />
                    <span>
                      Live vote counts and rankings are currently hidden for nominees by the event organizer.
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {event.votingOpen ? (
                  <button
                    type="button"
                    onClick={() => setVotingOpen(true)}
                    className="w-full py-3.5 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Flame className="w-4 h-4 fill-[#EAB338] text-[#EAB338]" />
                    <span>Vote for {contestant.name}</span>
                  </button>
                ) : (
                  <div className="w-full py-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#575B70] font-semibold text-sm inline-flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4" />
                    <span>Voting is currently {event.votingStatus === "closed" ? "closed" : "not open yet"}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setPosterLoaded(false);
                    setPosterOpen(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C] font-bold text-xs hover:border-[#2E269E] hover:text-[#2E269E] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 text-[#A36E0A]" />
                  <span>Download 1080×1350 Campaign Poster (WhatsApp / IG)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {posterOpen && (
        <div className="fixed inset-0 z-50 bg-[#11131C]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-[#E2E0D8] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E0D8]">
              <div>
                <h2 className="font-heading font-bold text-base text-[#11131C]">
                  Campaign Voting Poster
                </h2>
                <p className="text-[11px] text-[#575B70]">
                  1080×1350 px · Ready for WhatsApp Status &amp; Instagram
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPosterOpen(false)}
                aria-label="Close poster preview"
                className="p-2 rounded-lg hover:bg-[#F7F6F2] text-[#575B70] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-[#F7F6F2] flex flex-col items-center gap-4">
              <div className="relative w-full max-w-[300px] aspect-[4/5] rounded-xl overflow-hidden border border-[#E2E0D8] bg-[#11131C] flex items-center justify-center">
                {!posterLoaded ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-[#C9CBD6]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#EAB338]" />
                    <span>Rendering 1080×1350 poster...</span>
                  </div>
                ) : null}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl}
                  alt={`Vote for ${contestant.name} (${contestant.code})`}
                  onLoad={() => setPosterLoaded(true)}
                  className={`w-full h-full object-contain transition-opacity duration-300 ${
                    posterLoaded ? "opacity-100" : "opacity-0 absolute"
                  }`}
                />
              </div>

              <div className="w-full grid grid-cols-2 gap-2.5">
                <a
                  href={posterDownloadUrl}
                  download={`vote-${contestant.code}.png`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PNG</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleSharePosterFile()}
                  disabled={sharingPoster}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#11131C] text-white text-xs font-bold hover:bg-[#272A3A] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {sharingPoster ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4 text-[#EAB338]" />
                  )}
                  <span>{sharingPoster ? "Preparing..." : "Share Image"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {votingOpen && (
        <VotingDrawer
          contestant={{
            id: contestant.id,
            name: contestant.name,
            code: contestant.code,
            photo: contestant.photoUrl,
            categoryName: category.name,
            votes: contestant.votes ?? 0,
          }}
          eventName={event.name}
          unitPriceGhs={category.unitPriceMinor / 100}
          packages={category.packages}
          onClose={() => setVotingOpen(false)}
          onSuccess={() => setVotingOpen(false)}
        />
      )}
    </div>
  );
}
