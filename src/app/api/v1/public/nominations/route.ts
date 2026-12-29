import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkBotProtection } from "@/lib/bot-protection";
import {
  resolveOrganiserNotificationEmail,
  sendOrganiserNominationEmail,
} from "@/lib/nominations";
import { sendPushToUser } from "@/lib/push";
import { normalizeGhanaPhone } from "@/lib/phone";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { withIdempotency } from "@/lib/idempotency";
import { isSafeHttpUrl } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const NominationSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  categoryId: z.string().uuid("Select a valid category"),
  nomineeName: z.string().trim().min(2, "Enter nominee full name").max(120),
  nomineeBio: z.string().trim().max(1000).optional().or(z.literal("")),
  nomineePhotoUrl: z
    .string()
    .trim()
    .max(600)
    .refine((v) => v === "" || isSafeHttpUrl(v), "Invalid photo URL")
    .optional()
    .or(z.literal("")),
  nomineePhone: z
    .string()
    .trim()
    .min(7, "Enter a valid nominee phone number")
    .max(24, "Nominee phone number is too long")
    .refine(
      (v) => normalizeGhanaPhone(v) !== null,
      "Enter a valid nominee phone number (e.g. 0241234567 or +233241234567)",
    ),
  nomineeSocialUrl:
    z
      .string()
      .trim()
      .max(400)
      .refine((v) => v === "" || isSafeHttpUrl(v), "Social link must use https://")
      .optional()
      .or(z.literal("")),
  nominatorName: z.string().trim().min(2, "Enter your name").max(120),
  nominatorEmail: z.string().trim().email("Enter a valid email address").max(160),
  nominatorPhone: z
    .string()
    .trim()
    .min(7, "Enter your phone number")
    .max(24, "Your phone number is too long")
    .refine(
      (v) => normalizeGhanaPhone(v) !== null,
      "Enter a valid phone number for yourself (e.g. 0241234567 or +233241234567)",
    ),
  _hp: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = NominationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid nomination details." },
        { status: 400 },
      );
    }

    const bot = await checkBotProtection(req, parsed.data._hp);
    if (bot.blocked && bot.response) return bot.response;

    const ip = getClientIp(req);
    const limit = await checkRateLimit(`nomination:ip:${ip}`, 10, 3600);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds, "Too many nominations submitted. Please try again later.");
    }

    return withIdempotency(
      req,
      { scope: "public_nomination", payload: parsed.data },
      async () => {
        const d = parsed.data;
    const nomineePhoneClean = normalizeGhanaPhone(d.nomineePhone)!;
    const nominatorPhoneClean = normalizeGhanaPhone(d.nominatorPhone)!;

    const admin = createAdminClient();
    const [{ data: ev }, { data: cat }] = await Promise.all([
      admin
        .from("events")
        .select("id, organization_id, name, approval_status, publication_status, nominations_enabled")
        .eq("id", d.eventId)
        .maybeSingle(),
      admin
        .from("event_categories")
        .select("id, event_id, name")
        .eq("id", d.categoryId)
        .eq("event_id", d.eventId)
        .maybeSingle(),
    ]);

    if (!ev || ev.approval_status !== "approved" || ev.publication_status !== "published") {
      return NextResponse.json(
        { error: "EVENT_UNAVAILABLE", message: "This event is not open for public nominations." },
        { status: 404 },
      );
    }
    if (!ev.nominations_enabled) {
      return NextResponse.json(
        { error: "NOMINATIONS_CLOSED", message: "Nominations are currently closed for this event." },
        { status: 409 },
      );
    }
    if (!cat) {
      return NextResponse.json(
        { error: "CATEGORY_NOT_FOUND", message: "Selected category does not belong to this event." },
        { status: 404 },
      );
    }

    const { data: inserted, error: insErr } = await admin
      .from("event_nominations")
      .insert({
        event_id: ev.id,
        organization_id: ev.organization_id,
        category_id: cat.id,
        nominee_name: d.nomineeName,
        nominee_bio: d.nomineeBio?.trim() || null,
        nominee_photo_url: d.nomineePhotoUrl?.trim() || null,
        nominee_phone: nomineePhoneClean,
        nominee_social_url: d.nomineeSocialUrl?.trim() || null,
        nominator_name: d.nominatorName,
        nominator_email: d.nominatorEmail.toLowerCase(),
        nominator_phone: nominatorPhoneClean,
        status: "pending",
      })
      .select("id, status, created_at")
      .single();

    if (insErr || !inserted) {
      return NextResponse.json(
        { error: "NOMINATION_FAILED", message: insErr?.message || "Could not submit nomination." },
        { status: 500 },
      );
    }

        // Email Event Organiser (awaited so Vercel serverless does not terminate before Resend finishes)
        const orgEmail = await resolveOrganiserNotificationEmail(admin, String(ev.organization_id));
        if (orgEmail) {
          await sendOrganiserNominationEmail({
            toEmail: orgEmail,
            eventName: String(ev.name),
            categoryName: String(cat.name),
            nomineeName: d.nomineeName,
            nomineeBio: d.nomineeBio?.trim() || null,
            nomineePhone: nomineePhoneClean,
            nomineeSocialUrl: d.nomineeSocialUrl?.trim() || null,
            nominatorName: d.nominatorName,
            nominatorEmail: d.nominatorEmail.toLowerCase(),
            nominatorPhone: nominatorPhoneClean,
          });
        } else {
          console.warn(
            `Nomination ${inserted.id}: no organiser notification email found for organization ${ev.organization_id}`,
          );
        }

        // Web Push to Event Organiser (best-effort)
        const { data: orgRow } = await admin
          .from("organizations")
          .select("owner_user_id")
          .eq("id", String(ev.organization_id))
          .maybeSingle();
        if (orgRow?.owner_user_id) {
          await sendPushToUser(String(orgRow.owner_user_id), {
            title: `New Nomination: ${d.nomineeName}`,
            body: `${ev.name} · ${cat.name} (Nominated by ${d.nominatorName})`,
            url: `/org?orgId=${encodeURIComponent(String(ev.organization_id))}&tab=nominations&nominationId=${encodeURIComponent(String(inserted.id))}`,
            tag: `nomination-${inserted.id}`,
          }).catch(() => {});
        }

    return NextResponse.json({ ok: true, nomination: inserted }, { status: 201 });
      },
    );
  } catch (err) {
    console.error("Nomination submit error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Unexpected error submitting nomination." },
      { status: 500 },
    );
  }
}
