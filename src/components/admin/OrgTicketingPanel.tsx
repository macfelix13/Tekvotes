"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { downloadCsv } from "@/lib/csv";
import {
  Ticket,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  Loader2,
  Download,
  QrCode,
  CameraOff,
  KeyRound,
  Copy,
  ShieldAlert,
  ExternalLink,
  Tag,
} from "lucide-react";

export interface OrgTicketOrderRow {
  id: string;
  reference: string;
  eventName: string;
  tierName: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  quantity: number;
  baseAmountMinor: number;
  surchargeMinor: number;
  totalAmountMinor: number;
  currency: string;
  status: string;
  channel: string;
  paidAt: string | null;
  createdAt: string;
}

export interface OrgTicketTierRow {
  id: string;
  eventId: string;
  eventName: string;
  name: string;
  description: string;
  priceMinor: number;
  currency: string;
  capacity: number | null;
  soldCount: number;
  active: boolean;
}

export interface OrgIssuedTicketRow {
  id: string;
  ticketCode: string;
  holderName: string;
  holderPhone: string;
  eventName: string;
  tierName: string;
  status: string;
  checkedInAt: string | null;
  checkedInGateLabel?: string | null;
  createdAt: string;
}

interface GateScannerRow {
  id: string;
  eventId: string;
  eventName: string;
  eventCode: string;
  label: string;
  pinCode: string;
  accessToken: string;
  active: boolean;
  scansCount: number;
  lastUsedAt: string | null;
  createdAt: string;
}

interface OrgTicketingPanelProps {
  organizationId: string;
  defaultCurrency: string;
  events: Array<{ id: string; name: string; code: string }>;
  tiers: OrgTicketTierRow[];
  ticketOrders?: OrgTicketOrderRow[];
  issuedTickets: OrgIssuedTicketRow[];
  onNotice: (notice: { kind: "ok" | "err"; text: string }) => void;
}

