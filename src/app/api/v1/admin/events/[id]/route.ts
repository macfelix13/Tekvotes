import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const DeleteBodySchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
  })
  .optional();

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "INVALID_ID", message: "Invalid event ID." },
      { status: 400 }
    );
  }

  const rawBody = await req.json().catch(() => undefined);
  const parsed = DeleteBodySchema.safeParse(rawBody);
  const reason = parsed.success ? parsed.data?.reason : undefined;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("app_super_admin_delete_event", {
    p_actor: auth.user.id,
    p_event_id: id,
    p_reason: reason || "Deleted by Super Admin",
  });

  if (error) {
    const status = error.message.includes("EVENT_NOT_FOUND") ? 404 : 400;
    return NextResponse.json(
      { error: "DELETE_FAILED", message: error.message },
      { status }
    );
  }

  return NextResponse.json({ ok: true, result: data });
}
