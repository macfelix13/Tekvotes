"use client";

import { useState } from "react";
import Link from "next/link";
import type { PublicNominationEvent } from "@/lib/public-events";
import { NominationFormCard } from "@/components/nominations/NominationFormCard";
import { Award, ArrowRight } from "lucide-react";

export function NominateClient({ events }: { events: PublicNominationEvent[] }) {
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id ?? "");
  const activeEvent = events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;

  if (!activeEvent) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center mx-auto">
          <Award className="w-7 h-7" />
        </div>
        <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#11131C]">
          No Public Nominations Open Right Now
        </h1>
        <p className="text-sm text-[#575B70]">
          Organisers can open public nominations on any competition from their portal. Browse active competitions below.
        </p>
        <Link
          href="/competitions"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
        >
          Browse Live Competitions <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div className="space-y-2 text-center max-w-2xl mx-auto">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECEBFF] text-[#2E269E] text-[11px] font-bold uppercase tracking-wider">
          <Award className="w-3.5 h-3.5" /> TekVotes Nominations Hub
        </span>
        <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-[#11131C]">
          Nominate Someone for an Event
        </h1>
        <p className="text-sm text-[#575B70]">
          Pick an open competition below and submit your nominee. Approved nominees receive an official voting code.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#575B70]">
            Open Events ({events.length})
          </h2>
          <div className="space-y-2.5">
            {events.map((ev) => {
              const selected = ev.id === activeEvent.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                    selected
                      ? "bg-[#ECEBFF] border-[#2E269E] ring-2 ring-[#2E269E]/20"
                      : "bg-white border-[#E2E0D8] hover:border-[#2E269E]/40"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ev.bannerUrl || "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg"}
                    alt={ev.name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#E2E0D8]"
                  />
                  <div className="min-w-0">
                    <div className="font-heading font-bold text-sm text-[#11131C] truncate">
                      {ev.name}
                    </div>
                    <div className="text-[11px] text-[#575B70] truncate">
                      {ev.organizerName} · {ev.categories.length} categor{ev.categories.length === 1 ? "y" : "ies"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8">
          <NominationFormCard
            key={activeEvent.id}
            eventId={activeEvent.id}
            eventName={activeEvent.name}
            categories={activeEvent.categories}
          />
        </div>
      </div>
    </div>
  );
}
