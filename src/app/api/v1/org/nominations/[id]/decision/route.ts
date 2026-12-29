import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { approveAndProvisionNomination } from "@/lib/nominations";
import { createAdminClient } from "@/lib/supabase/server";

const DecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  rejectionReason: z.string().trim().max(300).optional(),
  publicCode: z.string().trim().max(24).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "INVALID_ID", message: "Invalid nomination ID." }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const parsed = DecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid decision." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: nom } = await admin
    .from("event_nominations")
    .select("id, organization_id, event_id, status")
    .eq("id", id)
    .maybeSingle();

  if (!nom) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Nomination not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    String(nom.organization_id),
    ["event.contestants.manage", "event.contestants.register"],
    { eventId: String(nom.event_id) },
  );
  if (!auth.ok) return auth.response;

  if (nom.status !== "pending") {
    return NextResponse.json(
      { error: "ALREADY_DECIDED", message: "This nomination has already been reviewed." },
      { status: 409 },
    );
  }

  if (parsed.data.decision === "reject") {
    await admin
      .from("event_nominations")
      .update({
        status: "rejected",
        rejection_reason: parsed.data.rejectionReason || null,
        reviewed_by: auth.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);

    return NextResponse.json({ ok: true, status: "rejected" });
  }

  try {
    const result = await approveAndProvisionNomination(
      admin,
      id,
      auth.user.id,
      parsed.data.publicCode,
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: "APPROVE_FAILED", message: err instanceof Error ? err.message : "Could not approve nomination." },
      { status: 500 },
    );
  }
}
