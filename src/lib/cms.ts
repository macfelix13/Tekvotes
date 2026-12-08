import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export interface PlatformCmsSettings {
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  heroTitle: string;
  heroHighlight: string;
  heroHighlightWords: string[];
  heroSubtitle: string;
  heroImageUrl: string;
  heroSlideUrls: string[];
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  marqueeEnabled: boolean;
  marqueeHeading: string;
  marqueeSubheading: string;
  organiserHeading: string;
  organiserDescription: string;
  aboutHeading: string;
  aboutDescription: string;
  pricingCommissionLabel: string;
  supportEmail: string;
  supportAddress: string;
  footerTagline: string;
  footerCopyright: string;
  authLoginImageUrl: string;
  authSignupImageUrl: string;
}

export interface PlatformMarqueeItemRow {
  id: string;
  name: string;
  subtitle: string;
  badge: "Event" | "Sponsor" | "Partner";
  logoUrl: string;
  websiteUrl: string;
  sortOrder: number;
  active: boolean;
}

export const DEFAULT_CMS_SETTINGS: PlatformCmsSettings = {
  announcementEnabled: false,
  announcementText: "",
  announcementLink: "",
  heroTitle: "Vote for Ghana's Next",
  heroHighlight: "Champions",
  heroHighlightWords: ["Champions", "Winners", "Icons", "Royalty", "Headliners"],
  heroSubtitle:
    "Cast verified votes and buy event passes for Ghanaian awards, pageants, and live shows. Pay with MTN MoMo, Telecel Cash, AT Money, card, or USSD.",
  heroImageUrl: "/images/hero-voter.jpg",
  heroSlideUrls: [
    "/images/hero-voter.jpg",
    "/images/hero-pageant.jpg",
    "/images/hero-awards.jpg",
    "/images/hero-tickets.jpg",
  ],
  heroPrimaryCta: "Browse Competitions",
  heroSecondaryCta: "Host an Event",
  marqueeEnabled: true,
  marqueeHeading: "Active Events, Sponsors & Payment Rails",
  marqueeSubheading: "Live competitions and Ghana payment channels connected to TekVotes",
  organiserHeading:
    "Run your voting competition and box office from one audited ledger",
  organiserDescription:
    "Apply for an organiser account to publish categories, set GHS vote packages, sell QR tickets, delegate roles to your team, and request settlements once voting closes.",
  aboutHeading:
    "Built for Ghanaian awards, pageants, and live shows",
  aboutDescription:
    "Control live leaderboard visibility, combine public votes with judge scores, scan QR passes at the gate, and reconcile every cedi without spreadsheets.",
  pricingCommissionLabel: "10–35% on Base Votes",
  supportEmail: "frametek93@gmail.com",
  supportAddress: "Accra Digital Centre, Ring Road West, Accra, Ghana.",
  footerTagline:
    "Digital voting, event ticketing, and awards management for Ghana.",
  footerCopyright: "© 2026 TekVotes Ghana Ltd. All rights reserved.",
  authLoginImageUrl: "/images/hero-awards.jpg",
  authSignupImageUrl: "/images/brand/10_TekVotes_B2B_Organizer_Pitch_Flyer.jpg",
};

function anonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export function mapCmsRow(row: Record<string, unknown> | null | undefined): PlatformCmsSettings {
  if (!row) return DEFAULT_CMS_SETTINGS;

  const primaryHighlight = String(row.hero_highlight ?? DEFAULT_CMS_SETTINGS.heroHighlight).trim();
  const rawWords = Array.isArray(row.hero_highlight_words)
    ? row.hero_highlight_words.map((w) => String(w).trim()).filter(Boolean)
    : [];
  const heroHighlightWords =
    rawWords.length > 0
      ? rawWords[0]?.toLowerCase() === primaryHighlight.toLowerCase()
        ? rawWords
        : [primaryHighlight, ...rawWords.filter((w) => w.toLowerCase() !== primaryHighlight.toLowerCase())]
      : [
          primaryHighlight || "Champions",
          ...DEFAULT_CMS_SETTINGS.heroHighlightWords.filter(
            (w) => w.toLowerCase() !== (primaryHighlight || "Champions").toLowerCase()
          ),
        ];

  const primaryImage = String(row.hero_image_url || DEFAULT_CMS_SETTINGS.heroImageUrl).trim();
  const rawSlides = Array.isArray(row.hero_slide_urls)
    ? row.hero_slide_urls.map((u) => String(u).trim()).filter(Boolean)
    : [];
  const baseSlides = rawSlides.length > 0 ? rawSlides : DEFAULT_CMS_SETTINGS.heroSlideUrls;
  const heroSlideUrls = baseSlides.includes(primaryImage)
    ? [primaryImage, ...baseSlides.filter((u) => u !== primaryImage)]
    : [primaryImage, ...baseSlides];

  return {
    announcementEnabled: Boolean(row.announcement_enabled ?? DEFAULT_CMS_SETTINGS.announcementEnabled),
    announcementText: String(row.announcement_text ?? DEFAULT_CMS_SETTINGS.announcementText),
    announcementLink: String(row.announcement_link ?? DEFAULT_CMS_SETTINGS.announcementLink),
    heroTitle: String(row.hero_title ?? DEFAULT_CMS_SETTINGS.heroTitle),
    heroHighlight: primaryHighlight || DEFAULT_CMS_SETTINGS.heroHighlight,
    heroHighlightWords,
    heroSubtitle: String(row.hero_subtitle ?? DEFAULT_CMS_SETTINGS.heroSubtitle),
    heroImageUrl: primaryImage,
    heroSlideUrls,
    heroPrimaryCta: String(row.hero_primary_cta ?? DEFAULT_CMS_SETTINGS.heroPrimaryCta),
    heroSecondaryCta: String(row.hero_secondary_cta ?? DEFAULT_CMS_SETTINGS.heroSecondaryCta),
    marqueeEnabled: row.marquee_enabled !== false,
    marqueeHeading: String(row.marquee_heading ?? DEFAULT_CMS_SETTINGS.marqueeHeading),
    marqueeSubheading: String(row.marquee_subheading ?? DEFAULT_CMS_SETTINGS.marqueeSubheading),
    organiserHeading: String(row.organiser_heading ?? DEFAULT_CMS_SETTINGS.organiserHeading),
    organiserDescription: String(row.organiser_description ?? DEFAULT_CMS_SETTINGS.organiserDescription),
    aboutHeading: String(row.about_heading ?? DEFAULT_CMS_SETTINGS.aboutHeading),
    aboutDescription: String(row.about_description ?? DEFAULT_CMS_SETTINGS.aboutDescription),
    pricingCommissionLabel: String(row.pricing_commission_label ?? DEFAULT_CMS_SETTINGS.pricingCommissionLabel),
    supportEmail: String(row.support_email ?? DEFAULT_CMS_SETTINGS.supportEmail),
    supportAddress: String(row.support_address ?? DEFAULT_CMS_SETTINGS.supportAddress),
    footerTagline: String(row.footer_tagline ?? DEFAULT_CMS_SETTINGS.footerTagline),
    footerCopyright: String(row.footer_copyright ?? DEFAULT_CMS_SETTINGS.footerCopyright),
    authLoginImageUrl: String(
      row.auth_login_image_url || DEFAULT_CMS_SETTINGS.authLoginImageUrl
    ).trim(),
    authSignupImageUrl: String(
      row.auth_signup_image_url || DEFAULT_CMS_SETTINGS.authSignupImageUrl
    ).trim(),
  };
}

const fetchCachedCmsSettings = unstable_cache(
  async (): Promise<PlatformCmsSettings> => {
    try {
      const db = anonClient();
      const { data } = await db
        .from("platform_cms_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      return mapCmsRow(data as Record<string, unknown> | null);
    } catch {
      return DEFAULT_CMS_SETTINGS;
    }
  },
  ["platform-cms-settings"],
  { revalidate: 120, tags: ["cms"] },
);

export const getPlatformCmsSettings = cache(fetchCachedCmsSettings);
