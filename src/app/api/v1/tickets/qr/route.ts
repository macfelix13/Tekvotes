import { NextRequest, NextResponse } from "next/server";
import * as QRCode from "qrcode";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getCanonicalAppOrigin } from "@/lib/security";

const SAFE_PASS_CODE_RE = /^[A-Z0-9-]{4,64}$/;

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
      { status: 400 }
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
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
