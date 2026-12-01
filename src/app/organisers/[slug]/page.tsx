import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/navigation/Navbar";
import { Reveal } from "@/components/ui/Reveal";
import { getPublicOrganiserProfile } from "@/lib/public-events";
import {
  Building2,
  Calendar,
  MapPin,
  Ticket,
  Trophy,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const bucketFor = (eventType: string): string => {
  if (eventType === "beauty_pageant") return "Pageant";
  if (eventType === "award_show") return "Awards";
  if (eventType === "talent_show" || eventType === "campus_contest") return "Talent Show";
  return "Competition";
};

function formatDateBadge(iso: string | null): string {
  if (!iso) return "Date TBA";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Accra",
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicOrganiserProfile(slug);
  if (!profile) {
    return { title: "Organiser Not Found | TekVotes" };
  }
  const title = `${profile.name} | TekVotes Organiser Profile`;
  const description =
    profile.bio ||
    `Explore official voting competitions and ticketed events hosted by ${profile.name} on TekVotes Ghana.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      ...(profile.logoUrl ? { images: [{ url: profile.logoUrl, alt: profile.name }] } : {}),
    },
  };
}

export default async function OrganiserProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await getPublicOrganiserProfile(slug);
  if (!profile) notFound();

  const totalEvents = profile.votingEvents.length + profile.ticketedEvents.length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FC]">
      <Navbar />

      <main className="flex-1 pb-20">
        {/* Organiser Hero Header */}
        <section className="bg-gradient-to-br from-[#0E1030] via-[#171A4A] to-[#231B68] text-white py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <Link
              href="/competitions"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-white/75 hover:text-[#F2A900]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Active Competitions
            </Link>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                {profile.logoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={profile.logoUrl}
                    alt={profile.name}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl object-cover border-2 border-[#F2A900]/70 bg-white shadow-xl shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#4B35E0] border-2 border-white/20 flex items-center justify-center shadow-xl shrink-0">
                    <Building2 className="w-10 h-10 text-[#F2A900]" />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F8F0]/15 border border-[#3AD99A]/30 text-[#3AD99A] text-[11px] font-bold uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified TekVotes Organiser
                  </div>
                  <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-white">
                    {profile.name}
                  </h1>
                  {profile.bio ? (
                    <p className="text-sm text-white/80 max-w-2xl leading-relaxed">
                      {profile.bio}
                    </p>
                  ) : (
                    <p className="text-sm text-white/70 max-w-2xl">
                      Official event host on TekVotes Ghana for transparent digital voting and instant E-Tickets.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 shrink-0">
                <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center">
                  <span className="font-heading font-extrabold text-2xl text-[#F2A900] block">
                    {profile.votingEvents.length}
                  </span>
                  <span className="text-[11px] font-semibold text-white/75">
                    Voting Events
                  </span>
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center">
                  <span className="font-heading font-extrabold text-2xl text-white block">
                    {profile.ticketedEvents.length}
                  </span>
                  <span className="text-[11px] font-semibold text-white/75">
                    Ticketed Shows
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-12">
          {totalEvents === 0 ? (
            <div className="bg-white rounded-3xl border border-[#D9DBEA] p-12 text-center space-y-3">
              <Building2 className="w-10 h-10 text-[#4B35E0] mx-auto" />
              <h2 className="font-heading font-bold text-lg text-[#0E1030]">
                No Public Events Published Yet
              </h2>
              <p className="text-sm text-[#5B5F85]">
                {profile.name} has not published any active voting competitions or ticketed shows yet. Check back soon!
              </p>
            </div>
          ) : null}

          {/* Voting Competitions Section */}
          {profile.votingEvents.length > 0 ? (
            <section className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#4B35E0] inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" /> Public Voting Competitions
                  </span>
                  <h2 className="font-heading font-extrabold text-2xl text-[#0E1030] mt-0.5">
                    Competitions &amp; Awards ({profile.votingEvents.length})
                  </h2>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
                {profile.votingEvents.map((event, idx) => (
                  <Reveal key={event.id} delayMs={Math.min(idx, 5) * 60}>
                    <div className="bg-white rounded-3xl overflow-hidden border border-[#D9DBEA] shadow-xs hover:shadow-xl transition-all flex flex-col group h-full">
                      <Link
                        href={`/competitions/${event.slug}`}
                        className="relative aspect-[4/5] w-full bg-[#0E1030] overflow-hidden flex items-end p-5 block"
                      >
                        {event.bannerUrl ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={event.bannerUrl}
                              alt={event.name}
                              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1030] via-[#0E1030]/45 to-transparent" />
                          </>
                        ) : null}
                        <span className="relative z-10 font-heading font-extrabold text-white text-2xl leading-tight line-clamp-2 drop-shadow-md">
                          {event.name}
                        </span>
                        <span className="relative z-10 absolute top-3.5 left-3.5 text-xs font-bold text-white px-3 py-1 rounded-full bg-[#4B35E0] shadow-xs">
                          {bucketFor(event.eventType)}
                        </span>
                        <span
                          className={`relative z-10 absolute top-3.5 right-3.5 text-xs font-bold px-3 py-1 rounded-full ${
                            event.votingOpen ? "bg-[#E6F8F0] text-[#0F9D6B]" : "bg-[#FDF3D6] text-[#C77700]"
                          }`}
                        >
                          {event.votingOpen
                            ? "Voting Open"
                            : event.votingStatus === "closed"
                            ? "Closed"
                            : "Coming Soon"}
                        </span>
                      </Link>

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-1.5">
                          <h3 className="font-heading font-bold text-lg text-[#0E1030] line-clamp-2">
                            {event.name}
                          </h3>
                          <div className="text-xs text-[#5B5F85] flex items-center justify-between">
                            <span>{event.contestantsCount} contestants</span>
                            <span className="inline-flex items-center gap-1 text-[#4B35E0] font-semibold">
                              <Calendar className="w-3.5 h-3.5" />
                              {event.closesAt ? `Closes ${formatDateBadge(event.closesAt)}` : "Open / TBA"}
                            </span>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#D9DBEA] flex items-center justify-between">
                          <div>
                            <span className="text-[11px] text-[#5B5F85] block">Price per vote</span>
                            <span className="font-heading font-bold text-sm text-[#0E1030]">
                              {event.minUnitPriceMinor != null
                                ? `GHS ${(event.minUnitPriceMinor / 100).toFixed(2)}`
                                : "TBA"}
                            </span>
                          </div>
                          <Link
                            href={`/competitions/${event.slug}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4B35E0] text-white text-xs font-bold hover:bg-[#3B28B8]"
                          >
                            <span>Vote Now</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </section>
          ) : null}

          {/* Ticketed Shows Section */}
          {profile.ticketedEvents.length > 0 ? (
            <section className="space-y-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#C77700] inline-flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5" /> Box Office &amp; Live Events
                </span>
                <h2 className="font-heading font-extrabold text-2xl text-[#0E1030] mt-0.5">
                  Ticketed Shows &amp; Premieres ({profile.ticketedEvents.length})
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
                {profile.ticketedEvents.map((ev, idx) => {
                  const minPrice = ev.tiers.length > 0 ? Math.min(...ev.tiers.map((t) => t.priceMinor)) : null;
                  return (
                    <Reveal key={ev.id} delayMs={Math.min(idx, 5) * 60}>
                      <div className="bg-white rounded-3xl overflow-hidden border border-[#D9DBEA] shadow-xs hover:shadow-xl transition-all flex flex-col group h-full">
                        <Link
                          href={`/tickets/${ev.slug}`}
                          className="relative aspect-[4/5] w-full bg-[#0E1030] overflow-hidden flex items-end p-5 block"
                        >
                          {ev.ticketFlyerUrl ? (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ev.ticketFlyerUrl}
                                alt={ev.name}
                                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0E1030] via-[#0E1030]/45 to-transparent" />
                            </>
                          ) : null}
                          <span className="relative z-10 font-heading font-extrabold text-white text-2xl leading-tight line-clamp-2 drop-shadow-md">
                            {ev.name}
                          </span>
                          <span className="relative z-10 absolute top-3.5 left-3.5 text-xs font-bold text-white px-3 py-1 rounded-full bg-[#4B35E0] shadow-xs inline-flex items-center gap-1">
                            <Ticket className="w-3.5 h-3.5" />
                            {ev.tiers.length > 0 ? `${ev.tiers.length} Tier(s)` : "Ticket Event"}
                          </span>
                        </Link>

                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FDF3D6] text-[#C77700] text-xs font-bold">
                              <Calendar className="w-3.5 h-3.5 shrink-0" />
                              <span>Official Date: {formatDateBadge(ev.eventDate)}</span>
                            </div>
                            {ev.venue ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0E1030]">
                                <MapPin className="w-3.5 h-3.5 text-[#4B35E0]" />
                                <span>{ev.venue}</span>
                              </div>
                            ) : null}
                          </div>

                          <div className="pt-3 border-t border-[#D9DBEA] flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-[#5B5F85] block">Ticket Price</span>
                              <span className="font-heading font-bold text-sm text-[#0E1030]">
                                {minPrice != null ? `From GHS ${(minPrice / 100).toFixed(2)}` : "Coming Soon"}
                              </span>
                            </div>
                            <Link
                              href={`/tickets/${ev.slug}`}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E1030] text-white text-xs font-bold hover:bg-[#1B1E4B]"
                            >
                              <span>Buy Tickets</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
