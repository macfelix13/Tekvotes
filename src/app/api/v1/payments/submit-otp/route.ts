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
  // Shared Ghana mobile CGNAT / auditorium Wi-Fi ceiling (paired with strict per-reference OTP cap below)
  const ipLimit = await checkRateLimit(`pay-otp:ip:${ip}`, 120, 60);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit.retryAfterSeconds);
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

  const refLimit = await checkRateLimit(`pay-otp:ref:${parsed.data.reference}`, 6, 300);
  if (!refLimit.allowed) {
    return rateLimitResponse(
      refLimit.retryAfterSeconds,
      "Too many OTP attempts for this transaction. Please request a fresh payment prompt."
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
