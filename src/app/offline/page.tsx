import Link from "next/link";
import { WifiOff, RefreshCw, Home, QrCode } from "lucide-react";
import { OfflineRetryButton } from "@/components/pwa/PwaClient";

export const metadata = {
  title: "Offline | TekVotes Ghana",
};

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E2E0D8] p-8 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center mx-auto">
          <WifiOff className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h1 className="font-heading font-extrabold text-2xl text-[#11131C]">
            You&apos;re Offline
          </h1>
          <p className="text-sm text-[#575B70] leading-relaxed">
            Check your mobile data or Wi-Fi connection and try again. Gate staff with a synced event manifest can still scan passes offline on{" "}
            <Link href="/gate" className="font-semibold text-[#2E269E] hover:underline">
              Gate Check-In
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <OfflineRetryButton />
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
          >
            <Home className="w-4 h-4" /> Home
          </Link>
          <Link
            href="/gate"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#11131C] hover:bg-[#F7F6F2]"
          >
            <QrCode className="w-4 h-4 text-[#2E269E]" /> Gate
          </Link>
        </div>
        <p className="text-[11px] text-[#575B70] flex items-center justify-center gap-1.5">
          <RefreshCw className="w-3 h-3" /> TekVotes Ghana PWA
        </p>
      </div>
    </div>
  );
}
