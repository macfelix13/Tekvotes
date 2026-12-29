import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const CreatePromoSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  eventId: z.string().uuid("Invalid event ID"),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,32}$/, "Code must be 2–32 characters (letters, numbers, - or _)"),
  discountType: z.enum(["percent", "fixed_minor"]),
  discountValue: z.number().int().min(1, "Discount must be greater than 0"),
  maxUses: z.number().int().min(1).max(1000000).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

const TogglePromoSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  promoId: z.string().uuid("Invalid promo ID"),
  active: z.boolean(),
});

export async function GET(req: NextRequest) {
  const organizationId = req.nextUrl.searchParams.get("organizationId") ?? "";
  if (!z.string().uuid().safeParse(organizationId).success) {
    return NextResponse.json({ error: "INVALID_ORG", message: "Invalid organization ID." }, { status: 400 });
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    undefined,
    { anyScope: true }
  );
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("event_promo_codes")
    .select("id, event_id, code, discount_type, discount_value, max_uses, used_count, starts_at, expires_at, active, created_at, events(name)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "LOAD_FAILED", message: error.message }, { status: 500 });
  }

  const visiblePromos = (data ?? []).filter(
    (p) =>
      auth.roleCtx.hasOrgWideAccess ||
      auth.roleCtx.hasAnyPerm(["event.settings.manage", "event.pricing.manage"], {
        eventId: String(p.event_id),
      })
  );

  return NextResponse.json({ promos: visiblePromos });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreatePromoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid promo code details." },
      { status: 400 },
    );
  }

  const d = parsed.data;
  if (d.discountType === "percent" && d.discountValue > 100) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Percentage discount cannot exceed 100%." },
      { status: 400 },
    );
  }

  const auth = await requireApiOrgPerm(
    d.organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId: d.eventId },
  );
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("events")
    .select("id")
    .eq("id", d.eventId)
    .eq("organization_id", d.organizationId)
    .maybeSingle();

  if (!ev) {
    return NextResponse.json({ error: "EVENT_NOT_FOUND", message: "Event not found." }, { status: 404 });
  }

  const { data: created, error } = await admin
    .from("event_promo_codes")
    .insert({
      organization_id: d.organizationId,
      event_id: d.eventId,
      code: d.code,
      discount_type: d.discountType,
      discount_value: d.discountValue,
      max_uses: d.maxUses ?? null,
      expires_at: d.expiresAt ?? null,
      active: true,
    })
    .select("id, event_id, code, discount_type, discount_value, max_uses, used_count, starts_at, expires_at, active, created_at, events(name)")
    .single();

  if (error) {
    const msg = error.message.includes("duplicate")
      ? `Promo code "${d.code}" already exists for this event.`
      : error.message;
    return NextResponse.json({ error: "CREATE_FAILED", message: msg }, { status: 400 });
  }

  return NextResponse.json({ ok: true, promo: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = TogglePromoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid update." },
      { status: 400 },
    );
  }

  const { organizationId, promoId, active } = parsed.data;
  const admin = createAdminClient();
  const { data: promoRow } = await admin
    .from("event_promo_codes")
    .select("id, event_id")
    .eq("id", promoId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!promoRow) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Promo code not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId: String(promoRow.event_id) }
  );
  if (!auth.ok) return auth.response;

  const { error } = await admin
    .from("event_promo_codes")
    .update({ active })
    .eq("id", promoId)
    .eq("organization_id", organizationId);

  if (error) {
    return NextResponse.json({ error: "UPDATE_FAILED", message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const promoId = req.nextUrl.searchParams.get("promoId") ?? "";
  const organizationId = req.nextUrl.searchParams.get("organizationId") ?? "";
  if (!z.string().uuid().safeParse(promoId).success || !z.string().uuid().safeParse(organizationId).success) {
    return NextResponse.json({ error: "INVALID_PARAMS", message: "Invalid promo or organization ID." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: promoRow } = await admin
    .from("event_promo_codes")
    .select("id, event_id")
    .eq("id", promoId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!promoRow) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Promo code not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId: String(promoRow.event_id) }
  );
  if (!auth.ok) return auth.response;

  const { error } = await admin
    .from("event_promo_codes")
    .delete()
    .eq("id", promoId)
    .eq("organization_id", organizationId);

  if (error) {
    return NextResponse.json({ error: "DELETE_FAILED", message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
