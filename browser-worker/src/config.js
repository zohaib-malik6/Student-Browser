import dotenv from "dotenv";

dotenv.config();

function parsePositiveInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export const config = {
  port: parsePositiveInt(process.env.PORT, 4100),
  host: process.env.HOST || "0.0.0.0",
  workerId: process.env.WORKER_ID || "vps-worker-1",
  workerSecret:
    process.env.BROWSER_WORKER_SECRET ||
    "local-dev-browser-worker-shared-secret",
  streamTicketSecret:
    process.env.STREAM_TICKET_SECRET ||
    process.env.JWT_SECRET ||
    "student-portal-local-fallback-secret",
  nextjsInternalUrl: (
    process.env.NEXTJS_INTERNAL_URL || "http://127.0.0.1:3000"
  ).replace(/\/+$/, ""),
  allowedWsOrigins: (
    process.env.ALLOWED_WS_ORIGINS ||
    "http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  defaultTargetUrl:
    process.env.DEFAULT_TARGET_URL || "https://www.gov.uk/book-driving-test",
  allowedDomains: (
    process.env.ALLOWED_BROWSER_DOMAINS ||
    "gov.uk,driverpracticaltest.dvsa.gov.uk"
  )
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  maxConcurrentSessions: parsePositiveInt(
    process.env.MAX_CONCURRENT_SESSIONS,
    10,
  ),
  idleTimeoutMs:
    parsePositiveInt(process.env.IDLE_TIMEOUT_MINUTES, 60) * 60_000,
  heartbeatIntervalMs: parsePositiveInt(
    process.env.HEARTBEAT_INTERVAL_MS,
    15_000,
  ),
  viewportWidth: parsePositiveInt(process.env.VIEWPORT_WIDTH, 1280),
  viewportHeight: parsePositiveInt(process.env.VIEWPORT_HEIGHT, 800),
  screencastQuality: Math.min(
    90,
    Math.max(30, parsePositiveInt(process.env.SCREENCAST_QUALITY, 38)),
  ),
  proxyServer: (process.env.PROXY_SERVER || "").trim(),
  proxyUsername: (process.env.PROXY_USERNAME || "").trim(),
  proxyPassword: (process.env.PROXY_PASSWORD || "").trim(),
};

export function isAllowedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return config.allowedDomains.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}
