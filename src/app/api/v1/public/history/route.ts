import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkBotProtection } from "@/lib/bot-protection";
import { normalizeGhanaPhone } from "@/lib/phone";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { escapeIlikePattern } from "@/lib/security";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const HistoryLookupSchema = z.object({
  query: z.string().trim().max(160).optional(),
});

export interface VoterHistoryVoteItem {
  id: string;
  reference: string;
  status: string;
  votes: number;
  totalAmountMinor: number;
  currency: string;
  createdAt: string;
  creditedAt: string | null;
  eventName: string;
  eventSlug: string | null;
  categoryName: string;
  contestantName: string;
  contestantCode: string;
}

export interface VoterHistoryTicketPass {
  id: string;
  ticketCode: string;
  holderName: string;
  status: string;
  checkedInAt: string | null;
}

export interface VoterHistoryTicketItem {
  id: string;
  reference: string;
  status: string;
  quantity: number;
  totalAmountMinor: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  eventName: string;
  eventSlug: string | null;
  venue: string | null;
  eventDate: string | null;
  tierName: string;
  passesLocked: boolean;
  passes: VoterHistoryTicketPass[];
}

function maskTicketCode(code: string): string {
  const trimmed = code.trim();
  if (trimmed.length <= 4) return "TT-••••";
  return `TT-••••••-${trimmed.slice(-2)}`;
}

function maskOrderRef(ref: string): string {
  const trimmed = ref.trim();
  if (trimmed.length <= 4) return "TT-••••";
  return `TT-••••-${trimmed.slice(-4)}`;
}

