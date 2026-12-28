import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { Logo } from "@/components/brand/Logo";
import { HomeSearch } from "@/components/search/HomeSearch";
import { LogoMarquee } from "@/components/home/LogoMarquee";
import {
  HeroImageSlider,
  HeroRotatingWord,
} from "@/components/home/HeroShowcase";
import { HeroQuickVote } from "@/components/home/HeroQuickVote";
import { Reveal } from "@/components/ui/Reveal";
import {
  listPublicEvents,
  listPublicTicketedEvents,
  getPublicEvent,
  listPublicMarqueeItems,
} from "@/lib/public-events";
import { getPlatformCmsSettings } from "@/lib/cms";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  Ticket,
  Calendar,
  MapPin,
  Smartphone,
  QrCode,
  FileCheck2,
} from "lucide-react";

const formatType = (eventType: string) => {
  if (eventType === "beauty_pageant")
    return { label: "Pageant", color: "bg-[#2E269E]" };
  if (eventType === "award_show")
    return { label: "Awards", color: "bg-[#11131C]" };
  if (eventType === "talent_show" || eventType === "campus_contest") {
    return { label: "Talent Show", color: "bg-[#A36E0A]" };
  }
  return { label: "Competition", color: "bg-[#0D8A5B]" };
};

const fmtGhs = (minor: number | null, currency = "GHS") =>
  minor == null ? "—" : `${currency} ${(minor / 100).toFixed(2)}`;