export function OrgTicketingPanel({
  organizationId,
  defaultCurrency,
  events,
  tiers,
  ticketOrders = [],
  issuedTickets,
  onNotice,
}: OrgTicketingPanelProps) {
  const router = useRouter();
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceGhs, setPriceGhs] = useState("50.00");
  const [capacity, setCapacity] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [checkInCode, setCheckInCode] = useState("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanBanner, setScanBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [gateScanners, setGateScanners] = useState<GateScannerRow[]>([]);
  const [gateEventId, setGateEventId] = useState(events[0]?.id ?? "");
  const [gateLabel, setGateLabel] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  interface OrgPromoRow {
    id: string;
    event_id: string;
    code: string;
    discount_type: "percent" | "fixed_minor";
    discount_value: number;
    max_uses: number | null;
    used_count: number;
    expires_at: string | null;
    active: boolean;
    events?: { name: string } | { name: string }[] | null;
  }

  const [promos, setPromos] = useState<OrgPromoRow[]>([]);
  const [promoEventId, setPromoEventId] = useState(events[0]?.id ?? "");
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoDiscountType, setPromoDiscountType] = useState<"percent" | "fixed_minor">("percent");
  const [promoValueInput, setPromoValueInput] = useState("20");
  const [promoMaxUses, setPromoMaxUses] = useState("");
  const [promoExpiresAt, setPromoExpiresAt] = useState("");

  const loadPromos = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/v1/org/tickets/promos?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: "no-store" },
      );
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.promos)) {
        setPromos(data.promos as OrgPromoRow[]);
      }
    } catch {
      // Non-fatal
    }
  }, [organizationId]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/v1/org/tickets/promos?organizationId=${encodeURIComponent(organizationId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json().catch(() => null))
      .then((data) => {
        if (mounted && Array.isArray(data?.promos)) {
          setPromos(data.promos as OrgPromoRow[]);
        }
      })
      .catch(() => null);
    return () => {
      mounted = false;
    };
  }, [organizationId]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoCodeInput.trim().toUpperCase();
    const numVal = Number(promoValueInput);
    if (!promoEventId || !cleaned || !Number.isFinite(numVal) || numVal <= 0) return;

    const discountValue =
      promoDiscountType === "percent"
        ? Math.min(100, Math.max(1, Math.round(numVal)))
        : Math.max(1, Math.round(numVal * 100));

    setBusyId("create-promo");
    try {
      const res = await fetch("/api/v1/org/tickets/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          eventId: promoEventId,
          code: cleaned,
          discountType: promoDiscountType,
          discountValue,
          maxUses: promoMaxUses.trim() ? Math.max(1, parseInt(promoMaxUses, 10)) : null,
          expiresAt: promoExpiresAt ? new Date(promoExpiresAt).toISOString() : null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Could not create promo code." });
        return;
      }
      setPromoCodeInput("");
      setPromoMaxUses("");
      setPromoExpiresAt("");
      onNotice({ kind: "ok", text: `Promo code "${cleaned}" created!` });
      await loadPromos();
    } catch {
      onNotice({ kind: "err", text: "Network error creating promo code." });
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePromo = async (p: OrgPromoRow) => {
    setBusyId(`promo-${p.id}`);
    try {
      const res = await fetch("/api/v1/org/tickets/promos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, promoId: p.id, active: !p.active }),
      });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not update promo code status." });
        return;
      }
      await loadPromos();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePromo = async (p: OrgPromoRow) => {
    setBusyId(`promo-del-${p.id}`);
    try {
      const res = await fetch(
        `/api/v1/org/tickets/promos?organizationId=${encodeURIComponent(organizationId)}&promoId=${encodeURIComponent(p.id)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not delete promo code." });
        return;
      }
      onNotice({ kind: "ok", text: `Deleted promo code "${p.code}".` });
      await loadPromos();
    } finally {
      setBusyId(null);
    }
  };

  const loadGateScanners = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/v1/org/gate-pins?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.scanners)) {
        setGateScanners(data.scanners as GateScannerRow[]);
      }
    } catch {
      // Non-fatal
    }
  }, [organizationId]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/v1/org/gate-pins?organizationId=${encodeURIComponent(organizationId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json().catch(() => null))
      .then((data) => {
        if (mounted && Array.isArray(data?.scanners)) {
          setGateScanners(data.scanners as GateScannerRow[]);
        }
      })
      .catch(() => null);
    return () => {
      mounted = false;
    };
  }, [organizationId]);

  const handleCreateGateScanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gateEventId || !gateLabel.trim()) return;
    setBusyId("create-gate-pin");
    try {
      const res = await fetch("/api/v1/org/gate-pins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          eventId: gateEventId,
          label: gateLabel.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.scanner) {
        onNotice({ kind: "err", text: data?.message || "Could not create Gate PIN." });
        return;
      }
      setGateLabel("");
      onNotice({
        kind: "ok",
        text: `Created Gate PIN ${data.scanner.pinCode} for "${data.scanner.label}".`,
      });
      await loadGateScanners();
    } catch {
      onNotice({ kind: "err", text: "Network error creating Gate PIN." });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleGateScanner = async (scanner: GateScannerRow) => {
    setBusyId(`toggle-${scanner.id}`);
    try {
      const res = await fetch("/api/v1/org/gate-pins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          scannerId: scanner.id,
          active: !scanner.active,
        }),
      });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not update Gate PIN status." });
        return;
      }
      onNotice({
        kind: "ok",
        text: !scanner.active
          ? `Re-enabled Gate PIN for "${scanner.label}".`
          : `Revoked Gate PIN for "${scanner.label}".`,
      });
      await loadGateScanners();
    } catch {
      onNotice({ kind: "err", text: "Network error updating Gate PIN." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteGateScanner = async (scannerId: string) => {
    setBusyId(`del-${scannerId}`);
    try {
      const res = await fetch(`/api/v1/org/gate-pins?scannerId=${encodeURIComponent(scannerId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not delete Gate PIN." });
        return;
      }
      onNotice({ kind: "ok", text: "Gate PIN deleted." });
      await loadGateScanners();
    } catch {
      onNotice({ kind: "err", text: "Network error deleting Gate PIN." });
    } finally {
      setBusyId(null);
    }
  };

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onNotice({ kind: "ok", text: `Copied ${label} to clipboard!` });
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onNotice({ kind: "err", text: "Clipboard copy blocked by browser." });
    }
  };

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const checkingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const extractPassCode = (raw: string): string => {
    const upper = raw.trim().toUpperCase();
    const match = upper.match(/TT-[0-9A-Z]+-[0-9A-Z]+-[0-9]{2,4}/);
    if (match) return match[0];
    try {
      const url = new URL(raw.trim());
      const ref = url.searchParams.get("ref") || url.searchParams.get("code");
      if (ref) return ref.trim().toUpperCase();
    } catch {
      // Raw pass code
    }
    return upper;
  };

  const stopCameraResources = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraResources();
    };
  }, [stopCameraResources]);

  const submitCheckInCode = useCallback(
    async (rawInput: string) => {
      const code = extractPassCode(rawInput);
      if (!code || checkingRef.current) return;
      checkingRef.current = true;
      setCheckingIn(true);
      setCheckInCode(code);
      try {
        const res = await fetch("/api/v1/org/tickets", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            organizationId,
            ticketCode: code,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const errText = data?.message || "Check-in failed.";
          setScanBanner({ kind: "err", text: errText });
          onNotice({ kind: "err", text: errText });
          return;
        }
        const okText = `Checked in ${data.pass.holder_name} (${data.pass.ticket_code})!`;
        setCheckInCode("");
        setScanBanner({ kind: "ok", text: okText });
        onNotice({ kind: "ok", text: okText });
        router.refresh();
      } catch {
        const netText = "Network error checking in ticket.";
        setScanBanner({ kind: "err", text: netText });
        onNotice({ kind: "err", text: netText });
      } finally {
        checkingRef.current = false;
        setCheckingIn(false);
      }
    },
    [organizationId, onNotice, router]
  );

  const stopScanner = () => {
    stopCameraResources();
    setScannerOpen(false);
  };

  const startScanner = async () => {
    setCameraError("");
    setScanBanner(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported on this browser or connection.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setScannerOpen(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => null);
      }

      const scanTick = () => {
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (vid && canvas && vid.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
          const w = vid.videoWidth;
          const h = vid.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const qr = jsQR(imgData.data, w, h, { inversionAttempts: "dontInvert" });
              if (qr?.data) {
                const code = extractPassCode(qr.data);
                const now = Date.now();
                const isSameRecent =
                  lastScanRef.current.code === code && now - lastScanRef.current.at < 3500;
                if (code.length >= 4 && !checkingRef.current && !isSameRecent) {
                  lastScanRef.current = { code, at: now };
                  void submitCheckInCode(code);
                }
              }
            }
          }
        }
        if (streamRef.current) {
          rafRef.current = requestAnimationFrame(scanTick);
        }
      };

      rafRef.current = requestAnimationFrame(scanTick);
    } catch {
      stopCameraResources();
      setScannerOpen(false);
      setCameraError("Camera permission denied or no camera found. You can still type or scan with a USB/Bluetooth scanner below.");
    }
  };

  const handleCreateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !name.trim()) return;
    setBusyId("create-tier");
    try {
      const res = await fetch("/api/v1/org/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          eventId,
          name: name.trim(),
          description: description.trim(),
          priceGhs: Number(priceGhs),
          capacity: capacity.trim() ? Number(capacity) : null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Failed to create ticket tier." });
        return;
      }
      setName("");
      setDescription("");
      setCapacity("");
      onNotice({ kind: "ok", text: `Published ticket tier "${data.tier.name}".` });
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error creating ticket tier." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTier = async (tierId: string) => {
    setBusyId(tierId);
    try {
      const res = await fetch(`/api/v1/org/tickets?tierId=${tierId}`, { method: "DELETE" });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not remove ticket tier." });
        return;
      }
      onNotice({ kind: "ok", text: "Ticket tier removed." });
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error removing ticket tier." });
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInCode.trim()) return;
    await submitCheckInCode(checkInCode);
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Create Ticket Tier */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5" /> Event Box Office Setup
            </span>
            <h2 className="font-heading font-bold text-lg text-[#11131C]">
              Create Ticket Tiers (Regular, VIP, VVIP, Table)
            </h2>
            <p className="text-xs text-[#575B70]">
              Ticket revenue flows directly into your Event Escrow (<code className="font-mono">v_event_funds</code>) for post-event payout.
            </p>
          </div>

          <form onSubmit={handleCreateTier} className="space-y-3 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Event *</label>
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Tier Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Regular / VIP Pass / VVIP Table"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">
                  Price ({defaultCurrency}) *
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="1"
                  required
                  value={priceGhs}
                  onChange={(e) => setPriceGhs(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono font-bold text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Max Capacity (Optional)</label>
                <input
                  type="number"
                  min="1"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="Unlimited"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Perks / Note</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Front row + cocktail"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyId === "create-tier" || events.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{busyId === "create-tier" ? "Creating..." : "Publish Ticket Tier"}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E0D8] space-y-2.5">
            <h3 className="font-heading font-bold text-sm text-[#11131C]">
              Published Ticket Tiers ({tiers.length})
            </h3>
            {tiers.length === 0 ? (
              <p className="text-xs text-[#575B70]">No ticket tiers created yet.</p>
            ) : (
              <div className="space-y-2">
                {tiers.map((t) => (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#11131C]">
                        {t.name} ·{" "}
                        <span className="font-mono text-[#2E269E]">
                          {t.currency} {(t.priceMinor / 100).toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#575B70]">
                        {t.eventName} · Sold: <strong>{t.soldCount}</strong>
                        {t.capacity != null ? ` / ${t.capacity}` : " (Unlimited)"}
                        {t.description ? ` · ${t.description}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleDeleteTier(t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C43232]/30 bg-white text-[#C43232] font-semibold hover:bg-[#C43232]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Venue Gate Check-In Scanner */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#0D8A5B]">Venue Entrance Control</span>
            <h2 className="font-heading font-bold text-lg text-[#11131C]">
              QR Scanner &amp; Gate Check-In
            </h2>
            <p className="text-xs text-[#575B70]">
              Scan an attendee&apos;s E-Ticket QR code with your phone/webcam or enter a pass code (<code className="font-mono">TT-261201-XXXX-01</code>) for instant gate verification.
            </p>
          </div>

          <div className="space-y-2.5">
            {!scannerOpen ? (
              <button
                type="button"
                onClick={() => void startScanner()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#11131C] text-white text-xs font-bold hover:bg-[#1B1E4B] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#EAB338]" />
                <span>Scan Ticket QR Code with Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C43232]/10 border border-[#C43232]/30 text-[#C43232] text-xs font-bold hover:bg-[#C43232]/15 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CameraOff className="w-4 h-4" />
                <span>Close Camera Scanner</span>
              </button>
            )}

            <div className={scannerOpen ? "space-y-2" : "hidden"}>
              <div className="relative rounded-2xl overflow-hidden bg-[#11131C] border-2 border-[#2E269E] aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-6 border-2 border-[#EAB338]/80 rounded-2xl pointer-events-none" />
                <div className="absolute bottom-2 inset-x-2 text-center">
                  <span className="inline-block px-2.5 py-1 rounded-full bg-black/70 text-[10px] font-bold text-white uppercase tracking-wider">
                    {checkingIn ? "Verifying QR Pass..." : "Point camera at E-Ticket QR code"}
                  </span>
                </div>
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {cameraError ? (
              <div className="p-2.5 rounded-xl bg-[#FDF5E2] border border-[#A36E0A]/30 text-[11px] font-semibold text-[#A36E0A]">
                {cameraError}
              </div>
            ) : null}

            {scanBanner ? (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  scanBanner.kind === "ok"
                    ? "bg-[#E6F6EF] border-[#0D8A5B]/30 text-[#0D8A5B]"
                    : "bg-[#FDECEC] border-[#C43232]/30 text-[#C43232]"
                }`}
              >
                {scanBanner.text}
              </div>
            ) : null}
          </div>

          <form onSubmit={handleCheckIn} className="space-y-3 text-xs">
            <div className="relative">
              <input
                type="text"
                required
                value={checkInCode}
                onChange={(e) => setCheckInCode(e.target.value.toUpperCase())}
                placeholder="TT-261121-XXXX-01"
                className="w-full pl-9 pr-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-sm text-[#11131C]"
              />
              <Search className="w-4 h-4 text-[#575B70] absolute left-3 top-3.5 pointer-events-none" />
            </div>
            <button
              type="submit"
              disabled={checkingIn || !checkInCode.trim()}
              className="w-full py-3 rounded-xl bg-[#0D8A5B] text-white font-bold hover:bg-[#0C8258] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {checkingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{checkingIn ? "Verifying Pass..." : "Verify & Check In Attendee"}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E0D8] space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-sm text-[#11131C]">
                Issued Digital Passes ({issuedTickets.length})
              </h3>
              {issuedTickets.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `ticket-passes-${new Date().toISOString().slice(0, 10)}.csv`,
                      ["Pass Code", "Holder Name", "Phone", "Event", "Tier", "Status", "Checked In At"],
                      issuedTickets.map((p) => [
                        p.ticketCode,
                        p.holderName,
                        p.holderPhone,
                        p.eventName,
                        p.tierName,
                        p.status,
                        p.checkedInAt ?? "",
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2E269E] hover:underline cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Export Passes CSV
                </button>
              ) : null}
            </div>
            {issuedTickets.length === 0 ? (
              <p className="text-xs text-[#575B70]">No tickets sold yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {issuedTickets.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#2E269E] block">{p.ticketCode}</span>
                      <span className="font-semibold text-[#11131C]">{p.holderName} · {p.holderPhone}</span>
                      <span className="text-[11px] text-[#575B70] block">
                        {p.eventName} — {p.tierName}
                        {p.checkedInGateLabel ? ` · Gate: ${p.checkedInGateLabel}` : ""}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        p.status === "valid"
                          ? "bg-[#E6F6EF] text-[#0D8A5B]"
                          : "bg-[#FDF5E2] text-[#A36E0A]"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Restricted Venue Usher / Bouncer Gate PINs & Share Links */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#0D8A5B] inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" /> Restricted Entrance Staff Access
            </span>
            <h2 className="font-heading font-bold text-lg text-[#11131C]">
              Gate Usher &amp; Bouncer Scanner PINs (<code className="font-mono text-sm">/gate</code>)
            </h2>
            <p className="text-xs text-[#575B70]">
              Hand venue ushers or security staff a one-tap Usher Link or 6-digit Gate PIN. They can <strong>only scan &amp; check in tickets</strong> on their phones — with zero access to revenue balances, payouts, or event editing.
            </p>
          </div>
          <a
            href="/gate"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#11131C] text-white text-xs font-bold hover:bg-[#1B1E4B] shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#EAB338]" />
            <span>Open /gate Portal</span>
          </a>
        </div>

        <form onSubmit={handleCreateGateScanner} className="grid sm:grid-cols-12 gap-3 items-end text-xs">
          <div className="sm:col-span-5">
            <label className="block font-bold text-[#575B70] uppercase mb-1">Event *</label>
            <select
              value={gateEventId}
              onChange={(e) => setGateEventId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.code})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block font-bold text-[#575B70] uppercase mb-1">
              Usher / Gate Label *
            </label>
            <input
              type="text"
              required
              value={gateLabel}
              onChange={(e) => setGateLabel(e.target.value)}
              placeholder="e.g. Main Gate Usher 1 / VIP Bouncer"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={busyId === "create-gate-pin" || events.length === 0 || !gateLabel.trim()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{busyId === "create-gate-pin" ? "Generating..." : "Generate Gate PIN"}</span>
            </button>
          </div>
        </form>

        {gateScanners.length === 0 ? (
          <p className="text-xs text-[#575B70]">
            No usher or bouncer PINs created yet. Generate one above to share via WhatsApp before doors open.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {gateScanners.map((gs) => {
              const origin = typeof window !== "undefined" ? window.location.origin : "";
              const shareUrl = `${origin}/gate?token=${encodeURIComponent(gs.accessToken)}`;
              const pinInstructions = `TekVotes Gate Scanner (${gs.eventName} - ${gs.label})\nLink: ${shareUrl}\nOr visit ${origin}/gate -> Event Code: ${gs.eventCode} | PIN: ${gs.pinCode}`;
              return (
                <div
                  key={gs.id}
                  className={`p-4 rounded-2xl border space-y-3 text-xs ${
                    gs.active
                      ? "bg-[#F7F6F2] border-[#E2E0D8]"
                      : "bg-[#F7F6F2]/50 border-[#E2E0D8]/60 opacity-75"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-heading font-bold text-sm text-[#11131C]">
                        {gs.label}
                      </div>
                      <div className="text-[11px] text-[#575B70]">
                        {gs.eventName} (<span className="font-mono font-bold text-[#2E269E]">{gs.eventCode}</span>) · Checked in: <strong>{gs.scansCount}</strong>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        gs.active
                          ? "bg-[#E6F6EF] text-[#0D8A5B]"
                          : "bg-[#FDECEC] text-[#C43232]"
                      }`}
                    >
                      {gs.active ? "Active" : "Revoked"}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white border border-[#E2E0D8] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase text-[#575B70] font-bold block">
                        Event Code + 6-Digit PIN
                      </span>
                      <span className="font-mono font-extrabold text-sm text-[#11131C]">
                        {gs.eventCode} · <span className="text-[#2E269E] tracking-widest">{gs.pinCode}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyText(`link-${gs.id}`, shareUrl, "one-tap Usher Link")}
                        className="px-2.5 py-1.5 rounded-lg bg-[#2E269E] text-white font-bold text-[11px] hover:bg-[#221B7A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedId === `link-${gs.id}` ? "Copied!" : "Copy Usher Link"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText(`msg-${gs.id}`, pinInstructions, "WhatsApp instructions")}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D8] bg-[#F7F6F2] text-[#11131C] font-bold text-[11px] hover:border-[#2E269E] cursor-pointer"
                      >
                        {copiedId === `msg-${gs.id}` ? "Copied!" : "Copy PIN Info"}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={busyId === `toggle-${gs.id}`}
                      onClick={() => void handleToggleGateScanner(gs)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A36E0A] hover:underline cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{gs.active ? "Revoke Access" : "Re-Enable Access"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `del-${gs.id}`}
                      onClick={() => void handleDeleteGateScanner(gs.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C43232] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Ticket Purchase Orders & Buyer Ledger */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
          <div>
            <span className="text-xs font-bold uppercase text-[#2E269E]">Separate Ticketing Sales Ledger</span>
            <h2 className="font-heading font-bold text-lg text-[#11131C]">
              Ticket Purchase Orders &amp; Buyer Records ({ticketOrders.length})
            </h2>
            <p className="text-xs text-[#575B70]">
              All ticket purchases (<code className="font-mono">TT-...</code>) are recorded separately from voting orders (<code className="font-mono">TV-...</code>).
            </p>
          </div>
          <button
            type="button"
            disabled={ticketOrders.length === 0}
            onClick={() =>
              downloadCsv(
                `ticket-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                ["Reference", "Event", "Tier", "Buyer Name", "Phone", "Email", "Qty", "Ticket Amount", "Total Paid", "Status", "Paid At"],
                ticketOrders.map((o) => [
                  o.reference,
                  o.eventName,
                  o.tierName,
                  o.buyerName,
                  o.buyerPhone,
                  o.buyerEmail,
                  o.quantity,
                  (o.baseAmountMinor / 100).toFixed(2),
                  (o.totalAmountMinor / 100).toFixed(2),
                  o.status,
                  o.paidAt ?? o.createdAt,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white text-xs font-bold text-[#11131C] hover:border-[#2E269E] disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Ticket Sales CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                <th className="py-3 px-3">Order Ref</th>
                <th className="py-3 px-3">Buyer</th>
                <th className="py-3 px-3">Event &amp; Tier</th>
                <th className="py-3 px-3">Qty</th>
                <th className="py-3 px-3">Ticket Revenue</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E0D8]">
              {ticketOrders.map((o) => (
                <tr key={o.id} className="hover:bg-[#F7F6F2]">
                  <td className="py-3 px-3 font-mono font-bold text-[#2E269E]">{o.reference}</td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#11131C]">{o.buyerName}</div>
                    <div className="text-[11px] text-[#575B70]">
                      {o.buyerPhone}
                      {o.buyerEmail ? ` · ${o.buyerEmail}` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-[#11131C]">{o.eventName}</div>
                    <div className="text-[11px] text-[#575B70]">{o.tierName}</div>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold">{o.quantity}</td>
                  <td className="py-3 px-3 font-mono font-bold text-[#11131C]">
                    {o.currency} {(o.baseAmountMinor / 100).toFixed(2)}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        o.status === "paid"
                          ? "bg-[#E6F6EF] text-[#0D8A5B]"
                          : "bg-[#FDF5E2] text-[#A36E0A]"
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right text-[#575B70] font-mono">
                    {(o.paidAt ?? o.createdAt).slice(0, 16).replace("T", " ")}
                  </td>
                </tr>
              ))}
              {ticketOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#575B70]">
                    No ticket purchase orders recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {/* Promo & Discount Codes */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-5">
        <div className="border-b border-[#E2E0D8] pb-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E] inline-flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5" /> Event Promo &amp; Discount Codes
          </span>
          <h3 className="font-heading font-bold text-lg text-[#11131C]">
            Ticket Promo Codes ({promos.length})
          </h3>
          <p className="text-xs text-[#575B70] mt-0.5">
            Create percentage or fixed-amount promo codes for any ticketed event. Buyers can apply them directly at checkout.
          </p>
        </div>

        <form onSubmit={handleCreatePromo} className="grid sm:grid-cols-6 gap-3 text-xs items-end">
          <div className="sm:col-span-2">
            <label className="block font-bold text-[#575B70] uppercase mb-1">Event</label>
            <select
              value={promoEventId}
              onChange={(e) => setPromoEventId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">Code</label>
            <input
              type="text"
              required
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="VIP20"
              className="w-full px-3 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono font-bold uppercase text-[#11131C]"
            />
          </div>
          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">Discount</label>
            <div className="flex gap-1.5">
              <select
                value={promoDiscountType}
                onChange={(e) => setPromoDiscountType(e.target.value as "percent" | "fixed_minor")}
                className="px-2 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
              >
                <option value="percent">% Off</option>
                <option value="fixed_minor">{defaultCurrency} Off</option>
              </select>
              <input
                type="number"
                step={promoDiscountType === "percent" ? "1" : "0.01"}
                min="1"
                max={promoDiscountType === "percent" ? "100" : "50000"}
                required
                value={promoValueInput}
                onChange={(e) => setPromoValueInput(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-[#11131C]"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">Max Uses / Expiry</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min="1"
                value={promoMaxUses}
                onChange={(e) => setPromoMaxUses(e.target.value)}
                placeholder="∞"
                title="Maximum uses (blank = unlimited)"
                className="w-16 px-2.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
              />
              <input
                type="date"
                value={promoExpiresAt}
                onChange={(e) => setPromoExpiresAt(e.target.value)}
                title="Optional expiry date"
                className="w-full px-2 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C]"
              />
            </div>
          </div>
          <div>
            <button
              type="submit"
              disabled={busyId === "create-promo" || events.length === 0}
              className="w-full py-2.5 px-3 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busyId === "create-promo" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add Code</span>
            </button>
          </div>
        </form>

        {promos.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Event</th>
                  <th className="py-2.5 px-3">Discount</th>
                  <th className="py-2.5 px-3">Uses</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {promos.map((p) => {
                  const evName = Array.isArray(p.events)
                    ? p.events[0]?.name
                    : p.events?.name;
                  return (
                    <tr key={p.id} className="hover:bg-[#F7F6F2]">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#2E269E]">{p.code}</td>
                      <td className="py-2.5 px-3 text-[#11131C]">{evName || "Event"}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#11131C]">
                        {p.discount_type === "percent"
                          ? `${p.discount_value}% off`
                          : `${defaultCurrency} ${(p.discount_value / 100).toFixed(2)} off`}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {p.used_count} / {p.max_uses ?? "∞"}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={busyId === `promo-${p.id}`}
                          onClick={() => void handleTogglePromo(p)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase cursor-pointer ${
                            p.active
                              ? "bg-[#E6F6EF] text-[#0D8A5B]"
                              : "bg-[#EFECE4] text-[#575B70]"
                          }`}
                        >
                          {p.active ? "Active" : "Paused"}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === `promo-del-${p.id}`}
                          onClick={() => void handleDeletePromo(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E0D8] text-[#C43232] hover:bg-[#FDECEC] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-[#575B70]">No promo codes created yet.</p>
        )}
      </div>
    </div>
  );
}
