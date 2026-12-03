import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { NextRequest } from "next/server";

const DEFAULT_PROD_ORIGIN = "https://tekvotes-macfelix13.vercel.app";

const WEAK_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "password123",
  "qwerty123",
  "admin123",
  "welcome1",
  "tekvotes1",
  "abc12345",
]);

let warnedFallbackEncKey = false;

/**
 * Returns the canonical public origin for auth links, QR codes, and payment callbacks.
 * Never trusts raw client-supplied X-Forwarded-Host headers in production.
 */
export function getCanonicalAppOrigin(req?: NextRequest): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV === "production") {
    return DEFAULT_PROD_ORIGIN;
  }

  return (req?.nextUrl.origin || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Normalizes in-app relative redirects while blocking open redirects (//, backslashes, schemes).
 */
export function sanitizeRelativeRedirect(
  raw: string | null | undefined,
  fallback = "/org"
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Validates that a user-provided URL uses a safe web scheme (blocking javascript:, data:, vbscript:).
 */
export function isSafeHttpUrl(
  url: string,
  opts?: { allowHttp?: boolean; allowRelative?: boolean }
): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;

  if (opts?.allowRelative && trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return !trimmed.includes("\\") && !/[\r\n\0]/.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return true;
    if (opts?.allowHttp && parsed.protocol === "http:") return true;
    return false;
  } catch {
    return false;
  }
}

function isIpLiteralOrPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".localhost")
  ) {
    return true;
  }
  // Reject IPv4 literals and bracketed IPv6 literals
  if (/^[0-9.]+$/.test(lower) || lower.includes(":")) {
    return true;
  }
  return false;
}

/**
 * Strict SSRF allowlist for server-side media fetches (e.g. poster rendering).
 */
export function isAllowedMediaFetchUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (isIpLiteralOrPrivateHost(parsed.hostname)) return false;

  const allowedHosts = new Set<string>(["res.cloudinary.com"]);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseUrl) {
    try {
      allowedHosts.add(new URL(supabaseUrl).hostname.toLowerCase());
    } catch {
      // ignore invalid env URL
    }
  }

  const canonicalOrigin = getCanonicalAppOrigin();
  try {
    allowedHosts.add(new URL(canonicalOrigin).hostname.toLowerCase());
  } catch {
    // ignore invalid origin
  }

  return allowedHosts.has(parsed.hostname.toLowerCase());
}

/**
 * Escapes LIKE/ILIKE wildcards (%, _, \) so user input matches literally.
 */
export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Enforces baseline password complexity for new organiser/invited accounts.
 * Returns null if valid, or a clear error message if weak.
 */
export function validateStrongPassword(password: string): string | null {
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (password.length > 128) {
    return "Password must be 128 characters or fewer.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    return "Please choose a stronger, less common password.";
  }
  return null;
}

function getEncryptionKey(): Buffer {
  const dedicated = process.env.DATA_ENCRYPTION_KEY?.trim();
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const master = dedicated || fallback;

  if (!master) {
    throw new Error("DATA_ENCRYPTION_KEY is not configured");
  }

  if (!dedicated && !warnedFallbackEncKey) {
    warnedFallbackEncKey = true;
    console.warn(
      "DATA_ENCRYPTION_KEY is not set; using HKDF-derived fallback key from SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const derived = hkdfSync(
    "sha256",
    Buffer.from(master, "utf8"),
    Buffer.from("tekvotes-salt-v1", "utf8"),
    Buffer.from("tekvotes:sensitive-data:v1", "utf8"),
    32
  );
  return Buffer.from(derived);
}

/**
 * Encrypts sensitive strings (payout accounts, stored gate PINs) using AES-256-GCM.
 */
export function encryptSensitive(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

/**
 * Decrypts AES-256-GCM payloads created by encryptSensitive(). Returns null on mismatch/tamper.
 */
export function decryptSensitive(payload: string | null | undefined): string | null {
  if (!payload || !payload.startsWith("v1:")) return null;
  const parts = payload.split(":");
  if (parts.length !== 4) return null;

  try {
    const [, ivB64, tagB64, ctB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const ct = Buffer.from(ctB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * One-way scrypt password/PIN hashing with 16-byte random salt.
 */
export function hashSecretScrypt(secret: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(secret, salt, 32).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

/**
 * Constant-time verification of scrypt hashes created by hashSecretScrypt().
 */
export function verifySecretScrypt(
  secret: string,
  stored: string | null | undefined
): boolean {
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const actual = scryptSync(secret, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison helper.
 */
export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
