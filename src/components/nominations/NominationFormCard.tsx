"use client";

import { useRef, useState } from "react";
import {
  fetchWithTimeout,
  getIdempotencyKeyForPayload,
  isTimeoutError,
} from "@/lib/client-idempotency";
import {
  Award,
  CheckCircle2,
  AlertCircle,
  Upload,
  Loader2,
  UserPlus,
} from "lucide-react";

export interface NominationCategoryOption {
  id: string;
  name: string;
}

export function NominationFormCard({
  eventId,
  eventName,
  categories,
  onSubmitted,
}: {
  eventId: string;
  eventName: string;
  categories: NominationCategoryOption[];
  onSubmitted?: () => void;
}) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [nomineeName, setNomineeName] = useState("");
  const [nomineeBio, setNomineeBio] = useState("");
  const [nomineePhotoUrl, setNomineePhotoUrl] = useState("");
  const [nomineePhone, setNomineePhone] = useState("");
  const [nomineeSocialUrl, setNomineeSocialUrl] = useState("");
  const [nominatorName, setNominatorName] = useState("");
  const [nominatorEmail, setNominatorEmail] = useState("");
  const [nominatorPhone, setNominatorPhone] = useState("");
  const [hp, setHp] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const idempotencyRef = useRef<{ payload: string; key: string } | null>(null);

  const handlePhotoUpload = async (file: File) => {
    setErrorMsg("");
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/public/nominations/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.publicUrl) {
        setErrorMsg(data?.message || "Could not upload nominee photo.");
        return;
      }
      setNomineePhotoUrl(String(data.publicUrl));
    } catch {
      setErrorMsg("Network error uploading photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setSubmitting(true);

    try {
      const bodyStr = JSON.stringify({
        eventId,
        categoryId,
        nomineeName,
        nomineeBio,
        nomineePhotoUrl,
        nomineePhone,
        nomineeSocialUrl,
        nominatorName,
        nominatorEmail,
        nominatorPhone,
        _hp: hp,
      });
      const idempotencyKey = getIdempotencyKeyForPayload(idempotencyRef, bodyStr);

      const res = await fetchWithTimeout(
        "/api/v1/public/nominations",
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
        setErrorMsg(data?.message || "Could not submit nomination.");
        return;
      }

      setSuccessMsg(
        `Thank you! Your nomination for ${nomineeName} has been sent to the ${eventName} organiser for review.`,
      );
      setNomineeName("");
      setNomineeBio("");
      setNomineePhotoUrl("");
      setNomineePhone("");
      setNomineeSocialUrl("");
      onSubmitted?.();
    } catch (err) {
      setErrorMsg(
        isTimeoutError(err)
          ? "Connection timed out. Tap Submit Nomination again to retry — duplicate entries are prevented."
          : "Network error submitting nomination. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (successMsg) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 sm:p-8 text-center space-y-4 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-[#E6F6EF] text-[#0D8A5B] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h3 className="font-heading font-bold text-xl text-[#11131C]">Nomination Received!</h3>
        <p className="text-sm text-[#575B70] max-w-md mx-auto">{successMsg}</p>
        <button
          type="button"
          onClick={() => setSuccessMsg("")}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> Nominate Another Person
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-[#E2E0D8] p-6 sm:p-8 shadow-xs space-y-5 text-xs"
    >
      <div className="border-b border-[#E2E0D8] pb-3.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
          <Award className="w-3.5 h-3.5" /> Public Nominations Channel
        </span>
        <h3 className="font-heading font-extrabold text-xl text-[#11131C] mt-1">
          Nominate Someone for {eventName}
        </h3>
        <p className="text-xs text-[#575B70] mt-0.5">
          All nominations are reviewed by the event organiser before appearing on the voting ballot.
        </p>
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="nom_company_site">Website</label>
        <input
          id="nom_company_site"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={hp}
          onChange={(e) => setHp(e.target.value)}
        />
      </div>

      {errorMsg ? (
        <div className="p-3.5 rounded-xl bg-[#C43232]/10 border border-[#C43232]/25 flex items-start gap-2.5 text-xs font-semibold text-[#C43232]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <div className="space-y-4">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#575B70]">
          1 · Nominee Details
        </h4>
        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Nominee Full Name *</label>
            <input
              type="text"
              required
              value={nomineeName}
              onChange={(e) => setNomineeName(e.target.value)}
              placeholder="e.g. Efua Mensah"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Category *</label>
            <select
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#11131C] mb-1">
            Why should they be nominated? (Bio / Achievements)
          </label>
          <textarea
            rows={3}
            value={nomineeBio}
            onChange={(e) => setNomineeBio(e.target.value)}
            placeholder="Share why this person deserves to participate..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Nominee Phone *</label>
            <input
              type="tel"
              required
              value={nomineePhone}
              onChange={(e) => setNomineePhone(e.target.value)}
              placeholder="024 123 4567"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">
              Nominee Social / Portfolio Link (Optional)
            </label>
            <input
              type="url"
              value={nomineeSocialUrl}
              onChange={(e) => setNomineeSocialUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#11131C] mb-1.5">
            Nominee Photo (Optional · Max 3 MB JPEG/PNG/WebP)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] hover:border-[#2E269E] text-xs font-bold text-[#11131C] cursor-pointer">
              {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#2E269E]" />}
              <span>{uploadingPhoto ? "Uploading..." : nomineePhotoUrl ? "Replace Photo" : "Upload Photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePhotoUpload(f);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
            {nomineePhotoUrl ? (
              <div className="flex items-center gap-2 text-[#0D8A5B] font-semibold">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={nomineePhotoUrl}
                  alt="Nominee preview"
                  className="w-10 h-10 rounded-lg object-cover border border-[#E2E0D8]"
                />
                <span>Photo attached</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-4 pt-3 border-t border-[#E2E0D8]">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#575B70]">
          2 · Your Details (Nominator)
        </h4>
        <div className="grid sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Your Name *</label>
            <input
              type="text"
              required
              value={nominatorName}
              onChange={(e) => setNominatorName(e.target.value)}
              placeholder="Kofi Boateng"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Your Email *</label>
            <input
              type="email"
              required
              value={nominatorEmail}
              onChange={(e) => setNominatorEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#11131C] mb-1">Your Phone *</label>
            <input
              type="tel"
              required
              value={nominatorPhone}
              onChange={(e) => setNominatorPhone(e.target.value)}
              placeholder="024 123 4567"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || uploadingPhoto || !categoryId}
        className="w-full py-3.5 rounded-xl bg-[#2E269E] text-white font-bold text-sm hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#2E269E]/20"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
        <span>{submitting ? "Submitting Nomination..." : "Submit Nomination"}</span>
      </button>
    </form>
  );
}
