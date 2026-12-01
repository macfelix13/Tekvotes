"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ShieldCheck, ArrowRight } from "lucide-react";

export function HomeSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState("contestant");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      router.push("/competitions");
      return;
    }
    router.push(`/competitions?q=${encodeURIComponent(query.trim())}&type=${searchType}`);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
      <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-[0_12px_32px_rgba(17,19,28,0.08)]">
        <form onSubmit={handleSubmit} className="w-full flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#575B70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by contestant code (e.g. AA01), nominee name, or event..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C] placeholder-[#575B70] focus:outline-none focus:border-[#2E269E] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={searchType}
              onChange={(e) => setSearchType(e.target.value)}
              aria-label="Search scope"
              className="px-3 py-2.5 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-medium text-[#11131C] focus:outline-none focus:border-[#2E269E]"
            >
              <option value="contestant">Contestant</option>
              <option value="event">Event</option>
            </select>

            <button
              type="submit"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2E269E] text-white font-semibold text-sm hover:bg-[#221B7A] transition-colors cursor-pointer"
            >
              <span>Search</span>
            </button>
          </div>
        </form>

        <Link
          href="/verify"
          className="flex items-center justify-between lg:justify-start gap-3 px-4 py-2.5 lg:pl-5 lg:border-l border-t lg:border-t-0 border-[#E2E0D8] text-xs hover:text-[#2E269E] transition-colors shrink-0 group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E6F6EF] text-[#0D8A5B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="font-heading font-bold text-xs text-[#11131C] group-hover:text-[#2E269E]">
                Verify a Receipt
              </div>
              <div className="text-[11px] text-[#575B70] font-mono">TV-... or TT-...</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#575B70] group-hover:text-[#2E269E] group-hover:translate-x-0.5 transition-all" />
        </Link>
      </div>
    </div>
  );
}
