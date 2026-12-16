import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export const revalidate = 3600;

const APP_ORIGIN = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tekvotes.com"
).replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${APP_ORIGIN}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${APP_ORIGIN}/competitions`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${APP_ORIGIN}/nominate`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${APP_ORIGIN}/tickets`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${APP_ORIGIN}/pricing`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${APP_ORIGIN}/apply`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${APP_ORIGIN}/verify`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${APP_ORIGIN}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${APP_ORIGIN}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${APP_ORIGIN}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return staticRoutes;
  }

  try {
    const supabase = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [{ data: events }, { data: orgs }, { data: entries }] = await Promise.all([
      supabase
        .from("events")
        .select("id, slug, event_type, updated_at")
        .eq("publication_status", "published")
        .eq("approval_status", "approved")
        .order("updated_at", { ascending: false })
        .limit(500),
      supabase
        .from("organizations")
        .select("slug, created_at")
        .eq("status", "approved")
        .limit(300),
      supabase
        .from("category_entries")
        .select("event_id, updated_at, contestant_entries(public_code)")
        .eq("status", "active")
        .limit(1000),
    ]);

    const eventSlugById = new Map<string, string>();
    const eventRoutes: MetadataRoute.Sitemap = [];

    for (const ev of events ?? []) {
      const slug = String(ev.slug);
      eventSlugById.set(String(ev.id), slug);
      const isTicketOnly = ev.event_type === "ticketed_event";
      eventRoutes.push({
        url: `${APP_ORIGIN}/${isTicketOnly ? "tickets" : "competitions"}/${encodeURIComponent(slug)}`,
        lastModified: ev.updated_at ? new Date(String(ev.updated_at)) : now,
        changeFrequency: "daily",
        priority: 0.85,
      });
    }

    const orgRoutes: MetadataRoute.Sitemap = (orgs ?? []).map((o) => ({
      url: `${APP_ORIGIN}/organisers/${encodeURIComponent(String(o.slug))}`,
      lastModified: o.created_at ? new Date(String(o.created_at)) : now,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    type CeEmbed = { public_code?: string | null } | { public_code?: string | null }[] | null;
    const contestantRoutes: MetadataRoute.Sitemap = [];
    const seenContestantUrls = new Set<string>();

    for (const row of entries ?? []) {
      const evSlug = eventSlugById.get(String(row.event_id));
      if (!evSlug) continue;
      const ceRaw = row.contestant_entries as CeEmbed;
      const ce = Array.isArray(ceRaw) ? ceRaw[0] : ceRaw;
      const code = ce?.public_code ? String(ce.public_code) : "";
      if (!code) continue;
      const url = `${APP_ORIGIN}/competitions/${encodeURIComponent(evSlug)}/contestants/${encodeURIComponent(code)}`;
      if (seenContestantUrls.has(url)) continue;
      seenContestantUrls.add(url);
      contestantRoutes.push({
        url,
        lastModified: row.updated_at ? new Date(String(row.updated_at)) : now,
        changeFrequency: "daily",
        priority: 0.75,
      });
    }

    return [...staticRoutes, ...eventRoutes, ...orgRoutes, ...contestantRoutes];
  } catch {
    return staticRoutes;
  }
}
