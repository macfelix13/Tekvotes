import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as QRCode from "qrcode";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getCanonicalAppOrigin } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";
import {
  computeAuditHash,
  fulfillPaystackOrderByReference,
  fulfillTicketOrderByReference,
  type ReceiptRecord,
} from "@/lib/paystack";

const SAFE_REF_RE = /^[A-Z0-9-]{4,64}$/;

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

function fmtMoney(minor: number, currency: string): string {
  return `${pdfSafe(currency, "GHS")} ${(Number(minor || 0) / 100).toFixed(2)}`;
}

function fmtUtc(iso: string | null | undefined): string {
  if (!iso) return "Pending";
  return `${String(iso).replace("T", " ").slice(0, 19)} UTC`;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`receipt-pdf:ip:${ip}`, 20, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const rawRef = (req.nextUrl.searchParams.get("ref") ?? "").trim().toUpperCase();
  const inline = req.nextUrl.searchParams.get("inline") === "1";

  if (!SAFE_REF_RE.test(rawRef)) {
    return NextResponse.json(
      { error: "INVALID_REF", message: "Enter a valid receipt or ticket reference." },
      { status: 400 }
    );
  }

  const appOrigin = getCanonicalAppOrigin(req);

  if (rawRef.startsWith("TT-")) {
    return buildTicketPdf(rawRef, appOrigin, inline);
  }
  return buildVoteReceiptPdf(rawRef, appOrigin, inline);
}

