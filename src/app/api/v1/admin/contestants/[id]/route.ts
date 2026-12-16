import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSuperAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "INVALID_ID", message: "Invalid contestant ID." },
      { status: 400 },
    );
  }

  let reason: string | null = null;
  try {
    const body = await req.json();
    if (body && typeof body.reason === "string" && body.reason.trim()) {
      reason = body.reason.trim().slice(0, 240);
    }
  } catch {
    // Optional body
  }

  const admin = createAdminClient();

  const { data: contestant, error: fetchErr } = await admin
    .from("contestants")
    .select("id, organization_id, display_name")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !contestant) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Contestant profile not found." },
      { status: 404 },
    );
  }

  const { data: ceRows } = await admin
    .from("category_entries")
    .select("id, event_id, contestant_entries!inner(contestant_id)")
    .eq("contestant_entries.contestant_id", id);

  const categoryEntryIds = (ceRows ?? []).map((r) => r.id as string);

  if (categoryEntryIds.length > 0) {
    const [{ count: batchCount }, { count: paidOrderCount }] = await Promise.all([
      admin
        .from("vote_batches")
        .select("id", { count: "exact", head: true })
        .in("category_entry_id", categoryEntryIds),
      admin
        .from("voting_orders")
        .select("id", { count: "exact", head: true })
        .in("category_entry_id", categoryEntryIds)
        .in("status", ["credited", "paid_uncredited", "reversed"]),
    ]);

    if ((batchCount ?? 0) > 0 || (paidOrderCount ?? 0) > 0) {
      return NextResponse.json(
        {
          error: "CONTESTANT_HAS_PAID_VOTES",
          message:
            "This contestant has recorded paid votes or vote batches and cannot be hard-deleted. Edit the profile to suspend/withdraw them instead.",
        },
        { status: 409 },
      );
    }

    // Remove abandoned/unpaid voting_orders so FK restrict on category_entries does not block cleanup
    await admin
      .from("voting_orders")
      .delete()
      .in("category_entry_id", categoryEntryIds)
      .in("status", ["pending", "payment_initiated", "failed", "expired"]);

    const { error: ceDelErr } = await admin
      .from("category_entries")
      .delete()
      .in("id", categoryEntryIds);

    if (ceDelErr) {
      return NextResponse.json(
        {
          error: "DELETE_FAILED",
          message: ceDelErr.message || "Could not remove contestant category entries.",
        },
        { status: 500 },
      );
    }
  }

  const { error: entryDelErr } = await admin
    .from("contestant_entries")
    .delete()
    .eq("contestant_id", id);

  if (entryDelErr) {
    return NextResponse.json(
      {
        error: "DELETE_FAILED",
        message: entryDelErr.message || "Could not remove contestant event entries.",
      },
      { status: 500 },
    );
  }

  const { error: conDelErr } = await admin
    .from("contestants")
    .delete()
    .eq("id", id);

  if (conDelErr) {
    return NextResponse.json(
      {
        error: "DELETE_FAILED",
        message: conDelErr.message || "Could not delete contestant profile.",
      },
      { status: 500 },
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.user.id,
    actor_kind: "user",
    organization_id: contestant.organization_id,
    action: "super_admin.contestant.delete",
    resource_type: "contestants",
    resource_id: id,
    reason,
    after: {
      display_name: contestant.display_name,
      category_entry_ids: categoryEntryIds,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/org");
  revalidatePath("/");
  revalidatePath("/competitions");

  return NextResponse.json({
    ok: true,
    deletedId: id,
    displayName: contestant.display_name,
  });
}
