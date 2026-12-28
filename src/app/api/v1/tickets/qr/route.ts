import { NextRequest, NextResponse } from "next/server";
import * as QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getCanonicalAppOrigin } from "@/lib/security";

const SAFE_PASS_CODE_RE = /^[A-Z0-9-]{4,64}$/;
const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
};

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`qr:ip:${ip}`, 120, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const rawCode = (req.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!SAFE_PASS_CODE_RE.test(rawCode)) {
    return NextResponse.json(
      { error: "INVALID_CODE", message: "Valid ticket pass code required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: pass } = await admin
    .from("issued_tickets")
    .select("status")
    .eq("ticket_code", rawCode)
    .maybeSingle();

  if (pass && (pass.status === "checked_in" || pass.status === "cancelled")) {
    return NextResponse.json(
      {
        error: "PASS_USED_OR_INACCESSIBLE",
        message: "This ticket pass has already been used or cancelled.",
      },
      { status: 410, headers: NO_STORE_HEADERS }
    );
  }

  const appOrigin = getCanonicalAppOrigin(req);

  const verifyPayload = `${appOrigin}/verify?ref=${encodeURIComponent(rawCode)}`;

  const pngBuffer = await QRCode.toBuffer(verifyPayload, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 280,
    color: {
      dark: "#0E1030",
      light: "#FFFFFF",
    },
  });

  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      ...NO_STORE_HEADERS,
    },
  });
}
