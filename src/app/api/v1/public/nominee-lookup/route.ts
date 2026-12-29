import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { escapeIlikePattern } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`nominee-lookup:ip:${ip}`, 60, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const rawCode = (req.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,24}$/.test(rawCode)) {
    return NextResponse.json(
      {
        error: "INVALID_CODE",
        message: "Enter a valid nominee code (letters, numbers, or hyphens, e.g. ROY-01).",
      },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: entries, error } = await admin
    .from("contestant_entries")
    .select(
      "id, event_id, public_code, status, contestants(display_name, profile_public_id), events!inner(id, slug, name, approval_status, publication_status, voting_status, voting_opens_at, voting_closes_at)",
    )
    .ilike("public_code", escapeIlikePattern(rawCode))
    .eq("status", "approved")
    .eq("events.approval_status", "approved")
    .eq("events.publication_status", "published")
    .limit(5);

  if (error) {
    return NextResponse.json(
      { error: "LOOKUP_FAILED", message: "Could not look up nominee code right now." },
      { status: 500 },
    );
  }

  if (!entries || entries.length === 0) {
    return NextResponse.json({ matches: [] });
  }

  const entryIds = entries.map((e) => String(e.id));
  const { data: catEntries } = await admin
    .from("category_entries")
    .select(
      "id, entry_id, category_id, status, event_categories(id, name, unit_price_minor, voting_enabled, results_state, live_visibility, contestant_results_visible), category_entry_tallies(total_votes)",
    )
    .in("entry_id", entryIds)
    .eq("status", "active");

  const catIds = Array.from(
    new Set((catEntries ?? []).map((ce) => String(ce.category_id))),
  );
  const { data: pkgRows } = catIds.length
    ? await admin
        .from("vote_packages")
        .select("id, category_id, label, votes, price_minor, sort_order")
        .in("category_id", catIds)
        .eq("active", true)
        .order("sort_order", { ascending: true })
    : { data: [] as never[] };

  const packagesByCat = new Map<
    string,
    Array<{ id: string; label: string; votes: number; priceMinor: number }>
  >();
  for (const p of pkgRows ?? []) {
    const cid = String(p.category_id);
    const list = packagesByCat.get(cid) ?? [];
    list.push({
      id: String(p.id),
      label: String(p.label),
      votes: Number(p.votes),
      priceMinor: Number(p.price_minor),
    });
    packagesByCat.set(cid, list);
  }

  type EvJoin =
    | {
        id: string;
        slug: string;
        name: string;
        approval_status: string;
        publication_status: string;
        voting_status: string;
        voting_opens_at: string | null;
        voting_closes_at: string | null;
      }
    | {
        id: string;
        slug: string;
        name: string;
        approval_status: string;
        publication_status: string;
        voting_status: string;
        voting_opens_at: string | null;
        voting_closes_at: string | null;
      }[]
    | null;

  type ConJoin =
    | { display_name: string; profile_public_id: string | null }
    | { display_name: string; profile_public_id: string | null }[]
    | null;

  type CatJoin =
    | {
        id: string;
        name: string;
        unit_price_minor: number;
        voting_enabled: boolean;
        results_state: string;
        live_visibility: string;
        contestant_results_visible: boolean | null;
      }
    | {
        id: string;
        name: string;
        unit_price_minor: number;
        voting_enabled: boolean;
        results_state: string;
        live_visibility: string;
        contestant_results_visible: boolean | null;
      }[]
    | null;

  type TallyJoin = { total_votes: number } | { total_votes: number }[] | null;

  const nowMs = Date.now();
  const matches = [];

  for (const entry of entries) {
    const evRaw = entry.events as EvJoin;
    const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
    const conRaw = entry.contestants as ConJoin;
    const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
    if (!ev || !con) continue;

    const opensAt = ev.voting_opens_at ? new Date(ev.voting_opens_at).getTime() : null;
    const closesAt = ev.voting_closes_at ? new Date(ev.voting_closes_at).getTime() : null;
    const withinWindow =
      (opensAt == null || opensAt <= nowMs) && (closesAt == null || closesAt > nowMs);

    const matchingCes = (catEntries ?? []).filter(
      (ce) => String(ce.entry_id) === String(entry.id),
    );

    for (const ce of matchingCes) {
      const catRaw = ce.event_categories as CatJoin;
      const cat = Array.isArray(catRaw) ? catRaw[0] : catRaw;
      if (!cat) continue;
      const tallyRaw = ce.category_entry_tallies as TallyJoin;
      const tally = Array.isArray(tallyRaw) ? tallyRaw[0] : tallyRaw;

      const votingOpen =
        ev.voting_status === "active" && withinWindow && Boolean(cat.voting_enabled);
      const canShowRawVoteCounts =
        (cat.results_state === "live" || cat.results_state === "final") &&
        cat.contestant_results_visible !== false &&
        cat.live_visibility === "counts";

      matches.push({
        categoryEntryId: String(ce.id),
        code: String(entry.public_code),
        name: String(con.display_name),
        photo: con.profile_public_id ? String(con.profile_public_id) : null,
        eventId: String(ev.id),
        eventSlug: String(ev.slug),
        eventName: String(ev.name),
        categoryName: String(cat.name),
        unitPriceGhs: Number(cat.unit_price_minor) / 100,
        votes: canShowRawVoteCounts ? Number(tally?.total_votes ?? 0) : 0,
        votingOpen,
        packages: packagesByCat.get(String(cat.id)) ?? [],
      });
    }
  }

  return NextResponse.json({ matches });
}
