import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { COOKIE_NAME, DEFAULT_STUDENT_USER, verifyToken } from "@/lib/auth";

const DEFAULT_TARGET_URL = "https://www.gov.uk/book-driving-test";
const ALLOWED_TICKET_ROLES = new Set(["OWNER", "EDITOR", "VIEWER"]);

function getStreamTicketSecret() {
  const secret =
    process.env.STREAM_TICKET_SECRET ||
    process.env.JWT_SECRET ||
    "student-portal-local-fallback-secret";
  return new TextEncoder().encode(secret);
}

/**
 * Generates a cryptographically secure random identifier with a readable prefix.
 */
export function generateSecureId(prefix) {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

/**
 * Generates a 256-bit cryptographically random share token and its SHA-256 hash.
 * Only `tokenHash` and `tokenHint` are ever stored in MongoDB.
 */
export function generateShareToken() {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashShareToken(rawToken);
  const tokenHint = rawToken.slice(0, 6);
  return { rawToken, tokenHash, tokenHint };
}

export function hashShareToken(rawToken) {
  return crypto
    .createHash("sha256")
    .update(String(rawToken || ""))
    .digest("hex");
}

export function timingSafeHashEqual(hashA, hashB) {
  if (typeof hashA !== "string" || typeof hashB !== "string") return false;
  const bufA = Buffer.from(hashA, "hex");
  const bufB = Buffer.from(hashB, "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs a short-lived (5 minute) stream ticket used by the frontend to authenticate
 * directly with the VPS Browser Worker WebSocket without exposing DB tokens.
 */
export async function signStreamTicket({
  sessionId,
  participantId,
  userId = null,
  role,
  displayName = "User",
}) {
  if (!ALLOWED_TICKET_ROLES.has(role)) {
    throw new Error("Invalid stream ticket role");
  }

  return await new SignJWT({
    sid: sessionId,
    pid: participantId,
    uid: userId ? String(userId) : null,
    role,
    name: String(displayName || "User").slice(0, 80),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(getStreamTicketSecret());
}

export async function verifyStreamTicket(ticket) {
  if (!ticket || typeof ticket !== "string") return null;
  try {
    const { payload } = await jwtVerify(ticket, getStreamTicketSecret());
    if (!payload?.sid || !payload?.pid) return null;
    if (!ALLOWED_TICKET_ROLES.has(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Strictly requires a signed-in user cookie (rejects unauthenticated requests
 * and rejects the unauthenticated DEFAULT_STUDENT_USER fallback).
 */
export async function requireAuthUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const user = await verifyToken(token);
  if (!user || !user.userId) return null;
  if (String(user.userId) === DEFAULT_STUDENT_USER.userId) return null;

  return user;
}

/**
 * Validates that the requested URL is HTTPS and matches an allowed government domain.
 */
export function resolveAuthorizedTargetUrl(requestedUrl) {
  const configuredDefault = process.env.TARGET_PORTAL_URL || DEFAULT_TARGET_URL;
  const raw =
    typeof requestedUrl === "string" && requestedUrl.trim()
      ? requestedUrl.trim()
      : configuredDefault;

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { valid: false, error: "Invalid target URL format." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS target URLs are permitted." };
  }

  const allowedDomains = (process.env.ALLOWED_BROWSER_DOMAINS || "gov.uk")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  const hostname = parsed.hostname.toLowerCase();
  const isAllowed = allowedDomains.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );

  if (!isAllowed) {
    return {
      valid: false,
      error: `Domain "${hostname}" is not in the authorized target allowlist.`,
    };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Extracts client IP for rate limiting.
 */
export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "127.0.0.1";
}

/**
 * In-memory sliding-window rate limiter with automatic stale bucket cleanup.
 */
function getRateLimitStore() {
  if (!globalThis.__portalRateLimitStore) {
    globalThis.__portalRateLimitStore = {
      buckets: new Map(),
      lastCleanup: Date.now(),
    };
  }
  return globalThis.__portalRateLimitStore;
}

export function checkRateLimit({ key, limit = 20, windowMs = 60_000 }) {
  const store = getRateLimitStore();
  const now = Date.now();

  if (now - store.lastCleanup > 60_000) {
    for (const [bucketKey, timestamps] of store.buckets.entries()) {
      const recent = timestamps.filter((t) => now - t < windowMs);
      if (recent.length === 0) {
        store.buckets.delete(bucketKey);
      } else {
        store.buckets.set(bucketKey, recent);
      }
    }
    store.lastCleanup = now;
  }

  const existing = store.buckets.get(key) || [];
  const active = existing.filter((t) => now - t < windowMs);

  if (active.length >= limit) {
    const oldest = active[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - oldest)) / 1000),
    );
    store.buckets.set(key, active);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  active.push(now);
  store.buckets.set(key, active);
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSec: 0,
  };
}