async function buildTicketPdf(rawRef: string, appOrigin: string, inline: boolean) {
  const admin = createAdminClient();
  const orderRef = /^TT-[0-9A-Z]+-[0-9A-Z]+-[0-9]{2}$/.test(rawRef)
    ? rawRef.replace(/-[0-9]{2}$/, "")
    : rawRef;

  let { data: order } = await admin
    .from("ticket_orders")
    .select(
      "id, reference, status, buyer_name, buyer_phone_e164, buyer_email, quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor, currency, channel, paid_at, created_at, events(name, venue, event_date), event_ticket_tiers(name)"
    )
    .eq("reference", orderRef)
    .maybeSingle();

  if (!order) {
    const { data: passMatch } = await admin
      .from("issued_tickets")
      .select("order_id")
      .eq("ticket_code", rawRef)
      .maybeSingle();
    if (passMatch?.order_id) {
      const byId = await admin
        .from("ticket_orders")
        .select(
          "id, reference, status, buyer_name, buyer_phone_e164, buyer_email, quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor, currency, channel, paid_at, created_at, events(name, venue, event_date), event_ticket_tiers(name)"
        )
        .eq("id", passMatch.order_id)
        .maybeSingle();
      order = byId.data;
    }
  }

  if (!order) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Ticket order not found." }, { status: 404 });
  }

  if (order.status !== "paid") {
    try {
      await fulfillTicketOrderByReference(orderRef);
      const refreshed = await admin
        .from("ticket_orders")
        .select(
          "id, reference, status, buyer_name, buyer_phone_e164, buyer_email, quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor, currency, channel, paid_at, created_at, events(name, venue, event_date), event_ticket_tiers(name)"
        )
        .eq("reference", orderRef)
        .maybeSingle();
      if (refreshed.data) order = refreshed.data;
    } catch {
      // Keep current DB state
    }
  }

  const { data: passRows } = await admin
    .from("issued_tickets")
    .select("id, ticket_code, holder_name, status, checked_in_at")
    .eq("order_id", order.id)
    .order("ticket_code", { ascending: true });

  type EvEmbed =
    | { name: string; venue: string | null; event_date: string | null }
    | { name: string; venue: string | null; event_date: string | null }[]
    | null;
  type TierEmbed = { name: string } | { name: string }[] | null;

  const evRaw = order.events as EvEmbed;
  const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
  const tierRaw = order.event_ticket_tiers as TierEmbed;
  const tier = Array.isArray(tierRaw) ? tierRaw[0] : tierRaw;

  const eventName = pdfSafe(ev?.name, "TekVotes Event");
  const venue = pdfSafe(ev?.venue, "Venue Announced by Organiser");
  const eventDateText = ev?.event_date
    ? pdfSafe(
        new Date(ev.event_date).toLocaleString("en-GB", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Africa/Accra",
        }) + " GMT"
      )
    : "Official Date TBA";
  const tierName = pdfSafe(tier?.name, "General Admission");
  const buyerName = pdfSafe(String(order.buyer_name ?? "Guest"));
  const currency = String(order.currency ?? "GHS");

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.055, 0.063, 0.188); // #0E1030
  const indigo = rgb(0.294, 0.208, 0.878); // #4B35E0
  const gold = rgb(0.949, 0.663, 0.0); // #F2A900
  const emerald = rgb(0.059, 0.616, 0.42); // #0F9D6B
  const amber = rgb(0.78, 0.467, 0.0); // #C77700
  const slate = rgb(0.357, 0.373, 0.522); // #5B5F85
  const lightBg = rgb(0.965, 0.969, 0.988); // #F6F7FC
  const borderCol = rgb(0.851, 0.859, 0.918); // #D9DBEA
  const white = rgb(1, 1, 1);

  let page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  // Top Header Banner
  page.drawRectangle({ x: 0, y: height - 108, width, height: 108, color: navy });
  page.drawRectangle({ x: 0, y: height - 112, width, height: 4, color: gold });

  page.drawText("TEKVOTES OFFICIAL DIGITAL E-TICKET", {
    x: 40,
    y: height - 42,
    size: 10,
    font: fontBold,
    color: gold,
  });
  page.drawText(eventName.slice(0, 48), {
    x: 40,
    y: height - 66,
    size: 18,
    font: fontBold,
    color: white,
  });
  page.drawText(`Order Ref: ${pdfSafe(String(order.reference))}   |   Status: ${String(order.status).toUpperCase()}`, {
    x: 40,
    y: height - 88,
    size: 10,
    font: fontMono,
    color: rgb(0.85, 0.87, 0.96),
  });

  // Order Summary Box
  const summaryTop = height - 132;
  const summaryHeight = 128;
  page.drawRectangle({
    x: 40,
    y: summaryTop - summaryHeight,
    width: width - 80,
    height: summaryHeight,
    color: lightBg,
    borderColor: borderCol,
    borderWidth: 1,
  });

  const leftX = 56;
  const rightX = 320;
  page.drawText("TICKET HOLDER", { x: leftX, y: summaryTop - 22, size: 8, font: fontBold, color: slate });
  page.drawText(buyerName.slice(0, 36), { x: leftX, y: summaryTop - 38, size: 12, font: fontBold, color: navy });

  page.drawText("TICKET TIER & QUANTITY", { x: rightX, y: summaryTop - 22, size: 8, font: fontBold, color: slate });
  page.drawText(`${tierName.slice(0, 28)} x ${Number(order.quantity)}`, {
    x: rightX,
    y: summaryTop - 38,
    size: 12,
    font: fontBold,
    color: indigo,
  });

  page.drawText("OFFICIAL EVENT DATE", { x: leftX, y: summaryTop - 64, size: 8, font: fontBold, color: slate });
  page.drawText(eventDateText.slice(0, 40), { x: leftX, y: summaryTop - 80, size: 10, font: fontBold, color: amber });

  page.drawText("VENUE", { x: rightX, y: summaryTop - 64, size: 8, font: fontBold, color: slate });
  page.drawText(venue.slice(0, 38), { x: rightX, y: summaryTop - 80, size: 10, font: fontBold, color: navy });

  page.drawText("TOTAL PAID", { x: leftX, y: summaryTop - 102, size: 8, font: fontBold, color: slate });
  page.drawText(fmtMoney(Number(order.total_amount_minor), currency), {
    x: leftX,
    y: summaryTop - 116,
    size: 11,
    font: fontMono,
    color: emerald,
  });

  page.drawText("PAYMENT TIMESTAMP", { x: rightX, y: summaryTop - 102, size: 8, font: fontBold, color: slate });
  page.drawText(fmtUtc(order.paid_at ?? order.created_at), {
    x: rightX,
    y: summaryTop - 116,
    size: 10,
    font: fontMono,
    color: navy,
  });

  let cursorY = summaryTop - summaryHeight - 28;
  page.drawText("DIGITAL GATE PASSES (PRESENT QR CODE AT VENUE ENTRANCE)", {
    x: 40,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: indigo,
  });
  cursorY -= 14;

  const passes = passRows ?? [];
  if (passes.length === 0) {
    page.drawText("Passes will appear here automatically as soon as payment is confirmed.", {
      x: 40,
      y: cursorY - 24,
      size: 11,
      font: fontRegular,
      color: slate,
    });
  } else {
    const cardHeight = 118;
    for (const p of passes) {
      if (cursorY - cardHeight < 64) {
        page = pdfDoc.addPage([595.28, 841.89]);
        cursorY = height - 50;
      }

      const isUsed = p.status === "checked_in";
      const isInaccessible = p.status !== "valid";
      const cardBottom = cursorY - cardHeight;
      page.drawRectangle({
        x: 40,
        y: cardBottom,
        width: width - 80,
        height: cardHeight,
        color: isInaccessible ? rgb(0.18, 0.19, 0.24) : navy,
        borderColor: isInaccessible ? rgb(0.45, 0.47, 0.55) : indigo,
        borderWidth: 1.2,
      });

      const codeStr = pdfSafe(String(p.ticket_code));
      const maskedCode =
        codeStr.length > 6 ? `${codeStr.slice(0, 3)}......${codeStr.slice(-2)}` : "......";
      const holderStr = pdfSafe(String(p.holder_name || buyerName));
      const statusStr =
        p.status === "valid"
          ? "VALID GATE PASS"
          : isUsed
          ? "USED - INACCESSIBLE"
          : pdfSafe(String(p.status).toUpperCase());

      page.drawText(`${tierName.toUpperCase()}  -  ${statusStr}`, {
        x: 58,
        y: cursorY - 26,
        size: 9,
        font: fontBold,
        color: p.status === "valid" ? gold : amber,
      });

      page.drawText(isInaccessible ? maskedCode : codeStr, {
        x: 58,
        y: cursorY - 52,
        size: 16,
        font: fontMono,
        color: isInaccessible ? rgb(0.65, 0.67, 0.75) : white,
      });

      page.drawText(`Holder: ${holderStr.slice(0, 42)}`, {
        x: 58,
        y: cursorY - 74,
        size: 10,
        font: fontRegular,
        color: rgb(0.85, 0.87, 0.95),
      });

      page.drawText(
        isInaccessible
          ? isUsed
            ? "Scanned at gate - QR pass deactivated and inaccessible"
            : "Pass cancelled - QR pass deactivated"
          : `Verify online: ${appOrigin}/verify?ref=${codeStr}`.slice(0, 66),
        {
          x: 58,
          y: cursorY - 96,
          size: 8,
          font: fontRegular,
          color: rgb(0.65, 0.68, 0.84),
        }
      );

      const qrSize = 94;
      const qrX = width - 40 - qrSize - 14;
      const qrY = cardBottom + (cardHeight - qrSize) / 2;

      if (isInaccessible) {
        page.drawRectangle({
          x: qrX - 3,
          y: qrY - 3,
          width: qrSize + 6,
          height: qrSize + 6,
          color: rgb(0.13, 0.14, 0.18),
          borderColor: rgb(0.4, 0.42, 0.5),
          borderWidth: 1,
        });
        page.drawText(isUsed ? "USED" : "VOID", {
          x: qrX + 27,
          y: qrY + 50,
          size: 12,
          font: fontBold,
          color: amber,
        });
        page.drawText("INACCESSIBLE", {
          x: qrX + 12,
          y: qrY + 34,
          size: 8,
          font: fontBold,
          color: rgb(0.7, 0.72, 0.8),
        });
      } else {
        const qrBuffer = await QRCode.toBuffer(`${appOrigin}/verify?ref=${encodeURIComponent(codeStr)}`, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 220,
          color: { dark: "#0E1030", light: "#FFFFFF" },
        });
        const qrImg = await pdfDoc.embedPng(qrBuffer);

        page.drawRectangle({
          x: qrX - 3,
          y: qrY - 3,
          width: qrSize + 6,
          height: qrSize + 6,
          color: white,
        });
        page.drawImage(qrImg, { x: qrX, y: qrY, width: qrSize, height: qrSize });
      }

      cursorY = cardBottom - 12;
    }
  }

  // Footer
  page.drawText(
    "Official TekVotes Digital Pass - Each QR code admits one guest and locks automatically upon entrance scan.",
    {
      x: 40,
      y: 28,
      size: 8,
      font: fontRegular,
      color: slate,
    }
  );

  const pdfBytes = await pdfDoc.save();
  const filename = `TekVotes-ETicket-${pdfSafe(String(order.reference))}.pdf`;

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

