import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const PatchOrgProfileSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  name: z.string().trim().min(2, "Organisation name must be at least 2 characters").max(120).optional(),
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be valid")
    .refine((u) => u.startsWith("https://"), "Logo URL must use HTTPS")
    .optional()
    .or(z.literal("")),
});

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = PatchOrgProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid profile update." },
      { status: 400 }
    );
  }

  const { organizationId, name, bio, logoUrl } = parsed.data;
  const auth = await requireApiOrgPerm(organizationId, "organization.profile.manage");
  if (!auth.ok) return auth.response;

  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (bio !== undefined) updates.bio = bio.trim() || null;
  if (logoUrl !== undefined) updates.logo_public_id = logoUrl.trim() || null;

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
    return NextResponse.json({ error: "UPDATE_FAILED", message: error.message }, { status: 500 });
  }

  return NextResponse.json({ organization: updated });
}
