import { randomBytes, randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiOrgPerm } from "@/lib/auth";
import { decryptSensitive, encryptSensitive, hashSecretScrypt } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/server";

const CreateScannerSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  eventId: z.string().uuid("Invalid event ID"),
  label: z.string().trim().min(2, "Enter an usher or gate label (e.g. VIP Gate)").max(120),
});

const ToggleScannerSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
  scannerId: z.string().uuid("Invalid scanner ID"),
  active: z.boolean(),
});

export async function GET(req: NextRequest) {
  const organizationId = req.nextUrl.searchParams.get("organizationId") ?? "";
  if (!z.string().uuid().safeParse(organizationId).success) {
    return NextResponse.json({ error: "INVALID_ORG", message: "Valid organizationId required." }, { status: 400 });
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    undefined,
    { anyScope: true }
  );
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("event_gate_scanners")
    .select("id, event_id, label, pin_code, pin_encrypted, access_token, active, scans_count, last_used_at, created_at, events(name, public_code)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "FETCH_FAILED", message: error.message }, { status: 500 });
  }

  type EvEmbed = { name: string; public_code: string } | { name: string; public_code: string }[] | null;

  const visibleRows = (rows ?? []).filter((r) =>
    auth.roleCtx.hasOrgWideAccess ||
    auth.roleCtx.hasAnyPerm(["event.settings.manage", "event.pricing.manage"], {
      eventId: String(r.event_id),
    })
  );

  const scanners = visibleRows.map((r) => {
    const evRaw = r.events as EvEmbed;
    const ev = Array.isArray(evRaw) ? evRaw[0] : evRaw;
    const decryptedPin = r.pin_encrypted
      ? decryptSensitive(String(r.pin_encrypted))
      : null;
    return {
      id: r.id as string,
      eventId: r.event_id as string,
      eventName: ev?.name ?? "Event",
      eventCode: ev?.public_code ?? "",
      label: String(r.label),
      pinCode: decryptedPin ?? String(r.pin_code ?? "••••••"),
      accessToken: String(r.access_token),
      active: Boolean(r.active),
      scansCount: Number(r.scans_count ?? 0),
      lastUsedAt: (r.last_used_at as string | null) ?? null,
      createdAt: String(r.created_at),
    };
  });

  return NextResponse.json({ scanners });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateScannerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid gate scanner input." },
      { status: 400 }
    );
  }

  const { organizationId, eventId, label } = parsed.data;
  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId }
  );
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("events")
    .select("id, name, public_code")
    .eq("id", eventId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!ev) {
    return NextResponse.json({ error: "EVENT_NOT_FOUND", message: "Event not found." }, { status: 404 });
  }

  const pinCode = String(randomInt(100000, 1000000));
  const pinHash = hashSecretScrypt(pinCode);
  const pinEncrypted = encryptSensitive(pinCode);
  const maskedPin = `••••${pinCode.slice(-2)}`;
  const accessToken = randomBytes(18).toString("hex");

  const { data: created, error } = await admin
    .from("event_gate_scanners")
    .insert({
      organization_id: organizationId,
      event_id: eventId,
      label,
      pin_code: maskedPin,
      pin_hash: pinHash,
      pin_encrypted: pinEncrypted,
      access_token: accessToken,
      active: true,
      created_by: auth.user.id,
    })
    .select("id, event_id, label, access_token, active, scans_count, last_used_at, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: "CREATE_FAILED", message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      scanner: {
        id: created.id as string,
        eventId: created.event_id as string,
        eventName: String(ev.name),
        eventCode: String(ev.public_code),
        label: String(created.label),
        pinCode,
        accessToken: String(created.access_token),
        active: Boolean(created.active),
        scansCount: Number(created.scans_count ?? 0),
        lastUsedAt: (created.last_used_at as string | null) ?? null,
        createdAt: String(created.created_at),
      },
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = ToggleScannerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION_ERROR", message: "Invalid toggle payload." }, { status: 400 });
  }

  const { organizationId, scannerId, active } = parsed.data;
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("event_gate_scanners")
    .select("id, event_id, organization_id")
    .eq("id", scannerId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Gate scanner not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    organizationId,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId: String(existing.event_id) }
  );
  if (!auth.ok) return auth.response;

  const { error } = await admin
    .from("event_gate_scanners")
    .update({ active })
    .eq("id", scannerId)
    .eq("organization_id", organizationId);

  if (error) {
    return NextResponse.json({ error: "UPDATE_FAILED", message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, active });
}

export async function DELETE(req: NextRequest) {
  const scannerId = req.nextUrl.searchParams.get("scannerId") ?? "";
  if (!z.string().uuid().safeParse(scannerId).success) {
    return NextResponse.json({ error: "INVALID_ID", message: "Valid scannerId required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("event_gate_scanners")
    .select("id, event_id, organization_id")
    .eq("id", scannerId)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "NOT_FOUND", message: "Gate scanner not found." }, { status: 404 });
  }

  const auth = await requireApiOrgPerm(
    row.organization_id as string,
    ["event.settings.manage", "event.pricing.manage"],
    { eventId: String(row.event_id) }
  );
  if (!auth.ok) return auth.response;

  await admin.from("event_gate_scanners").delete().eq("id", scannerId);
  return NextResponse.json({ deleted: true });
}
