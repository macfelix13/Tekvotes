import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { checkBotProtection } from "@/lib/bot-protection";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

const MAX_BYTES = 3 * 1024 * 1024;

function detectImageType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const bot = await checkBotProtection(req);
    if (bot.blocked && bot.response) return bot.response;

    const ip = getClientIp(req);
    const limit = await checkRateLimit(`nomination-upload:ip:${ip}`, 10, 600);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds, "Too many photo uploads. Try again shortly.");
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "INVALID_FORM", message: "Upload form expected." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "MISSING_FILE", message: "Select an image file." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "FILE_TOO_LARGE", message: "Photo must be 3 MB or smaller." },
        { status: 413 },
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buf);
    if (!detected) {
      return NextResponse.json(
        { error: "INVALID_FILE_TYPE", message: "Only JPEG, PNG, or WebP photos are allowed." },
        { status: 400 },
      );
    }

    const path = `nominations/${randomUUID()}.${detected.ext}`;
    const admin = createAdminClient();
    const { error: upErr } = await admin.storage
      .from("contestant-media")
      .upload(path, buf, { contentType: detected.mime, upsert: false });

    if (upErr) {
      return NextResponse.json({ error: "UPLOAD_FAILED", message: upErr.message }, { status: 500 });
    }

    const { data: urlData } = admin.storage.from("contestant-media").getPublicUrl(path);
    return NextResponse.json({ ok: true, publicUrl: urlData.publicUrl }, { status: 201 });
  } catch (err) {
    console.error("Nomination upload error:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "UPLOAD_ERROR", message: "Could not upload photo." }, { status: 500 });
  }
}
