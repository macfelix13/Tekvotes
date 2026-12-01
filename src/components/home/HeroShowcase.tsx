"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const SLIDE_META = [
  {
    caption: "Instant MoMo & Card Voting",
    badge: "Verified Live",
    alt: "Excited TekVotes supporter voting on mobile",
  },
  {
    caption: "Pageants & Campus Crowns",
    badge: "Transparent Tallies",
    alt: "Ghanaian beauty pageant crowning celebration on stage",
  },
  {
    caption: "Prestigious Award Galas",
    badge: "Audit-Grade Results",
    alt: "Ghanaian awards night winner holding gold trophy",
  },
  {
    caption: "Digital E-Tickets & QR Passes",
    badge: "Instant Box Office",
    alt: "Guests scanning digital event tickets at venue gate",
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
      }, 240);
    }, 2800);

    return () => {
      clearInterval(intervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [safeWords.length]);

  const currentWord = safeWords[index % safeWords.length] ?? "Champions";

  return (
    <span className="inline-grid align-baseline text-[#F2A900]">
      <span
        className={`inline-block transition-all duration-300 ease-out ${
          animatingOut
            ? "opacity-0 -translate-y-2.5 scale-95"
            : "opacity-100 translate-y-0 scale-100"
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
    }, 4500);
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
      className="group relative mx-auto max-w-md rounded-3xl overflow-hidden border border-white/15 shadow-2xl bg-[#1A1D47]"
    >
      <div className="relative w-full h-60 sm:h-68 overflow-hidden">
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
              className={`absolute inset-0 w-full h-full object-cover object-top transition-all duration-700 ease-out ${
                isActive ? "opacity-100 scale-105 z-10" : "opacity-0 scale-100 z-0 pointer-events-none"
              }`}
            />
          );
        })}
      </div>

      <div className="absolute inset-0 bg-gradient-to-t from-[#0E1030]/90 via-[#0E1030]/20 to-transparent pointer-events-none z-20" />

      {safeSlides.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous hero slide"
            onClick={goPrev}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/45 text-white/90 hover:bg-black/70 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next hero slide"
            onClick={goNext}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/45 text-white/90 hover:bg-black/70 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      ) : null}

      <div className="absolute bottom-3 left-4 right-4 z-30 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-white">
          <span className="font-semibold truncate">{meta.caption}</span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#F2A900] text-[#0E1030] font-bold shrink-0">
            {meta.badge}
          </span>
        </div>

        {safeSlides.length > 1 ? (
          <div className="flex items-center justify-center gap-1.5">
            {safeSlides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show slide ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === currentIdx ? "w-6 bg-[#F2A900]" : "w-2 bg-white/45 hover:bg-white/75"
                }`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
