"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { VenueMapCard } from "@/components/maps/VenueMapCard";
import type { PublicEventDetail } from "@/lib/public-events";
import { NativeMomoPromptCard } from "@/components/payments/NativeMomoPromptCard";
import {
  fetchWithTimeout,
  getIdempotencyKeyForPayload,
  isTimeoutError,
} from "@/lib/client-idempotency";
import {
  calculateProcessingFeeMinor,
  calculatePromoDiscountMinor,
} from "@/lib/pricing";
import {
  openPaystackInlineCheckout,
  preloadPaystackInlineScript,
} from "@/lib/paystack-inline";
import {
  Ticket,
  Calendar,
  MapPin,
  Building2,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ArrowLeft,
  Tag,
  Check,
} from "lucide-react";

const formatOfficialDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Accra",
      })
    : "Date TBA";

export function TicketEventPurchaseClient({
  event,
}: {
  event: PublicEventDetail;
}) {
  const tiers = event.ticketTiers ?? [];
  const [selectedTierId, setSelectedTierId] = useState(tiers[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [paymentMode, setPaymentMode] = useState<"mobile_money" | "card">(
    "mobile_money",
  );
  const [promoInput, setPromoInput] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountType: "percent" | "fixed_minor";
    discountValue: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<{ payload: string; key: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [momoPrompt, setMomoPrompt] = useState<{
    reference: string;
    phone: string;
    providerLabel: string;
    chargeStatus: string;
    displayText: string;
  } | null>(null);

  useEffect(() => {
    void preloadPaystackInlineScript().catch(() => null);
  }, []);

  const activeTier =
    tiers.find((t) => t.id === selectedTierId) ?? tiers[0] ?? null;
  const remaining =
    activeTier && activeTier.capacity != null
      ? Math.max(0, activeTier.capacity - activeTier.soldCount)
      : null;
  const maxAllowed = activeTier
    ? remaining != null
      ? Math.min(activeTier.maxPerOrder, remaining)
      : activeTier.maxPerOrder
    : 0;

  const originalBaseMinor = activeTier ? activeTier.priceMinor * quantity : 0;
  const discountMinor = appliedPromo
    ? calculatePromoDiscountMinor({
        baseAmountMinor: originalBaseMinor,
        discountType: appliedPromo.discountType,
        discountValue: appliedPromo.discountValue,
      })
    : 0;
  const baseAmountMinor = Math.max(0, originalBaseMinor - discountMinor);
  const surchargeMinor = calculateProcessingFeeMinor(baseAmountMinor);
  const totalAmountMinor = baseAmountMinor + surchargeMinor;
  const currency = activeTier?.currency ?? "GHS";
  const fmt = (minor: number) => `${currency} ${(minor / 100).toFixed(2)}`;

  const handleApplyPromo = async () => {
    if (!activeTier) return;
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setPromoChecking(true);
    setPromoFeedback(null);
    try {
      const res = await fetch("/api/v1/tickets/promo/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tierId: activeTier.id,
          quantity,
          code,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.valid) {
        setAppliedPromo(null);
        setPromoFeedback({
          kind: "err",
          text: data?.message || "Invalid promo code.",
        });
        return;
      }
      setAppliedPromo({
        code: String(data.code),
        discountType: data.discountType === "fixed_minor" ? "fixed_minor" : "percent",
        discountValue: Number(data.discountValue),
      });
      setPromoFeedback({
        kind: "ok",
        text: `${data.code} applied (-${fmt(Number(data.discountMinor ?? 0))})`,
      });
    } catch {
      setPromoFeedback({
        kind: "err",
        text: "Could not verify promo code right now.",
      });
    } finally {
      setPromoChecking(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTier) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const bodyStr = JSON.stringify({
        tierId: activeTier.id,
        quantity,
        paymentMode,
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        buyerEmail: buyerEmail.trim(),
        ...(appliedPromo ? { promoCode: appliedPromo.code } : {}),
      });
      const idempotencyKey = getIdempotencyKeyForPayload(idempotencyRef, bodyStr);

      const res = await fetchWithTimeout(
        "/api/v1/tickets/orders",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: bodyStr,
        },
        25000,
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.message || "Unable to initialize ticket checkout.");
        setSubmitting(false);
        return;
      }
      if (data?.flow === "free_promo" && data?.reference) {
        window.location.assign(`/verify?ref=${encodeURIComponent(String(data.reference))}`);
        return;
      }
      if (data?.flow === "momo_prompt" && data?.reference) {
        setMomoPrompt({
          reference: String(data.reference),
          phone: String(data.phone || buyerPhone.trim()),
          providerLabel: String(data.providerLabel || "Mobile Money"),
          chargeStatus: String(data.chargeStatus || "pay_offline"),
          displayText: String(data.displayText || ""),
        });
        setSubmitting(false);
        return;
      }
      if (!data?.accessCode) {
        setErrorMsg(data?.message || "Unable to initialize card checkout.");
        setSubmitting(false);
        return;
      }
      await openPaystackInlineCheckout({
        accessCode: String(data.accessCode),
        reference: String(data.reference),
        onSuccess: (verifiedRef) => {
          window.location.assign(
            `/verify?ref=${encodeURIComponent(verifiedRef)}`,
          );
        },
        onCancel: () => {
          setErrorMsg(
            "Card payment window was closed before completing payment.",
          );
          setSubmitting(false);
        },
        onError: (msg) => {
          setErrorMsg(msg || "Unable to complete card payment.");
          setSubmitting(false);
        },
      });
      setSubmitting(false);
    } catch (err) {
      setErrorMsg(
        isTimeoutError(err)
          ? "Connection timed out. Tap Pay again to retry — you will not be charged twice."
          : "Network error connecting to payment service.",
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <Link
            href="/tickets"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E269E] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to All Event Tickets
          </Link>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left: Official Ticket Event Flyer & Details */}
            <div className="lg:col-span-5 space-y-5">
              <div className="relative rounded-2xl overflow-hidden bg-[#11131C] border border-[#E2E0D8] shadow-xl aspect-[4/5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    event.ticketFlyerUrl ||
                    "/images/brand/19_TekVotes_Event_Tickets_Promo_Flyer.jpg"
                  }
                  alt={event.name}
                  className="w-full h-full object-cover"
                />
                {!event.ticketFlyerUrl ? (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#11131C] via-[#11131C]/85 to-transparent p-5 text-white">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#EAB338]">
                      <Ticket className="w-3.5 h-3.5" /> Official Event Pass
                    </span>
                    <p className="font-heading font-extrabold text-xl leading-tight mt-1">
                      {event.name}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 space-y-4 shadow-xs">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF5E2] text-[#A36E0A] text-xs font-bold">
                  <Calendar className="w-3.5 h-3.5" />
                  Official Event Date: {formatOfficialDate(event.eventDate)}
                </span>

                <h1 className="font-heading font-extrabold text-2xl text-[#11131C]">
                  {event.name}
                </h1>

                <div className="space-y-2 text-xs text-[#575B70]">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#2E269E]" />
                    <span>
                      Organised by{" "}
                      {event.organizerSlug ? (
                        <Link
                          href={`/organisers/${event.organizerSlug}`}
                          className="font-bold text-[#11131C] hover:text-[#2E269E] underline decoration-[#E2E0D8] underline-offset-4 transition-colors"
                        >
                          {event.organizerName}
                        </Link>
                      ) : (
                        <strong className="text-[#11131C]">
                          {event.organizerName}
                        </strong>
                      )}
                    </span>
                  </div>
                  {event.venue ? (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#2E269E]" />
                      <strong className="text-[#11131C]">{event.venue}</strong>
                    </div>
                  ) : null}
                </div>

                {event.description ? (
                  <p className="text-xs text-[#575B70] leading-relaxed pt-2 border-t border-[#E2E0D8] whitespace-pre-line">
                    {event.description}
                  </p>
                ) : null}
              </div>

              {(event.venue || event.venueMapUrl) ? (
                <VenueMapCard
                  venue={event.venue}
                  venueMapUrl={event.venueMapUrl}
                  eventName={event.name}
                />
              ) : null}
            </div>

            {/* Right: Direct Ticket Purchase Form */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E0D8] p-6 sm:p-8 shadow-xl space-y-6">
              <div className="border-b border-[#E2E0D8] pb-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2E269E]">
                  <Ticket className="w-4 h-4" /> Official Box Office Checkout
                </span>
                <h2 className="font-heading font-extrabold text-2xl text-[#11131C] mt-1">
                  Select Tickets &amp; Purchase Pass
                </h2>
                <p className="text-xs text-[#575B70] mt-0.5">
                  Instant digital pass codes (
                  <code className="font-mono font-bold text-[#11131C]">
                    TT-...
                  </code>
                  ) issued immediately after Mobile Money or Card payment.
                </p>
              </div>

              {tiers.length === 0 || !activeTier ? (
                <div className="p-8 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] text-center space-y-2">
                  <p className="font-heading font-bold text-base text-[#11131C]">
                    Ticket Tiers Coming Soon
                  </p>
                  <p className="text-xs text-[#575B70]">
                    The organiser has not published ticket tiers for this event
                    yet. Please check back shortly.
                  </p>
                </div>
              ) : momoPrompt ? (
                <NativeMomoPromptCard
                  kind="ticket"
                  reference={momoPrompt.reference}
                  phone={momoPrompt.phone}
                  providerLabel={momoPrompt.providerLabel}
                  amountFormatted={fmt(totalAmountMinor)}
                  summaryLine={`${activeTier.name} × ${quantity}`}
                  initialStatus={momoPrompt.chargeStatus}
                  initialDisplayText={momoPrompt.displayText}
                  onRetry={() => {
                    idempotencyRef.current = null;
                    setMomoPrompt(null);
                  }}
                />
              ) : (
                <form onSubmit={handleCheckout} className="space-y-5 text-xs">
                  {errorMsg ? (
                    <div className="p-3 rounded-xl bg-[#C43232]/10 border border-[#C43232]/30 text-[#C43232] font-semibold">
                      {errorMsg}
                    </div>
                  ) : null}

                  <div className="space-y-2.5">
                    <label className="block font-bold text-[#575B70] uppercase">
                      1 · Choose Ticket Tier
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {tiers.map((t) => {
                        const isSoldOut =
                          t.capacity != null && t.soldCount >= t.capacity;
                        const isSelected = t.id === activeTier.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={isSoldOut}
                            onClick={() => {
                              setSelectedTierId(t.id);
                              setQuantity(1);
                            }}
                            className={`text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                              isSelected
                                ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                                : "bg-[#F7F6F2] border-[#E2E0D8] hover:border-[#2E269E]/40"
                            } ${isSoldOut ? "opacity-50 cursor-not-allowed" : ""}`}
                          >
                            <div>
                              <div className="font-heading font-bold text-sm text-[#11131C]">
                                {t.name}
                              </div>
                              {t.description ? (
                                <p className="text-[11px] text-[#575B70] mt-0.5">
                                  {t.description}
                                </p>
                              ) : null}
                              {t.capacity != null ? (
                                <span className="text-[10px] font-bold text-[#2E269E] block mt-1">
                                  {isSoldOut
                                    ? "SOLD OUT"
                                    : `${Math.max(0, t.capacity - t.soldCount)} left`}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-heading font-extrabold text-base text-[#2E269E]">
                                {t.currency} {(t.priceMinor / 100).toFixed(2)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
                    <div>
                      <span className="block font-bold text-[#11131C] text-sm">
                        2 · Ticket Quantity
                      </span>
                      <span className="text-[11px] text-[#575B70]">
                        Each ticket gets its own unique entrance verification
                        code
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-9 h-9 rounded-xl bg-white border border-[#E2E0D8] flex items-center justify-center hover:border-[#2E269E] cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-heading font-extrabold text-lg text-[#11131C] w-7 text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) =>
                            Math.min(Math.max(1, maxAllowed), q + 1),
                          )
                        }
                        className="w-9 h-9 rounded-xl bg-white border border-[#E2E0D8] flex items-center justify-center hover:border-[#2E269E] cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block font-bold text-[#575B70] uppercase">
                      3 · Payment Mode
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMode("mobile_money")}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                          paymentMode === "mobile_money"
                            ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                            : "bg-[#F7F6F2] border-[#E2E0D8] hover:border-[#2E269E]/40"
                        }`}
                      >
                        <Smartphone
                          className={`w-4 h-4 shrink-0 ${paymentMode === "mobile_money" ? "text-[#2E269E]" : "text-[#575B70]"}`}
                        />
                        <div>
                          <div className="font-bold text-xs text-[#11131C]">
                            Mobile Money
                          </div>
                          <div className="text-[11px] text-[#575B70]">
                            MTN · Telecel · AT Money
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMode("card")}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                          paymentMode === "card"
                            ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                            : "bg-[#F7F6F2] border-[#E2E0D8] hover:border-[#2E269E]/40"
                        }`}
                      >
                        <CreditCard
                          className={`w-4 h-4 shrink-0 ${paymentMode === "card" ? "text-[#2E269E]" : "text-[#575B70]"}`}
                        />
                        <div>
                          <div className="font-bold text-xs text-[#11131C]">
                            Card
                          </div>
                          <div className="text-[11px] text-[#575B70]">
                            Visa / Mastercard
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="block font-bold text-[#575B70] uppercase">
                      4 · Attendee Information
                    </label>
                    <div>
                      <label className="block font-semibold text-[#11131C] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="e.g. Ama Serwaa"
                        className="w-full px-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                      />
                    </div>
                    {paymentMode === "card" ? (
                      <div className="p-3.5 rounded-2xl bg-[#ECEBFF]/50 border border-[#2E269E]/25 flex items-start gap-3 text-xs">
                        <CreditCard className="w-4 h-4 text-[#2E269E] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-[#11131C]">
                            Visa / Mastercard In-Page Checkout
                          </p>
                          <p className="text-[#575B70] mt-0.5">
                            Click Pay below to enter your Card Number, Expiry
                            &amp; CVV securely right on this page without
                            redirecting.
                          </p>
                        </div>
                      </div>
                    ) : null}
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-[#11131C] mb-1">
                          {paymentMode === "mobile_money"
                            ? "Mobile Number (MoMo) *"
                            : "Phone Number (For SMS Pass)"}
                        </label>
                        <input
                          type="tel"
                          required={paymentMode === "mobile_money"}
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="024 123 4567"
                          className="w-full px-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#11131C] mb-1">
                          {paymentMode === "card"
                            ? "Email Address (Card Receipt & E-Ticket) *"
                            : "Email Address (For E-Ticket Pass Delivery)"}
                        </label>
                        <input
                          type="email"
                          required={paymentMode === "card"}
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-4 py-3 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2 text-xs">
                    <label className="block font-bold uppercase text-[#575B70]">
                      Promo / Discount Code (Optional)
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          placeholder="e.g. EARLYBIRD20"
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#E2E0D8] font-mono text-xs font-bold uppercase text-[#11131C]"
                        />
                        <Tag className="w-3.5 h-3.5 text-[#575B70] absolute left-3 top-3" />
                      </div>
                      {appliedPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromo(null);
                            setPromoInput("");
                            setPromoFeedback(null);
                          }}
                          className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] bg-white text-[#575B70] font-bold hover:text-[#C43232] cursor-pointer"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={promoChecking || !promoInput.trim()}
                          onClick={() => void handleApplyPromo()}
                          className="px-5 py-2.5 rounded-xl bg-[#11131C] text-white font-bold hover:bg-[#2E269E] disabled:opacity-50 cursor-pointer"
                        >
                          {promoChecking ? "..." : "Apply"}
                        </button>
                      )}
                    </div>
                    {promoFeedback ? (
                      <p
                        className={`text-[11px] font-semibold flex items-center gap-1 ${
                          promoFeedback.kind === "ok" ? "text-[#0D8A5B]" : "text-[#C43232]"
                        }`}
                      >
                        {promoFeedback.kind === "ok" ? <Check className="w-3.5 h-3.5" /> : null}
                        <span>{promoFeedback.text}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="p-5 rounded-2xl bg-[#11131C] text-white space-y-2.5">
                    <div className="flex justify-between text-white/80">
                      <span>
                        {activeTier.name} × {quantity}
                      </span>
                      <span className="font-mono">{fmt(originalBaseMinor)}</span>
                    </div>
                    {discountMinor > 0 && appliedPromo ? (
                      <div className="flex justify-between text-[#3AD99A]">
                        <span>Promo ({appliedPromo.code})</span>
                        <span className="font-mono">-{fmt(discountMinor)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-white/80">
                      <span>Processing / Handling Fee (1.95%)</span>
                      <span className="font-mono">{fmt(surchargeMinor)}</span>
                    </div>
                    <div className="pt-2.5 border-t border-white/15 flex justify-between items-center">
                      <span className="font-bold text-sm">
                        Total Amount Due
                      </span>
                      <span className="font-heading font-extrabold text-xl text-[#EAB338]">
                        {fmt(totalAmountMinor)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || maxAllowed <= 0}
                    className="w-full py-4 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#2E269E]/25"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Ticket className="w-4 h-4" />
                    )}
                    <span>
                      {submitting
                        ? paymentMode === "mobile_money"
                          ? "Sending MoMo Prompt..."
                          : "Opening Card Form..."
                        : paymentMode === "card"
                          ? `Enter Card Details & Pay ${fmt(totalAmountMinor)}`
                          : `Pay ${fmt(totalAmountMinor)} & Get Digital Ticket`}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#575B70] pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5 text-[#2E269E]" /> MTN
                      · Telecel · AT Money
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5 text-[#0D8A5B]" /> Visa
                      / Mastercard
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0D8A5B]" />{" "}
                      Verified Gate Pass
                    </span>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
