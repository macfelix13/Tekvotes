"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowRight, Building2, Search, Filter, Calendar } from "lucide-react";
import type { PublicEventSummary } from "@/lib/public-events";

const formatShortDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Accra" })
    : null;

function formatCardSchedule(e: PublicEventSummary): string {
  const opens = formatShortDate(e.opensAt);
  const closes = formatShortDate(e.closesAt);
  if (e.votingStatus === "closed") return closes ? `Ended ${closes}` : "Voting Closed";
  if (e.votingOpen) return closes ? `Closes ${closes}` : "Live · Open / TBA";
  if (opens) return `Opens ${opens}`;
  return "Schedule TBA";
}

type Bucket = "All" | "Pageants" | "Awards" | "Talent";

const bucketFor = (eventType: string): Exclude<Bucket, "All"> | "Other" => {
  if (eventType === "beauty_pageant") return "Pageants";
  if (eventType === "award_show") return "Awards";
  if (eventType === "talent_show" || eventType === "campus_contest") return "Talent";
  return "Other";
};

const formatGhs = (minor: number | null) => (minor == null ? "—" : `GHS ${(minor / 100).toFixed(2)}`);

export function CompetitionsClient({ events }: { events: PublicEventSummary[] }) {
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "");
  const [activeCategory, setActiveCategory] = useState<Bucket>("All");

  const filteredEvents = events.filter((e) => {
    const matchesCat = activeCategory === "All" || bucketFor(e.eventType) === activeCategory;
    const q = searchInput.trim().toLowerCase();
    const matchesQuery = !q || e.name.toLowerCase().includes(q) || e.organizerName.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#11131C]">Discover Competitions</h1>
        <p className="text-sm sm:text-base text-[#575B70] mt-1.5">
          Browse ongoing pageants, awards ceremonies, and talent shows across Ghana.
        </p>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-[#E2E0D8] mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-bold uppercase text-[#575B70] inline-flex items-center gap-1 mr-1 whitespace-nowrap shrink-0">
            <Filter className="w-3.5 h-3.5" /> Category:
          </span>
          {(
            [
              { id: "All", label: `All Events (${events.length})` },
              { id: "Pageants", label: "Pageants" },
              { id: "Awards", label: "Awards" },
              { id: "Talent", label: "Talent Shows" },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeCategory === cat.id
                  ? "bg-[#2E269E] text-white"
                  : "bg-[#F7F6F2] text-[#575B70] hover:text-[#11131C]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72 relative">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search events or organizers..."
            aria-label="Search events or organizers"
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-xs text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
          />
          <Search className="w-4 h-4 text-[#575B70] absolute left-3 top-2.5 pointer-events-none" />
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-12 text-center text-sm text-[#575B70]">
          {events.length === 0 ? "No competitions are published yet." : "No competitions match your search."}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredEvents.map((event, idx) => {
            const bucket = bucketFor(event.eventType);
            return (
              <Reveal key={event.id} delayMs={Math.min(idx, 5) * 60}>
                <div className="bg-white rounded-2xl overflow-hidden border border-[#E2E0D8] shadow-xs hover:shadow-xl transition-all flex flex-col group h-full">
                <div className="relative aspect-[4/5] w-full bg-[#11131C] overflow-hidden flex items-end p-5">
                  {event.bannerUrl ? (
                    <>
                      <img
                        src={event.bannerUrl}
                        alt={event.name}
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/45 to-transparent" />
                    </>
                  ) : null}
                  <span className="relative z-10 font-heading font-extrabold text-white text-2xl leading-tight line-clamp-2 drop-shadow-md">
                    {event.name}
                  </span>
                  <span className="absolute top-3.5 left-3.5 z-10 text-xs font-bold text-white px-2.5 py-1 rounded-md bg-[#2E269E]">
                    {bucket}
                  </span>
                  <span
                    className={`absolute top-3.5 right-3.5 z-10 text-xs font-bold px-2.5 py-1 rounded-md ${
                      event.votingOpen ? "bg-[#E6F6EF] text-[#0D8A5B]" : "bg-[#FDF5E2] text-[#A36E0A]"
                    }`}
                  >
                    {event.votingOpen ? "Voting Open" : event.votingStatus === "closed" ? "Closed" : "Coming Soon"}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-heading font-bold text-lg text-[#11131C] line-clamp-2 leading-snug group-hover:text-[#2E269E] transition-colors">
                      {event.name}
                    </h3>
                    <div className="mt-2 flex items-center justify-between text-xs text-[#575B70]">
                      {event.organizerSlug ? (
                        <Link
                          href={`/organisers/${event.organizerSlug}`}
                          className="flex items-center gap-1.5 hover:text-[#2E269E] transition-colors"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          {event.organizerName}
                        </Link>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5" />
                          {event.organizerName}
                        </span>
                      )}
                      <span className="tabular">
                        {event.contestantsCount} {event.contestantsCount === 1 ? "contestant" : "contestants"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#2E269E]">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatCardSchedule(event)}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E2E0D8] flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-[#575B70] block">Price per vote</span>
                      <span className="font-heading font-bold text-sm text-[#11131C]">
                        {formatGhs(event.minUnitPriceMinor)}
                      </span>
                    </div>
                    <Link
                      href={`/competitions/${event.slug}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white font-semibold text-xs hover:bg-[#221B7A] transition-all shadow-xs"
                    >
                      {event.votingOpen ? "Vote Contestants" : "View Event"}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      )}
    </div>
  );
}
