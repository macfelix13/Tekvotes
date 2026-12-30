import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { z } from "zod";
import { getCurrentUser, requireApiOrgPerm } from "@/lib/auth";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 30;

function pdfSafe(input: string | null | undefined, fallback = "-"): string {
  if (!input) return fallback;
  const normalized = input
    .normalize("NFKD")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00B7/g, "-")
    .replace(/\u00D7/g, "x")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
  return normalized || fallback;
}

function fmtMoney(minor: number, currency = "GHS"): string {
  return `${pdfSafe(currency, "GHS")} ${(Number(minor || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtUtc(iso: string | null | undefined): string {
  if (!iso) return "Not set";
  return `${String(iso).replace("T", " ").slice(0, 19)} UTC`;
}

function labelChannel(ch: string | null | undefined): string {
  const clean = (ch || "paystack").toLowerCase();
  if (clean.includes("momo") || clean.includes("mobile_money")) return "Mobile Money";
  if (clean.includes("card")) return "Visa / Mastercard";
  if (clean.includes("ussd")) return "USSD Offline";
  if (clean.includes("promo")) return "Complimentary Promo";
  return clean.replace(/_/g, " ").toUpperCase();
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHENTICATED", message: "Sign in required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "INVALID_ID", message: "Invalid event ID." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("events")
    .select(
      "id, organization_id, slug, public_code, name, event_type, venue, event_date, approval_status, voting_status, voting_opens_at, voting_closes_at, currency, commission_bps, organizations(name)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!ev) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Event not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    String(ev.organization_id),
    ["event.results.view_internal", "event.settings.manage", "settlement.request"],
    { eventId: String(ev.id) }
  );
  if (!auth.ok) return auth.response;

  const limit = await checkRateLimit(`event-audit-pdf:${auth.user.id}`, 25, 300);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many PDF exports. Please wait a minute.");
  }

  const [
    { data: voteOrders },
    { data: ticketOrders },
    { data: issuedTickets },
    { data: ticketTiers },
    { data: categories },
    { data: catEntries },
    { data: tallies },
  ] = await Promise.all([
    admin
      .from("voting_orders")
      .select(
        "id, status, snapshot_votes, snapshot_base_amount_minor, snapshot_amount_minor, commission_bps"
      )
      .eq("event_id", ev.id)
      .limit(10000),
    admin
      .from("ticket_orders")
      .select("id, status, quantity, base_amount_minor, total_amount_minor, discount_minor, commission_bps, channel")
      .eq("event_id", ev.id)
      .limit(10000),
    admin.from("issued_tickets").select("id, status").eq("event_id", ev.id).limit(10000),
    admin
      .from("event_ticket_tiers")
      .select("id, name, price_minor, capacity, sold_count")
      .eq("event_id", ev.id)
      .order("price_minor", { ascending: true }),
    admin.from("event_categories").select("id, name").eq("event_id", ev.id),
    admin
      .from("category_entries")
      .select("id, category_id, contestant_entries(public_code, contestants(display_name))")
      .eq("event_id", ev.id),
    admin.from("category_entry_tallies").select("category_entry_id, total_votes").eq("event_id", ev.id),
  ]);

  type OrgJoin = { name: string } | { name: string }[] | null;
  const orgRaw = ev.organizations as OrgJoin;
  const orgName = (Array.isArray(orgRaw) ? orgRaw[0]?.name : orgRaw?.name) ?? "Organization";
  const currency = String(ev.currency || "GHS");
  const defaultCommBps = Number(ev.commission_bps ?? 1000);

  // Aggregate Votes
  const creditedVotes = (voteOrders ?? []).filter((v) => v.status === "credited");
  const uncreditedPaidVotes = (voteOrders ?? []).filter((v) => v.status === "paid_uncredited").length;
  let totalVotesCast = 0;
  let voteBaseMinor = 0;
  let voteGrossMinor = 0;
  let voteCommissionMinor = 0;
  const channelMap = new Map<string, { orders: number; grossMinor: number }>();

  for (const v of creditedVotes) {
    const votes = Number(v.snapshot_votes ?? 0);
    const base = Number(v.snapshot_base_amount_minor ?? 0);
    const gross = Number(v.snapshot_amount_minor ?? 0);
    const bps = Number(v.commission_bps ?? defaultCommBps);
    const comm = Math.round((base * bps) / 10000);
    totalVotesCast += votes;
    voteBaseMinor += base;
    voteGrossMinor += gross;
    voteCommissionMinor += comm;

    const ch = labelChannel("mobile_money");
    const prev = channelMap.get(ch) ?? { orders: 0, grossMinor: 0 };
    channelMap.set(ch, { orders: prev.orders + 1, grossMinor: prev.grossMinor + gross });
  }

  // Aggregate Tickets
  const paidTickets = (ticketOrders ?? []).filter((t) => t.status === "paid");
  let totalTicketsSold = 0;
  let ticketBaseMinor = 0;
  let ticketGrossMinor = 0;
  let ticketCommissionMinor = 0;
  let ticketDiscountMinor = 0;

  for (const t of paidTickets) {
    const qty = Number(t.quantity ?? 0);
    const base = Number(t.base_amount_minor ?? 0);
    const gross = Number(t.total_amount_minor ?? 0);
    const disc = Number(t.discount_minor ?? 0);
    const bps = Number(t.commission_bps ?? defaultCommBps);
    const comm = Math.round((base * bps) / 10000);
    totalTicketsSold += qty;
    ticketBaseMinor += base;
    ticketGrossMinor += gross;
    ticketCommissionMinor += comm;
    ticketDiscountMinor += disc;

    const ch = labelChannel(t.channel);
    const prev = channelMap.get(ch) ?? { orders: 0, grossMinor: 0 };
    channelMap.set(ch, { orders: prev.orders + 1, grossMinor: prev.grossMinor + gross });
  }

  const totalIssued = (issuedTickets ?? []).filter((p) => p.status !== "cancelled").length;
  const totalCheckedIn = (issuedTickets ?? []).filter((p) => p.status === "checked_in").length;
  const checkInPct = totalIssued > 0 ? ((totalCheckedIn / totalIssued) * 100).toFixed(1) : "0.0";

  const combinedBaseMinor = voteBaseMinor + ticketBaseMinor;
  const combinedGrossMinor = voteGrossMinor + ticketGrossMinor;
  const combinedCommissionMinor = voteCommissionMinor + ticketCommissionMinor;
  const netOrganizerMinor = Math.max(0, combinedBaseMinor - combinedCommissionMinor);

  // Contestant standings
  const catNameById = new Map((categories ?? []).map((c) => [String(c.id), String(c.name)]));
  const tallyByCe = new Map((tallies ?? []).map((t) => [String(t.category_entry_id), Number(t.total_votes ?? 0)]));

  type ConEmbed = { display_name: string } | { display_name: string }[] | null;
  type EntryEmbed = { public_code: string; contestants: ConEmbed } | { public_code: string; contestants: ConEmbed }[] | null;

  const standings = (catEntries ?? [])
    .map((ce) => {
      const entRaw = ce.contestant_entries as EntryEmbed;
      const ent = Array.isArray(entRaw) ? entRaw[0] : entRaw;
      const conRaw = ent?.contestants ?? null;
      const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
      return {
        code: String(ent?.public_code ?? "-"),
        name: String(con?.display_name ?? "Contestant"),
        category: catNameById.get(String(ce.category_id)) ?? "Category",
        votes: tallyByCe.get(String(ce.id)) ?? 0,
      };
    })
    .sort((a, b) => b.votes - a.votes);

  const generatedIso = new Date().toISOString();
  const auditDigest = createHash("sha256")
    .update(
      [
        ev.id,
        totalVotesCast,
        totalTicketsSold,
        combinedGrossMinor,
        combinedCommissionMinor,
        netOrganizerMinor,
        generatedIso,
      ].join("|")
    )
    .digest("hex")
    .slice(0, 32);

  // Build PDF
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.067, 0.075, 0.11);
  const indigo = rgb(0.18, 0.149, 0.62);
  const gold = rgb(0.918, 0.702, 0.22);
  const emerald = rgb(0.051, 0.541, 0.357);
  const slate = rgb(0.34, 0.36, 0.44);
  const borderCol = rgb(0.88, 0.87, 0.84);
  const lightBg = rgb(0.97, 0.965, 0.95);
  const white = rgb(1, 1, 1);

  let page: PDFPage = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  let y = height - 40;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = height - 48;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(36);
    page.drawText(pdfSafe(title).toUpperCase(), {
      x: 40,
      y,
      size: 10,
      font: fontBold,
      color: indigo,
    });
    y -= 6;
    page.drawLine({
      start: { x: 40, y },
      end: { x: width - 40, y },
      thickness: 0.8,
      color: borderCol,
    });
    y -= 16;
  };

  const drawRow = (label: string, value: string, fontVal: PDFFont = fontBold, valColor = navy) => {
    ensureSpace(18);
    page.drawText(pdfSafe(label), { x: 48, y, size: 9.5, font: fontRegular, color: slate });
    page.drawText(pdfSafe(value), { x: 320, y, size: 9.5, font: fontVal, color: valColor });
    y -= 16;
  };

  // Top Header Banner
  page.drawRectangle({ x: 0, y: height - 108, width, height: 108, color: navy });
  page.drawText("TEKVOTES GHANA  -  OFFICIAL POST-EVENT AUDIT REPORT", {
    x: 40,
    y: height - 34,
    size: 9.5,
    font: fontBold,
    color: gold,
  });
  page.drawText(pdfSafe(String(ev.name)).slice(0, 44), {
    x: 40,
    y: height - 60,
    size: 18,
    font: fontBold,
    color: white,
  });
  page.drawText(
    `Org: ${pdfSafe(orgName).slice(0, 32)}  |  Code: ${pdfSafe(String(ev.public_code))}  |  Status: ${pdfSafe(String(ev.voting_status)).toUpperCase()}`,
    { x: 40, y: height - 84, size: 9, font: fontMono, color: rgb(0.84, 0.86, 0.94) }
  );

  y = height - 134;

  // Summary Cards Box
  page.drawRectangle({
    x: 40,
    y: y - 72,
    width: width - 80,
    height: 72,
    color: lightBg,
    borderColor: borderCol,
    borderWidth: 1,
  });

  page.drawText("TOTAL VOTES CAST", { x: 54, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(totalVotesCast.toLocaleString("en-US"), { x: 54, y: y - 40, size: 15, font: fontBold, color: indigo });
  page.drawText(`${creditedVotes.length} paid order(s)`, { x: 54, y: y - 56, size: 8, font: fontRegular, color: slate });

  page.drawText("TICKETS CHECK-IN", { x: 200, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(`${totalCheckedIn} / ${totalIssued}`, { x: 200, y: y - 40, size: 15, font: fontBold, color: navy });
  page.drawText(`${checkInPct}% gate attendance`, { x: 200, y: y - 56, size: 8, font: fontRegular, color: slate });

  page.drawText("NET ORGANISER SHARE", { x: 360, y: y - 20, size: 7.5, font: fontBold, color: slate });
  page.drawText(fmtMoney(netOrganizerMinor, currency), { x: 360, y: y - 40, size: 15, font: fontBold, color: emerald });
  page.drawText(`After ${(defaultCommBps / 100).toFixed(1)}% commission`, { x: 360, y: y - 56, size: 8, font: fontRegular, color: slate });

  y -= 98;

  // Event & Financial Ledger Breakdown
  drawSectionHeading("1. Event Schedule & Financial Reconciliation");
  drawRow("Event Type & Venue", `${pdfSafe(String(ev.event_type)).replace(/_/g, " ")} | ${pdfSafe(ev.venue, "Online / TBA")}`, fontRegular);
  drawRow("Voting Window (Opens / Closes)", `${fmtUtc(ev.voting_opens_at)} -> ${fmtUtc(ev.voting_closes_at)}`, fontRegular);
  drawRow("Gross Collected (incl. Buyer Fees)", fmtMoney(combinedGrossMinor, currency), fontMono);
  drawRow("Base Revenue (Votes + Tickets)", `${fmtMoney(combinedBaseMinor, currency)} (Votes: ${fmtMoney(voteBaseMinor, currency)}, Tickets: ${fmtMoney(ticketBaseMinor, currency)})`, fontMono);
  drawRow("Platform Commission Deducted", fmtMoney(combinedCommissionMinor, currency), fontMono);
  if (ticketDiscountMinor > 0) {
    drawRow("Promo Code Discounts Applied", fmtMoney(ticketDiscountMinor, currency), fontMono);
  }
  drawRow("Net Organiser Entitlement", fmtMoney(netOrganizerMinor, currency), fontMono, emerald);
  if (uncreditedPaidVotes > 0) {
    drawRow("Late Paid-Uncredited Orders (ND-01)", `${uncreditedPaidVotes} order(s) queued for refund`, fontBold, rgb(0.77, 0.2, 0.2));
  }

  y -= 10;

  // Payment Channels
  drawSectionHeading("2. Payment Channel Breakdown");
  if (channelMap.size === 0) {
    drawRow("No settled payments recorded yet", "-", fontRegular);
  } else {
    for (const [label, stats] of channelMap.entries()) {
      const pct = combinedGrossMinor > 0 ? ((stats.grossMinor / combinedGrossMinor) * 100).toFixed(1) : "0.0";
      drawRow(`${label} (${stats.orders} orders)`, `${fmtMoney(stats.grossMinor, currency)} (${pct}%)`, fontMono);
    }
  }

  y -= 10;

  // Ticket Tiers (if any)
  if ((ticketTiers ?? []).length > 0) {
    drawSectionHeading("3. Ticket Tiers Summary");
    for (const tier of ticketTiers ?? []) {
      const cap = tier.capacity != null ? `${tier.sold_count} / ${tier.capacity}` : `${tier.sold_count} sold`;
      drawRow(
        `${pdfSafe(String(tier.name))} (${fmtMoney(Number(tier.price_minor), currency)})`,
        cap,
        fontMono
      );
    }
    y -= 10;
  }

  // Contestant Standings
  if (standings.length > 0) {
    drawSectionHeading(
      (ticketTiers ?? []).length > 0 ? "4. Final Contestant Vote Standings" : "3. Final Contestant Vote Standings"
    );
    for (let i = 0; i < standings.length; i += 1) {
      const s = standings[i]!;
      const pct = totalVotesCast > 0 ? ((s.votes / totalVotesCast) * 100).toFixed(1) : "0.0";
      drawRow(
        `#${i + 1} [${s.code}] ${s.name.slice(0, 26)} (${s.category.slice(0, 18)})`,
        `${s.votes.toLocaleString("en-US")} votes (${pct}%)`,
        fontMono
      );
    }
  }

  // Integrity Footer
  ensureSpace(64);
  y -= 12;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.8, color: borderCol });
  y -= 16;
  page.drawText(`Generated: ${fmtUtc(generatedIso)}  |  Exported by: ${pdfSafe(auth.user.email)}`, {
    x: 40,
    y,
    size: 8,
    font: fontRegular,
    color: slate,
  });
  y -= 13;
  page.drawText(`Audit Integrity Digest (SHA-256 prefix): ${auditDigest}`, {
    x: 40,
    y,
    size: 8,
    font: fontMono,
    color: indigo,
  });

  const pdfBytes = await pdfDoc.save();
  const safeSlug = pdfSafe(String(ev.slug || ev.public_code), "event").replace(/[^a-zA-Z0-9_-]/g, "-");

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="TekVotes-Audit-${safeSlug}.pdf"`,
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
    },
  });
}