const fmtEventDate = (iso: string | null) => {
  if (!iso) return "Date TBA";
  return new Date(iso).toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const revalidate = 30;

export const metadata: Metadata = {
  title: "TekVotes — Voting, Tickets & Awards for Ghana",
  description:
    "Cast verified votes and buy QR event tickets for Ghanaian pageants, awards, and live shows via MTN MoMo, Telecel Cash, AT Money, card, or USSD.",
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const [liveEvents, liveTicketedEvents, cms] = await Promise.all([
    listPublicEvents(),
    listPublicTicketedEvents(),
    getPlatformCmsSettings(),
  ]);

  const featuredCandidate =
    liveEvents.find((e) => e.votingOpen) ?? liveEvents[0] ?? null;
  const [featuredDetail, marqueeItems] = await Promise.all([
    featuredCandidate
      ? getPublicEvent(featuredCandidate.slug)
      : Promise.resolve(null),
    listPublicMarqueeItems(liveEvents),
  ]);

  const featuredTop = (featuredDetail?.entries ?? []).slice(0, 3);
  const siteOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes.com"
  ).replace(/\/+$/, "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "TekVotes",
        url: siteOrigin,
        logo: `${siteOrigin}/icon.png`,
        email: cms.supportEmail,
        address: {
          "@type": "PostalAddress",
          streetAddress: cms.supportAddress,
          addressLocality: "Accra",
          addressCountry: "GH",
        },
      },
      {
        "@type": "WebSite",
        name: "TekVotes Ghana",
        url: siteOrigin,
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteOrigin}/competitions?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#11131C]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {cms.announcementEnabled && cms.announcementText ? (
        <div className="bg-[#EAB338] text-[#11131C] px-4 py-2 text-center text-xs font-bold">
          {cms.announcementLink ? (
            <Link
              href={cms.announcementLink}
              className="hover:underline inline-flex items-center gap-1.5"
            >
              <span>{cms.announcementText}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <span>{cms.announcementText}</span>
          )}
        </div>
      ) : null}

      <Navbar />

      <main className="flex-1">
        {/* Architectural Hero Band */}
        <section className="bg-[#11131C] text-white pt-12 pb-20 lg:pt-16 lg:pb-24 border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Left Column: Direct Thesis & Actions */}
              <div className="lg:col-span-6 space-y-6 lg:pt-4 animate-hero-in">
                <h1 className="font-heading text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-white">
                  {cms.heroTitle}{" "}
                  <HeroRotatingWord words={cms.heroHighlightWords} />
                </h1>

                <p className="text-base sm:text-lg text-[#C9CBD6] max-w-xl leading-relaxed">
                  {cms.heroSubtitle}
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <Link
                    href="/competitions"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#2E269E] text-white font-semibold text-sm sm:text-base hover:bg-[#3B32B8] transition-colors"
                  >
                    <span>{cms.heroPrimaryCta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <Link
                    href="/tickets"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-white/20 bg-white/5 text-white font-semibold text-sm sm:text-base hover:bg-white/10 transition-colors"
                  >
                    <Ticket className="w-4 h-4 text-[#EAB338]" />
                    <span>Buy Event Tickets</span>
                  </Link>
                </div>

                <HeroQuickVote />

                {/* Factual Rail Summary Strip */}
                <div className="pt-6 mt-2 border-t border-white/10 grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="font-mono font-bold text-[#EAB338]">
                      MoMo &amp; Card
                    </div>
                    <div className="text-[#A8ACB9] mt-0.5">
                      MTN, Telecel, AT, Visa
                    </div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-[#EAB338]">
                      TV- / TT-
                    </div>
                    <div className="text-[#A8ACB9] mt-0.5">
                      Public audit receipts
                    </div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-[#EAB338]">
                      USSD Ready
                    </div>
                    <div className="text-[#A8ACB9] mt-0.5">
                      Offline feature-phone voting
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Photography + Audited Live Tally Dossier */}
              <div
                className="lg:col-span-6 space-y-4 animate-hero-in"
                style={{ animationDelay: "90ms" }}
              >
                <HeroImageSlider slides={cms.heroSlideUrls} />

                <div className="rounded-2xl bg-white text-[#11131C] p-5 border border-[#E2E0D8]">
                  <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#E2E0D8]">
                    <div className="min-w-0">
                      <h2 className="font-heading font-extrabold text-base sm:text-lg text-[#11131C] truncate">
                        {featuredDetail?.name ?? "Live Competitions"}
                      </h2>
                      {featuredDetail?.organizerName ? (
                        <p className="text-xs text-[#575B70] truncate mt-0.5">
                          Hosted by {featuredDetail.organizerName}
                        </p>
                      ) : null}
                    </div>
                    {featuredDetail?.votingOpen ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-[#E6F6EF] text-[#0D8A5B] shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0D8A5B]" />
                        Voting Open
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-[#FDF5E2] text-[#A36E0A] shrink-0">
                        Scheduled
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-[#EFECE4]">
                    {featuredTop.length > 0 ? (
                      featuredTop.map((entry, idx) => (
                        <Link
                          key={entry.id}
                          href={
                            featuredDetail
                              ? `/competitions/${featuredDetail.slug}?code=${encodeURIComponent(entry.code)}`
                              : "/competitions"
                          }
                          className="flex items-center justify-between gap-3 py-3 hover:bg-[#F7F6F2] -mx-2 px-2 rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold text-[#575B70] w-5 tabular">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#11131C] truncate">
                                {entry.name}
                              </p>
                              <p className="text-xs text-[#575B70]">
                                Code{" "}
                                <span className="font-mono font-bold text-[#2E269E]">
                                  {entry.code}
                                </span>
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono font-bold text-sm text-[#11131C] tabular">
                              {entry.votes == null
                                ? "Hidden"
                                : entry.votes.toLocaleString()}
                            </span>
                            {entry.votes != null ? (
                              <span className="block text-[11px] text-[#575B70]">
                                votes
                              </span>
                            ) : null}
                          </div>
                        </Link>
                      ))
                    ) : (
                      <p className="text-sm text-[#575B70] py-4 text-center">
                        Approved competitions appear here as soon as voting
                        opens.
                      </p>
                    )}
                  </div>

                  <div className="pt-3 mt-1 border-t border-[#E2E0D8] flex items-center justify-between text-xs text-[#575B70]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#11131C]">
                      <ShieldCheck className="w-4 h-4 text-[#0D8A5B]" />
                      Double-entry vote ledger
                    </span>
                    <Link
                      href={
                        featuredDetail
                          ? `/competitions/${featuredDetail.slug}`
                          : "/competitions"
                      }
                      className="font-semibold text-[#2E269E] hover:underline"
                    >
                      All nominees →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Search & Receipt Lookup Bar */}
        <HomeSearch />

        {/* Live Events & Payment Rails Marquee */}
        {cms.marqueeEnabled ? (
          <LogoMarquee
            items={marqueeItems}
            heading={cms.marqueeHeading}
            subheading={cms.marqueeSubheading}
          />
        ) : null}

        {/* Active Competitions */}
        <section className="py-16 sm:py-20 bg-[#F7F6F2]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#11131C]">
                  Active Voting Competitions
                </h2>
                <p className="text-sm text-[#575B70] mt-1">
                  Approved Ghanaian pageants, awards, and campus contests open
                  for public voting.
                </p>
              </div>

              <Link
                href="/competitions"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold text-sm hover:border-[#2E269E] hover:text-[#2E269E] transition-colors self-start sm:self-auto"
              >
                <span>All Competitions</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Reveal>

            {liveEvents.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-10 text-center text-sm text-[#575B70]">
                No published competitions are active right now. Check back soon
                or{" "}
                <Link
                  href="/apply"
                  className="text-[#2E269E] font-semibold hover:underline"
                >
                  apply to host your event
                </Link>
                .
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {liveEvents.slice(0, 6).map((event, idx) => {
                  const badge = formatType(event.eventType);
                  return (
                    <Reveal key={event.id} delayMs={Math.min(idx, 5) * 50}>
                      <article className="bg-white rounded-2xl overflow-hidden border border-[#E2E0D8] hover:border-[#2E269E]/45 transition-colors flex flex-col group h-full">
                        <Link
                          href={`/competitions/${event.slug}`}
                          className="relative aspect-[4/5] w-full bg-[#11131C] overflow-hidden flex items-end p-5 block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={
                              event.bannerUrl ||
                              "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"
                            }
                            alt={event.name}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/35 to-transparent" />
                          <span
                            className={`absolute top-3.5 left-3.5 z-10 text-[11px] font-bold text-white px-2.5 py-1 rounded-md ${badge.color}`}
                          >
                            {badge.label}
                          </span>
                          <span
                            className={`absolute top-3.5 right-3.5 z-10 text-[11px] font-bold px-2.5 py-1 rounded-md ${
                              event.votingOpen
                                ? "bg-[#E6F6EF] text-[#0D8A5B]"
                                : "bg-[#FDF5E2] text-[#A36E0A]"
                            }`}
                          >
                            {event.votingOpen
                              ? "Voting Open"
                              : event.votingStatus === "closed"
                                ? "Closed"
                                : "Coming Soon"}
                          </span>
                          <h3 className="relative z-10 font-heading font-extrabold text-white text-xl leading-snug line-clamp-2">
                            {event.name}
                          </h3>
                        </Link>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs text-[#575B70]">
                              {event.organizerSlug ? (
                                <Link
                                  href={`/organisers/${event.organizerSlug}`}
                                  className="inline-flex items-center gap-1.5 hover:text-[#2E269E] truncate"
                                >
                                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {event.organizerName}
                                  </span>
                                </Link>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {event.organizerName}
                                  </span>
                                </span>
                              )}
                              <span className="font-mono text-[#11131C] font-semibold shrink-0 tabular">
                                {event.contestantsCount}{" "}
                                {event.contestantsCount === 1
                                  ? "nominee"
                                  : "nominees"}
                              </span>
                            </div>

                            {event.minUnitPriceMinor != null ? (
                              <p className="text-xs text-[#575B70]">
                                From{" "}
                                <span className="font-mono font-bold text-[#11131C] tabular">
                                  {fmtGhs(event.minUnitPriceMinor)}
                                </span>{" "}
                                / vote
                              </p>
                            ) : null}
                          </div>

                          <Link
                            href={`/competitions/${event.slug}`}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] transition-colors"
                          >
                            <span>
                              {event.votingOpen ? "Vote Now" : "View Event"}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </article>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Live Ticketed Shows (when available) */}
        {liveTicketedEvents.length > 0 ? (
          <section className="py-16 bg-white border-t border-[#E2E0D8]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#11131C]">
                    Ticketed Shows &amp; Live Events
                  </h2>
                  <p className="text-sm text-[#575B70] mt-1">
                    Pay with Mobile Money or card and get a scannable QR entry
                    pass right away.
                  </p>
                </div>

                <Link
                  href="/tickets"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E2E0D8] bg-[#F7F6F2] text-[#11131C] font-semibold text-sm hover:border-[#2E269E] hover:text-[#2E269E] transition-colors self-start sm:self-auto"
                >
                  <span>Browse All Tickets</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Reveal>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {liveTicketedEvents.slice(0, 3).map((ev) => {
                  const lowestPrice =
                    ev.tiers.length > 0
                      ? Math.min(...ev.tiers.map((t) => t.priceMinor))
                      : null;
                  return (
                    <article
                      key={ev.id}
                      className="bg-[#F7F6F2] rounded-2xl overflow-hidden border border-[#E2E0D8] hover:border-[#2E269E]/45 transition-colors flex flex-col"
                    >
                      <Link
                        href={`/tickets/${ev.slug}`}
                        className="relative aspect-[4/5] w-full bg-[#11131C] overflow-hidden block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            ev.ticketFlyerUrl ||
                            "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"
                          }
                          alt={ev.name}
                          className="w-full h-full object-cover object-top"
                        />
                        <span className="absolute top-3 left-3 text-[11px] font-bold px-2.5 py-1 rounded-md bg-[#EAB338] text-[#11131C]">
                          {ev.tiers.length}{" "}
                          {ev.tiers.length === 1 ? "Tier" : "Tiers"}
                        </span>
                      </Link>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4 bg-white">
                        <div className="space-y-2">
                          <h3 className="font-heading font-bold text-lg text-[#11131C] leading-snug">
                            {ev.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#575B70]">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[#2E269E]" />
                              {fmtEventDate(ev.eventDate)}
                            </span>
                            {ev.venue ? (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#2E269E]" />
                                {ev.venue}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-[#E2E0D8]">
                          <div className="text-xs text-[#575B70]">
                            From{" "}
                            <span className="font-mono font-bold text-sm text-[#11131C] tabular">
                              {fmtGhs(lowestPrice)}
                            </span>
                          </div>
                          <Link
                            href={`/tickets/${ev.slug}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#11131C] text-white text-xs font-semibold hover:bg-[#2E269E] transition-colors"
                          >
                            <span>Get Tickets</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* How Voting & Verification Work — Editorial Ledger Split */}
        <section
          id="how-it-works"
          className="py-16 sm:py-20 bg-white border-t border-[#E2E0D8]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-7 space-y-8">
                <div className="max-w-xl">
                  <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#11131C]">
                    How voting and receipts work
                  </h2>
                  <p className="text-sm sm:text-base text-[#575B70] mt-2 leading-relaxed">
                    Voters do not need to create an account. Every paid vote or
                    ticket writes to the ledger and issues a public reference
                    you can verify anytime.
                  </p>
                </div>

                <div className="divide-y divide-[#E2E0D8] border-y border-[#E2E0D8]">
                  <div className="py-5 flex items-start gap-4">
                    <div className="w-9 h-9 rounded-lg bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center shrink-0 mt-0.5">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-base text-[#11131C]">
                        Pick a nominee by code or name
                      </h3>
                      <p className="text-sm text-[#575B70] mt-1 leading-relaxed">
                        Open any active competition, search a contestant short
                        code like{" "}
                        <span className="font-mono font-semibold text-[#11131C]">
                          AA01
                        </span>
                        , choose a vote bundle or custom count, and enter your
                        phone number.
                      </p>
                    </div>
                  </div>

                  <div className="py-5 flex items-start gap-4">
                    <div className="w-9 h-9 rounded-lg bg-[#FDF5E2] text-[#A36E0A] flex items-center justify-center shrink-0 mt-0.5">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-base text-[#11131C]">
                        Approve MoMo, card, or USSD prompt
                      </h3>
                      <p className="text-sm text-[#575B70] mt-1 leading-relaxed">
                        Complete payment through Paystack Ghana (MTN MoMo,
                        Telecel Cash, AT Money, Visa, or Mastercard). Once
                        Paystack confirms payment, votes credit automatically.
                      </p>
                    </div>
                  </div>

                  <div className="py-5 flex items-start gap-4">
                    <div className="w-9 h-9 rounded-lg bg-[#E6F6EF] text-[#0D8A5B] flex items-center justify-center shrink-0 mt-0.5">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-base text-[#11131C]">
                        Verify any receipt or pull up past passes
                      </h3>
                      <p className="text-sm text-[#575B70] mt-1 leading-relaxed">
                        Check any{" "}
                        <span className="font-mono font-semibold text-[#11131C]">
                          TV-...
                        </span>{" "}
                        vote receipt or{" "}
                        <span className="font-mono font-semibold text-[#11131C]">
                          TT-...
                        </span>{" "}
                        QR ticket on{" "}
                        <Link
                          href="/verify"
                          className="text-[#2E269E] font-semibold hover:underline"
                        >
                          /verify
                        </Link>
                        , or look up all past orders by phone number on{" "}
                        <Link
                          href="/me"
                          className="text-[#2E269E] font-semibold hover:underline"
                        >
                          /me
                        </Link>
                        .
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Sample Receipt Dossier (honestly labeled) */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] p-6 space-y-5">
                  <div className="flex items-center justify-between pb-4 border-b border-[#E2E0D8]">
                    <div>
                      <h3 className="font-heading font-bold text-base text-[#11131C]">
                        Official Vote Audit Receipt
                      </h3>
                      <p className="text-xs text-[#575B70]">
                        Sample format issued after Paystack verification
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[#E6F6EF] text-[#0D8A5B] text-[11px] font-bold">
                      Credited
                    </span>
                  </div>

                  <dl className="space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#575B70]">Reference</dt>
                      <dd className="font-mono font-bold text-[#2E269E]">
                        TV-261201-8F4A2C
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#575B70]">Channel</dt>
                      <dd className="font-semibold text-[#11131C]">
                        MTN Mobile Money (Paystack)
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#575B70]">Votes Credited</dt>
                      <dd className="font-mono font-bold text-[#11131C] tabular">
                        25 votes
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#575B70]">Base + Processing Fee</dt>
                      <dd className="font-mono font-semibold text-[#11131C] tabular">
                        GHS 25.49
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#E2E0D8]">
                      <dt className="text-[#575B70]">Audit Hash</dt>
                      <dd className="font-mono text-[11px] text-[#575B70]">
                        sha256:9c41...e7b2
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-2 flex items-center gap-3">
                    <Link
                      href="/verify"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#11131C] text-white text-xs font-semibold hover:bg-[#2E269E] transition-colors"
                    >
                      <span>Verify a Real Receipt</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      href="/me"
                      className="px-4 py-2.5 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-semibold hover:border-[#2E269E] transition-colors"
                    >
                      My History
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Organiser Section */}
        <section
          id="about"
          className="py-16 sm:py-20 bg-[#F7F6F2] border-t border-[#E2E0D8]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Reveal className="grid lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E0D8] p-7 sm:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#11131C] leading-[1.15]">
                    {cms.organiserHeading}
                  </h2>
                  <p className="text-sm sm:text-base text-[#575B70] leading-relaxed max-w-2xl">
                    {cms.organiserDescription}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href="/apply"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] transition-colors"
                  >
                    <span>Apply as Organiser</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <Link
                    href="/pricing"
                    className="inline-flex items-center justify-center px-5 py-3 rounded-lg border border-[#E2E0D8] bg-[#F7F6F2] text-[#11131C] font-semibold text-sm hover:border-[#2E269E] hover:text-[#2E269E] transition-colors"
                  >
                    See Pricing &amp; Commission
                  </Link>

                  <Link
                    href="/contact"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-[#575B70] font-semibold text-sm hover:text-[#11131C] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#C68A12]" />
                    <span>Contact Desk</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-[#11131C] text-white p-7 sm:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-white leading-snug">
                    {cms.aboutHeading}
                  </h3>
                  <p className="text-sm text-[#C9CBD6] leading-relaxed">
                    {cms.aboutDescription}
                  </p>
                </div>

                <ul className="pt-5 border-t border-white/10 space-y-3 text-xs sm:text-sm text-[#E2E4EC]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>
                      Escrowed GHS settlements to bank or Mobile Money after
                      voting closes
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>
                      Role delegation for Co-Admins, Event Managers, and
                      Contestant Managers
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#EAB338] shrink-0 mt-0.5" />
                    <span>
                      Hybrid public vote and panel judge weighting with official
                      certification
                    </span>
                  </li>
                </ul>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#11131C] text-white py-12 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-10">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <Logo inverted />
              <p className="text-xs text-[#B5B8C8] leading-relaxed max-w-xs">
                {cms.footerTagline}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#A8ACB9] mb-3">
                Voters &amp; Guests
              </h4>
              <ul className="space-y-2 text-xs text-[#E2E4EC]">
                <li>
                  <Link
                    href="/competitions"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Competitions
                  </Link>
                </li>
                <li>
                  <Link
                    href="/tickets"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Event Tickets
                  </Link>
                </li>
                <li>
                  <Link
                    href="/verify"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Verify Receipt
                  </Link>
                </li>
                <li>
                  <Link
                    href="/me"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    My History &amp; Favourites
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#A8ACB9] mb-3">
                Organisers
              </h4>
              <ul className="space-y-2 text-xs text-[#E2E4EC]">
                <li>
                  <Link
                    href="/apply"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Apply as Organiser
                  </Link>
                </li>
                <li>
                  <Link
                    href="/pricing"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Pricing &amp; Commission
                  </Link>
                </li>
                <li>
                  <Link
                    href="/org"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Organiser Portal
                  </Link>
                </li>
                <li>
                  <Link
                    href="/auth/login"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#A8ACB9] mb-3">
                Support &amp; Governance
              </h4>
              <ul className="space-y-2 text-xs text-[#E2E4EC]">
                <li>
                  <Link
                    href="/contact"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Contact Desk
                  </Link>
                </li>
                <li>
                  <Link
                    href="/gate"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Gate QR Scanner
                  </Link>
                </li>
                <li>
                  <Link
                    href="/judge"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Judge Ballot
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy"
                    className="hover:text-[#EAB338] transition-colors"
                  >
                    Privacy Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#B5B8C8]">
            <p>{cms.footerCopyright}</p>
            <p>
              Built by{" "}
              <a
                href="https://frametekgh.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:text-[#EAB338] underline"
              >
                FrameTek Ghana
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
