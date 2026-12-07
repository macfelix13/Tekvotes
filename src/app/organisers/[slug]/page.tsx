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
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

export const revalidate = 60;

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

  const previewImg =
    profile.logoUrl || "/images/brand/06_TekVotes_OpenGraph_Link_Preview_1200x630.jpg";

  return {
    title,
    description,
    alternates: {
      canonical: `/organisers/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/organisers/${slug}`,
      images: [{ url: previewImg, alt: profile.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [previewImg],
    },
  };
}

export default async function OrganiserProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await getPublicOrganiserProfile(slug);
  if (!profile) notFound();

  const totalEvents = profile.votingEvents.length + profile.ticketedEvents.length;
  const siteOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes-macfelix13.vercel.app"
  ).replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: profile.name,
    description:
      profile.bio ||
      `Official event organiser profile for ${profile.name} on TekVotes Ghana.`,
    url: `${siteOrigin}/organisers/${slug}`,
    ...(profile.logoUrl ? { logo: profile.logoUrl } : {}),
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />

      <main className="flex-1 pb-20">
        {/* Organiser Hero Header */}
        <section className="bg-[#11131C] text-white py-12 sm:py-16 border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <Link
              href="/competitions"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-white/75 hover:text-[#EAB338]"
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
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-[#EAB338]/70 bg-white shadow-xl shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#2E269E] border-2 border-white/20 flex items-center justify-center shadow-xl shrink-0">
                    <Building2 className="w-10 h-10 text-[#EAB338]" />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F6EF]/15 border border-[#3AD99A]/30 text-[#3AD99A] text-[11px] font-bold uppercase tracking-wider">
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
                  <span className="font-heading font-extrabold text-2xl text-[#EAB338] block">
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
            <div className="bg-white rounded-2xl border border-[#E2E0D8] p-12 text-center space-y-3">
              <Building2 className="w-10 h-10 text-[#2E269E] mx-auto" />
              <h2 className="font-heading font-bold text-lg text-[#11131C]">
                No Public Events Published Yet
              </h2>
              <p className="text-sm text-[#575B70]">
                {profile.name} has not published any active voting competitions or ticketed shows yet. Check back soon!
              </p>
            </div>
          ) : null}

          {/* Voting Competitions Section */}
          {profile.votingEvents.length > 0 ? (
            <section className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading font-extrabold text-2xl text-[#11131C]">
                  Competitions &amp; Awards ({profile.votingEvents.length})
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
                {profile.votingEvents.map((event, idx) => (
                  <Reveal key={event.id} delayMs={Math.min(idx, 5) * 60}>
                    <div className="bg-white rounded-2xl overflow-hidden border border-[#E2E0D8] hover:border-[#2E269E]/45 transition-colors flex flex-col group h-full">
                      <Link
                        href={`/competitions/${event.slug}`}
                        className="relative aspect-[4/5] w-full bg-[#11131C] overflow-hidden flex items-end p-5 block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={event.bannerUrl || "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"}
                          alt={event.name}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/45 to-transparent" />
                        <span className="relative z-10 font-heading font-extrabold text-white text-2xl leading-tight line-clamp-2 drop-shadow-md">
                          {event.name}
                        </span>
                        <span className="absolute top-3.5 left-3.5 z-10 text-xs font-bold text-white px-2.5 py-1 rounded-md bg-[#2E269E]">
                          {bucketFor(event.eventType)}
                        </span>
                        <span
                          className={`absolute top-3.5 right-3.5 z-10 text-xs font-bold px-2.5 py-1 rounded-md ${
                            event.votingOpen ? "bg-[#E6F6EF] text-[#0D8A5B]" : "bg-[#FDF5E2] text-[#A36E0A]"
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
                          <h3 className="font-heading font-bold text-lg text-[#11131C] line-clamp-2">
                            {event.name}
                          </h3>
                          <div className="text-xs text-[#575B70] flex items-center justify-between">
                            <span className="tabular">
                              {event.contestantsCount} {event.contestantsCount === 1 ? "contestant" : "contestants"}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#2E269E] font-semibold">
                              <Calendar className="w-3.5 h-3.5" />
                              {event.closesAt ? `Closes ${formatDateBadge(event.closesAt)}` : "Open / TBA"}
                            </span>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#E2E0D8] flex items-center justify-between">
                          <div>
                            <span className="text-[11px] text-[#575B70] block">Price per vote</span>
                            <span className="font-heading font-bold text-sm text-[#11131C] tabular">
                              {event.minUnitPriceMinor != null
                                ? `GHS ${(event.minUnitPriceMinor / 100).toFixed(2)}`
                                : "TBA"}
                            </span>
                          </div>
                          <Link
                            href={`/competitions/${event.slug}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                          >
                            <span>{event.votingOpen ? "Vote Now" : "View Event"}</span>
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
              <h2 className="font-heading font-extrabold text-2xl text-[#11131C]">
                Ticketed Shows &amp; Premieres ({profile.ticketedEvents.length})
              </h2>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
                {profile.ticketedEvents.map((ev, idx) => {
                  const minPrice = ev.tiers.length > 0 ? Math.min(...ev.tiers.map((t) => t.priceMinor)) : null;
                  return (
                    <Reveal key={ev.id} delayMs={Math.min(idx, 5) * 60}>
                      <div className="bg-white rounded-2xl overflow-hidden border border-[#E2E0D8] hover:border-[#2E269E]/45 transition-colors flex flex-col group h-full">
                        <Link
                          href={`/tickets/${ev.slug}`}
                          className="relative aspect-[4/5] w-full bg-[#11131C] overflow-hidden flex items-end p-5 block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ev.ticketFlyerUrl || "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"}
                            alt={ev.name}
                            className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/45 to-transparent" />
                          <span className="relative z-10 font-heading font-extrabold text-white text-2xl leading-tight line-clamp-2 drop-shadow-md">
                            {ev.name}
                          </span>
                          <span className="absolute top-3.5 left-3.5 z-10 text-xs font-bold text-white px-2.5 py-1 rounded-md bg-[#2E269E] inline-flex items-center gap-1">
                            <Ticket className="w-3.5 h-3.5" />
                            {ev.tiers.length > 0
                              ? `${ev.tiers.length} ${ev.tiers.length === 1 ? "Tier" : "Tiers"}`
                              : "Ticket Event"}
                          </span>
                        </Link>

                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FDF5E2] text-[#A36E0A] text-xs font-bold">
                              <Calendar className="w-3.5 h-3.5 shrink-0" />
                              <span>Official Date: {formatDateBadge(ev.eventDate)}</span>
                            </div>
                            {ev.venue ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#11131C]">
                                <MapPin className="w-3.5 h-3.5 text-[#2E269E]" />
                                <span>{ev.venue}</span>
                              </div>
                            ) : null}
                          </div>

                          <div className="pt-3 border-t border-[#E2E0D8] flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-[#575B70] block">Ticket Price</span>
                              <span className="font-heading font-bold text-sm text-[#11131C]">
                                {minPrice != null ? `From GHS ${(minPrice / 100).toFixed(2)}` : "Coming Soon"}
                              </span>
                            </div>
                            <Link
                              href={`/tickets/${ev.slug}`}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#11131C] text-white text-xs font-bold hover:bg-[#1B1E4B]"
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
