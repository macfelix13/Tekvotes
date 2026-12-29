"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NativeMomoPromptCard } from "@/components/payments/NativeMomoPromptCard";
import {
  fetchWithTimeout,
  getIdempotencyKeyForPayload,
  isTimeoutError,
} from "@/lib/client-idempotency";
import { calculateProcessingFeeMinor } from "@/lib/pricing";
import { openPaystackInlineCheckout, preloadPaystackInlineScript } from "@/lib/paystack-inline";
import {
  X,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Loader2,
  ExternalLink,
  Mail,
} from "lucide-react";

export interface Contestant {
  id: string;
  name: string;
  code: string;
  photo?: string | null;
  categoryName: string;
  votes: number;
}

export interface VotePackageOption {
  id: string;
  label: string;
  votes: number;
  priceMinor: number;
}

interface VotingDrawerProps {
  contestant: Contestant | null;
  eventName: string;
  unitPriceGhs: number;
  packages?: VotePackageOption[];
  onClose: () => void;
  onSuccess?: (orderRef: string, voteCount: number) => void;
}

export function VotingDrawer({
  contestant,
  eventName,
  unitPriceGhs,
  packages = [],
  onClose,
}: VotingDrawerProps) {
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    packages[0]?.id ?? "",
  );
  const [selectedVotes, setSelectedVotes] = useState<number>(
    packages[0]?.votes ?? 10,
  );
  const [customVotes, setCustomVotes] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<"mobile_money" | "card">(
    "mobile_money",
  );
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const idempotencyRef = useRef<{ payload: string; key: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [checkoutUrl, setCheckoutUrl] = useState<string>("");
  const [orderRef, setOrderRef] = useState<string>("");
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

  if (!contestant) return null;

  const activePackage =
    !customVotes && selectedPackageId
      ? packages.find((p) => p.id === selectedPackageId)
      : undefined;
  const currentVotes = customVotes
    ? Math.max(1, parseInt(customVotes, 10) || 1)
    : activePackage
      ? activePackage.votes
      : selectedVotes;
  const baseMinor = activePackage
    ? activePackage.priceMinor
    : currentVotes * Math.round(unitPriceGhs * 100);
  const surchargeMinor = calculateProcessingFeeMinor(baseMinor);
  const totalMinor = baseMinor + surchargeMinor;
  const baseAmount = baseMinor / 100;
  const surcharge = surchargeMinor / 100;
  const totalAmount = totalMinor / 100;

  const cleanPhone = phone.replace(/\s+/g, "");
  let network = "Mobile Money";
  if (/^(024|054|055|059|025)/.test(cleanPhone)) network = "MTN MoMo";
  else if (/^(020|050)/.test(cleanPhone)) network = "Telecel Cash";
  else if (/^(027|057|026)/.test(cleanPhone)) network = "AT Money";

  const handlePay = async () => {
    setErrorMsg("");
    if (paymentMode === "mobile_money" && (!phone || cleanPhone.length < 10)) {
      setErrorMsg(
        "Please enter a valid 10-digit Ghanaian mobile money number (e.g. 0241234567).",
      );
      return;
    }
    if (paymentMode === "card" && !email.trim() && cleanPhone.length < 10) {
      setErrorMsg(
        "Please enter your email address (or mobile number) for your Paystack card receipt.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const bodyStr = JSON.stringify({
        categoryEntryId: contestant.id,
        ...(activePackage
          ? { packageId: activePackage.id }
          : { voteQuantity: currentVotes }),
        paymentMode,
        voterPhone: cleanPhone,
        voterEmail: email.trim(),
      });
      const idempotencyKey = getIdempotencyKeyForPayload(idempotencyRef, bodyStr);

      const res = await fetchWithTimeout(
        "/api/v1/voting/orders",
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
      if (!res.ok || !data?.reference) {
        setErrorMsg(
          data?.message || "Unable to start checkout. No payment was taken.",
        );
        return;
      }

      if (data.flow === "momo_prompt") {
        setOrderRef(String(data.reference));
        setMomoPrompt({
          reference: String(data.reference),
          phone: String(data.phone || cleanPhone),
          providerLabel: String(data.providerLabel || network),
          chargeStatus: String(data.chargeStatus || "pay_offline"),
          displayText: String(data.displayText || ""),
        });
        return;
      }

      if (!data.accessCode) {
        setErrorMsg(
          data?.message || "Unable to start card checkout. No payment was taken.",
        );
        return;
      }

      setOrderRef(String(data.reference));
      await openPaystackInlineCheckout({
        accessCode: String(data.accessCode),
        reference: String(data.reference),
        onSuccess: (verifiedRef) => {
          window.location.assign(`/verify?ref=${encodeURIComponent(verifiedRef)}`);
        },
        onCancel: () => {
          setErrorMsg("Card payment window was closed before completing payment.");
        },
        onError: (msg) => {
          setErrorMsg(msg || "Unable to complete card payment.");
        },
      });
    } catch (err) {
      setErrorMsg(
        isTimeoutError(err)
          ? "Connection timed out. Tap Pay again to retry — you will not be charged twice."
          : "Network error starting checkout. No payment was taken. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const drawerContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Vote for ${contestant.name}`}
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-[#E2E0D8] overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="p-4 sm:p-6 border-b border-[#E2E0D8] flex items-center justify-between bg-[#F7F6F2] shrink-0">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
              {eventName}
            </span>
            <h2 className="font-heading font-extrabold text-xl text-[#11131C] mt-0.5">
              Vote for {contestant.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voting drawer"
            className="p-2 rounded-full hover:bg-white text-[#575B70] hover:text-[#11131C] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-5">
          {momoPrompt ? (
            <NativeMomoPromptCard
              kind="vote"
              reference={momoPrompt.reference}
              phone={momoPrompt.phone}
              providerLabel={momoPrompt.providerLabel}
              amountFormatted={`GHS ${totalAmount.toFixed(2)}`}
              summaryLine={`${currentVotes} vote${currentVotes === 1 ? "" : "s"} for ${contestant.name}`}
              initialStatus={momoPrompt.chargeStatus}
              initialDisplayText={momoPrompt.displayText}
              onRetry={() => {
                idempotencyRef.current = null;
                setMomoPrompt(null);
              }}
            />
          ) : checkoutUrl ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center mx-auto">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#2E269E]">
                  Opening Card Checkout
                </span>
                <h3 className="font-heading font-extrabold text-xl text-[#11131C] mt-1">
                  Complete Card Payment
                </h3>
                <p className="text-sm text-[#575B70] mt-1 max-w-sm mx-auto">
                  Votes are credited automatically after your payment of{" "}
                  <strong className="text-[#11131C]">
                    GHS {totalAmount.toFixed(2)}
                  </strong>{" "}
                  is confirmed.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] text-left text-xs space-y-2 max-w-sm mx-auto">
                <div className="flex justify-between">
                  <span className="text-[#575B70]">Order Reference</span>
                  <span className="font-mono font-bold text-[#11131C]">
                    {orderRef}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#575B70]">Votes</span>
                  <span className="font-bold text-[#2E269E]">
                    {currentVotes} votes
                  </span>
                </div>
              </div>

              <a
                href={checkoutUrl}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A]"
              >
                <span>Continue to Card Checkout</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8]">
                {contestant.photo ? (
                  <img
                    src={contestant.photo}
                    alt={contestant.name}
                    className="w-14 h-14 rounded-xl object-cover border border-white shadow-xs"
                  />
                ) : (
                  <div
                    aria-hidden
                    className="w-14 h-14 rounded-xl bg-[#11131C] text-white font-heading font-bold flex items-center justify-center"
                  >
                    {contestant.name
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-[#ECEBFF] text-[#2E269E]">
                      {contestant.code}
                    </span>
                    <span className="text-xs text-[#575B70]">
                      {contestant.categoryName}
                    </span>
                  </div>
                  <h3 className="font-heading font-bold text-base text-[#11131C] mt-0.5">
                    {contestant.name}
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-[#575B70] block">
                    Price / vote
                  </span>
                  <span className="font-heading font-bold text-sm text-[#11131C]">
                    GHS {unitPriceGhs.toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70] mb-2.5">
                  Select Vote Package
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {packages.length > 0
                    ? packages.map((pkg) => {
                        const isSelected =
                          !customVotes && selectedPackageId === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => {
                              setSelectedPackageId(pkg.id);
                              setSelectedVotes(pkg.votes);
                              setCustomVotes("");
                            }}
                            className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                              isSelected
                                ? "bg-[#2E269E] text-white border-[#2E269E] shadow-md shadow-[#2E269E]/20 font-bold"
                                : "bg-[#F7F6F2] text-[#11131C] border-[#E2E0D8] hover:border-[#2E269E]/50 font-medium"
                            }`}
                          >
                            <div className="text-sm">{pkg.label}</div>
                            <div
                              className={`text-xs ${isSelected ? "text-white/80" : "text-[#575B70]"}`}
                            >
                              GHS {(pkg.priceMinor / 100).toFixed(2)}
                            </div>
                          </button>
                        );
                      })
                    : [5, 10, 25, 50, 100, 250].map((num) => {
                        const isSelected =
                          !customVotes && selectedVotes === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              setSelectedPackageId("");
                              setSelectedVotes(num);
                              setCustomVotes("");
                            }}
                            className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                              isSelected
                                ? "bg-[#2E269E] text-white border-[#2E269E] shadow-md shadow-[#2E269E]/20 font-bold"
                                : "bg-[#F7F6F2] text-[#11131C] border-[#E2E0D8] hover:border-[#2E269E]/50 font-medium"
                            }`}
                          >
                            <div className="text-sm">{num} Votes</div>
                            <div
                              className={`text-xs ${isSelected ? "text-white/80" : "text-[#575B70]"}`}
                            >
                              GHS {(num * unitPriceGhs).toFixed(2)}
                            </div>
                          </button>
                        );
                      })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70] mb-1.5">
                  Or Enter Custom Whole Votes
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={customVotes}
                  onChange={(e) => setCustomVotes(e.target.value)}
                  placeholder="e.g. 15, 30, 500"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70] mb-2">
                  Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode("mobile_money");
                      setErrorMsg("");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      paymentMode === "mobile_money"
                        ? "bg-[#ECEBFF] border-[#2E269E] text-[#11131C] ring-2 ring-[#2E269E]/20"
                        : "bg-[#F7F6F2] border-[#E2E0D8] text-[#575B70] hover:border-[#2E269E]/40"
                    }`}
                  >
                    <Smartphone
                      className={`w-4 h-4 shrink-0 ${paymentMode === "mobile_money" ? "text-[#2E269E]" : "text-[#575B70]"}`}
                    />
                    <div>
                      <div className="text-xs font-bold text-[#11131C]">
                        Mobile Money
                      </div>
                      <div className="text-[10px] text-[#575B70]">
                        MTN · Telecel · AT
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode("card");
                      setErrorMsg("");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      paymentMode === "card"
                        ? "bg-[#ECEBFF] border-[#2E269E] text-[#11131C] ring-2 ring-[#2E269E]/20"
                        : "bg-[#F7F6F2] border-[#E2E0D8] text-[#575B70] hover:border-[#2E269E]/40"
                    }`}
                  >
                    <CreditCard
                      className={`w-4 h-4 shrink-0 ${paymentMode === "card" ? "text-[#2E269E]" : "text-[#575B70]"}`}
                    />
                    <div>
                      <div className="text-xs font-bold text-[#11131C]">
                        Card
                      </div>
                      <div className="text-[10px] text-[#575B70]">
                        Visa · Mastercard
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {paymentMode === "mobile_money" ? (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70]">
                      Mobile Money Number *
                    </label>
                    <span className="text-[11px] font-semibold text-[#2E269E] bg-[#ECEBFF] px-2 py-0.5 rounded-md">
                      {network}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 024 123 4567"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                    />
                    <Smartphone className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#ECEBFF]/50 border border-[#2E269E]/25 flex items-start gap-3 text-xs">
                  <CreditCard className="w-4 h-4 text-[#2E269E] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#11131C]">Visa / Mastercard In-Page Checkout</p>
                    <p className="text-[#575B70] mt-0.5">
                      Enter your email below, then click Pay to enter your Card Number, Expiry &amp; CVV securely right inside this window.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70] mb-1.5">
                  {paymentMode === "card"
                    ? "Email Address (For Card Checkout & Receipt) *"
                    : "Email (Optional for receipt)"}
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required={paymentMode === "card"}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                  />
                  <Mail className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
                </div>
              </div>

              {paymentMode === "card" ? (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#575B70] mb-1.5">
                    Phone Number (Optional for SMS receipt)
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 024 123 4567"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:ring-2 focus:ring-[#2E269E]"
                    />
                    <Smartphone className="w-4 h-4 text-[#575B70] absolute left-3.5 top-3" />
                  </div>
                </div>
              ) : null}

              {errorMsg ? (
                <p className="text-xs font-semibold text-[#C43232] bg-[#C43232]/10 border border-[#C43232]/20 rounded-xl px-3.5 py-2.5">
                  {errorMsg}
                </p>
              ) : null}

              <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-2 text-xs">
                <div className="flex justify-between text-[#575B70]">
                  <span>Base Vote Amount ({currentVotes} votes)</span>
                  <span className="font-medium text-[#11131C]">
                    GHS {baseAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-[#575B70]">
                  <span>Processing / Handling Fee (1.95%)</span>
                  <span className="font-medium text-[#11131C]">
                    GHS {surcharge.toFixed(2)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E2E0D8] flex justify-between items-baseline font-bold text-sm">
                  <span className="text-[#11131C]">Total Payable</span>
                  <span className="font-heading text-lg text-[#2E269E]">
                    GHS {totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#575B70]">
                <ShieldCheck className="w-4 h-4 text-[#0D8A5B] shrink-0" />
                <span>
                  {paymentMode === "mobile_money"
                    ? "Direct Mobile Money prompt sent to your phone. Votes credit upon PIN confirmation."
                    : "Encrypted Visa / Mastercard checkout. Votes credit upon payment confirmation."}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="p-4 sm:p-6 border-t border-[#E2E0D8] bg-white flex items-center justify-between gap-3 shrink-0">
          {checkoutUrl || momoPrompt ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl border border-[#E2E0D8] text-sm font-semibold text-[#575B70] hover:bg-[#F7F6F2] cursor-pointer"
            >
              Close
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 rounded-xl border border-[#E2E0D8] text-sm font-semibold text-[#575B70] hover:bg-[#F7F6F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handlePay}
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] shadow-md shadow-[#2E269E]/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {paymentMode === "mobile_money"
                        ? "Sending MoMo Prompt..."
                        : "Preparing Checkout..."}
                    </span>
                  </>
                ) : (
                  <span>
                    {paymentMode === "card"
                      ? `Enter Card Details & Pay GHS ${totalAmount.toFixed(2)}`
                      : `Pay GHS ${totalAmount.toFixed(2)}`}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(drawerContent, document.body);
}
