import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkBotProtection } from "@/lib/bot-protection";
import { normalizeGhanaPhone } from "@/lib/phone";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  getCanonicalAppOrigin,
  isSafeHttpUrl,
  validateStrongPassword,
} from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

const applySchema = z
  .object({
    applicantName: z.string().trim().min(2, "Name is too short").max(120),
    applicantEmail: z.string().trim().email("Invalid email address").max(160),
    applicantPhone: z.string().trim().min(8, "Invalid phone number").max(24),
    password: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
    orgName: z.string().trim().min(2, "Organization name is too short").max(120),
    orgType: z
      .enum(["beauty_pageant", "award_show", "talent_show", "campus_contest", "other"])
      .optional(),
    description: z.string().trim().max(2000).optional(),
    website: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || isSafeHttpUrl(v), "Website must be a valid https:// URL")
      .optional()
      .or(z.literal("")),
    _hp: z.string().max(200).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const json = await req.json().catch(() => null);
    const parsed = applySchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.error.issues[0]?.message || "Invalid input." } },
        { status: 400 }
      );
    }

    const bot = await checkBotProtection(req, parsed.data._hp);
    if (bot.blocked && bot.response) return bot.response;

    const ip = getClientIp(req);
    const limit = await checkRateLimit(`apply:ip:${ip}`, 5, 3600);
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many applications submitted from your network. Please try again later."
      );
    }

    const {
      applicantName,
      applicantEmail,
      applicantPhone,
      password,
      orgName,
      orgType,
      description,
      website,
    } = parsed.data;

    const currentUser = await getCurrentUser();
    const normalizedEmail = applicantEmail.toLowerCase();
    const isAuthenticatedMatch = Boolean(
      currentUser && currentUser.email?.toLowerCase() === normalizedEmail
    );

    if (!isAuthenticatedMatch) {
      if (!password) {
        return NextResponse.json(
          { error: { code: "PASSWORD_REQUIRED", message: "Password must be at least 8 characters." } },
          { status: 400 }
        );
      }
      const passwordErr = validateStrongPassword(password);
      if (passwordErr) {
        return NextResponse.json(
          { error: { code: "WEAK_PASSWORD", message: passwordErr } },
          { status: 400 }
        );
      }
    }

    const phoneE164 = normalizeGhanaPhone(applicantPhone);
    if (!phoneE164) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PHONE",
            message: "Enter a valid Ghanaian mobile number (e.g. 0241234567 or +233241234567).",
          },
        },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();

    let userId: string | undefined;

    if (existingProfile) {
      if (!currentUser || currentUser.id !== existingProfile.id) {
        return NextResponse.json(
          {
            error: {
              code: "ACCOUNT_EXISTS",
              message:
                "An account with this email already exists. Sign in first before submitting another application.",
            },
          },
          { status: 409 }
        );
      }
      userId = existingProfile.id as string;
    } else if (isAuthenticatedMatch && currentUser) {
      userId = currentUser.id;
      await supabase
        .from("profiles")
        .upsert(
          { id: currentUser.id, email: normalizedEmail, display_name: applicantName },
          { onConflict: "id" }
        );
    } else {
      const { data: created, error: authErr } = await supabase.auth.admin.createUser({
        email: normalizedEmail,
        password: password!,
        email_confirm: false,
        user_metadata: { full_name: applicantName },
      });

      if (authErr || !created?.user?.id) {
        if (authErr?.message?.toLowerCase().includes("already")) {
          return NextResponse.json(
            {
              error: {
                code: "ACCOUNT_EXISTS",
                message:
                  "An account with this email already exists. Sign in first before submitting an application.",
              },
            },
            { status: 409 }
          );
        }
        throw authErr ?? new Error("Could not provision applicant account");
      }

      userId = created.user.id;

      const { error: profileUpsertErr } = await supabase.from("profiles").upsert(
        {
          id: userId,
          display_name: applicantName,
          email: normalizedEmail,
          phone_e164: phoneE164,
        },
        { onConflict: "id" }
      );

      if (profileUpsertErr?.code === "23505") {
        await supabase.from("profiles").upsert(
          {
            id: userId,
            display_name: applicantName,
            email: normalizedEmail,
          },
          { onConflict: "id" }
        );
      }

      // Send email confirmation link via Resend if configured
      const resendKey = process.env.RESEND_API_KEY;
      if (resendKey) {
        try {
          const { data: linkData } = await supabase.auth.admin.generateLink({
            type: "magiclink",
            email: normalizedEmail,
          });
          if (linkData?.properties?.hashed_token) {
            const origin = getCanonicalAppOrigin(req);
            const confirmUrl = `${origin}/auth/callback?token_hash=${encodeURIComponent(
              linkData.properties.hashed_token
            )}&type=magiclink&next=${encodeURIComponent("/org")}`;
            const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";
            await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${resendKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: fromEmail,
                to: [normalizedEmail],
                subject: "Confirm your TekVotes Organiser Email",
                html: `<p>Hello ${applicantName.replace(/[<>&"]/g, "")},</p><p>Your TekVotes organiser application for <strong>${orgName.replace(/[<>&"]/g, "")}</strong> has been received.</p><p><a href="${confirmUrl}">Click here to verify your email address</a></p>`,
              }),
            }).catch(() => null);
          }
        } catch {
          // Non-fatal if confirmation email could not be queued
        }
      }
    }

    const { data: appData, error: appErr } = await supabase
      .from("organization_applications")
      .insert({
        applicant_user_id: userId,
        applicant_name: applicantName,
        applicant_email: normalizedEmail,
        applicant_phone: phoneE164,
        org_name: orgName,
        org_type: orgType || "beauty_pageant",
        description: description || null,
        website: website || null,
        status: "pending",
      })
      .select("id, status, created_at")
      .single();

    if (appErr) {
      if (appErr.code === "23505") {
        return NextResponse.json(
          {
            error: {
              code: "PENDING_APPLICATION_EXISTS",
              message: "You already have a pending application under review.",
            },
          },
          { status: 409 }
        );
      }
      throw appErr;
    }

    const resendKey = process.env.RESEND_API_KEY;
    const adminAlertEmail =
      process.env.ADMIN_ALERT_EMAIL?.trim() ||
      process.env.SUPPORT_EMAIL?.trim() ||
      "frametek93@gmail.com";
    if (resendKey && adminAlertEmail) {
      const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL || "onboarding@resend.dev";
      const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://tekvotes.com").replace(/\/$/, "");
      const esc = (s: string) => s.replace(/[<>&"]/g, "");
      void fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [adminAlertEmail],
          subject: `New Organiser Application: ${orgName} (${applicantName})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #E2E0D8; border-radius: 12px;">
              <h2 style="color: #11131C; margin-top: 0;">New Organiser Application</h2>
              <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
                <tr><td style="padding: 6px 0; color: #575B70;">Organization</td><td style="font-weight: bold;">${esc(orgName)}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70;">Competition Type</td><td>${esc((orgType || "beauty_pageant").replace(/_/g, " "))}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70;">Website / Social</td><td>${website ? esc(website) : "Not provided"}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70;">Organiser Name</td><td style="font-weight: bold;">${esc(applicantName)}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70;">Email</td><td>${esc(normalizedEmail)}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70;">Phone / WhatsApp</td><td>${phoneE164 ? esc(phoneE164) : "Not provided"}</td></tr>
                <tr><td style="padding: 6px 0; color: #575B70; vertical-align: top;">Background</td><td>${description ? esc(description) : "Not provided"}</td></tr>
              </table>
              <div style="margin-top: 18px;">
                <a href="${appOrigin}/admin" style="display: inline-block; background: #2E269E; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 13px; padding: 10px 18px; border-radius: 8px;">Review in Super Admin Console</a>
              </div>
            </div>
          `,
        }),
      }).catch(() => null);
    }

    return NextResponse.json({ success: true, data: appData }, { status: 201 });
  } catch (err: unknown) {
    console.error("org-application persist failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: {
          code: "APPLICATION_FAILED",
          message: "We could not save your application. Please try again shortly.",
        },
      },
      { status: 500 }
    );
  }
}
