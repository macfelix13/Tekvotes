export type ImageAssetKind =
  | "heroSlide"
  | "eventFlyer"
  | "ticketFlyer"
  | "contestantPortrait"
  | "orgLogo"
  | "galleryPhoto";

export interface ImageAssetSpec {
  label: string;
  recommendedSize: string;
  aspectLabel: string;
  maxRecommendedKb: number;
  maxHardBytes: number;
  minWidth: number;
  minHeight: number;
  targetRatio?: number;
  ratioTolerance?: number;
  safeZoneTip: string;
}

const HARD_MAX_BYTES = 5 * 1024 * 1024; // 5 MB hard guardrail

export const IMAGE_SPECS: Record<ImageAssetKind, ImageAssetSpec> = {
  heroSlide: {
    label: "Homepage Hero Slide",
    recommendedSize: "1600 × 900 px",
    aspectLabel: "16:9 Landscape",
    maxRecommendedKb: 300,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 1280,
    minHeight: 720,
    targetRatio: 16 / 9,
    ratioTolerance: 0.25,
    safeZoneTip: "Keep faces, crowns, and headline text inside the center 80%.",
  },
  eventFlyer: {
    label: "Competition Event Flyer",
    recommendedSize: "1080 × 1350 px",
    aspectLabel: "4:5 Portrait",
    maxRecommendedKb: 350,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 800,
    minHeight: 1000,
    targetRatio: 4 / 5,
    ratioTolerance: 0.18,
    safeZoneTip: "Keep top 12% corners clear for badges and bottom 20% clear for the title.",
  },
  ticketFlyer: {
    label: "Ticketed Show Flyer",
    recommendedSize: "1080 × 1350 px",
    aspectLabel: "4:5 Portrait",
    maxRecommendedKb: 350,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 800,
    minHeight: 1000,
    targetRatio: 4 / 5,
    ratioTolerance: 0.18,
    safeZoneTip: "Instagram portrait size (4:5). Leave top-left clear for the tier badge.",
  },
  contestantPortrait: {
    label: "Contestant Portrait",
    recommendedSize: "900 × 1200 px",
    aspectLabel: "3:4 Portrait",
    maxRecommendedKb: 250,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 600,
    minHeight: 800,
    targetRatio: 3 / 4,
    ratioTolerance: 0.18,
    safeZoneTip: "Leave ~10% headroom at the top; cards crop from the top edge.",
  },
  orgLogo: {
    label: "Organiser / Partner Logo",
    recommendedSize: "512 × 512 px",
    aspectLabel: "1:1 Square",
    maxRecommendedKb: 150,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 256,
    minHeight: 256,
    targetRatio: 1,
    ratioTolerance: 0.18,
    safeZoneTip: "Center the emblem with ~12% padding so rounded corners never clip it.",
  },
  galleryPhoto: {
    label: "Gallery Photo",
    recommendedSize: "1600 × 1067 px or 1080 × 1350 px",
    aspectLabel: "3:2 or 4:5",
    maxRecommendedKb: 400,
    maxHardBytes: HARD_MAX_BYTES,
    minWidth: 800,
    minHeight: 600,
    safeZoneTip: "Export as WebP or compressed JPG for fast mobile gallery browsing.",
  },
};

export interface ImageInspectionResult {
  width: number;
  height: number;
  sizeKb: number;
  blockedReason: string | null;
  warnings: string[];
}

function describeOrientation(width: number, height: number): string {
  const ratio = width / height;
  if (Math.abs(ratio - 1) <= 0.08) return "square (1:1)";
  return ratio > 1 ? "landscape" : "portrait";
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Measures an image file in the browser against TekVotes' Media Asset Size Guide.
 * Hard-blocks non-image or >5 MB files; emits non-blocking warnings for aspect mismatch,
 * low resolution, or heavy mobile file weights.
 */
export async function inspectImageFile(
  file: File,
  kind: ImageAssetKind
): Promise<ImageInspectionResult> {
  const spec = IMAGE_SPECS[kind];
  const sizeKb = Math.round(file.size / 1024);

  if (!file.type.startsWith("image/")) {
    return {
      width: 0,
      height: 0,
      sizeKb,
      blockedReason: "Please select a valid image file (JPG, PNG, or WebP).",
      warnings: [],
    };
  }

  if (file.size > spec.maxHardBytes) {
    return {
      width: 0,
      height: 0,
      sizeKb,
      blockedReason: `File is ${formatSize(file.size)} — maximum upload limit is 5 MB. Compress to JPG/WebP under ${spec.maxRecommendedKb} KB before uploading.`,
      warnings: [],
    };
  }

  const dims = await new Promise<{ width: number; height: number } | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const result = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(result);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });

  if (!dims || dims.width === 0 || dims.height === 0) {
    return {
      width: 0,
      height: 0,
      sizeKb,
      blockedReason: null,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  const ratio = dims.width / dims.height;

  if (spec.targetRatio && spec.ratioTolerance) {
    if (Math.abs(ratio - spec.targetRatio) > spec.ratioTolerance) {
      warnings.push(
        `Detected ${dims.width}×${dims.height} px (${describeOrientation(dims.width, dims.height)}). ${spec.label} expects ${spec.aspectLabel} (${spec.recommendedSize}) — edges may crop.`
      );
    }
  }

  if (dims.width < spec.minWidth || dims.height < spec.minHeight) {
    warnings.push(
      `Low resolution (${dims.width}×${dims.height} px). Recommended minimum is ${spec.minWidth}×${spec.minHeight} px so it stays sharp on Retina phones.`
    );
  }

  if (sizeKb > spec.maxRecommendedKb * 2) {
    warnings.push(
      `Large file (${formatSize(file.size)}). Aim for under ${spec.maxRecommendedKb} KB (WebP/JPG) for fast loading on Ghanaian mobile networks.`
    );
  }

  return {
    width: dims.width,
    height: dims.height,
    sizeKb,
    blockedReason: null,
    warnings,
  };
}
