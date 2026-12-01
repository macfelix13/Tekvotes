import { NextRequest, NextResponse } from "next/server";
import * as QRCode from "qrcode";

const SAFE_PASS_CODE_RE = /^[A-Za-z0-9_-]{4,64}$/;

export async function GET(req: NextRequest) {
  const rawCode = (req.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!SAFE_PASS_CODE_RE.test(rawCode)) {
    return NextResponse.json(
      { error: "INVALID_CODE", message: "Valid ticket pass code required." },
      { status: 400 }
    );
  }

  const appOrigin = (
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin ||
    "https://tekvotes-macfelix13.vercel.app"
  ).replace(/\/$/, "");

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
