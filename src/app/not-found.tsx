import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import { Search, Home } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E0D8] p-8 text-center space-y-4 shadow-sm">
          <span className="inline-block font-mono text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#ECEBFF] text-[#2E269E]">
            404 · Page Not Found
          </span>
          <h1 className="font-heading font-extrabold text-2xl text-[#11131C]">
            We could not find that page
          </h1>
          <p className="text-sm text-[#575B70]">
            The competition or link you are looking for may have moved or is no longer available.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
            >
              <Home className="w-3.5 h-3.5" /> Home
            </Link>
            <Link
              href="/competitions"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
            >
              <Search className="w-3.5 h-3.5" /> Browse Events
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
