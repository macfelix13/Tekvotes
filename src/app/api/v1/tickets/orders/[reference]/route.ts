import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { fulfillTicketOrderByReference } from "@/lib/paystack";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export const maxDuration = 30;

const SAFE_TICKET_REF_RE = /^TT-[0-9A-Z]{4,12}-[0-9A-Z]{4,16}(?:-[0-9]{2,4})?$/;

const ORDER_SELECT =
  "id, reference, status, buyer_name, buyer_phone_e164, buyer_email, quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor, currency, channel, paid_at, created_at, events(name, slug, venue, venue_map_url, event_date), event_ticket_tiers(name)";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  const { reference } = await context.params;
  const cleaned = reference.trim().toUpperCase();
  if (!SAFE_TICKET_REF_RE.test(cleaned)) {
    return NextResponse.json(
      { error: "INVALID_REF", message: "Enter a valid ticket reference." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const isPollOnly = req.nextUrl.searchParams.get("poll") === "1";

  if (isPollOnly) {
    const [refLimit, ipCeiling] = await Promise.all([
      checkRateLimit(`ticket-poll:${ip}:${cleaned}`, 40, 60),
      checkRateLimit(`ticket-poll-ip:${ip}`, 600, 60),
    ]);
    if (!refLimit.allowed) return rateLimitResponse(refLimit.retryAfterSeconds);
    if (!ipCeiling.allowed) return rateLimitResponse(ipCeiling.retryAfterSeconds);
  } else {
    const limit = await checkRateLimit(`ticket-lookup:ip:${ip}`, 120, 60);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }
  }

  const admin = createAdminClient();

  // Check direct order reference first (case-insensitive)
  let orderRef = cleaned;
  if (/^TT-[0-9A-Z]+-[0-9A-Z]+-[0-9]{2}$/.test(cleaned)) {
    orderRef = cleaned.replace(/-[0-9]{2}$/, "");
  }

  let { data: order, error: orderErr } = await admin
    .from("ticket_orders")
    .select(ORDER_SELECT)
    .eq("reference", orderRef)
    .maybeSingle();

  if (orderErr) {
    console.error("Ticket order lookup error:", orderErr.message);
    return NextResponse.json(
      { error: "LOOKUP_FAILED", message: "Failed to query ticket order." },
      { status: 500 }
    );
  }

  // Fallback: look up directly in issued_tickets in case an individual pass code was entered
  if (!order) {
    const { data: passMatch } = await admin
      .from("issued_tickets")
      .select("order_id")
      .eq("ticket_code", cleaned)
      .maybeSingle();

    if (passMatch?.order_id) {
      const byId = await admin
        .from("ticket_orders")
        .select(ORDER_SELECT)
        .eq("id", passMatch.order_id)
        .maybeSingle();
      order = byId.data;
      orderErr = byId.error;
      if (orderErr) {
        console.error("Ticket order by ID lookup error:", orderErr.message);
        return NextResponse.json(
          { error: "LOOKUP_FAILED", message: "Failed to query ticket order." },
          { status: 500 }
        );
      }
    }
  }

  if (!order) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Ticket order not found." },
      { status: 404 }
    );
  }

  if (
    !isPollOnly &&
    (order.status === "pending" ||
      order.status === "payment_initiated" ||
      order.status === "expired" ||
      order.status === "failed")
  ) {
    const verifyBudget = await checkRateLimit(`paystack-verify:${order.reference}`, 8, 60);
    if (verifyBudget.allowed) {
      try {
        await fulfillTicketOrderByReference(String(order.reference));
        const refreshed = await admin
        .from("ticket_orders")
        .select(ORDER_SELECT)
        .eq("id", order.id)
        .maybeSingle();
      if (refreshed.data) order = refreshed.data;
      } catch (err) {
        console.warn(
          "Paystack verify on ticket lookup:",
          err instanceof Error ? err.message : err
        );
      }
    }
  }

  const { data: passes } = await admin
    .from("issued_tickets")
    .select("id, ticket_code, holder_name, status, checked_in_at")
    .eq("order_id", order.id)
    .order("ticket_code", { ascending: true });

  type EvObj = { name: string; slug: string; venue: string | null; venue_map_url?: string | null; event_date: string | null };
  type EvJoin = EvObj | EvObj[] | null;
  type TierObj = { name: string };
  type TierJoin = TierObj | TierObj[] | null;
  const evRaw = order.events as EvJoin;
  const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
  const tierRaw = order.event_ticket_tiers as TierJoin;
  const tier = Array.isArray(tierRaw) ? tierRaw[0] : tierRaw;

  return NextResponse.json({
    ticketReceipt: {
      orderId: order.id,
      reference: order.reference,
      status: order.status,
      buyerName: order.buyer_name,
      eventName: ev?.name ?? "Event",
      eventSlug: ev?.slug ?? "",
      venue: ev?.venue ?? null,
      venueMapUrl: ev?.venue_map_url ?? null,
      eventDate: ev?.event_date ?? null,
      tierName: tier?.name ?? "Ticket",
      quantity: Number(order.quantity),
      unitPriceMinor: Number(order.unit_price_minor),
      baseAmountMinor: Number(order.base_amount_minor),
      surchargeMinor: Number(order.surcharge_minor),
      totalAmountMinor: Number(order.total_amount_minor),
      currency: order.currency,
      channel: order.channel || "paystack",
      createdAt: order.created_at,
      paidAt: order.paid_at,
      passes: (passes ?? []).map((p) => ({
        id: p.id,
        ticketCode: p.ticket_code,
        holderName: p.holder_name,
        status: p.status,
        checkedInAt: p.checked_in_at,
      })),
    },
  });
}
