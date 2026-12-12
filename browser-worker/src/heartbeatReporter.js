import { config } from "./config.js";

export async function sendHeartbeatPayload(sessionsPayload) {
  if (!Array.isArray(sessionsPayload) || sessionsPayload.length === 0) {
    return;
  }

  const endpoint = `${config.nextjsInternalUrl}/api/internal/worker/heartbeat`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-worker-secret": config.workerSecret,
      },
      body: JSON.stringify({
        workerId: config.workerId,
        sessions: sessionsPayload,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.warn(`[Heartbeat] Next.js returned HTTP ${response.status}`);
    }
  } catch (error) {
    console.warn(`[Heartbeat] Failed to reach Next.js: ${error.message}`);
  }
}
