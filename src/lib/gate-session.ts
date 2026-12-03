import { createHmac, timingSafeEqual } from "node:crypto";

export const GATE_COOKIE_NAME = "tv_gate_session";
const SESSION_TTL_SECONDS = 18 * 60 * 60; // 18 hours

export interface GateSessionPayload {
  scannerId: string;
  eventId: string;
  organizationId: string;
  exp: number;
}

let warnedFallbackGateSecret = false;

function getSigningSecret(): Buffer {
  const dedicated = process.env.GATE_SESSION_SECRET?.trim();
  if (dedicated) {
    return createHmac("sha256", dedicated).update("tekvotes:gate-session:v1").digest();
  }

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRole) {
    throw new Error("Server signing secret is not configured");
  }

  if (!warnedFallbackGateSecret) {
    warnedFallbackGateSecret = true;
    console.warn(
      "GATE_SESSION_SECRET is not set; using HMAC-derived fallback from SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  return createHmac("sha256", serviceRole)
    .update("tekvotes:gate-session:v1")
    .digest();
}

export function signGateSession(params: {
  scannerId: string;
  eventId: string;
  organizationId: string;
}): { cookieValue: string; maxAge: number } {
  const payload: GateSessionPayload = {
    scannerId: params.scannerId,
    eventId: params.eventId,
    organizationId: params.organizationId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return {
    cookieValue: `${encoded}.${sig}`,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function verifyGateSession(cookieValue: string | undefined | null): GateSessionPayload | null {
  if (!cookieValue || !cookieValue.includes(".")) return null;
  const [encoded, sig] = cookieValue.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as GateSessionPayload;
    if (
      !parsed?.scannerId ||
      !parsed?.eventId ||
      !parsed?.organizationId ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractTicketPassCode(raw: string): string {
  const upper = raw.trim().toUpperCase();
  const match = upper.match(/TT-[0-9A-Z]+-[0-9A-Z]+-[0-9]{2,4}/);
  if (match) return match[0];
  try {
    const url = new URL(raw.trim());
    const ref = url.searchParams.get("ref") || url.searchParams.get("code");
    if (ref) return ref.trim().toUpperCase();
  } catch {
    // Raw pass code string
  }
  return upper;
}
