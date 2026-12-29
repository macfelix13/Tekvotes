import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { sendTicketPassSms, sendVoteReceiptSms } from "@/lib/sms";
import { isWebPushConfigured, sendPushToUserByEmailOrId } from "@/lib/push";
import { checkRateLimit } from "@/lib/rate-limit";

const PAYSTACK_API_BASE = "https://api.paystack.co";

export function getPaystackSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured");
  }
  if (process.env.VERCEL_ENV === "preview" && key.startsWith("sk_live_")) {
    throw new Error("Live Paystack secret key is not permitted in preview environments");
  }
  return key;
}

export function verifyPaystackSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const secret = getPaystackSecretKey();
  const expectedSig = createHmac("sha512", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
}

export interface PaystackInitializeResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export type PaystackPaymentChannel = "mobile_money" | "card";

export async function initializePaystackTransaction(params: {
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  channels?: PaystackPaymentChannel[];
  metadata?: Record<string, unknown>;
}): Promise<PaystackInitializeResult> {
  const secret = getPaystackSecretKey();
  const channels =
    params.channels && params.channels.length > 0
      ? params.channels
      : (["mobile_money", "card"] as PaystackPaymentChannel[]);
  const res = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountMinor,
      currency: params.currency,
      reference: params.reference,
      callback_url: params.callbackUrl,
      channels,
      metadata: params.metadata ?? {},
    }),
    signal: AbortSignal.timeout(15000),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.status || !payload?.data?.authorization_url) {
    throw new Error(payload?.message || `Paystack initialize failed (${res.status})`);
  }

  return {
    authorizationUrl: payload.data.authorization_url as string,
    accessCode: payload.data.access_code as string,
    reference: (payload.data.reference as string) || params.reference,
  };
}

export type GhanaMomoProvider = "mtn" | "vod" | "tgo";

export interface PaystackMomoChargeResult {
  reference: string;
  status: string;
  displayText: string;
}

/**
 * Initiates a direct Paystack Mobile Money charge (POST /charge),
 * which triggers a MoMo PIN approval prompt directly on the voter's phone
 * without requiring a smartphone or web browser (used for USSD offline voting).
 */
export async function chargePaystackMobileMoney(params: {
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  localPhone: string;
  provider: GhanaMomoProvider;
  metadata?: Record<string, unknown>;
}): Promise<PaystackMomoChargeResult> {
  const secret = getPaystackSecretKey();
  const res = await fetch(`${PAYSTACK_API_BASE}/charge`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountMinor,
      currency: params.currency,
      reference: params.reference,
      mobile_money: {
        phone: params.localPhone,
        provider: params.provider,
      },
      metadata: params.metadata ?? {},
    }),
    signal: AbortSignal.timeout(15000),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.status) {
    throw new Error(payload?.message || `Paystack MoMo charge failed (${res.status})`);
  }

  const d = (payload.data ?? {}) as Record<string, unknown>;
  return {
    reference: String(d.reference ?? params.reference),
    status: String(d.status ?? "send_otp"),
    displayText: String(d.display_text ?? payload.message ?? "Approve the MoMo prompt on your phone."),
  };
}

export async function submitPaystackOtp(params: {
  reference: string;
  otp: string;
}): Promise<PaystackMomoChargeResult> {
  const secret = getPaystackSecretKey();
  const res = await fetch(`${PAYSTACK_API_BASE}/charge/submit_otp`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      reference: params.reference,
      otp: params.otp,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.status) {
    throw new Error(payload?.message || `OTP verification failed (${res.status})`);
  }

  const d = (payload.data ?? {}) as Record<string, unknown>;
  return {
    reference: String(d.reference ?? params.reference),
    status: String(d.status ?? "pending"),
    displayText: String(d.display_text ?? payload.message ?? "OTP submitted. Confirming payment..."),
  };
}

