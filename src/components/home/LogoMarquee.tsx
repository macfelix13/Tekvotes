import Link from "next/link";
import type { PublicMarqueeItem } from "@/lib/public-events";
import { Trophy, ShieldCheck, Award } from "lucide-react";

const PARTNER_STYLES: Array<{
  match: RegExp;
  bg: string;
  text: string;
  abbr: string;
}> = [
  { match: /paystack/i, bg: "bg-[#00C3F7]/15 border-[#00C3F7]/30", text: "text-[#007CA0]", abbr: "PS" },
  { match: /mtn/i, bg: "bg-[#FFCC00]/25 border-[#FFCC00]/50", text: "text-[#11131C]", abbr: "MTN" },
  { match: /telecel/i, bg: "bg-[#E60000]/10 border-[#E60000]/25", text: "text-[#C41E1E]", abbr: "TC" },
  { match: /^at\b|airtel/i, bg: "bg-[#0055A5]/12 border-[#0055A5]/25", text: "text-[#004A91]", abbr: "AT" },
  { match: /visa|mastercard/i, bg: "bg-[#1A1F71]/10 border-[#1A1F71]/25", text: "text-[#1A1F71]", abbr: "V/M" },
  { match: /frametek/i, bg: "bg-[#ECEBFF] border-[#2E269E]/25", text: "text-[#2E269E]", abbr: "FT" },
];

function MarqueeCard({ item }: { item: PublicMarqueeItem }) {
  const partnerStyle = PARTNER_STYLES.find((p) => p.match.test(item.name));
  const badgeStyle =
    item.badge === "Event"
      ? "bg-[#ECEBFF] text-[#2E269E]"
      : item.badge === "Sponsor"
      ? "bg-[#FDF5E2] text-[#A36E0A]"
      : "bg-[#E6F6EF] text-[#0D8A5B]";

  const content = (
    <div className="flex items-center gap-3.5 px-4 py-3 rounded-xl bg-white border border-[#E2E0D8] hover:border-[#2E269E]/40 transition-colors min-w-[240px] sm:min-w-[265px]">
      {item.logoUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={item.logoUrl}
          alt={item.name}
          className="w-10 h-10 rounded-lg object-cover border border-[#E2E0D8] shrink-0 bg-[#11131C]"
        />
      ) : partnerStyle ? (
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center font-heading font-extrabold text-xs shrink-0 ${partnerStyle.bg} ${partnerStyle.text}`}
        >
          {partnerStyle.abbr}
        </div>
      ) : (
        <div className="w-10 h-10 rounded-lg bg-[#11131C] text-[#EAB338] flex items-center justify-center shrink-0">
          {item.badge === "Event" ? (
            <Trophy className="w-4 h-4" />
          ) : item.badge === "Sponsor" ? (
            <Award className="w-4 h-4" />
          ) : (
            <ShieldCheck className="w-4 h-4" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${badgeStyle}`}>
          {item.badge}
        </span>
        <p className="font-heading font-bold text-sm text-[#11131C] truncate mt-1">{item.name}</p>
        <p className="text-[11px] text-[#575B70] truncate">{item.subtitle}</p>
      </div>
    </div>
  );

  if (item.href) {
    if (item.href.startsWith("http")) {
      return (
        <a href={item.href} target="_blank" rel="noopener noreferrer" className="block shrink-0">
          {content}
        </a>
      );
    }
    return (
      <Link href={item.href} className="block shrink-0">
        {content}
      </Link>
    );
  }

  return <div className="shrink-0">{content}</div>;
}

export function LogoMarquee({
  items,
  heading = "Active Events, Sponsors & Payment Rails",
  subheading = "Live competitions and Ghana payment channels connected to TekVotes",
}: {
  items: PublicMarqueeItem[];
  heading?: string;
  subheading?: string;
}) {
  if (items.length === 0) return null;

  const baseTrack = items.length < 6 ? [...items, ...items] : items;
  const track = [...baseTrack, ...baseTrack];

  return (
    <section
      aria-label="Events, sponsors and payment partners"
      className="py-10 bg-[#F7F6F2] border-b border-[#E2E0D8] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-heading font-bold text-base sm:text-lg text-[#11131C]">{heading}</h2>
          <p className="text-xs text-[#575B70] mt-0.5">{subheading}</p>
        </div>
      </div>

      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-[#F7F6F2] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-[#F7F6F2] to-transparent z-10" />

        <div className="animate-marquee gap-4 px-2">
          {track.map((item, index) => (
            <MarqueeCard key={`${item.id}-${index}`} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
