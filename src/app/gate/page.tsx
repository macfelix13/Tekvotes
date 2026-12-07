import { Suspense } from "react";
import type { Metadata } from "next";
import { GateScannerClient } from "./GateScannerClient";

export const metadata: Metadata = {
  title: "Gate Check-In Scanner",
  description: "Restricted venue usher and security gate QR ticket check-in portal.",
  robots: { index: false, follow: false },
};

export default function GatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#11131C] text-white flex items-center justify-center text-sm font-bold">
          Loading Gate Scanner...
        </div>
      }
    >
      <GateScannerClient />
    </Suspense>
  );
}
