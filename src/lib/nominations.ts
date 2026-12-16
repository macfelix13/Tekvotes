import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

function escHtml(v: string): string {
  return v.replace(/[<>&"]/g, "");
}

export async function resolveOrganiserNotificationEmail(
  admin: SupabaseClient,
  organizationId: string,
): Promise<string | null> {
  const { data: org } = await admin
    .from("organizations")
    .select("contact_email, owner_user_id, application_id")
    .eq("id", organizationId)
    .maybeSingle();

  if (!org) return null;
  if (typeof org.contact_email === "string" && org.contact_email.trim()) {
    return org.contact_email.trim();
  }

  if (org.owner_user_id) {
    const { data: prof } = await admin
      .from("profiles")
      .select("email")
      .eq("id", org.owner_user_id)
      .maybeSingle();
    if (typeof prof?.email === "string" && prof.email.trim()) {
      return prof.email.trim();
    }

    const { data: authData } = await admin.auth.admin
      .getUserById(String(org.owner_user_id))
      .catch(() => ({ data: null }));
    if (authData?.user?.email?.trim()) {
      return authData.user.email.trim();
    }
  }

  if (org.application_id) {
    const { data: app } = await admin
      .from("organization_applications")
      .select("applicant_email")
      .eq("id", org.application_id)
      .maybeSingle();
    if (typeof app?.applicant_email === "string" && app.applicant_email.trim()) {
      return app.applicant_email.trim();
    }
  }

  const { data: member } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .in("role", ["owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (member?.user_id) {
    const { data: memberAuth } = await admin.auth.admin
      .getUserById(String(member.user_id))
      .catch(() => ({ data: null }));
    if (memberAuth?.user?.email?.trim()) {
      return memberAuth.user.email.trim();
    }
  }

  return null;
}

export async function sendOrganiserNominationEmail(params: {
  toEmail: string;
  eventName: string;
  categoryName: string;
  nomineeName: string;
  nomineeBio: string | null;
  nomineePhone: string | null;
  nomineeSocialUrl: string | null;
  nominatorName: string;
  nominatorEmail: string;
  nominatorPhone: string | null;
}): Promise<{ sent: boolean; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    console.warn("Nomination email skipped: RESEND_API_KEY is not configured.");
    return { sent: false, error: "RESEND_API_KEY_MISSING" };
  }
  if (!params.toEmail) {
    console.warn("Nomination email skipped: organiser email is empty.");
    return { sent: false, error: "RECIPIENT_MISSING" };
  }

  const fromEmail = process.env.NOTIFICATIONS_FROM_EMAIL?.trim() || "onboarding@resend.dev";
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://www.tekvotes.com").replace(/\/$/, "");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.toEmail],
        subject: `New Nomination: ${params.nomineeName} for ${params.eventName}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #E2E0D8; border-radius: 12px;">
            <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: #2E269E;">
              TekVotes Nominations Channel
            </div>
            <h2 style="color: #11131C; margin: 6px 0 12px;">New Event Nomination Received</h2>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
              <tr><td style="padding: 6px 0; color: #575B70;">Event</td><td style="font-weight: bold;">${escHtml(params.eventName)}</td></tr>
              <tr><td style="padding: 6px 0; color: #575B70;">Category</td><td style="font-weight: bold;">${escHtml(params.categoryName)}</td></tr>
              <tr><td style="padding: 6px 0; color: #575B70;">Nominee</td><td style="font-weight: bold;">${escHtml(params.nomineeName)}</td></tr>
              ${params.nomineePhone ? `<tr><td style="padding: 6px 0; color: #575B70;">Nominee Phone</td><td>${escHtml(params.nomineePhone)}</td></tr>` : ""}
              ${params.nomineeSocialUrl ? `<tr><td style="padding: 6px 0; color: #575B70;">Social Link</td><td>${escHtml(params.nomineeSocialUrl)}</td></tr>` : ""}
              ${params.nomineeBio ? `<tr><td style="padding: 6px 0; color: #575B70; vertical-align: top;">Pitch / Bio</td><td>${escHtml(params.nomineeBio)}</td></tr>` : ""}
              <tr><td style="padding: 6px 0; color: #575B70;">Nominated By</td><td>${escHtml(params.nominatorName)} (${escHtml(params.nominatorEmail)}${params.nominatorPhone ? ` · ${escHtml(params.nominatorPhone)}` : ""})</td></tr>
            </table>
            <div style="margin-top: 18px;">
              <a href="${appOrigin}/org" style="display: inline-block; background: #2E269E; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 13px; padding: 10px 18px; border-radius: 8px;">
                Review &amp; Approve in Organiser Portal
              </a>
            </div>
          </div>
        `,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error(`Resend nomination email failed (${res.status}):`, errText);
      return { sent: false, error: `RESEND_${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.error(
      "Resend nomination email error:",
      err instanceof Error ? err.message : err,
    );
    return { sent: false, error: "NETWORK_ERROR" };
  }
}

export async function approveAndProvisionNomination(
  admin: SupabaseClient,
  nominationId: string,
  actorId: string,
  customPublicCode?: string,
): Promise<{
  ok: true;
  publicCode: string;
  categoryEntryId: string;
}> {
  const { data: nom, error: nomErr } = await admin
    .from("event_nominations")
    .select(
      "id, event_id, organization_id, category_id, nominee_name, nominee_bio, nominee_photo_url, nominee_social_url, nominator_name, nominator_email, status",
    )
    .eq("id", nominationId)
    .maybeSingle();

  if (nomErr || !nom) {
    throw new Error("NOMINATION_NOT_FOUND");
  }
  if (nom.status !== "pending") {
    throw new Error("NOMINATION_ALREADY_DECIDED");
  }

  const [{ data: ev }, { data: maxRow }] = await Promise.all([
    admin
      .from("events")
      .select("id, slug, public_code, name")
      .eq("id", nom.event_id)
      .maybeSingle(),
    admin
      .from("contestant_entries")
      .select("contestant_number")
      .eq("event_id", nom.event_id)
      .order("contestant_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!ev) throw new Error("EVENT_NOT_FOUND");

  const nextNum = Number(maxRow?.contestant_number ?? 0) + 1;
  const basePrefix = String(ev.public_code || "TV")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  const candidateCode = customPublicCode?.trim()
    ? customPublicCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "")
    : `${basePrefix}-${String(nextNum).padStart(2, "0")}`;

  // Ensure code is unique
  const { data: clash } = await admin
    .from("contestant_entries")
    .select("id")
    .eq("public_code", candidateCode)
    .maybeSingle();
  const finalCode = clash
    ? `${candidateCode}-${Math.floor(100 + Math.random() * 900)}`
    : candidateCode;

  const { data: contestant, error: cErr } = await admin
    .from("contestants")
    .insert({
      organization_id: nom.organization_id,
      display_name: nom.nominee_name,
      bio: nom.nominee_bio || null,
      profile_public_id: nom.nominee_photo_url || null,
      created_by: actorId,
    })
    .select("id")
    .single();

  if (cErr || !contestant) {
    throw new Error(cErr?.message || "Failed to create contestant profile");
  }

  const { data: entry, error: entErr } = await admin
    .from("contestant_entries")
    .insert({
      event_id: nom.event_id,
      organization_id: nom.organization_id,
      contestant_id: contestant.id,
      contestant_number: nextNum,
      public_code: finalCode,
      event_bio: nom.nominee_bio || null,
      status: "approved",
      registered_by: actorId,
    })
    .select("id")
    .single();

  if (entErr || !entry) {
    await admin.from("contestants").delete().eq("id", contestant.id);
    throw new Error(entErr?.message || "Failed to register contestant entry");
  }

  const { data: catEntry, error: ceErr } = await admin
    .from("category_entries")
    .insert({
      event_id: nom.event_id,
      organization_id: nom.organization_id,
      category_id: nom.category_id,
      entry_id: entry.id,
      status: "active",
      display_order: nextNum - 1,
    })
    .select("id")
    .single();

  if (ceErr || !catEntry) {
    throw new Error(ceErr?.message || "Failed to assign contestant to category");
  }

  if (nom.nominee_social_url) {
    await admin.from("contestant_social_links").insert({
      organization_id: nom.organization_id,
      contestant_id: contestant.id,
      platform: "website",
      url: nom.nominee_social_url,
      sort_order: 0,
    });
  }

  await admin
    .from("event_nominations")
    .update({
      status: "approved",
      reviewed_by: actorId,
      reviewed_at: new Date().toISOString(),
      approved_category_entry_id: catEntry.id,
    })
    .eq("id", nom.id);

  revalidatePath(`/competitions/${ev.slug}`);
  revalidatePath("/nominate");

  return {
    ok: true,
    publicCode: finalCode,
    categoryEntryId: String(catEntry.id),
  };
}
