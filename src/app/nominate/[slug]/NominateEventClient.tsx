"use client";

import { useState } from "react";
import Link from "next/link";
import type { PublicEventDetail } from "@/lib/public-events";
import { NominationFormCard } from "@/components/nominations/NominationFormCard";
import {
  Award,
  Building2,
  Calendar,
  MapPin,
  Share2,
  Check,
  ArrowRight,
  Lock,
} from "lucide-react";

export function NominateEventClient({ event }: { event: PublicEventDetail }) {
  const [copied, setCopied] = useState(false);

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/nominate/${event.slug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard not available
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={
              event.bannerUrl ||
              "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"
            }
            alt={event.name}
            className="w-16 h-16 rounded-2xl object-cover border border-[#E2E0D8] shrink-0"
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              <Award className="w-3.5 h-3.5" /> Official Nomination Channel
            </span>
            <h1 className="font-heading font-extrabold text-xl sm:text-2xl text-[#11131C] truncate">
              {event.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#575B70] mt-1">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" /> {event.organizerName}
              </span>
              {event.venue ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {event.venue}
                </span>
              ) : null}
              {event.eventDate ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />{" "}
                  {new Date(event.eventDate).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    timeZone: "Africa/Accra",
                  })}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#ECEBFF] text-[#2E269E] text-xs font-bold hover:bg-[#E0DEFF] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#0D8A5B]" />
                <span>Link Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Nomination Link</span>
              </>
            )}
          </button>
          <Link
            href={`/competitions/${event.slug}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] bg-white text-[#11131C] text-xs font-bold hover:border-[#2E269E]"
          >
            <span>View Event</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {event.nominationsEnabled && event.categories.length > 0 ? (
        <NominationFormCard
          eventId={event.id}
          eventName={event.name}
          categories={event.categories.map((c) => ({ id: c.id, name: c.name }))}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FDF5E2] text-[#A36E0A] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-heading font-bold text-lg text-[#11131C]">
            Public Nominations Are Currently Closed
          </h2>
          <p className="text-xs text-[#575B70] max-w-md mx-auto">
            The organiser for <strong>{event.name}</strong> has not opened public nominations at this time.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link
              href={`/competitions/${event.slug}`}
              className="px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
            >
              Go to Event Page
            </Link>
            <Link
              href="/nominate"
              className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
            >
              Browse Open Nominations
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
