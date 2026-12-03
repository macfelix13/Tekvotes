import { NextRequest, NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import * as QRCode from "qrcode";
import { getContestantTracker } from "@/lib/public-events";

export const runtime = "nodejs";

function resolveOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  const fwdHost = req.headers.get("x-forwarded-host");
  const fwdProto = req.headers.get("x-forwarded-proto");
  if (fwdHost) return `${fwdProto || "https"}://${fwdHost}`.replace(/\/$/, "");
  return (req.nextUrl.origin || "https://tekvotes-macfelix13.vercel.app").replace(/\/$/, "");
}

async function fetchImageDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    // Satori ImageResponse supports PNG, JPEG, and GIF reliably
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
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export async function GET(req: NextRequest) {
  const eventSlug = (req.nextUrl.searchParams.get("event") ?? "").trim();
  const code = (req.nextUrl.searchParams.get("code") ?? "").trim();
  const download = req.nextUrl.searchParams.get("download") === "1";

  if (!eventSlug || !code) {
    return NextResponse.json(
      { error: "MISSING_PARAMS", message: "Both event and code query parameters are required." },
      { status: 400 }
    );
  }

  const tracker = await getContestantTracker(eventSlug, code);
  if (!tracker) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Contestant not found for this competition." },
      { status: 404 }
    );
  }

  const { event, category, contestant } = tracker;
  const origin = resolveOrigin(req);
  const voteUrl = `${origin}/competitions/${event.slug}?code=${encodeURIComponent(contestant.code)}`;
  const displayDomain = origin.replace(/^https?:\/\//, "");
  const unitPriceGhs = (category.unitPriceMinor / 100).toFixed(2);
  const nameFontSize = contestant.name.length > 22 ? 44 : contestant.name.length > 15 ? 52 : 60;

  const [photoDataUri, qrDataUri] = await Promise.all([
    fetchImageDataUri(contestant.photoUrl),
    QRCode.toDataURL(voteUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 220,
      color: {
        dark: "#11131C",
        light: "#FFFFFF",
      },
    }),
  ]);

  const img = new ImageResponse(
    (
      <div
        style={{
          width: "1080px",
          height: "1350px",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#11131C",
          padding: "36px",
          fontFamily: "sans-serif",
          color: "#FFFFFF",
        }}
      >
        {/* Outer Gold-Hairline Dossier Frame */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            borderRadius: "28px",
            border: "2px solid rgba(234, 179, 56, 0.45)",
            backgroundColor: "#161926",
            overflow: "hidden",
          }}
        >
          {/* Top Event Header Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "24px 36px",
              borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", maxWidth: "690px" }}>
              <span
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  color: "#FFFFFF",
                  letterSpacing: "-0.02em",
                }}
              >
                {event.name}
              </span>
              <span style={{ fontSize: "17px", color: "#C9CBD6", marginTop: "4px" }}>
                Hosted by {event.organizerName}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                backgroundColor: "#11131C",
                border: "1px solid rgba(234, 179, 56, 0.45)",
                borderRadius: "14px",
                padding: "10px 18px",
              }}
            >
              <div
                style={{
                  width: "12px",
                  height: "12px",
                  borderRadius: "999px",
                  backgroundColor: "#EAB338",
                }}
              />
              <span style={{ fontSize: "20px", fontWeight: 800, color: "#FFFFFF" }}>
                Tek<span style={{ color: "#EAB338" }}>Votes</span>
              </span>
            </div>
          </div>

          {/* Center Hero Split: 3:4 Portrait on Left + Editorial Details on Right */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "36px",
              padding: "36px",
              flex: 1,
            }}
          >
            {/* Exact 3:4 Portrait Frame (510 x 680) */}
            <div
              style={{
                display: "flex",
                width: "510px",
                height: "680px",
                borderRadius: "24px",
                overflow: "hidden",
                backgroundColor: "#11131C",
                border: "2px solid rgba(234, 179, 56, 0.35)",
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
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "top",
                  }}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "210px",
                    height: "210px",
                    borderRadius: "999px",
                    backgroundColor: "#2E269E",
                    color: "#EAB338",
                    fontSize: "82px",
                    fontWeight: 800,
                  }}
                >
                  {initialsOf(contestant.name)}
                </div>
              )}
            </div>

            {/* Right Editorial Callout Column */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "flex-start",
                flex: 1,
                gap: "18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  backgroundColor: "#2E269E",
                  color: "#FFFFFF",
                  fontSize: "18px",
                  fontWeight: 700,
                  padding: "9px 18px",
                  borderRadius: "10px",
                }}
              >
                {category.name}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span
                  style={{
                    fontSize: "19px",
                    fontWeight: 800,
                    color: "#EAB338",
                    letterSpacing: "0.16em",
                  }}
                >
                  VOTE FOR
                </span>
                <span
                  style={{
                    fontSize: `${nameFontSize}px`,
                    fontWeight: 800,
                    color: "#FFFFFF",
                    letterSpacing: "-0.025em",
                    lineHeight: 1.06,
                  }}
                >
                  {contestant.name}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  backgroundColor: "#11131C",
                  border: "2px solid #EAB338",
                  borderRadius: "16px",
                  padding: "16px 24px",
                  width: "100%",
                  gap: "4px",
                }}
              >
                <span
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#C9CBD6",
                    letterSpacing: "0.12em",
                  }}
                >
                  VOTING CODE
                </span>
                <span
                  style={{
                    fontSize: "42px",
                    fontWeight: 800,
                    fontFamily: "monospace",
                    color: "#EAB338",
                  }}
                >
                  {contestant.code}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  paddingTop: "6px",
                  borderTop: "1px solid rgba(255, 255, 255, 0.14)",
                  width: "100%",
                }}
              >
                <span style={{ fontSize: "24px", fontWeight: 800, color: "#FFFFFF" }}>
                  GHS {unitPriceGhs} / vote
                </span>
                <span style={{ fontSize: "17px", color: "#C9CBD6", lineHeight: 1.4 }}>
                  Pay via MTN MoMo, Telecel Cash, AT Money, or Visa/Mastercard
                </span>
              </div>
            </div>
          </div>

          {/* Warm Archival Stone Footer Strip with QR Code */}
          <div
            style={{
              marginTop: "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "24px",
              backgroundColor: "#F7F6F2",
              color: "#11131C",
              padding: "24px 36px",
              borderTop: "3px solid #EAB338",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "24px", flex: 1 }}>
              <div
                style={{
                  display: "flex",
                  padding: "10px",
                  borderRadius: "16px",
                  backgroundColor: "#FFFFFF",
                  border: "2px solid #E2E0D8",
                  flexShrink: 0,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUri} alt="Vote QR code" width={156} height={156} />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", flex: 1 }}>
                <span
                  style={{
                    fontSize: "18px",
                    fontWeight: 800,
                    color: "#2E269E",
                    letterSpacing: "0.06em",
                  }}
                >
                  SCAN QR CODE OR VOTE ONLINE
                </span>
                <span style={{ fontSize: "18px", color: "#11131C", fontWeight: 700 }}>
                  {displayDomain}/competitions/{event.slug}
                </span>
                <span style={{ fontSize: "16px", color: "#0D8A5B", fontWeight: 700 }}>
                  Instant TV-... audit receipt issued after every confirmed vote
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
    }
  );

  const safeSlug = contestant.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  img.headers.set("Cache-Control", "public, max-age=300, s-maxage=3600");
  if (download) {
    img.headers.set(
      "Content-Disposition",
      `attachment; filename="vote-${contestant.code}-${safeSlug || "contestant"}.png"`
    );
  }
  return img;
}