async function buildVoteReceiptPdf(rawRef: string, appOrigin: string, inline: boolean) {
  const supabase = createAdminClient();
  const { data: initialData } = await supabase.rpc("app_get_receipt_by_reference", {
    p_reference: rawRef,
  });

  let receipt = initialData as ReceiptRecord | null;
  if (!receipt) {
    return NextResponse.json(
      { error: "RECEIPT_NOT_FOUND", message: "No vote receipt found for that reference." },
      { status: 404 }
    );
  }

  if (receipt.status === "pending" || receipt.status === "payment_initiated") {
    try {
      await fulfillPaystackOrderByReference(receipt.reference);
      const { data: refreshed } = await supabase.rpc("app_get_receipt_by_reference", {
        p_reference: receipt.reference,
      });
      if (refreshed) receipt = refreshed as ReceiptRecord;
    } catch {
      // Keep current DB state
    }
  }

  const auditHash = computeAuditHash(receipt) ?? "Pending ledger finalization";

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.055, 0.063, 0.188);
  const indigo = rgb(0.294, 0.208, 0.878);
  const gold = rgb(0.949, 0.663, 0.0);
  const emerald = rgb(0.059, 0.616, 0.42);
  const slate = rgb(0.357, 0.373, 0.522);
  const lightBg = rgb(0.965, 0.969, 0.988);
  const borderCol = rgb(0.851, 0.859, 0.918);
  const white = rgb(1, 1, 1);

  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  // Header Banner
  page.drawRectangle({ x: 0, y: height - 110, width, height: 110, color: navy });
  page.drawRectangle({ x: 0, y: height - 114, width, height: 4, color: emerald });

  page.drawText("TEKVOTES OFFICIAL VERIFIED VOTE RECEIPT", {
    x: 40,
    y: height - 42,
    size: 10,
    font: fontBold,
    color: gold,
  });
  page.drawText(pdfSafe(receipt.eventName, "Competition").slice(0, 46), {
    x: 40,
    y: height - 66,
    size: 18,
    font: fontBold,
    color: white,
  });
  page.drawText(
    `Receipt Ref: ${pdfSafe(receipt.reference)}   |   Status: ${pdfSafe(receipt.status.toUpperCase())}`,
    {
      x: 40,
      y: height - 88,
      size: 10,
      font: fontMono,
      color: rgb(0.85, 0.87, 0.96),
    }
  );

  // Highlighted Vote Card + QR
  const heroTop = height - 138;
  const heroHeight = 124;
  page.drawRectangle({
    x: 40,
    y: heroTop - heroHeight,
    width: width - 80,
    height: heroHeight,
    color: lightBg,
    borderColor: borderCol,
    borderWidth: 1.2,
  });

  page.drawText(receipt.status === "credited" ? "WHOLE VOTES CREDITED" : "REQUESTED VOTES", {
    x: 58,
    y: heroTop - 28,
    size: 9,
    font: fontBold,
    color: slate,
  });
  page.drawText(`${receipt.status === "credited" ? "+" : ""}${receipt.votes} Votes`, {
    x: 58,
    y: heroTop - 58,
    size: 26,
    font: fontBold,
    color: indigo,
  });
  page.drawText(
    `Contestant: ${pdfSafe(receipt.contestantName)} (${pdfSafe(receipt.contestantCode)})`.slice(0, 52),
    {
      x: 58,
      y: heroTop - 84,
      size: 12,
      font: fontBold,
      color: navy,
    }
  );
  page.drawText(`Category: ${pdfSafe(receipt.categoryName)}`.slice(0, 56), {
    x: 58,
    y: heroTop - 104,
    size: 10,
    font: fontRegular,
    color: slate,
  });

  const qrBuffer = await QRCode.toBuffer(
    `${appOrigin}/verify?ref=${encodeURIComponent(receipt.reference)}`,
    {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 220,
      color: { dark: "#0E1030", light: "#FFFFFF" },
    }
  );
  const qrImg = await pdfDoc.embedPng(qrBuffer);
  const qrSize = 96;
  page.drawImage(qrImg, {
    x: width - 40 - qrSize - 14,
    y: heroTop - heroHeight + (heroHeight - qrSize) / 2,
    width: qrSize,
    height: qrSize,
  });

  // Financial & Ledger Details Table
  const rows: Array<[string, string]> = [
    ["Order Reference", pdfSafe(receipt.reference)],
    ["Contestant", `${pdfSafe(receipt.contestantName)} (${pdfSafe(receipt.contestantCode)})`],
    ["Competition", pdfSafe(receipt.eventName)],
    ["Category", pdfSafe(receipt.categoryName)],
    ["Base Vote Amount", fmtMoney(receipt.baseAmountMinor, receipt.currency)],
    ["Payment Surcharge", fmtMoney(receipt.surchargeMinor, receipt.currency)],
    ["Total Amount Paid", fmtMoney(receipt.totalAmountMinor, receipt.currency)],
    ["Payment Channel", pdfSafe(receipt.channel, "mobile_money")],
    ["Order Created At", fmtUtc(receipt.createdAt)],
    ["Votes Credited At", fmtUtc(receipt.creditedAt)],
    ["Ledger Entry ID", receipt.ledgerId != null ? `#${receipt.ledgerId}` : "Pending"],
  ];

  let rowY = heroTop - heroHeight - 36;
  page.drawText("TRANSACTION & AUDIT LEDGER DETAILS", {
    x: 40,
    y: rowY,
    size: 10,
    font: fontBold,
    color: indigo,
  });
  rowY -= 16;

  for (const [label, val] of rows) {
    page.drawLine({
      start: { x: 40, y: rowY - 6 },
      end: { x: width - 40, y: rowY - 6 },
      thickness: 0.5,
      color: borderCol,
    });
    page.drawText(label, { x: 44, y: rowY - 22, size: 10, font: fontRegular, color: slate });
    page.drawText(val.slice(0, 56), {
      x: 240,
      y: rowY - 22,
      size: 10,
      font: label === "Total Amount Paid" ? fontMono : fontBold,
      color: label === "Total Amount Paid" ? emerald : navy,
    });
    rowY -= 26;
  }

  // Cryptographic Audit Hash Box
  const hashBoxY = rowY - 66;
  page.drawRectangle({
    x: 40,
    y: hashBoxY,
    width: width - 80,
    height: 52,
    color: navy,
  });
  page.drawText("CRYPTOGRAPHIC LEDGER AUDIT HASH (SHA-256)", {
    x: 54,
    y: hashBoxY + 34,
    size: 8,
    font: fontBold,
    color: gold,
  });
  page.drawText(pdfSafe(auditHash), {
    x: 54,
    y: hashBoxY + 15,
    size: 8.5,
    font: fontMono,
    color: white,
  });

  page.drawText(
    `Verify this receipt anytime at ${appOrigin}/verify?ref=${pdfSafe(receipt.reference)}`,
    {
      x: 40,
      y: 28,
      size: 8.5,
      font: fontRegular,
      color: slate,
    }
  );

  const pdfBytes = await pdfDoc.save();
  const filename = `TekVotes-Receipt-${pdfSafe(receipt.reference)}.pdf`;

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
