import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { chargePaystackMobileMoney } from "@/lib/paystack";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { checkRequestBlocklist, recordThreatEvent } from "@/lib/security-shield";
import { calculateProcessingFeeMinor } from "@/lib/pricing";
import { safeCompareStrings } from "@/lib/security";
import {
  detectGhanaMomoProvider,
  normalizeGhanaPhone,
  toLocalGhanaPhone,
} from "@/lib/phone";

export const maxDuration = 30;

interface UssdPayload {
  sessionId: string;
  serviceCode: string;
  phoneNumber: string;
  text: string;
  network: string | null;
}

function verifyUssdSecret(req: NextRequest): boolean {
  const configured = process.env.USSD_WEBHOOK_SECRET?.trim();
  if (!configured) {
    return process.env.NODE_ENV !== "production";
  }
  const provided =
    req.headers.get("x-ussd-secret") ??
    req.nextUrl.searchParams.get("secret") ??
    "";
  return safeCompareStrings(provided, configured);
}

async function parseUssdRequest(req: NextRequest): Promise<UssdPayload | null> {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!json) return null;
    return {
      sessionId: String(json.sessionId ?? json.SessionId ?? ""),
      serviceCode: String(json.serviceCode ?? json.ServiceCode ?? ""),
      phoneNumber: String(json.phoneNumber ?? json.Mobile ?? json.msisdn ?? ""),
      text: String(json.text ?? json.Message ?? ""),
      network: json.network
        ? String(json.network)
        : json.Operator
        ? String(json.Operator)
        : null,
    };
  }

  const rawText = await req.text();
  const params = new URLSearchParams(rawText);
  return {
    sessionId: params.get("sessionId") ?? "",
    serviceCode: params.get("serviceCode") ?? "",
    phoneNumber: params.get("phoneNumber") ?? params.get("msisdn") ?? "",
    text: params.get("text") ?? "",
    network: params.get("networkCode") ?? params.get("network") ?? null,
  };
}

