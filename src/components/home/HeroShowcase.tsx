"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const SLIDE_META = [
  {
    caption: "MoMo, Card & USSD Voting",
    badge: "Live Rail",
    alt: "Voter casting a mobile vote in Ghana",
  },
  {
    caption: "Pageants & Campus Crowns",
    badge: "Public Tallies",
    alt: "Ghanaian beauty pageant stage crowning moment",
  },
  {
    caption: "Award Galas & Honours",
    badge: "Audited Ledger",
    alt: "Award gala winner holding trophy on stage",
  },
  {
    caption: "QR E-Tickets & Gate Check-In",
    badge: "Box Office",
    alt: "Concert guests scanning QR passes at venue entry",
  },
];

export function HeroRotatingWord({ words }: { words: string[] }) {
  const safeWords = words.length > 0 ? words : ["Champions", "Winners", "Icons", "Royalty"];
  const [index, setIndex] = useState(0);
  const [animatingOut, setAnimatingOut] = useState(false);

  useEffect(() => {
    if (safeWords.length <= 1) return;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const intervalId = setInterval(() => {
      setAnimatingOut(true);
      timeoutId = setTimeout(() => {
        setIndex((prev) => (prev + 1) % safeWords.length);
        setAnimatingOut(false);
      }, 220);
    }, 3000);

    return () => {
      clearInterval(intervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [safeWords.length]);

  const currentWord = safeWords[index % safeWords.length] ?? "Champions";

  return (
    <span className="inline-grid align-baseline text-[#EAB338]">
      <span
        className={`inline-block transition-all duration-300 ease-out ${
          animatingOut
            ? "opacity-0 -translate-y-2"
            : "opacity-100 translate-y-0"
        }`}
      >
        {currentWord}
      </span>
    </span>
  );
}

export function HeroImageSlider({ slides }: { slides: string[] }) {
  const safeSlides =
    slides.length > 0
      ? slides
      : [
          "/images/hero-voter.jpg",
          "/images/hero-pageant.jpg",
          "/images/hero-awards.jpg",
          "/images/hero-tickets.jpg",
        ];

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (safeSlides.length <= 1 || paused) return;
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
    }, 4800);
    return () => clearInterval(id);
  }, [safeSlides.length, paused]);

  const currentIdx = activeIndex % safeSlides.length;
  const meta = SLIDE_META[currentIdx % SLIDE_META.length]!;

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % safeSlides.length);
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="group relative w-full rounded-2xl overflow-hidden border border-white/15 bg-[#161926]"
    >
      <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] lg:aspect-[5/4] overflow-hidden bg-[#161926]">
        {safeSlides.map((src, idx) => {
          const isActive = idx === currentIdx;
          const slideMeta = SLIDE_META[idx % SLIDE_META.length]!;
          return (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={`${src}-${idx}`}
              src={src}
              alt={slideMeta.alt}
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.endsWith("/images/hero-voter.jpg")) {
                  target.src = "/images/hero-voter.jpg";
                }
              }}
              className={`absolute inset-0 w-full h-full object-cover object-[center_20%] transition-opacity duration-700 ease-out ${
                isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
              }`}
            />
          );
        })}

        {safeSlides.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous hero slide"
              onClick={goPrev}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-lg bg-[#11131C]/70 text-white hover:bg-[#11131C] flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next hero slide"
              onClick={goNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-lg bg-[#11131C]/70 text-white hover:bg-[#11131C] flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        ) : null}
      </div>

      <div className="bg-[#161926] border-t border-white/10 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-[#EAB338] text-[#11131C] font-bold text-[11px] shrink-0">
            {meta.badge}
          </span>
          <span className="text-xs font-medium text-white/90 truncate">{meta.caption}</span>
        </div>

        {safeSlides.length > 1 ? (
          <div className="flex items-center gap-1.5 shrink-0">
            {safeSlides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show slide ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === currentIdx ? "w-5 bg-[#EAB338]" : "w-1.5 bg-white/35 hover:bg-white/65"
                }`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
