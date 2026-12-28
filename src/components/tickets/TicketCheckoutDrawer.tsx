"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicTicketTier } from "@/lib/public-events";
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
import { openPaystackInlineCheckout, preloadPaystackInlineScript } from "@/lib/paystack-inline";
import { X, Ticket, ShieldCheck, Smartphone, CreditCard, Loader2, Minus, Plus, Tag, Check } from "lucide-react";

interface TicketCheckoutDrawerProps {
  eventName: string;
  venue: string | null;
  tiers: PublicTicketTier[];
  initialTierId?: string;
  onClose: () => void;
}

export function TicketCheckoutDrawer({
  eventName,
  venue,
  tiers,
  initialTierId,
  onClose,
}: TicketCheckoutDrawerProps) {
  const [selectedTierId, setSelectedTierId] = useState(initialTierId || tiers[0]?.id || "");
  const [quantity, setQuantity] = useState(1);
  const idempotencyRef = useRef<{ payload: string; key: string } | null>(null);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [paymentMode, setPaymentMode] = useState<"mobile_money" | "card">("mobile_money");
  const [promoInput, setPromoInput] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountType: "percent" | "fixed_minor";
    discountValue: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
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

  const activeTier = tiers.find((t) => t.id === selectedTierId) ?? tiers[0];
  if (!activeTier) return null;

  const remaining =
    activeTier.capacity != null ? Math.max(0, activeTier.capacity - activeTier.soldCount) : null;
  const maxAllowed =
    remaining != null ? Math.min(activeTier.maxPerOrder, remaining) : activeTier.maxPerOrder;

  const originalBaseMinor = activeTier.priceMinor * quantity;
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
  const fmt = (minor: number) => `${activeTier.currency} ${(minor / 100).toFixed(2)}`;

  const handleApplyPromo = async () => {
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
          window.location.assign(`/verify?ref=${encodeURIComponent(verifiedRef)}`);
        },
        onCancel: () => {
          setErrorMsg("Card payment window was closed before completing payment.");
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-xs">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 border border-[#E2E0D8] shadow-2xl space-y-5">
        <div className="flex items-start justify-between border-b border-[#E2E0D8] pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2E269E]">
              <Ticket className="w-3.5 h-3.5" /> Official Event Tickets
            </span>
            <h3 className="font-heading font-extrabold text-xl text-[#11131C] mt-0.5">{eventName}</h3>
            {venue ? <p className="text-xs text-[#575B70]">{venue}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket drawer"
            className="p-1.5 rounded-full hover:bg-[#F7F6F2] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#575B70]" />
          </button>
        </div>

        {momoPrompt ? (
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
        <form onSubmit={handleCheckout} className="space-y-4 text-xs">
          {errorMsg ? (
            <div className="p-3 rounded-xl bg-[#C43232]/10 border border-[#C43232]/30 text-[#C43232] font-semibold">
              {errorMsg}
            </div>
          ) : null}

          <div className="space-y-2">
            <label className="block font-bold text-[#575B70] uppercase">1 · Select Ticket Tier</label>
            <div className="space-y-2">
              {tiers.map((t) => {
                const isSoldOut = t.capacity != null && t.soldCount >= t.capacity;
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
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? "bg-[#ECEBFF] border-[#2E269E] text-[#11131C]"
                        : "bg-[#F7F6F2] border-[#E2E0D8] text-[#11131C] hover:border-[#2E269E]/40"
                    } ${isSoldOut ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    <div>
                      <div className="font-heading font-bold text-sm">{t.name}</div>
                      {t.description ? <p className="text-[11px] text-[#575B70] mt-0.5">{t.description}</p> : null}
                      {t.capacity != null ? (
                        <span className="text-[10px] font-bold text-[#2E269E] block mt-1">
                          {isSoldOut ? "SOLD OUT" : `${Math.max(0, t.capacity - t.soldCount)} tickets left`}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-heading font-extrabold text-base text-[#2E269E]">
                        {t.currency} {(t.priceMinor / 100).toFixed(2)}
                      </span>
                      <span className="block text-[10px] text-[#575B70]">per ticket</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
            <div>
              <span className="block font-bold text-[#11131C]">2 · Number of Tickets</span>
              <span className="text-[11px] text-[#575B70]">Each ticket receives a unique verification pass code</span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-xl bg-white border border-[#E2E0D8] flex items-center justify-center hover:border-[#2E269E] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-heading font-extrabold text-base text-[#11131C] w-6 text-center">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, maxAllowed), q + 1))}
                className="w-8 h-8 rounded-xl bg-white border border-[#E2E0D8] flex items-center justify-center hover:border-[#2E269E] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold text-[#575B70] uppercase">3 · Payment Mode</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMode("mobile_money")}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                  paymentMode === "mobile_money"
                    ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                    : "bg-[#F7F6F2] border-[#E2E0D8] hover:border-[#2E269E]/40"
                }`}
              >
                <Smartphone className={`w-4 h-4 shrink-0 ${paymentMode === "mobile_money" ? "text-[#2E269E]" : "text-[#575B70]"}`} />
                <div>
                  <div className="font-bold text-xs text-[#11131C]">Mobile Money</div>
                  <div className="text-[10px] text-[#575B70]">MTN · Telecel · AT</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode("card")}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                  paymentMode === "card"
                    ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                    : "bg-[#F7F6F2] border-[#E2E0D8] hover:border-[#2E269E]/40"
                }`}
              >
                <CreditCard className={`w-4 h-4 shrink-0 ${paymentMode === "card" ? "text-[#2E269E]" : "text-[#575B70]"}`} />
                <div>
                  <div className="font-bold text-xs text-[#11131C]">Card</div>
                  <div className="text-[10px] text-[#575B70]">Visa · Mastercard</div>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block font-bold text-[#575B70] uppercase">4 · Ticket Holder Details</label>
            <div>
              <label className="block font-semibold text-[#11131C] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="e.g. Kwame Boateng"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            {paymentMode === "card" ? (
              <div className="p-3 rounded-xl bg-[#ECEBFF]/50 border border-[#2E269E]/25 flex items-start gap-2.5 text-xs">
                <CreditCard className="w-4 h-4 text-[#2E269E] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#11131C]">Visa / Mastercard In-Page Checkout</p>
                  <p className="text-[#575B70] mt-0.5">
                    Click Pay below to enter your Card Number, Expiry &amp; CVV securely right inside this window.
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#11131C] mb-1">
                  {paymentMode === "card"
                    ? "Email (Card Receipt & E-Ticket) *"
                    : "Email (for E-Ticket)"}
                </label>
                <input
                  type="email"
                  required={paymentMode === "card"}
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2 text-xs">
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
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2E0D8] font-mono text-xs font-bold uppercase text-[#11131C]"
                />
                <Tag className="w-3.5 h-3.5 text-[#575B70] absolute left-3 top-2.5" />
              </div>
              {appliedPromo ? (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoInput("");
                    setPromoFeedback(null);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E0D8] bg-white text-[#575B70] font-bold hover:text-[#C43232] cursor-pointer"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  disabled={promoChecking || !promoInput.trim()}
                  onClick={() => void handleApplyPromo()}
                  className="px-4 py-2 rounded-xl bg-[#11131C] text-white font-bold hover:bg-[#2E269E] disabled:opacity-50 cursor-pointer"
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

          <div className="p-4 rounded-2xl bg-[#11131C] text-white space-y-2">
            <div className="flex justify-between text-white/75">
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
            <div className="flex justify-between text-white/75">
              <span>Processing / Handling Fee (1.95%)</span>
              <span className="font-mono">{fmt(surchargeMinor)}</span>
            </div>
            <div className="pt-2 border-t border-white/15 flex justify-between items-center">
              <span className="font-bold text-sm">Total Due</span>
              <span className="font-heading font-extrabold text-lg text-[#EAB338]">{fmt(totalAmountMinor)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || maxAllowed <= 0}
            className="w-full py-3.5 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#2E269E]/25"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4" />}
            <span>
              {submitting
                ? paymentMode === "mobile_money"
                  ? "Sending MoMo Prompt..."
                  : "Opening Card Form..."
                : paymentMode === "card"
                ? `Enter Card Details & Pay ${fmt(totalAmountMinor)}`
                : `Pay ${fmt(totalAmountMinor)} & Get E-Ticket`}
            </span>
          </button>

          <div className="flex items-center justify-between text-[11px] text-[#575B70] pt-1">
            <span className="inline-flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-[#2E269E]" /> MTN · Telecel · AT Money
            </span>
            <span className="inline-flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-[#0D8A5B]" /> Visa / Mastercard
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D8A5B]" /> Verified Pass
            </span>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