export async function POST(req: NextRequest) {
  try {
    const bot = await checkBotProtection(req);
    if (bot.blocked && bot.response) return bot.response;

    const ip = getClientIp(req);
    const limit = await checkRateLimit(`history:ip:${ip}`, 15, 60);
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many lookup requests. Please wait a minute and try again."
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = HistoryLookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Enter a valid phone number or email address." },
        { status: 400 }
      );
    }

    const rawQuery = (parsed.data.query ?? "").trim();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let matchedBy: "phone" | "email" | "account";
    let phoneE164: string | null = null;
    let emailLower: string | null = null;

    if (rawQuery) {
      if (rawQuery.includes("@")) {
        const emailParsed = z.string().email().safeParse(rawQuery);
        if (!emailParsed.success) {
          return NextResponse.json(
            { error: "INVALID_EMAIL", message: "Please enter a valid email address." },
            { status: 400 }
          );
        }
        emailLower = emailParsed.data.toLowerCase();
        matchedBy = "email";
      } else {
        const normalized = normalizeGhanaPhone(rawQuery);
        if (!normalized) {
          return NextResponse.json(
            {
              error: "INVALID_PHONE",
              message: "Enter a valid mobile number (e.g. 0241234567 or +233241234567) or email address.",
            },
            { status: 400 }
          );
        }
        phoneE164 = normalized;
        matchedBy = "phone";
      }
    } else if (user) {
      matchedBy = "account";
      emailLower = user.email ? user.email.toLowerCase() : null;
    } else {
      return NextResponse.json(
        { error: "QUERY_REQUIRED", message: "Enter your mobile number or email address to look up your history." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // 1. Resolve matching voter IDs
    let voterIds: string[] = [];
    if (matchedBy === "phone" && phoneE164) {
      const { data: voters } = await admin
        .from("voters")
        .select("id")
        .eq("phone_e164", phoneE164)
        .limit(20);
      voterIds = (voters ?? []).map((v) => String(v.id));
    } else if (matchedBy === "email" && emailLower) {
      const { data: voters } = await admin
        .from("voters")
        .select("id")
        .ilike("email", escapeIlikePattern(emailLower))
        .limit(20);
      voterIds = (voters ?? []).map((v) => String(v.id));
    } else if (matchedBy === "account" && user) {
      const [{ data: byUser }, { data: byEmail }] = await Promise.all([
        admin.from("voters").select("id").eq("user_id", user.id).limit(20),
        emailLower
          ? admin
              .from("voters")
              .select("id")
              .ilike("email", escapeIlikePattern(emailLower))
              .limit(20)
          : Promise.resolve({ data: [] as { id: string }[] }),
      ]);
      const idSet = new Set<string>();
      for (const v of byUser ?? []) idSet.add(String(v.id));
      for (const v of byEmail ?? []) idSet.add(String(v.id));
      voterIds = Array.from(idSet);
    }

    // 2. Fetch voting_orders + ticket_orders in parallel
    const voteOrdersPromise =
      voterIds.length > 0
        ? admin
            .from("voting_orders")
            .select(
              "id, reference, status, event_id, category_id, category_entry_id, snapshot_votes, snapshot_amount_minor, snapshot_currency, created_at, credited_at"
            )
            .in("voter_id", voterIds)
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] as never[], error: null });

    const ticketOrdersPromise =
      matchedBy === "phone" && phoneE164
        ? admin
            .from("ticket_orders")
            .select(
              "id, reference, status, quantity, total_amount_minor, currency, created_at, paid_at, events(name, slug, venue, event_date), event_ticket_tiers(name)"
            )
            .eq("buyer_phone_e164", phoneE164)
            .order("created_at", { ascending: false })
            .limit(50)
        : emailLower
          ? admin
              .from("ticket_orders")
              .select(
                "id, reference, status, quantity, total_amount_minor, currency, created_at, paid_at, events(name, slug, venue, event_date), event_ticket_tiers(name)"
              )
              .ilike("buyer_email", escapeIlikePattern(emailLower))
              .order("created_at", { ascending: false })
              .limit(50)
          : Promise.resolve({ data: [] as never[], error: null });

    const [{ data: voteRows, error: voteErr }, { data: ticketRows, error: ticketErr }] = await Promise.all([
      voteOrdersPromise,
      ticketOrdersPromise,
    ]);

    if (voteErr) {
      console.error("Voter history voting_orders error:", voteErr.message);
      return NextResponse.json({ error: "LOOKUP_FAILED", message: "Failed to load voting history." }, { status: 500 });
    }
    if (ticketErr) {
      console.error("Voter history ticket_orders error:", ticketErr.message);
      return NextResponse.json({ error: "LOOKUP_FAILED", message: "Failed to load ticket history." }, { status: 500 });
    }

    // 3. Hydrate voting_orders metadata (events, categories, category_entries)
    const eventIds = [...new Set((voteRows ?? []).map((v) => String(v.event_id)))];
    const categoryIds = [...new Set((voteRows ?? []).map((v) => String(v.category_id)))];
    const entryIds = [...new Set((voteRows ?? []).map((v) => String(v.category_entry_id)))];
    const ticketOrderIds = (ticketRows ?? []).map((t) => String(t.id));

    const [{ data: evRows }, { data: catRows }, { data: ceRows }, { data: passRows }] = await Promise.all([
      eventIds.length > 0
        ? admin.from("events").select("id, name, slug").in("id", eventIds)
        : Promise.resolve({ data: [] as { id: string; name: string; slug: string }[] }),
      categoryIds.length > 0
        ? admin.from("event_categories").select("id, name").in("id", categoryIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      entryIds.length > 0
        ? admin
            .from("category_entries")
            .select("id, contestant_entries(public_code, contestants(display_name))")
            .in("id", entryIds)
        : Promise.resolve({ data: [] as never[] }),
      ticketOrderIds.length > 0
        ? admin
            .from("issued_tickets")
            .select("id, order_id, ticket_code, holder_name, status, checked_in_at")
            .in("order_id", ticketOrderIds)
            .order("ticket_code", { ascending: true })
        : Promise.resolve({ data: [] as never[] }),
    ]);

    const eventMap = new Map((evRows ?? []).map((e) => [String(e.id), { name: String(e.name), slug: String(e.slug) }]));
    const catMap = new Map((catRows ?? []).map((c) => [String(c.id), String(c.name)]));

    type ContestantEmbed = { display_name?: string | null } | { display_name?: string | null }[] | null;
    type EntryEmbed =
      | { public_code?: string | null; contestants?: ContestantEmbed }
      | { public_code?: string | null; contestants?: ContestantEmbed }[]
      | null;

    const entryMap = new Map<string, { name: string; code: string }>();
    for (const ce of ceRows ?? []) {
      const entryRaw = (ce as { contestant_entries?: EntryEmbed }).contestant_entries ?? null;
      const entry = Array.isArray(entryRaw) ? entryRaw[0] : entryRaw;
      const conRaw = entry?.contestants ?? null;
      const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
      entryMap.set(String((ce as { id: string }).id), {
        name: String(con?.display_name ?? "Contestant"),
        code: String(entry?.public_code ?? "—"),
      });
    }

    const passesByOrder = new Map<string, VoterHistoryTicketPass[]>();
    for (const p of passRows ?? []) {
      const row = p as {
        id: string;
        order_id: string;
        ticket_code: string;
        holder_name: string;
        status: string;
        checked_in_at: string | null;
      };
      const list = passesByOrder.get(String(row.order_id)) ?? [];
      list.push({
        id: String(row.id),
        ticketCode: String(row.ticket_code),
        holderName: String(row.holder_name),
        status: String(row.status),
        checkedInAt: row.checked_in_at ?? null,
      });
      passesByOrder.set(String(row.order_id), list);
    }

    const votes: VoterHistoryVoteItem[] = (voteRows ?? []).map((v) => {
      const ev = eventMap.get(String(v.event_id));
      const ce = entryMap.get(String(v.category_entry_id));
      return {
        id: String(v.id),
        reference: String(v.reference),
        status: String(v.status),
        votes: Number(v.snapshot_votes ?? 0),
        totalAmountMinor: Number(v.snapshot_amount_minor ?? 0),
        currency: String(v.snapshot_currency ?? "GHS"),
        createdAt: String(v.created_at),
        creditedAt: (v.credited_at as string | null) ?? null,
        eventName: ev?.name ?? "Competition",
        eventSlug: ev?.slug ?? null,
        categoryName: catMap.get(String(v.category_id)) ?? "Category",
        contestantName: ce?.name ?? "Contestant",
        contestantCode: ce?.code ?? "—",
      };
    });

    type TicketEventEmbed =
      | { name?: string; slug?: string; venue?: string | null; event_date?: string | null }
      | { name?: string; slug?: string; venue?: string | null; event_date?: string | null }[]
      | null;
    type TierEmbed = { name?: string } | { name?: string }[] | null;

    const lockPasses = matchedBy !== "account";

    const tickets: VoterHistoryTicketItem[] = (ticketRows ?? []).map((t) => {
      const evRaw = (t as { events?: TicketEventEmbed }).events ?? null;
      const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
      const tierRaw = (t as { event_ticket_tiers?: TierEmbed }).event_ticket_tiers ?? null;
      const tier = Array.isArray(tierRaw) ? tierRaw[0] : tierRaw;
      const rawPasses = passesByOrder.get(String(t.id)) ?? [];

      return {
        id: String(t.id),
        reference: lockPasses ? maskOrderRef(String(t.reference)) : String(t.reference),
        status: String(t.status),
        quantity: Number(t.quantity ?? 1),
        totalAmountMinor: Number(t.total_amount_minor ?? 0),
        currency: String(t.currency ?? "GHS"),
        createdAt: String(t.created_at),
        paidAt: (t.paid_at as string | null) ?? null,
        eventName: String(ev?.name ?? "Ticketed Event"),
        eventSlug: ev?.slug ? String(ev.slug) : null,
        venue: ev?.venue ? String(ev.venue) : null,
        eventDate: ev?.event_date ? String(ev.event_date) : null,
        tierName: String(tier?.name ?? "Ticket"),
        passesLocked: lockPasses,
        passes: lockPasses
          ? rawPasses.map((p) => ({
              ...p,
              ticketCode: maskTicketCode(p.ticketCode),
              holderName: "Protected — sign in to reveal",
            }))
          : rawPasses,
      };
    });

    return NextResponse.json({
      matchedBy,
      votes,
      tickets,
    });
  } catch (err) {
    console.error("Voter history error:", err);
    return NextResponse.json({ error: "SERVER_ERROR", message: "Unexpected error looking up history." }, { status: 500 });
  }
}
