"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { VenueMapCard } from "@/components/maps/VenueMapCard";
import { Reveal } from "@/components/ui/Reveal";
import { NominationFormCard } from "@/components/nominations/NominationFormCard";
import {
  VotingDrawer,
  type Contestant,
} from "@/components/voting/VotingDrawer";
import type {
  PublicEventDetail,
  PublicCategoryEntry,
  PublicEventGalleryPhoto,
} from "@/lib/public-events";
import {
  loadFavouriteContestants,
  subscribeFavouritesChanged,
  toggleFavouriteContestant,
} from "@/lib/favourites";
import {
  Building2,
  Calendar,
  Trophy,
  Search,
  Flame,
  BarChart3,
  Users,
  Lock,
  Share2,
  UserPlus,
  Check,
  Info,
  Images,
  MapPin,
  ShieldCheck,
  X,
  Heart,
} from "lucide-react";

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const formatDate = (iso: string | null, fallback = "TBA") =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Accra",
      })
    : fallback;

const formatDateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Accra",
      })
    : null;

function formatDurationBadge(event: PublicEventDetail): string {
  const opens = formatDateTime(event.opensAt);
  const closes = formatDateTime(event.closesAt);
  if (event.votingStatus === "closed") {
    return closes ? `Ended ${closes}` : "Voting Closed";
  }
  if (event.votingOpen) {
    return closes ? `Closes ${closes}` : "Live · Open-Ended (TBA Close)";
  }
  if (opens && closes) {
    return `Scheduled: ${opens} – ${closes}`;
  }
  if (opens) {
    return `Opens ${opens}`;
  }
  return "Schedule TBA";
}

function Portrait({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl: string | null;
  className: string;
}) {
  if (photoUrl) {
    return (
      <img src={photoUrl} alt={name} className={`object-cover ${className}`} />
    );
  }
  return (
    <div
      aria-hidden
      className={`bg-[#11131C] text-white font-heading font-bold flex items-center justify-center ${className}`}
    >
      {initials(name)}
    </div>
  );
}

function EventClientWithQuery({ event }: { event: PublicEventDetail }) {
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim() ?? "";
  const tabParam = searchParams.get("tab")?.trim() ?? "";
  const initialTab =
    tabParam === "nominate" && event.nominationsEnabled ? "nominate" : undefined;
  return (
    <EventClientInner
      key={`${code || "default"}-${initialTab || "contestants"}`}
      event={event}
      initialCode={code}
      initialTab={initialTab}
    />
  );
}

export function EventClient({
  event,
  initialCode,
}: {
  event: PublicEventDetail;
  initialCode?: string;
}) {
  if (initialCode !== undefined) {
    return <EventClientInner event={event} initialCode={initialCode} />;
  }
  return (
    <Suspense fallback={<EventClientInner event={event} initialCode="" />}>
      <EventClientWithQuery event={event} />
    </Suspense>
  );
}

