export interface GoogleMapsConfig {
  embedUrl: string;
  directionsUrl: string;
  hasExactPin: boolean;
}

const COORD_PAIR_RE = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

function extractCoordsFromGoogleMapsUrl(rawUrl: string): string | null {
  // Matches @lat,lng in Google Maps place URLs
  const atMatch = rawUrl.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (atMatch) return `${atMatch[1]},${atMatch[2]}`;

  // Matches !3dLAT!4dLNG in Google Maps data params
  const bangMatch = rawUrl.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (bangMatch) return `${bangMatch[1]},${bangMatch[2]}`;

  try {
    const u = new URL(rawUrl);
    const q = u.searchParams.get("q") || u.searchParams.get("ll") || u.searchParams.get("query");
    if (q) {
      const m = q.match(COORD_PAIR_RE);
      if (m) return `${m[1]},${m[2]}`;
    }
  } catch {
    // Ignore parse errors
  }

  return null;
}

export function isValidMapInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (COORD_PAIR_RE.test(trimmed)) return true;
  try {
    const u = new URL(trimmed);
    return (
      u.protocol === "https:" &&
      (u.hostname === "maps.google.com" ||
        u.hostname === "www.google.com" ||
        u.hostname === "google.com" ||
        u.hostname === "maps.app.goo.gl" ||
        u.hostname === "goo.gl")
    );
  } catch {
    return false;
  }
}

export function resolveGoogleMapsConfig(params: {
  venue?: string | null;
  venueMapUrl?: string | null;
}): GoogleMapsConfig | null {
  const venue = params.venue?.trim() || "";
  const mapInput = params.venueMapUrl?.trim() || "";

  if (!venue && !mapInput) return null;

  if (mapInput) {
    const directCoords = mapInput.match(COORD_PAIR_RE);
    if (directCoords) {
      const coords = `${directCoords[1]},${directCoords[2]}`;
      return {
        embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(coords)}&z=15&output=embed`,
        directionsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`,
        hasExactPin: true,
      };
    }

    const extractedCoords = extractCoordsFromGoogleMapsUrl(mapInput);
    if (extractedCoords) {
      return {
        embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(extractedCoords)}&z=15&output=embed`,
        directionsUrl: isValidMapInput(mapInput)
          ? mapInput
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(extractedCoords)}`,
        hasExactPin: true,
      };
    }

    // Short link (e.g. maps.app.goo.gl) or place URL without inline coords:
    // Use the exact Google Maps link for Directions, and venue (or link query) for the embed.
    const embedQuery = venue || mapInput;
    return {
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(embedQuery)}&z=15&output=embed`,
      directionsUrl: isValidMapInput(mapInput)
        ? mapInput
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(embedQuery)}`,
      hasExactPin: false,
    };
  }

  return {
    embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(venue)}&z=15&output=embed`,
    directionsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`,
    hasExactPin: false,
  };
}
