import crypto from "crypto";
import http from "http";
import { config } from "./config.js";
import { SessionManager } from "./sessionManager.js";
import { attachStreamGateway } from "./streamGateway.js";

function verifySecret(headerVal) {
  if (!headerVal || typeof headerVal !== "string") return false;
  const a = crypto.createHash("sha256").update(config.workerSecret).digest();
  const b = crypto.createHash("sha256").update(headerVal).digest();
  return crypto.timingSafeEqual(a, b);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req) {
  return await new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 64 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function bootstrap() {
  const sessionManager = new SessionManager();
  await sessionManager.init();

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const pathname = parsedUrl.pathname;

    if (req.method === "GET" && pathname === "/health") {
      return sendJson(res, 200, {
        ok: true,
        workerId: config.workerId,
        activeSessions: sessionManager.getActiveCount(),
        maxConcurrentSessions: config.maxConcurrentSessions,
        browserConnected: Boolean(sessionManager.browser?.isConnected()),
        proxyConfigured: Boolean(config.proxyServer),
      });
    }

    if (!pathname.startsWith("/internal/")) {
      return sendJson(res, 404, { error: "Not found" });
    }

    if (!verifySecret(req.headers["x-worker-secret"])) {
      return sendJson(res, 401, { error: "Unauthorized worker request" });
    }

    try {
      if (req.method === "POST" && pathname === "/internal/sessions/start") {
        const body = await readJsonBody(req);
        const state = await sessionManager.startSession({
          sessionId: body.sessionId,
          targetUrl: body.targetUrl,
          expiresAt: body.expiresAt,
          isMobile: Boolean(body.isMobile),
          viewport: body.viewport,
        });
        return sendJson(res, 200, state);
      }

      const stopMatch = pathname.match(/^\/internal\/sessions\/([^/]+)\/stop$/);
      if (req.method === "POST" && stopMatch) {
        const sessionId = decodeURIComponent(stopMatch[1]);
        const state = await sessionManager.terminateSession(sessionId, {
          status: "STOPPED",
          browserStatus: "CLOSED",
          statusReason: "Stopped by session owner.",
        });
        return sendJson(res, 200, {
          ok: true,
          sessionId,
          alreadyStopped: !state,
        });
      }

      const statusMatch = pathname.match(
        /^\/internal\/sessions\/([^/]+)\/status$/,
      );
      if (req.method === "GET" && statusMatch) {
        const sessionId = decodeURIComponent(statusMatch[1]);
        const entry = sessionManager.getSession(sessionId);
        if (!entry) {
          return sendJson(res, 404, { error: "Session not found on worker" });
        }
        return sendJson(res, 200, sessionManager.serializeSessionState(entry));
      }

      const kickMatch = pathname.match(/^\/internal\/sessions\/([^/]+)\/kick$/);
      if (req.method === "POST" && kickMatch) {
        const sessionId = decodeURIComponent(kickMatch[1]);
        const body = await readJsonBody(req);
        const kicked = await sessionManager.kickParticipant(
          sessionId,
          body.participantId,
        );
        return sendJson(res, 200, { ok: true, kicked });
      }

      return sendJson(res, 404, { error: "Unknown internal route" });
    } catch (err) {
      const status = err.status || 500;
      return sendJson(res, status, {
        error: err.message || "Internal worker error",
        code: err.code || "WORKER_ERROR",
      });
    }
  });

  attachStreamGateway(server, sessionManager);

  server.listen(config.port, config.host, () => {
    console.log(
      `[Worker ${config.workerId}] Listening on http://${config.host}:${config.port} (WS path /ws/stream)`,
    );
  });

  const gracefulExit = async (signal) => {
    console.log(`\n[Worker] Received ${signal}, shutting down cleanly...`);
    await sessionManager.shutdown();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => gracefulExit("SIGINT"));
  process.on("SIGTERM", () => gracefulExit("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("[Worker] Fatal startup error:", err);
  process.exit(1);
});