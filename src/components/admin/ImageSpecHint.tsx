"use client";

import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import {
  IMAGE_SPECS,
  type ImageAssetKind,
  type ImageInspectionResult,
} from "@/lib/image-specs";

export function ImageSpecHint({
  kind,
  inspection,
  compact = false,
}: {
  kind: ImageAssetKind;
  inspection?: ImageInspectionResult | null;
  compact?: boolean;
}) {
  const spec = IMAGE_SPECS[kind];

  return (
    <div className="space-y-1.5 mt-1.5">
      <div className="flex items-start gap-1.5 text-[11px] text-[#575B70] leading-snug">
        <Info className="w-3.5 h-3.5 text-[#2E269E] shrink-0 mt-0.5" />
        <span>
          Recommended:{" "}
          <strong className="text-[#11131C] font-mono">
            {spec.recommendedSize}
          </strong>{" "}
          ({spec.aspectLabel}, under {spec.maxRecommendedKb} KB).
          {!compact ? <> {spec.safeZoneTip}</> : null}
        </span>
      </div>

      {inspection?.blockedReason ? (
        <div className="flex items-start gap-1.5 px-2.5 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] font-semibold text-[#C43232]">
          <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{inspection.blockedReason}</span>
        </div>
      ) : inspection && inspection.warnings.length > 0 ? (
        <div className="flex items-start gap-1.5 px-2.5 py-2 rounded-lg bg-[#FDF5E2] border border-[#EAB338]/40 text-[11px] font-medium text-[#A36E0A]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {inspection.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      ) : inspection && inspection.width > 0 ? (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0D8A5B]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono">
            {inspection.width}×{inspection.height} px · {inspection.sizeKb} KB
          </span>
          <span>— optimal fit</span>
        </div>
      ) : null}
    </div>
  );
}