export interface PaystackVerifyResult {
  status: string;
  reference: string;
  amountMinor: number;
  currency: string;
  feesMinor: number;
  channel: string;
  transactionId: string;
  raw: Record<string, unknown>;
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackVerifyResult> {
  const secret = getPaystackSecretKey();
  const res = await fetch(
    `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    }
  );

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.status || !payload?.data) {
    throw new Error(payload?.message || `Paystack verify failed (${res.status})`);
  }

  const d = payload.data as Record<string, unknown>;
  return {
    status: String(d.status ?? ""),
    reference: String(d.reference ?? reference),
    amountMinor: Number(d.amount ?? 0),
    currency: String(d.currency ?? "GHS"),
    feesMinor: Number(d.fees ?? 0),
    channel: String(d.channel ?? "mobile_money"),
    transactionId: String(d.id ?? ""),
    raw: d,
  };
}

export type FulfillmentResult =
  | { found: false }
  | { found: true; status: string; credited: boolean; alreadyFinal: boolean; paystackStatus?: string };

export async function fulfillPaystackOrderByReference(reference: string): Promise<FulfillmentResult> {
  if (reference.toUpperCase().startsWith("TT-")) {
    return fulfillTicketOrderByReference(reference);
  }
  const supabase = createAdminClient();
  const { data: order, error: orderErr } = await supabase
    .from("voting_orders")
    .select("id, reference, status, snapshot_amount_minor, snapshot_currency")
    .eq("reference", reference)
    .maybeSingle();

  if (orderErr) throw new Error(orderErr.message);
  if (!order) return { found: false };

  if (
    order.status === "credited" ||
    order.status === "paid_uncredited" ||
    order.status === "refunded"
  ) {
    return {
      found: true,
      status: order.status,
      credited: order.status === "credited",
      alreadyFinal: true,
    };
  }

  const verified = await verifyPaystackTransaction(order.reference);
  if (verified.status !== "success") {
    return {
      found: true,
      status: order.status,
      credited: false,
      alreadyFinal: false,
      paystackStatus: verified.status,
    };
  }

  if (
    verified.currency.toUpperCase() !== String(order.snapshot_currency).toUpperCase() ||
    verified.amountMinor !== Number(order.snapshot_amount_minor)
  ) {
    throw new Error("AMOUNT_OR_CURRENCY_MISMATCH");
  }

  const { data: ok, error: procErr } = await supabase.rpc("app_process_payment_success", {
    p_order_id: order.id,
    p_provider_txn_id: verified.transactionId,
    p_provider_fee_minor: Math.max(0, Number(verified.feesMinor ?? 0)),
    p_channel: verified.channel || "mobile_money",
    p_raw_verification: verified.raw,
  });

  if (procErr) {
    throw new Error(procErr.message);
  }

  const credited = Boolean(ok);

  if (credited) {
    await sendVoterReceiptEmail(supabase, order.id, order.reference).catch((err) => {
      console.warn("Voter receipt email failed:", err instanceof Error ? err.message : err);
    });
  }

  return {
    found: true,
    status: credited ? "credited" : "paid_uncredited",
    credited,
    alreadyFinal: false,
  };
}

export async function fulfillTicketOrderByReference(reference: string): Promise<FulfillmentResult> {
  const supabase = createAdminClient();
  const { data: order, error: orderErr } = await supabase
    .from("ticket_orders")
    .select("id, reference, status, total_amount_minor, currency")
    .eq("reference", reference.trim().toUpperCase())
    .maybeSingle();

  if (orderErr) throw new Error(orderErr.message);
  if (!order) return { found: false };

  if (
    order.status === "paid" ||
    order.status === "refunded" ||
    order.status === "cancelled"
  ) {
    return {
      found: true,
      status: order.status,
      credited: order.status === "paid",
      alreadyFinal: true,
    };
  }

  const verified = await verifyPaystackTransaction(order.reference);
  if (verified.status !== "success") {
    return {
      found: true,
      status: order.status,
      credited: false,
      alreadyFinal: false,
      paystackStatus: verified.status,
    };
  }

  if (
    verified.currency.toUpperCase() !== String(order.currency).toUpperCase() ||
    verified.amountMinor !== Number(order.total_amount_minor)
  ) {
    throw new Error("AMOUNT_OR_CURRENCY_MISMATCH");
  }

  const { data: ok, error: procErr } = await supabase.rpc("app_process_ticket_payment_success", {
    p_ticket_order_id: order.id,
    p_provider_txn_id: verified.transactionId,
    p_provider_fee_minor: Math.max(0, Number(verified.feesMinor ?? 0)),
    p_channel: verified.channel || "mobile_money",
    p_raw_verification: verified.raw,
  });

  if (procErr) {
    throw new Error(procErr.message);
  }

  const paid = Boolean(ok);

  if (paid) {
    await sendTicketPassesEmail(supabase, order.id, order.reference).catch((err) => {
      console.warn("Ticket passes email failed:", err instanceof Error ? err.message : err);
    });
  }

  return {
    found: true,
    status: paid ? "paid" : order.status,
    credited: paid,
    alreadyFinal: false,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendTicketPassesEmail(
  supabase: ReturnType<typeof createAdminClient>,
  orderId: string,
  reference: string
): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY;
  const arkeselKey = process.env.ARKESEL_API_KEY;
  const pushEnabled = isWebPushConfigured();
  if (!resendKey && !arkeselKey && !pushEnabled) return;

  // Atomic cross-instance dedupe so concurrent webhook + /verify calls never double-send SMS/email/push
  const notifyOnce = await checkRateLimit(`notify:ticket:${reference.toUpperCase()}`, 1, 86400);
  if (!notifyOnce.allowed) return;

  const [{ data: orderRow }, { data: passRows }] = await Promise.all([
    supabase
      .from("ticket_orders")
      .select(
        "buyer_name, buyer_email, buyer_phone_e164, quantity, total_amount_minor, currency, paid_at, events(name, venue, event_date), event_ticket_tiers(name)"
      )
      .eq("id", orderId)
      .maybeSingle(),
    supabase
      .from("issued_tickets")
      .select("ticket_code, holder_name, status")
      .eq("order_id", orderId)
      .order("ticket_code", { ascending: true }),
  ]);

  if (!orderRow) return;
  const buyerEmail = typeof orderRow.buyer_email === "string" ? orderRow.buyer_email.trim() : "";
  const buyerPhone = typeof orderRow.buyer_phone_e164 === "string" ? orderRow.buyer_phone_e164.trim() : "";
  if (!buyerEmail && !buyerPhone) return;

  type EvJoin =
    | { name: string; venue: string | null; event_date: string | null }
    | { name: string; venue: string | null; event_date: string | null }[]
    | null;
  type TierJoin = { name: string } | { name: string }[] | null;

  const evRaw = orderRow.events as EvJoin;
  const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
  const tierRaw = orderRow.event_ticket_tiers as TierJoin;
  const tier = Array.isArray(tierRaw) ? tierRaw[0] : tierRaw;

  const eventName = ev?.name || "TekVotes Event";
  const venue = ev?.venue || "";
  const eventDateFormatted = ev?.event_date
    ? new Date(ev.event_date).toLocaleString("en-GB", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Accra",
      })
    : "Date TBA";
  const tierName = tier?.name || "Event Pass";
  const currency = String(orderRow.currency || "GHS");
  const totalFormatted = `${currency} ${(Number(orderRow.total_amount_minor || 0) / 100).toFixed(2)}`;
  const buyerName = String(orderRow.buyer_name || "Guest");
  const quantity = Number(orderRow.quantity || 1);

  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://tekvotes.com").replace(/\/$/, "");
  const verifyUrl = `${appOrigin}/verify?ref=${encodeURIComponent(reference)}`;
  const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";

  const passesHtml = (passRows ?? [])
    .map((p) => {
      const codeStr = String(p.ticket_code);
      const qrImgUrl = `${appOrigin}/api/v1/tickets/qr?code=${encodeURIComponent(codeStr)}`;
      return `
        <table role="presentation" style="width: 100%; background: #0E1030; color: #FFFFFF; border-radius: 12px; margin-bottom: 10px; border-collapse: separate; padding: 14px 16px;">
          <tr>
            <td style="vertical-align: middle; padding-right: 12px;">
              <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #F2A900; font-weight: bold;">
                ${escapeHtml(tierName)} &middot; Valid Gate Pass
              </div>
              <div style="font-family: monospace; font-size: 17px; font-weight: bold; margin: 6px 0; letter-spacing: 0.04em; color: #FFFFFF;">
                ${escapeHtml(codeStr)}
              </div>
              <div style="font-size: 12px; color: #D9DBEA;">
                Holder: ${escapeHtml(String(p.holder_name || buyerName))}
              </div>
              <div style="font-size: 10px; color: #9EA3C8; margin-top: 4px;">
                Scan QR code at venue entrance
              </div>
            </td>
            <td style="width: 116px; text-align: right; vertical-align: middle;">
              <img src="${qrImgUrl}" alt="QR Code ${escapeHtml(codeStr)}" width="108" height="108" style="display: inline-block; width: 108px; height: 108px; border-radius: 8px; background: #FFFFFF; padding: 4px;" />
            </td>
          </tr>
        </table>
      `;
    })
    .join("");

  const tasks: Promise<unknown>[] = [];

  if (arkeselKey && buyerPhone) {
    tasks.push(
      sendTicketPassSms({
        phone: buyerPhone,
        reference,
        eventName,
        tierName,
        quantity,
        passCodes: (passRows ?? []).map((p) => String(p.ticket_code)),
        verifyUrl,
      }).then((res) => {
        if (!res.sent && !res.skipped) {
          console.warn("Ticket pass SMS failed:", res.error);
        }
      })
    );
  }

  if (resendKey && buyerEmail) {
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [buyerEmail],
          subject: `Your E-Ticket Pass (${reference}) — ${eventName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #D9DBEA; border-radius: 16px; background: #FFFFFF;">
          <img src="${appOrigin}/images/brand/09_TekVotes_Receipt_and_QR_Pass_Header.jpg" alt="TekVotes Official Receipt &amp; Gate Pass" style="width: 100%; height: auto; border-radius: 10px; margin-bottom: 16px; display: block;" />
          <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: #4B35E0;">
            TekVotes Official E-Ticket
          </div>
          <h2 style="color: #0E1030; margin: 6px 0 8px;">Your Tickets Are Confirmed!</h2>
          <p style="color: #5B5F85; font-size: 14px; line-height: 1.5;">
            Hello <strong>${escapeHtml(buyerName)}</strong>, thank you for your purchase for <strong>${escapeHtml(eventName)}</strong>. Present your pass code(s) below at the venue entrance for check-in.
          </p>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin: 16px 0; border-top: 1px solid #D9DBEA; border-bottom: 1px solid #D9DBEA;">
            <tr><td style="padding: 8px 0; color: #5B5F85;">Order Reference</td><td style="font-weight: bold; text-align: right; font-family: monospace;">${escapeHtml(reference)}</td></tr>
            <tr><td style="padding: 8px 0; color: #5B5F85;">Official Event Date</td><td style="font-weight: bold; text-align: right; color: #C77700;">${escapeHtml(eventDateFormatted)}</td></tr>
            ${venue ? `<tr><td style="padding: 8px 0; color: #5B5F85;">Venue</td><td style="font-weight: bold; text-align: right;">${escapeHtml(venue)}</td></tr>` : ""}
            <tr><td style="padding: 8px 0; color: #5B5F85;">Ticket Tier &amp; Qty</td><td style="text-align: right;">${escapeHtml(tierName)} &times; ${quantity}</td></tr>
            <tr><td style="padding: 8px 0; color: #5B5F85;">Total Paid</td><td style="font-weight: bold; color: #0F9D6B; text-align: right;">${escapeHtml(totalFormatted)}</td></tr>
          </table>
          <div style="margin: 18px 0;">
            <div style="font-size: 12px; font-weight: bold; color: #0E1030; margin-bottom: 8px; text-transform: uppercase;">
              Digital Gate Pass Code(s)
            </div>
            ${passesHtml}
          </div>
          <div style="text-align: center; margin-top: 20px;">
            <a href="${appOrigin}/api/v1/receipts/pdf?ref=${encodeURIComponent(reference)}" style="display: inline-block; background: #0E1030; color: #F2A900; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 20px; border-radius: 10px; margin: 4px;">
              Download PDF E-Ticket
            </a>
            <a href="${verifyUrl}" style="display: inline-block; background: #4B35E0; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 20px; border-radius: 10px; margin: 4px;">
              View &amp; Verify Online
            </a>
          </div>
        </div>
      `,
    }),
        signal: AbortSignal.timeout(8000),
      }).catch((err) => {
        console.warn("Ticket pass email failed:", err instanceof Error ? err.message : err);
      })
    );
  }

  if (pushEnabled && buyerEmail) {
    tasks.push(
      sendPushToUserByEmailOrId(
        { email: buyerEmail },
        {
          title: `Your ${quantity}x ${tierName} Pass${quantity === 1 ? "" : "es"} Ready`,
          body: `${eventName} · Tap to view your QR gate pass (${reference}).`,
          url: `/verify?ref=${encodeURIComponent(reference)}`,
          tag: `ticket-${reference}`,
        }
      ).catch((err) => {
        console.warn("Ticket pass push failed:", err instanceof Error ? err.message : err);
      })
    );
  }

  await Promise.all(tasks);
}

async function sendVoterReceiptEmail(
  supabase: ReturnType<typeof createAdminClient>,
  orderId: string,
  reference: string
): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY;
  const arkeselKey = process.env.ARKESEL_API_KEY;
  const pushEnabled = isWebPushConfigured();
  if (!resendKey && !arkeselKey && !pushEnabled) return;

  // Atomic cross-instance dedupe so concurrent webhook + /verify calls never double-send SMS/email/push
  const notifyOnce = await checkRateLimit(`notify:vote:${reference.toUpperCase()}`, 1, 86400);
  if (!notifyOnce.allowed) return;

  const [{ data: orderRow }, { data: receiptData }] = await Promise.all([
    supabase
      .from("voting_orders")
      .select("voters(user_id, email, phone_e164)")
      .eq("id", orderId)
      .maybeSingle(),
    supabase.rpc("app_get_receipt_by_reference", { p_reference: reference }),
  ]);

  type VoterJoin =
    | { user_id: string | null; email: string | null; phone_e164: string | null }
    | { user_id: string | null; email: string | null; phone_e164: string | null }[]
    | null;
  const vRaw = (orderRow?.voters ?? null) as VoterJoin;
  const voterObj = Array.isArray(vRaw) ? vRaw[0] : vRaw;
  const voterUserId = typeof voterObj?.user_id === "string" ? voterObj.user_id.trim() : "";
  const voterEmail = typeof voterObj?.email === "string" ? voterObj.email.trim() : "";
  const voterPhone = typeof voterObj?.phone_e164 === "string" ? voterObj.phone_e164.trim() : "";
  if ((!voterUserId && !voterEmail && !voterPhone) || !receiptData) return;

  const receipt = receiptData as ReceiptRecord;
  const auditHash = computeAuditHash(receipt) ?? "Pending";
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://tekvotes.com").replace(/\/$/, "");
  const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";
  const totalFormatted = `${receipt.currency} ${(receipt.totalAmountMinor / 100).toFixed(2)}`;
  const verifyUrl = `${appOrigin}/verify?ref=${encodeURIComponent(receipt.reference)}`;

  const tasks: Promise<unknown>[] = [];

  if (arkeselKey && voterPhone) {
    tasks.push(
      sendVoteReceiptSms({
        phone: voterPhone,
        reference: receipt.reference,
        contestantName: receipt.contestantName,
        contestantCode: receipt.contestantCode,
        votes: receipt.votes,
        eventName: receipt.eventName,
        totalFormatted,
        verifyUrl,
      }).then((res) => {
        if (!res.sent && !res.skipped) {
          console.warn("Voter receipt SMS failed:", res.error);
        }
      })
    );
  }

  if (resendKey && voterEmail) {
    tasks.push(
      fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [voterEmail],
      subject: `TekVotes Receipt ${receipt.reference} — ${receipt.votes} vote(s) for ${receipt.contestantName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #D9DBEA; border-radius: 16px;">
          <img src="${appOrigin}/images/brand/09_TekVotes_Receipt_and_QR_Pass_Header.jpg" alt="TekVotes Official Receipt" style="width: 100%; height: auto; border-radius: 10px; margin-bottom: 16px; display: block;" />
          <h2 style="color: #0E1030; margin-bottom: 8px;">Vote Credited Successfully</h2>
          <p style="color: #5B5F85; font-size: 14px;">
            Thank you for voting in <strong>${escapeHtml(receipt.eventName)}</strong>.
          </p>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin: 16px 0;">
            <tr><td style="padding: 6px 0; color: #5B5F85;">Reference</td><td style="font-weight: bold; text-align: right;">${escapeHtml(receipt.reference)}</td></tr>
            <tr><td style="padding: 6px 0; color: #5B5F85;">Contestant</td><td style="font-weight: bold; text-align: right;">${escapeHtml(receipt.contestantName)} (${escapeHtml(receipt.contestantCode)})</td></tr>
            <tr><td style="padding: 6px 0; color: #5B5F85;">Category</td><td style="text-align: right;">${escapeHtml(receipt.categoryName)}</td></tr>
            <tr><td style="padding: 6px 0; color: #5B5F85;">Votes Credited</td><td style="font-weight: bold; color: #4B35E0; text-align: right;">${receipt.votes}</td></tr>
            <tr><td style="padding: 6px 0; color: #5B5F85;">Total Paid</td><td style="font-weight: bold; text-align: right;">${escapeHtml(totalFormatted)}</td></tr>
          </table>
          <p style="color: #8A8EAE; font-size: 11px; word-break: break-all;">
            Audit Hash: ${escapeHtml(auditHash)}
          </p>
          <div style="text-align: center; margin-top: 18px;">
            <a href="${appOrigin}/api/v1/receipts/pdf?ref=${encodeURIComponent(receipt.reference)}" style="display: inline-block; background: #0E1030; color: #F2A900; text-decoration: none; font-weight: bold; font-size: 13px; padding: 11px 18px; border-radius: 10px; margin: 4px;">
              Download PDF Receipt
            </a>
            <a href="${appOrigin}/verify?ref=${encodeURIComponent(receipt.reference)}" style="display: inline-block; background: #4B35E0; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 13px; padding: 11px 18px; border-radius: 10px; margin: 4px;">
              Verify Online
            </a>
          </div>
        </div>
      `,
    }),
        signal: AbortSignal.timeout(8000),
      }).catch((err) => {
        console.warn("Voter receipt email failed:", err instanceof Error ? err.message : err);
      })
    );
  }

  if (pushEnabled && (voterUserId || voterEmail)) {
    tasks.push(
      sendPushToUserByEmailOrId(
        { userId: voterUserId || null, email: voterEmail || null },
        {
          title: `+${receipt.votes} Vote${receipt.votes === 1 ? "" : "s"} Credited!`,
          body: `${receipt.contestantName} (${receipt.contestantCode}) · ${receipt.eventName}`,
          url: `/verify?ref=${encodeURIComponent(receipt.reference)}`,
          tag: `vote-${receipt.reference}`,
        }
      ).catch((err) => {
        console.warn("Voter receipt push failed:", err instanceof Error ? err.message : err);
      })
    );
  }

  await Promise.all(tasks);
}

export interface ReceiptRecord {
  orderId: string;
  reference: string;
  status: string;
  contestantName: string;
  contestantCode: string;
  eventName: string;
  eventSlug: string;
  categoryName: string;
  votes: number;
  baseAmountMinor: number;
  surchargeMinor: number;
  totalAmountMinor: number;
  currency: string;
  channel: string;
  createdAt: string;
  creditedAt: string | null;
  ledgerId: number | null;
  providerTxnId: string | null;
}

export function computeAuditHash(receipt: ReceiptRecord): string | null {
  if (receipt.ledgerId == null) return null;
  const input = [
    receipt.orderId,
    receipt.ledgerId,
    receipt.reference,
    receipt.votes,
    receipt.totalAmountMinor,
    receipt.creditedAt ?? "",
  ].join("|");
  return `sha256:${createHash("sha256").update(input).digest("hex")}`;
}