function EventClientInner({
  event,
  initialCode,
  initialTab,
}: {
  event: PublicEventDetail;
  initialCode?: string;
  initialTab?: "contestants" | "leaderboard" | "about" | "gallery" | "nominate";
}) {
  const cleanedInitial = initialCode?.trim() ?? "";
  const initialMatch = cleanedInitial
    ? (event.entries.find(
        (e) => e.code.toLowerCase() === cleanedInitial.toLowerCase(),
      ) ?? null)
    : null;

  const [selected, setSelected] = useState<PublicCategoryEntry | null>(
    event.votingOpen && initialMatch ? initialMatch : null,
  );
  const [activeTab, setActiveTab] = useState<
    "contestants" | "leaderboard" | "about" | "gallery" | "nominate"
  >(initialTab ?? "contestants");
  const [searchTerm, setSearchTerm] = useState(cleanedInitial);
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [galleryFilter, setGalleryFilter] = useState<
    "all" | "event" | "contestant"
  >("all");
  const [lightboxPhoto, setLightboxPhoto] =
    useState<PublicEventGalleryPhoto | null>(null);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sync = () => {
      setFavIds(
        new Set(loadFavouriteContestants().map((f) => f.categoryEntryId)),
      );
    };
    sync();
    return subscribeFavouritesChanged(sync);
  }, []);

  const handleToggleFav = (c: PublicCategoryEntry) => {
    const next = toggleFavouriteContestant({
      categoryEntryId: c.id,
      code: c.code,
      name: c.name,
      photoUrl: c.photoUrl,
      categoryName: c.categoryName,
      eventName: event.name,
      eventSlug: event.slug,
    });
    setFavIds(new Set(next.map((f) => f.categoryEntryId)));
  };

  const handleShareContestant = async (c: PublicCategoryEntry) => {
    const shareUrl = `${window.location.origin}/competitions/${event.slug}?code=${encodeURIComponent(c.code)}`;
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: `Vote for ${c.name} (${c.code}) — ${event.name}`,
          text: `Support ${c.name} in ${event.name} on TekVotes!`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fall through to clipboard copy if user cancels native share
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      setCopiedCode(c.id);
      setTimeout(
        () => setCopiedCode((prev) => (prev === c.id ? null : prev)),
        2000,
      );
    }
  };

  const minPrice = event.categories.length
    ? Math.min(...event.categories.map((c) => c.unitPriceMinor))
    : null;

  const filtered = event.entries.filter((e) => {
    const q = searchTerm.toLowerCase();
    const matchesQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.code.toLowerCase().includes(q);
    return (
      matchesQ &&
      (activeCategoryId === "all" || e.categoryId === activeCategoryId)
    );
  });

  const filteredGallery = event.galleryPhotos.filter((g) =>
    galleryFilter === "all" ? true : g.source === galleryFilter,
  );

  const leaderboard = useMemo(
    () =>
      event.categories.map((cat) => {
        const rows = event.entries
          .filter((e) => e.categoryId === cat.id)
          .sort((a, b) => {
            if (a.officialResult && b.officialResult) {
              return a.officialResult.rank - b.officialResult.rank;
            }
            return (
              (b.votes ?? 0) - (a.votes ?? 0) ||
              a.contestantNumber - b.contestantNumber
            );
          });
        const total = rows.reduce((acc, r) => acc + (r.votes ?? 0), 0);
        return { cat, rows, total };
      }),
    [event],
  );

  const drawerContestant: Contestant | null = selected
    ? {
        id: selected.id,
        name: selected.name,
        code: selected.code,
        photo: selected.photoUrl,
        categoryName: selected.categoryName,
        votes: selected.votes ?? 0,
      }
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 pb-20">
        <div className="relative bg-[#11131C] text-white overflow-hidden">
          <div className="absolute inset-0 opacity-35">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                event.bannerUrl ||
                "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"
              }
              alt={event.name}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/80 to-transparent" />
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 relative z-10">
            <div className="max-w-3xl space-y-4 animate-hero-in">
              <div className="flex flex-wrap items-center gap-2">
                {event.votingOpen ? (
                  <span className="px-3 py-1 rounded-full bg-[#E6F6EF] text-[#0D8A5B] text-xs font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#0D8A5B] animate-pulse" />
                    Voting Active
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-[#FDF5E2] text-[#A36E0A] text-xs font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    {event.votingStatus === "closed"
                      ? "Voting Closed"
                      : "Coming Soon"}
                  </span>
                )}
                {event.nominationsEnabled ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab("nominate")}
                    className="px-3 py-1 rounded-full bg-[#EAB338] text-[#11131C] text-xs font-bold flex items-center gap-1.5 hover:bg-[#f2be47] cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Nominations Open
                  </button>
                ) : null}
              </div>

              <h1 className="font-heading font-extrabold text-3xl sm:text-4xl lg:text-5xl text-white leading-tight">
                {event.name}
              </h1>
              {event.description ? (
                <p className="text-white/80 text-sm sm:text-base leading-relaxed">
                  {event.description}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs sm:text-sm text-white/75">
                {event.organizerSlug ? (
                  <Link
                    href={`/organisers/${event.organizerSlug}`}
                    className="flex items-center gap-1.5 hover:text-white transition-colors underline decoration-white/30 underline-offset-4"
                  >
                    <Building2 className="w-4 h-4 text-[#EAB338]" />{" "}
                    {event.organizerName}
                  </Link>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#EAB338]" />{" "}
                    {event.organizerName}
                  </span>
                )}
                {event.venue ? (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#EAB338]" /> {event.venue}
                  </span>
                ) : null}
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#EAB338]" />
                  {formatDurationBadge(event)}
                </span>
                {minPrice != null ? (
                  <span className="flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-[#EAB338]" /> From GHS{" "}
                    {(minPrice / 100).toFixed(2)} / vote
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 relative z-20">
          <div className="bg-white rounded-2xl p-4 border border-[#E2E0D8] shadow-lg flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              {(
                [
                  {
                    id: "contestants",
                    label: `Contestants (${event.entries.length})`,
                    Icon: Users,
                  },
                  { id: "leaderboard", label: "Leaderboard", Icon: BarChart3 },
                  { id: "about", label: "About", Icon: Info },
                  {
                    id: "gallery",
                    label: `Gallery (${event.galleryPhotos.length})`,
                    Icon: Images,
                  },
                  ...(event.nominationsEnabled
                    ? [
                        {
                          id: "nominate" as const,
                          label: "Nominate Someone",
                          Icon: UserPlus,
                        },
                      ]
                    : []),
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === id
                      ? "bg-[#2E269E] text-white shadow-sm"
                      : "bg-[#F7F6F2] text-[#575B70] hover:text-[#11131C]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {activeTab === "contestants" ? (
              <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                {event.categories.length > 1 ? (
                  <select
                    value={activeCategoryId}
                    onChange={(e) => setActiveCategoryId(e.target.value)}
                    aria-label="Filter by category"
                    className="px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                  >
                    <option value="all">All categories</option>
                    {event.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                <div className="w-full sm:w-80 relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search contestant or short code..."
                    aria-label="Search contestant or short code"
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                  />
                  <Search className="w-4 h-4 text-[#575B70] absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {activeTab === "contestants" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
            {filtered.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-12 text-center text-sm text-[#575B70]">
                {event.entries.length === 0
                  ? "No contestants have been published yet."
                  : "No contestants match your search."}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
                {filtered.map((c, idx) => (
                  <Reveal key={c.id} delayMs={Math.min(idx, 7) * 50}>
                    <div className="bg-white rounded-2xl overflow-hidden border border-[#E2E0D8] shadow-sm hover:shadow-2xl transition-all duration-300 flex flex-col group h-full">
                      <div className="relative aspect-[3/4] min-h-[380px] sm:min-h-[420px] w-full bg-[#11131C] overflow-hidden">
                        <Portrait
                          name={c.name}
                          photoUrl={c.photoUrl}
                          className="w-full h-full text-6xl object-top group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/45 to-transparent pointer-events-none" />
                        <span className="absolute top-3.5 left-3.5 font-mono font-bold text-xs bg-[#11131C]/90 text-[#EAB338] px-3 py-1 rounded-lg border border-white/20 shadow-sm">
                          Code: {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleShareContestant(c)}
                          title="Share contestant vote link"
                          className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#11131C]/90 hover:bg-[#2E269E] text-white text-xs font-semibold border border-white/20 transition-colors cursor-pointer shadow-sm"
                        >
                          {copiedCode === c.id ? (
                            <Check className="w-3.5 h-3.5 text-[#0D8A5B]" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedCode === c.id ? "Copied" : "Share"}
                          </span>
                        </button>
                        <div className="absolute bottom-4 left-4 right-4 z-10">
                          <span className="inline-block text-xs font-bold uppercase tracking-wider text-white/95 bg-[#2E269E]/90 px-2.5 py-0.5 rounded-full mb-1.5 shadow-xs">
                            {c.categoryName}
                          </span>
                          <h3
                            style={{ color: "#EAB338" }}
                            className="font-heading font-extrabold text-xl sm:text-2xl leading-tight text-[#EAB338] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
                          >
                            {c.name}
                          </h3>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-heading font-extrabold text-base text-[#11131C]">
                              {c.name}
                            </span>
                            <span className="font-mono text-xs font-bold text-[#2E269E] bg-[#ECEBFF] px-2 py-0.5 rounded-md">
                              {c.code}
                            </span>
                          </div>
                          {c.bio ? (
                            <p className="text-xs text-[#575B70] line-clamp-2 mt-1.5 leading-relaxed">
                              {c.bio}
                            </p>
                          ) : null}
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-[#575B70] pt-2 border-t border-[#E2E0D8]/80">
                            <span>
                              GHS {(c.unitPriceMinor / 100).toFixed(2)} / vote
                            </span>
                            <span className="font-heading font-extrabold text-[#2E269E] text-sm">
                              {c.votes == null
                                ? "Results hidden"
                                : event.categories.find(
                                      (cat) => cat.id === c.categoryId,
                                    )?.liveVisibility === "ranks_only"
                                  ? "Ranked Live"
                                  : `${c.votes.toLocaleString()} votes`}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {event.votingOpen ? (
                              <button
                                type="button"
                                onClick={() => setSelected(c)}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2E269E] text-white font-bold text-xs hover:bg-[#221B7A] shadow-sm transition-all cursor-pointer"
                              >
                                <Flame className="w-4 h-4 fill-[#EAB338] text-[#EAB338]" />
                                <span>Vote Now</span>
                              </button>
                            ) : (
                              <div className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#575B70] font-semibold text-xs">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Voting Locked</span>
                              </div>
                            )}
                            <Link
                              href={`/competitions/${event.slug}/contestants/${encodeURIComponent(c.code)}`}
                              className="px-3.5 py-3 rounded-xl border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-bold hover:border-[#2E269E] hover:text-[#2E269E] shrink-0"
                            >
                              Track
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleToggleFav(c)}
                              aria-label={
                                favIds.has(c.id)
                                  ? `Remove ${c.name} from favourites`
                                  : `Save ${c.name} to favourites`
                              }
                              title={
                                favIds.has(c.id)
                                  ? "Saved in My Favourites"
                                  : "Save to My Favourites"
                              }
                              className={`p-3 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                                favIds.has(c.id)
                                  ? "border-rose-200 bg-rose-50 text-rose-600"
                                  : "border-[#E2E0D8] bg-white text-[#575B70] hover:border-rose-200 hover:text-rose-600"
                              }`}
                            >
                              <Heart
                                className={`w-4 h-4 ${favIds.has(c.id) ? "fill-rose-500 text-rose-500" : ""}`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "leaderboard" && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
            {leaderboard.map(({ cat, rows, total }) => (
              <Reveal key={cat.id}>
                <section className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E0D8] shadow-lg space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-[#E2E0D8]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
                          Category
                        </span>
                        {cat.isFinal ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#E6F6EF] text-[#0D8A5B] text-[10px] font-bold uppercase">
                            Official Final Results
                          </span>
                        ) : null}
                      </div>
                      <h2 className="font-heading font-extrabold text-2xl text-[#11131C] mt-0.5">
                        {cat.name}
                      </h2>
                    </div>
                    {cat.resultsVisible && cat.liveVisibility === "counts" ? (
                      <div className="text-right">
                        <span className="text-xs text-[#575B70] block">
                          Total votes
                        </span>
                        <span className="font-heading font-extrabold text-lg text-[#11131C]">
                          {total.toLocaleString()}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {!cat.resultsVisible ? (
                    <p className="text-sm text-[#575B70]">
                      The organiser has hidden live results for this category.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {rows.map((c, index) => {
                        const percent =
                          total > 0
                            ? (((c.votes ?? 0) / total) * 100).toFixed(1)
                            : "0.0";
                        return (
                          <div
                            key={c.id}
                            className="flex items-center justify-between p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]"
                          >
                            <div className="flex items-center gap-4">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-heading font-bold text-sm ${
                                  index === 0 && total > 0
                                    ? "bg-[#EAB338] text-[#11131C]"
                                    : "bg-white text-[#575B70] border border-[#E2E0D8]"
                                }`}
                              >
                                {index + 1}
                              </div>
                              <Portrait
                                name={c.name}
                                photoUrl={c.photoUrl}
                                className="w-14 h-14 rounded-xl text-sm shrink-0"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-[#2E269E]">
                                    {c.code}
                                  </span>
                                  <p className="font-heading font-bold text-sm text-[#11131C]">
                                    {c.name}
                                  </p>
                                </div>
                                <div className="w-32 sm:w-48 bg-[#E2E0D8] h-2 rounded-full overflow-hidden mt-1.5">
                                  <div
                                    className="bg-[#2E269E] h-full rounded-full"
                                    style={{
                                      width:
                                        cat.liveVisibility === "ranks_only"
                                          ? "100%"
                                          : `${percent}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              {c.officialResult ? (() => {
                                const hasJudgeScores = rows.some(
                                  (entry) => (entry.officialResult?.judgeScore ?? 0) > 0,
                                );
                                const displayPts = hasJudgeScores
                                  ? c.officialResult.finalScore
                                  : c.officialResult.publicVoteScore;
                                return (
                                  <>
                                    <span className="font-heading font-extrabold text-[#2E269E] text-base block">
                                      {displayPts.toFixed(2)} pts
                                    </span>
                                    <span className="text-[11px] font-medium text-[#575B70]">
                                      Public{" "}
                                      {c.officialResult.publicVoteScore.toFixed(
                                        1,
                                      )}{" "}
                                      ·{" "}
                                      {hasJudgeScores
                                        ? `Judge ${c.officialResult.judgeScore.toFixed(1)}`
                                        : "Judge Pending"}{" "}
                                      ({(c.votes ?? 0).toLocaleString()} votes)
                                    </span>
                                  </>
                                );
                              })() : cat.liveVisibility === "ranks_only" ? (
                                <span className="text-xs font-bold text-[#2E269E]">
                                  Rank #{index + 1}
                                </span>
                              ) : cat.liveVisibility === "percent" ? (
                                <span className="font-heading font-extrabold text-[#11131C] text-base block">
                                  {percent}%
                                </span>
                              ) : (
                                <>
                                  <span className="font-heading font-extrabold text-[#11131C] text-base block">
                                    {(c.votes ?? 0).toLocaleString()}
                                  </span>
                                  <span className="text-xs font-medium text-[#575B70]">
                                    {percent}%
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </Reveal>
            ))}
          </div>
        )}

        {activeTab === "about" && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
            <Reveal>
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E0D8] shadow-sm space-y-6">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
                      About This Competition
                    </span>
                    <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C] mt-1">
                      {event.name}
                    </h2>
                  </div>

                  <div className="rounded-2xl overflow-hidden border border-[#E2E0D8] aspect-[16/9] bg-[#11131C]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        event.bannerUrl ||
                        "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"
                      }
                      alt={event.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="space-y-4 text-sm text-[#575B70] leading-relaxed">
                    <p className="whitespace-pre-line">
                      {event.description ||
                        `${event.name} is an official digital voting competition hosted by ${event.organizerName} on TekVotes Ghana. Cast verified votes for your favourite nominees using MTN Mobile Money, Telecel Cash, AT Money, or Visa/Mastercard.`}
                    </p>
                    {event.rulesText ? (
                      <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-1.5">
                        <h3 className="font-heading font-bold text-sm text-[#11131C]">
                          Voting Rules &amp; Guidelines
                        </h3>
                        <p className="text-xs text-[#575B70] whitespace-pre-line">
                          {event.rulesText}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="lg:col-span-4 space-y-6">
                  <div className="bg-white rounded-2xl p-6 border border-[#E2E0D8] shadow-sm space-y-4">
                    <h3 className="font-heading font-bold text-base text-[#11131C]">
                      Event Facts &amp; Schedule
                    </h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                        <span className="text-[#575B70]">Organiser</span>
                        <strong className="text-[#11131C]">
                          {event.organizerName}
                        </strong>
                      </div>
                      {event.venue ? (
                        <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                          <span className="text-[#575B70]">Venue</span>
                          <strong className="text-[#11131C]">
                            {event.venue}
                          </strong>
                        </div>
                      ) : null}
                      {event.eventDate ? (
                        <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                          <span className="text-[#575B70]">
                            Event Date &amp; Time
                          </span>
                          <strong className="text-[#A36E0A]">
                            {formatDateTime(event.eventDate)}
                          </strong>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                        <span className="text-[#575B70]">Duration Mode</span>
                        <strong className="text-[#2E269E]">
                          {event.opensAt || event.closesAt
                            ? "Scheduled Window"
                            : "Open-Ended / TBA"}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                        <span className="text-[#575B70]">Voting Opens</span>
                        <strong className="text-[#11131C]">
                          {formatDateTime(event.opensAt) ??
                            (event.votingOpen ? "Active Now" : "TBA")}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                        <span className="text-[#575B70]">Voting Closes</span>
                        <strong className="text-[#11131C]">
                          {formatDateTime(event.closesAt) ??
                            (event.votingOpen
                              ? "Open-Ended (TBA)"
                              : formatDate(event.closesAt))}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-[#E2E0D8]">
                        <span className="text-[#575B70]">Categories</span>
                        <strong className="text-[#11131C]">
                          {event.categories.length}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <span className="text-[#575B70]">
                          Registered Nominees
                        </span>
                        <strong className="text-[#11131C]">
                          {event.entries.length}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#11131C] text-white rounded-2xl p-6 space-y-3 shadow-lg">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#EAB338]">
                      <ShieldCheck className="w-4 h-4" /> Audited Voting Ledger
                    </div>
                    <h4 className="font-heading font-bold text-base text-white">
                      Every Vote is Verified &amp; Receipted
                    </h4>
                    <p className="text-xs text-white/80 leading-relaxed">
                      Every transaction generates a unique{" "}
                      <code className="font-mono text-[#EAB338]">TV-...</code>{" "}
                      reference that can be verified anytime on the public
                      receipt verifier.
                    </p>
                    <Link
                      href="/verify"
                      className="inline-block text-xs font-bold text-[#EAB338] hover:underline pt-1"
                    >
                      Verify a Vote Receipt →
                    </Link>
                  </div>

                  {(event.venue || event.venueMapUrl) ? (
                    <VenueMapCard
                      venue={event.venue}
                      venueMapUrl={event.venueMapUrl}
                      eventName={event.name}
                    />
                  ) : null}
                </div>
              </div>
            </Reveal>
          </div>
        )}

        {activeTab === "gallery" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
            <div className="bg-white rounded-2xl p-4 border border-[#E2E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-lg text-[#11131C]">
                  {event.name} — Photo Gallery
                </h2>
                <p className="text-xs text-[#575B70]">
                  Official event highlights and contestant portraits. Click any
                  photo to view full screen.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(
                  [
                    {
                      id: "all",
                      label: `All Photos (${event.galleryPhotos.length})`,
                    },
                    {
                      id: "event",
                      label: `Event Photos (${event.galleryPhotos.filter((g) => g.source === "event").length})`,
                    },
                    {
                      id: "contestant",
                      label: `Contestants (${event.galleryPhotos.filter((g) => g.source === "contestant").length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGalleryFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      galleryFilter === tab.id
                        ? "bg-[#2E269E] text-white"
                        : "bg-[#F7F6F2] text-[#575B70] hover:text-[#11131C]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredGallery.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-12 text-center text-sm text-[#575B70]">
                No photos uploaded in this gallery filter yet.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredGallery.map((photo, idx) => (
                  <Reveal key={photo.id} delayMs={Math.min(idx, 6) * 50}>
                    <div
                      onClick={() => setLightboxPhoto(photo)}
                      className="group relative rounded-2xl overflow-hidden bg-[#11131C] border border-[#E2E0D8] shadow-sm hover:shadow-xl transition-all cursor-pointer aspect-[4/5]"
                    >
                      <img
                        src={photo.imageUrl}
                        alt={photo.caption}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/35 to-transparent" />
                      <span
                        className={`absolute top-3.5 left-3.5 text-[11px] font-bold uppercase px-2.5 py-1 rounded-full ${
                          photo.source === "event"
                            ? "bg-[#2E269E] text-white"
                            : "bg-[#EAB338] text-[#11131C]"
                        }`}
                      >
                        {photo.source === "event"
                          ? "Event Photo"
                          : `Nominee · ${photo.contestantCode}`}
                      </span>
                      <div className="absolute bottom-4 left-4 right-4">
                        {photo.categoryName ? (
                          <span className="text-xs font-semibold text-white/90 block mb-0.5">
                            {photo.categoryName}
                          </span>
                        ) : null}
                        <p
                          style={{ color: "#FFFFFF" }}
                          className="font-heading font-extrabold text-lg text-white leading-tight drop-shadow-md"
                        >
                          {photo.caption}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "nominate" && event.nominationsEnabled && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-[#E2E0D8] px-4 py-3 text-xs">
              <div className="min-w-0">
                <span className="text-[#575B70]">Direct nomination link: </span>
                <code className="font-mono font-bold text-[#2E269E]">
                  /nominate/{event.slug}
                </code>
              </div>
              <button
                type="button"
                onClick={() => {
                  const shareUrl = `${window.location.origin}/nominate/${event.slug}`;
                  void navigator.clipboard?.writeText(shareUrl);
                  setCopiedCode("nom-link");
                  setTimeout(() => setCopiedCode(null), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECEBFF] text-[#2E269E] font-bold hover:bg-[#E0DEFF] cursor-pointer shrink-0"
              >
                {copiedCode === "nom-link" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D8A5B]" />
                    <span>Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Copy Nomination Link</span>
                  </>
                )}
              </button>
            </div>
            <NominationFormCard
              eventId={event.id}
              eventName={event.name}
              categories={event.categories}
            />
          </div>
        )}
      </main>

      {lightboxPhoto ? (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full bg-[#11131C] rounded-2xl overflow-hidden border border-white/20 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo"
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto.imageUrl}
              alt={lightboxPhoto.caption}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
            <div className="p-4 flex items-center justify-between gap-4 text-white">
              <div>
                <span className="text-[11px] font-bold uppercase text-[#EAB338]">
                  {lightboxPhoto.source === "event"
                    ? "Event Highlight"
                    : `Contestant · ${lightboxPhoto.contestantCode}`}
                </span>
                <p className="font-heading font-bold text-base text-white">
                  {lightboxPhoto.caption}
                </p>
              </div>
              {lightboxPhoto.contestantCode ? (
                <button
                  type="button"
                  onClick={() => {
                    const entry = event.entries.find(
                      (e) => e.code === lightboxPhoto.contestantCode,
                    );
                    setLightboxPhoto(null);
                    if (entry && event.votingOpen) {
                      setSelected(entry);
                    } else {
                      setActiveTab("contestants");
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#EAB338] text-[#11131C] font-bold text-xs hover:bg-[#D49C1F] cursor-pointer shrink-0"
                >
                  {event.votingOpen
                    ? "Vote This Contestant"
                    : "View Contestant"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {selected && drawerContestant && (
        <VotingDrawer
          contestant={drawerContestant}
          eventName={event.name}
          unitPriceGhs={selected.unitPriceMinor / 100}
          packages={
            event.categories.find((c) => c.id === selected.categoryId)?.packages
          }
          onClose={() => setSelected(null)}
          onSuccess={() => setSelected(null)}
        />
      )}
    </div>
  );
}
