import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const NullableLogoUrl = z
  .union([
    z
      .string()
      .trim()
      .url("Logo URL must be valid")
      .refine((u) => u.startsWith("https://"), "Logo URL must use HTTPS"),
    z.literal(""),
    z.null(),
  ])
  .optional();

const PatchOrgProfileSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  name: z
    .string()
    .trim()
    .min(2, "Organisation name must be at least 2 characters")
    .max(140, "Organisation name must be 140 characters or fewer")
    .optional(),
  bio: z
    .union([
      z.string().trim().max(2000, "Bio must be 2000 characters or fewer"),
      z.null(),
    ])
    .optional(),
  logoUrl: NullableLogoUrl,
  logoPublicId: NullableLogoUrl,
});

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = PatchOrgProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Invalid profile update.",
      },
      { status: 400 }
    );
  }

  const { organizationId, name, bio, logoUrl, logoPublicId } = parsed.data;
  const auth = await requireApiOrgPerm(organizationId, "organization.profile.manage");
  if (!auth.ok) return auth.response;

  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (bio !== undefined) updates.bio = bio ? bio.trim() || null : null;

  const resolvedLogo = logoUrl !== undefined ? logoUrl : logoPublicId;
  if (resolvedLogo !== undefined) {
    updates.logo_public_id = resolvedLogo ? resolvedLogo.trim() || null : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from("organizations")
    .update(updates)
    .eq("id", organizationId)
    .select("id, slug, name, bio, logo_public_id")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "UPDATE_FAILED", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ organization: updated });
}