function ussdResponse(
  req: NextRequest,
  type: "CON" | "END",
  message: string,
  extra?: { reference?: string }
) {
  const wantsJson =
    req.nextUrl.searchParams.get("format") === "json" ||
    (req.headers.get("accept") ?? "").includes("application/json");
  if (wantsJson) {
    return NextResponse.json({ type, message, ...extra });
  }
  return new NextResponse(`${type} ${message}`, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

interface ActiveEntryMatch {
  categoryEntryId: string;
  contestantName: string;
  publicCode: string;
  eventId: string;
  eventName: string;
  categoryId: string;
  categoryName: string;
  unitPriceMinor: number;
  currency: string;
  minVotes: number;
  maxVotes: number;
}

async function findActiveEntryByCode(code: string): Promise<{
  match: ActiveEntryMatch | null;
  reason?: string;
}> {
  const supabase = createAdminClient();
  const { data: ceRow, error: ceErr } = await supabase
    .from("contestant_entries")
    .select(
      "id, public_code, contestants(display_name), category_entries(id, event_id, category_id, status, event_categories(id, name, unit_price_minor, currency, voting_enabled, min_votes, max_votes))"
    )
    .eq("public_code", code.toUpperCase())
    .limit(1)
    .maybeSingle();

  if (ceErr || !ceRow) {
    return { match: null, reason: `Contestant code "${code}" was not found.` };
  }

  type ContestantEmbed = { display_name?: string | null } | { display_name?: string | null }[] | null;
  type CatEmbed = {
    id: string;
    name: string;
    unit_price_minor: number;
    currency: string;
    voting_enabled: boolean;
    min_votes: number | null;
    max_votes: number | null;
  };
  type CatEntryEmbed = {
    id: string;
    event_id: string;
    category_id: string;
    status: string;
    event_categories: CatEmbed | CatEmbed[] | null;
  };

  const conRaw = ceRow.contestants as ContestantEmbed;
  const con = Array.isArray(conRaw) ? conRaw[0] : conRaw;
  const catEntriesRaw = (ceRow.category_entries ?? []) as CatEntryEmbed[];

  const activeCatEntry = catEntriesRaw.find((entry) => {
    const cat = Array.isArray(entry.event_categories)
      ? entry.event_categories[0]
      : entry.event_categories;
    return entry.status === "active" && Boolean(cat?.voting_enabled);
  });

  if (!activeCatEntry) {
    return { match: null, reason: `Voting is currently disabled for ${code}.` };
  }

  const cat = Array.isArray(activeCatEntry.event_categories)
    ? activeCatEntry.event_categories[0]
    : activeCatEntry.event_categories;
  if (!cat) {
    return { match: null, reason: `Category unavailable for ${code}.` };
  }

  const { data: ev } = await supabase
    .from("events")
    .select("id, name, approval_status, voting_status, voting_opens_at, voting_closes_at")
    .eq("id", activeCatEntry.event_id)
    .maybeSingle();

  if (!ev || ev.approval_status !== "approved" || ev.voting_status !== "active") {
    return { match: null, reason: `Voting is not active for ${code} right now.` };
  }

  const nowMs = Date.now();
  if (ev.voting_opens_at && new Date(ev.voting_opens_at as string).getTime() > nowMs) {
    return { match: null, reason: `Voting has not opened yet for ${ev.name}.` };
  }
  if (ev.voting_closes_at && new Date(ev.voting_closes_at as string).getTime() <= nowMs) {
    return { match: null, reason: `Voting has already closed for ${ev.name}.` };
  }

  return {
    match: {
      categoryEntryId: String(activeCatEntry.id),
      contestantName: String(con?.display_name ?? "Contestant"),
      publicCode: String(ceRow.public_code),
      eventId: String(ev.id),
      eventName: String(ev.name),
      categoryId: String(cat.id),
      categoryName: String(cat.name),
      unitPriceMinor: Number(cat.unit_price_minor),
      currency: String(cat.currency ?? "GHS"),
      minVotes: Math.max(1, Number(cat.min_votes ?? 1)),
      maxVotes: Math.min(100000, Number(cat.max_votes ?? 100000)),
    },
  };
}

export async function POST(req: NextRequest) {
  if (!verifyUssdSecret(req)) {
    const ip = getClientIp(req);
    const spoofCount = await checkRateLimit(`ussd-spoof:ip:${ip}`, 2, 600);
    await recordThreatEvent({
      eventKind: "webhook_signature_spoof",
      severity: "critical",
      route: "/api/v1/webhooks/ussd",
      ip,
      targetType: !spoofCount.allowed && ip !== "unknown" ? "ip" : undefined,
      targetValue: !spoofCount.allowed && ip !== "unknown" ? ip : undefined,
      autoBlockHours: !spoofCount.allowed ? 24 : undefined,
      autoBlockReason: "Repeated unauthorized USSD webhook requests",
    });
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blockedResp = await checkRequestBlocklist(req);
  if (blockedResp) {
    return ussdResponse(req, "END", "Access restricted by security policy.");
  }

  const payload = await parseUssdRequest(req);
  if (!payload) {
    return ussdResponse(req, "END", "Invalid USSD request payload.");
  }

  const phoneE164 = normalizeGhanaPhone(payload.phoneNumber);
  if (!phoneE164) {
    return ussdResponse(
      req,
      "END",
      "Unable to verify your Ghanaian mobile number for MoMo voting."
    );
  }

  const phoneLimit = await checkRateLimit(`ussd:phone:${phoneE164}`, 12, 60);
  if (!phoneLimit.allowed) {
    return ussdResponse(
      req,
      "END",
      "Too many USSD requests. Please wait a minute and dial again."
    );
  }

  const trimmedText = payload.text.trim();
  const parts = trimmedText === "" ? [] : trimmedText.split("*").map((p) => p.trim());

  // Step 0: Initial dial
  if (parts.length === 0) {
    return ussdResponse(
      req,
      "CON",
      "Welcome to TekVotes\nEnter Contestant Code (e.g. EFUA1):"
    );
  }

  // Step 1: Contestant code entered
  const code = parts[0].toUpperCase();
  if (!/^[A-Z0-9-]{2,20}$/.test(code)) {
    return ussdResponse(
      req,
      "END",
      "Invalid contestant code format. Dial again and enter a valid code."
    );
  }

  const { match, reason } = await findActiveEntryByCode(code);
  if (!match) {
    return ussdResponse(req, "END", reason ?? "Contestant not found.");
  }

  if (parts.length === 1) {
    const unitDisplay = `${match.currency} ${(match.unitPriceMinor / 100).toFixed(2)}`;
    return ussdResponse(
      req,
      "CON",
      `${match.contestantName} (${match.publicCode})\n${match.eventName} - ${match.categoryName}\n${unitDisplay} / vote\n\nEnter number of votes:`
    );
  }

  // Step 2: Vote quantity entered
  const votes = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(votes) || String(votes) !== parts[1] || votes < match.minVotes || votes > match.maxVotes) {
    return ussdResponse(
      req,
      "END",
      `Invalid vote count. Enter a whole number between ${match.minVotes} and ${match.maxVotes}.`
    );
  }

  const baseAmountMinor = votes * match.unitPriceMinor;
  // 1.95% Paystack processing / handling fee paid by the voter
  const surchargeMinor = calculateProcessingFeeMinor(baseAmountMinor);
  const totalMinor = baseAmountMinor + surchargeMinor;
  const totalDisplay = `${match.currency} ${(totalMinor / 100).toFixed(2)}`;
  const momo = detectGhanaMomoProvider(phoneE164, payload.network);
  const localPhone = toLocalGhanaPhone(phoneE164);

  if (parts.length === 2) {
    return ussdResponse(
      req,
      "CON",
      `Vote ${votes}x for ${match.contestantName} (${match.publicCode})\nTotal: ${totalDisplay} (incl. MoMo fee)\nNetwork: ${momo.label}\n\n1. Confirm & Pay via MoMo\n2. Cancel`
    );
  }

  // Step 3: Confirmation
  const choice = parts[2];
  if (choice === "2") {
    return ussdResponse(req, "END", "Voting cancelled. No charge was made.");
  }
  if (choice !== "1") {
    return ussdResponse(req, "END", "Invalid option selected. Please dial again.");
  }

  if (payload.sessionId.trim()) {
    const sessDedupe = await checkRateLimit(
      `ussd:session:${payload.sessionId.trim()}`,
      1,
      300
    );
    if (!sessDedupe.allowed) {
      return ussdResponse(
        req,
        "END",
        "Your MoMo prompt for this session has already been sent. Check your phone to approve."
      );
    }
  }

  // Create voter + voting_orders row + trigger Paystack MoMo PIN prompt
  const supabase = createAdminClient();
  const { data: existingVoter, error: voterLookupErr } = await supabase
    .from("voters")
    .select("id, email")
    .eq("phone_e164", phoneE164)
    .limit(1)
    .maybeSingle();

  if (voterLookupErr) {
    console.error("USSD voter lookup error:", voterLookupErr.message);
    return ussdResponse(req, "END", "Service busy. Please try again shortly.");
  }

  let voterId = existingVoter?.id as string | undefined;
  if (!voterId) {
    const { data: createdVoter, error: voterInsErr } = await supabase
      .from("voters")
      .insert({ phone_e164: phoneE164, email: null })
      .select("id")
      .single();
    if (voterInsErr || !createdVoter) {
      console.error("USSD voter create error:", voterInsErr?.message);
      return ussdResponse(req, "END", "Could not initialize voter profile. Try again.");
    }
    voterId = createdVoter.id;
  }

  const { data: orderId, error: orderRpcErr } = await supabase.rpc(
    "app_create_voting_order",
    {
      p_voter_id: voterId,
      p_category_entry_id: match.categoryEntryId,
      p_pricing_mode: "custom",
      p_package_id: null,
      p_custom_base_amount_minor: baseAmountMinor,
      p_surcharge_minor: surchargeMinor,
    }
  );

  if (orderRpcErr || !orderId) {
    console.error("USSD app_create_voting_order error:", orderRpcErr?.message);
    return ussdResponse(
      req,
      "END",
      "Could not create voting order. Voting may have just closed."
    );
  }

  const { data: order, error: fetchOrderErr } = await supabase
    .from("voting_orders")
    .select("id, reference, snapshot_votes, snapshot_amount_minor, snapshot_currency")
    .eq("id", orderId)
    .single();

  if (fetchOrderErr || !order) {
    return ussdResponse(req, "END", "Order could not be loaded. Please try again.");
  }

  const paystackEmail =
    existingVoter?.email ||
    `voter-${phoneE164.replace(/\D/g, "")}@voters.tekvotes.app`;

  try {
    const chargeRes = await chargePaystackMobileMoney({
      email: paystackEmail,
      amountMinor: Number(order.snapshot_amount_minor),
      currency: String(order.snapshot_currency),
      reference: String(order.reference),
      localPhone,
      provider: momo.provider,
      metadata: {
        channel: "ussd",
        sessionId: payload.sessionId,
        serviceCode: payload.serviceCode,
        orderId: order.id,
        categoryEntryId: match.categoryEntryId,
        votes: order.snapshot_votes,
      },
    });

    await supabase.rpc("app_record_payment_attempt", {
      p_order_id: order.id,
      p_provider_reference: chargeRes.reference,
      p_access_code: "ussd_momo",
      p_authorization_url: "ussd://momo-prompt",
      p_amount_minor: Number(order.snapshot_amount_minor),
      p_currency: String(order.snapshot_currency),
    });

    return ussdResponse(
      req,
      "END",
      `MoMo prompt sent to ${localPhone} for ${totalDisplay}.\nApprove with your PIN to credit ${votes} vote(s) for ${match.contestantName}.\nRef: ${order.reference}`,
      { reference: String(order.reference) }
    );
  } catch (err) {
    await supabase
      .from("voting_orders")
      .update({ status: "failed" })
      .eq("id", order.id);
    console.error(
      "USSD Paystack MoMo charge error:",
      err instanceof Error ? err.message : err
    );
    return ussdResponse(
      req,
      "END",
      `Could not send MoMo prompt to ${localPhone}. Please try again.`
    );
  }
}
