const DEFAULT_WORKER_HTTP_URL = "http://127.0.0.1:4100";
const DEFAULT_WORKER_WS_URL = "ws://127.0.0.1:4100";

export function getWorkerHttpUrl() {
  return (process.env.BROWSER_WORKER_URL || DEFAULT_WORKER_HTTP_URL).replace(
    /\/+$/,
    "",
  );
}

export function getPublicWorkerWsUrl() {
  if (process.env.NEXT_PUBLIC_BROWSER_WORKER_WS_URL) {
    return process.env.NEXT_PUBLIC_BROWSER_WORKER_WS_URL.replace(/\/+$/, "");
  }
  const httpUrl = getWorkerHttpUrl();
  if (httpUrl.startsWith("https://")) {
    return httpUrl.replace(/^https:\/\//, "wss://");
  }
  if (httpUrl.startsWith("http://")) {
    return httpUrl.replace(/^http:\/\//, "ws://");
  }
  return DEFAULT_WORKER_WS_URL;
}

function getWorkerSecret() {
  return (
    process.env.BROWSER_WORKER_SECRET ||
    "local-dev-browser-worker-shared-secret"
  );
}

async function callWorker(
  path,
  { method = "POST", body = null, timeoutMs = 15000 } = {},
) {
  const url = `${getWorkerHttpUrl()}${path}`;
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-worker-secret": getWorkerSecret(),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      data.error || `Browser worker returned HTTP ${response.status}`,
    );
    err.status = response.status;
    err.code = data.code || "WORKER_ERROR";
    throw err;
  }

  return data;
}

export async function startWorkerSession({ sessionId, targetUrl, expiresAt }) {
  return await callWorker("/internal/sessions/start", {
    method: "POST",
    body: {
      sessionId,
      targetUrl,
      expiresAt:
        expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
    },
    timeoutMs: 25000,
  });
}

export async function stopWorkerSession(sessionId) {
  return await callWorker(
    `/internal/sessions/${encodeURIComponent(sessionId)}/stop`,
    {
      method: "POST",
      timeoutMs: 10000,
    },
  );
}

export async function getWorkerSessionStatus(sessionId) {
  return await callWorker(
    `/internal/sessions/${encodeURIComponent(sessionId)}/status`,
    {
      method: "GET",
      timeoutMs: 8000,
    },
  );
}

export async function kickWorkerParticipant(sessionId, participantId) {
  return await callWorker(
    `/internal/sessions/${encodeURIComponent(sessionId)}/kick`,
    {
      method: "POST",
      body: { participantId },
      timeoutMs: 8000,
    },
  );
}
