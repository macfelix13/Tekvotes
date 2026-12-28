"use client";

import { MapPin, ExternalLink, Navigation } from "lucide-react";
import { resolveGoogleMapsConfig } from "@/lib/maps";

export function VenueMapCard({
  venue,
  venueMapUrl,
  eventName,
}: {
  venue?: string | null;
  venueMapUrl?: string | null;
  eventName: string;
}) {
  const maps = resolveGoogleMapsConfig({ venue, venueMapUrl });
  if (!maps) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#E2E0D8] overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-[#E2E0D8] flex items-center justify-between gap-2 bg-[#F7F6F2]/70">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center shrink-0">
            <MapPin className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#575B70] block">
              Event Venue Map
            </span>
            <p className="text-xs font-bold text-[#11131C] truncate">
              {venue?.trim() || "Pinned Google Maps Location"}
            </p>
          </div>
        </div>
        <a
          href={maps.directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E269E] text-white text-[11px] font-bold hover:bg-[#221B7A] shrink-0"
        >
          <Navigation className="w-3 h-3" />
          <span>Directions</span>
          <ExternalLink className="w-3 h-3 opacity-80" />
        </a>
      </div>

      <div className="relative w-full h-56 sm:h-64 bg-[#EFECE4]">
        <iframe
          src={maps.embedUrl}
          title={`Google Maps location for ${eventName}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full border-0"
          allowFullScreen
        />
      </div>
    </div>
  );
}
