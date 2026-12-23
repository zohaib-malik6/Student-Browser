import { getWorkerHttpUrl } from "@/lib/workerClient";

function getWorkerSecret() {
  const configured = (process.env.BROWSER_WORKER_SECRET || "").trim();
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production") {
    return "local-dev-browser-worker-shared-secret";
  }
  return "";
}

export async function getWorkerHealth({ timeoutMs = 4000 } = {}) {
  const baseUrl = getWorkerHttpUrl();
  const checkedAt = new Date().toISOString();

  try {
    const response = await fetch(`${baseUrl}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        reachable: false,
        ok: false,
        url: baseUrl,
        workerId: "",
        activeSessions: 0,
        maxConcurrentSessions: 0,
        browserConnected: false,
        proxyConfigured: false,
        error: data.error || `Worker returned HTTP ${response.status}`,
        checkedAt,
      };
    }

    return {
      reachable: true,
      ok: Boolean(data.ok),
      url: baseUrl,
      workerId: String(data.workerId || ""),
      activeSessions: Number(data.activeSessions) || 0,
      maxConcurrentSessions: Number(data.maxConcurrentSessions) || 0,
      browserConnected: Boolean(data.browserConnected),
      proxyConfigured: Boolean(data.proxyConfigured),
      error: null,
      checkedAt,
    };
  } catch (error) {
    return {
      reachable: false,
      ok: false,
      url: baseUrl,
      workerId: "",
      activeSessions: 0,
      maxConcurrentSessions: 0,
      browserConnected: false,
      proxyConfigured: false,
      error: error?.message || "Unable to reach browser worker.",
      checkedAt,
    };
  }
}

export async function stopWorkerSessionAdmin(
  sessionId,
  { timeoutMs = 8000 } = {}
) {
  const secret = getWorkerSecret();
  if (!secret) {
    return {
      reachable: false,
      ok: false,
      alreadyStopped: false,
      error: "BROWSER_WORKER_SECRET is not configured on the server.",
    };
  }

  const baseUrl = getWorkerHttpUrl();
  const url = `${baseUrl}/internal/sessions/${encodeURIComponent(sessionId)}/stop`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-worker-secret": secret,
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        reachable: true,
        ok: false,
        alreadyStopped: false,
        status: response.status,
        error: data.error || `Worker returned HTTP ${response.status}`,
      };
    }

    return {
      reachable: true,
      ok: true,
      alreadyStopped: Boolean(data.alreadyStopped),
      error: null,
    };
  } catch (error) {
    return {
      reachable: false,
      ok: false,
      alreadyStopped: false,
      error: error?.message || "Unable to reach browser worker.",
    };
  }
}

export async function kickWorkerParticipantAdmin(
  sessionId,
  participantId,
  { timeoutMs = 6000 } = {}
) {
  const secret = getWorkerSecret();
  if (!secret) {
    return {
      reachable: false,
      ok: false,
      kicked: 0,
      error: "BROWSER_WORKER_SECRET is not configured on the server.",
    };
  }

  const baseUrl = getWorkerHttpUrl();
  const url = `${baseUrl}/internal/sessions/${encodeURIComponent(sessionId)}/kick`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-worker-secret": secret,
      },
      body: JSON.stringify({ participantId }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        reachable: true,
        ok: false,
        kicked: 0,
        status: response.status,
        error: data.error || `Worker returned HTTP ${response.status}`,
      };
    }

    return {
      reachable: true,
      ok: true,
      kicked: Number(data.kicked) || 0,
      error: null,
    };
  } catch (error) {
    return {
      reachable: false,
      ok: false,
      kicked: 0,
      error: error?.message || "Unable to reach browser worker.",
    };
  }
}