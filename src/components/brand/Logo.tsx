import React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";

interface LogoProps {
  className?: string;
  showText?: boolean;
  inverted?: boolean;
}

export function Logo({ className = "", showText = true, inverted = false }: LogoProps) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 group ${className}`}>
      <div
        className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.03] ${
          inverted
            ? "bg-white text-[#11131C]"
            : "bg-[#11131C] text-white"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 7v13" />
          <path d="M5 7h14l-3 4" />
        </svg>
        <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#F7F6F2] p-0.5">
          <Sparkles className="w-2.5 h-2.5 text-[#C68A12] fill-[#C68A12]" />
        </span>
      </div>

      {showText && (
        <span
          className={`font-heading font-extrabold text-xl tracking-tight ${
            inverted ? "text-white" : "text-[#11131C]"
          }`}
        >
          Tek<span className={inverted ? "text-[#EAB338]" : "text-[#2E269E]"}>Votes</span>
        </span>
      )}
    </Link>
  );
}
