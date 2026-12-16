import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fulfillPaystackOrderByReference, submitPaystackOtp } from "@/lib/paystack";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export const maxDuration = 30;

const SubmitOtpSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(TV|TT|TK)-[A-Z0-9-]{4,48}$/, "Invalid payment reference"),
  otp: z.string().trim().min(4, "Enter the OTP code").max(12),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`pay-otp:ip:${ip}`, 15, 300);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const body = await req.json().catch(() => null);
  const parsed = SubmitOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Invalid OTP input.",
      },
      { status: 400 }
    );
  }

  try {
    const res = await submitPaystackOtp({
      reference: parsed.data.reference,
      otp: parsed.data.otp,
    });

    if (res.status === "success") {
      await fulfillPaystackOrderByReference(parsed.data.reference).catch(() => null);
    }

    return NextResponse.json({
      ok: true,
      reference: res.reference,
      status: res.status,
      displayText: res.displayText,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not verify OTP.";
    return NextResponse.json({ error: "OTP_FAILED", message: msg }, { status: 400 });
  }
}
