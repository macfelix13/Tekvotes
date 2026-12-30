import { NextRequest, NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import { getContestantTracker, getPublicEvent } from "@/lib/public-events";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getCanonicalAppOrigin, isAllowedMediaFetchUrl } from "@/lib/security";

export const runtime = "nodejs";

const OG_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

async function fetchImageDataUri(url: string | null | undefined): Promise<string | null> {
  if (!url || !isAllowedMediaFetchUrl(url)) return null;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      redirect: "error",
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.includes("jpeg") && !ct.includes("jpg") && !ct.includes("png") && !ct.includes("gif")) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 4 * 1024 * 1024) return null;
    const mime = ct.split(";")[0] || "image/jpeg";
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "TV"
  );
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`og:ip:${ip}`, 180, 60);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const type = (req.nextUrl.searchParams.get("type") ?? "event").trim().toLowerCase();
  const eventSlug = (req.nextUrl.searchParams.get("event") ?? "").trim();
  const code = (req.nextUrl.searchParams.get("code") ?? "").trim();

  if (!eventSlug) {
    return NextResponse.json(
      { error: "MISSING_EVENT", message: "Query parameter event is required." },
      { status: 400 }
    );
  }

  const origin = getCanonicalAppOrigin(req);
  const displayDomain = origin.replace(/^https?:\/\//, "");

  if (type === "contestant" && code) {
    const tracker = await getContestantTracker(eventSlug, code);
    if (!tracker) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "Contestant not found." },
        { status: 404 }
      );
    }

    const { event, category, contestant } = tracker;
    const photoDataUri = await fetchImageDataUri(contestant.photoUrl);
    const unitPriceGhs = (category.unitPriceMinor / 100).toFixed(2);
    const nameSize = contestant.name.length > 22 ? 44 : contestant.name.length > 15 ? 52 : 58;

    const img = new ImageResponse(
      (
        <div
          style={{
            width: "1200px",
            height: "630px",
            display: "flex",
            backgroundColor: "#0E1022",
            padding: "28px",
            fontFamily: "sans-serif",
            color: "#FFFFFF",
          }}
        >
          <div
            style={{
              display: "flex",
              flex: 1,
              borderRadius: "24px",
              border: "2px solid rgba(234, 179, 56, 0.45)",
              backgroundColor: "#14172B",
              padding: "32px",
              gap: "36px",
              alignItems: "center",
            }}
          >
            {/* Left Portrait (360 x 510) */}
            <div
              style={{
                display: "flex",
                width: "360px",
                height: "510px",
                borderRadius: "20px",
                overflow: "hidden",
                border: "2px solid rgba(234, 179, 56, 0.4)",
                backgroundColor: "#1D213B",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {photoDataUri ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={photoDataUri}
                  alt={contestant.name}
                  style={{
                    width: "360px",
                    height: "510px",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    fontSize: "108px",
                    fontWeight: 800,
                    color: "#EAB338",
                  }}
                >
                  {initialsOf(contestant.name)}
                </div>
              )}
            </div>

            {/* Right Info Column */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                flex: 1,
                height: "510px",
              }}
            >
              {/* Top Row: Event + TekVotes Brand */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    padding: "8px 16px",
                    borderRadius: "999px",
                    backgroundColor: "rgba(46, 38, 158, 0.45)",
                    border: "1px solid rgba(165, 160, 255, 0.35)",
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "#E5E7FF",
                  }}
                >
                  {truncateText(event.name, 34)}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    backgroundColor: "#0E1022",
                    border: "1px solid rgba(234, 179, 56, 0.45)",
                    borderRadius: "12px",
                    padding: "8px 16px",
                  }}
                >
                  <div
                    style={{
                      width: "10px",
                      height: "10px",
                      borderRadius: "999px",
                      backgroundColor: "#EAB338",
                    }}
                  />
                  <span style={{ fontSize: "20px", fontWeight: 800 }}>
                    Tek<span style={{ color: "#EAB338" }}>Votes</span>
                  </span>
                </div>
              </div>

              {/* Middle: Category + Name + Vote Code */}
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <span
                  style={{
                    fontSize: "20px",
                    fontWeight: 700,
                    color: "#EAB338",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                  }}
                >
                  {truncateText(category.name, 38)}
                </span>

                <div
                  style={{
                    fontSize: `${nameSize}px`,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    color: "#FFFFFF",
                  }}
                >
                  {truncateText(contestant.name, 32)}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "6px" }}>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      backgroundColor: "#EAB338",
                      color: "#11131C",
                      borderRadius: "16px",
                      padding: "12px 24px",
                    }}
                  >
                    <span style={{ fontSize: "13px", fontWeight: 800, letterSpacing: "0.08em" }}>
                      VOTE CODE
                    </span>
                    <span style={{ fontSize: "34px", fontWeight: 900 }}>
                      {contestant.code}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      backgroundColor: "#0E1022",
                      border: "1px solid rgba(255,255,255,0.16)",
                      borderRadius: "16px",
                      padding: "12px 22px",
                    }}
                  >
                    <span style={{ fontSize: "13px", fontWeight: 700, color: "#9DA3B4" }}>
                      PER VOTE
                    </span>
                    <span style={{ fontSize: "30px", fontWeight: 800, color: "#FFFFFF" }}>
                      GHS {unitPriceGhs}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom CTA Footer */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: "16px",
                  borderTop: "1px solid rgba(255,255,255,0.12)",
                  fontSize: "18px",
                  color: "#C9CBD6",
                }}
              >
                <span>Pay via MTN MoMo · Telecel · AT · Visa / Mastercard</span>
                <span style={{ fontWeight: 700, color: "#EAB338" }}>{displayDomain}</span>
              </div>
            </div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers: OG_CACHE_HEADERS }
    );
    return img;
  }

  // Event / Ticket / Nominate card
  const event = await getPublicEvent(eventSlug);
  if (!event) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Event not found." },
      { status: 404 }
    );
  }

  const imageUrl =
    type === "ticket"
      ? event.ticketFlyerUrl || event.bannerUrl
      : event.bannerUrl || event.ticketFlyerUrl;
  const mediaDataUri = await fetchImageDataUri(imageUrl);

  const badgeText =
    type === "ticket"
      ? "OFFICIAL EVENT TICKETS"
      : type === "nominate"
      ? "PUBLIC NOMINATIONS OPEN"
      : event.votingOpen
      ? "VOTING LIVE NOW"
      : "TEKVOTES COMPETITION";

  const minTierMinor =
    event.ticketTiers.length > 0
      ? Math.min(...event.ticketTiers.map((t) => t.priceMinor))
      : null;

  const subline =
    type === "ticket" && minTierMinor != null
      ? `Passes starting from GHS ${(minTierMinor / 100).toFixed(2)} · Instant QR Gate Pass`
      : type === "nominate"
      ? `Hosted by ${event.organizerName} · Submit a verified nominee online`
      : `Hosted by ${event.organizerName} · Verified MoMo, Card & USSD Voting`;

  const img = new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          backgroundColor: "#0E1022",
          padding: "28px",
          fontFamily: "sans-serif",
          color: "#FFFFFF",
        }}
      >
        <div
          style={{
            display: "flex",
            flex: 1,
            borderRadius: "24px",
            border: "2px solid rgba(234, 179, 56, 0.4)",
            backgroundColor: "#14172B",
            padding: "32px",
            gap: "32px",
            alignItems: "center",
          }}
        >
          {mediaDataUri ? (
            <div
              style={{
                display: "flex",
                width: "420px",
                height: "510px",
                borderRadius: "18px",
                overflow: "hidden",
                border: "1px solid rgba(255,255,255,0.16)",
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaDataUri}
                alt={event.name}
                style={{ width: "420px", height: "510px", objectFit: "cover" }}
              />
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              flex: 1,
              height: "510px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div
                style={{
                  display: "flex",
                  padding: "8px 18px",
                  borderRadius: "999px",
                  backgroundColor: "#EAB338",
                  color: "#11131C",
                  fontSize: "16px",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                }}
              >
                {badgeText}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  backgroundColor: "#0E1022",
                  border: "1px solid rgba(234, 179, 56, 0.45)",
                  borderRadius: "12px",
                  padding: "8px 16px",
                }}
              >
                <span style={{ fontSize: "20px", fontWeight: 800 }}>
                  Tek<span style={{ color: "#EAB338" }}>Votes</span>
                </span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ fontSize: "48px", fontWeight: 800, lineHeight: 1.1 }}>
                {truncateText(event.name, 48)}
              </div>
              <div style={{ fontSize: "22px", color: "#C9CBD6", lineHeight: 1.35 }}>
                {truncateText(subline, 95)}
              </div>
              {event.venue ? (
                <div style={{ fontSize: "18px", color: "#EAB338", fontWeight: 700 }}>
                  Venue: {truncateText(event.venue, 50)}
                </div>
              ) : null}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "16px",
                borderTop: "1px solid rgba(255,255,255,0.12)",
                fontSize: "18px",
                color: "#C9CBD6",
              }}
            >
              <span>Powered by TekVotes Ghana</span>
              <span style={{ fontWeight: 700, color: "#EAB338" }}>{displayDomain}</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS }
  );
  return img;
}
