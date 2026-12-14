import { jwtVerify } from "jose";
import { WebSocketServer } from "ws";
import { config } from "./config.js";

const secretKey = new TextEncoder().encode(config.streamTicketSecret);
const ALLOWED_ROLES = new Set(["OWNER", "EDITOR", "VIEWER"]);
const CONTROLLING_ROLES = new Set(["OWNER", "EDITOR"]);

async function verifyTicket(ticket) {
  if (!ticket || typeof ticket !== "string") return null;
  try {
    const { payload } = await jwtVerify(ticket, secretKey);
    if (!payload?.sid || !payload?.pid) return null;
    if (!ALLOWED_ROLES.has(payload.role)) return null;
    return {
      sessionId: String(payload.sid),
      participantId: String(payload.pid),
      userId: payload.uid ? String(payload.uid) : null,
      role: payload.role,
      displayName: String(payload.name || "Participant").slice(0, 80),
    };
  } catch (err) {
    console.warn(`[WS Ticket Verify Error] ${err.message}`);
    return null;
  }
}

function isOriginAllowed(originHeader) {
  if (config.allowedWsOrigins.includes("*")) return true;
  if (!originHeader) return false;
  return config.allowedWsOrigins.includes(originHeader);
}

export function attachStreamGateway(httpServer, sessionManager) {
  const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws/stream",
    maxPayload: 64 * 1024,
  });

  wss.on("connection", async (ws, req) => {
    const origin = req.headers.origin;
    if (!isOriginAllowed(origin)) {
      console.warn(`[WS Rejected 4008] Origin not allowed: ${origin}`);
      ws.close(4008, "Origin not allowed");
      return;
    }

    let ticket = "";
    try {
      const reqUrl = new URL(req.url || "/", "http://localhost");
      ticket = reqUrl.searchParams.get("ticket") || "";
    } catch {
      console.warn("[WS Rejected 4001] Malformed stream URL");
      ws.close(4001, "Malformed stream URL");
      return;
    }

    const claims = await verifyTicket(ticket);
    if (!claims) {
      console.warn("[WS Rejected 4001] Invalid or expired stream ticket");
      ws.close(4001, "Invalid or expired stream ticket");
      return;
    }

    const attachResult = await sessionManager.attachClient(
      claims.sessionId,
      ws,
      claims,
    );

    if (!attachResult.ok) {
      console.warn(
        `[WS Rejected 4004] ${claims.sessionId}: ${attachResult.reason}`,
      );
      ws.send(
        JSON.stringify({
          type: "error",
          code: "SESSION_UNAVAILABLE",
          message: attachResult.reason,
        }),
      );
      ws.close(4004, attachResult.reason);
      return;
    }

    console.log(`[WS Connected] ${claims.sessionId} (${claims.role})`);

    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", async (rawData) => {
      let msg;
      try {
        msg = JSON.parse(rawData.toString("utf8"));
      } catch {
        return;
      }

      if (!msg || typeof msg !== "object") return;

      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", ts: Date.now() }));
        return;
      }

      if (msg.type === "input") {
        // Allow both OWNER and shared EDITOR participants to control the browser
        if (!CONTROLLING_ROLES.has(claims.role)) {
          ws.send(
            JSON.stringify({
              type: "error",
              code: "READ_ONLY",
              message: "View-only participants cannot control this session.",
            }),
          );
          return;
        }
        await sessionManager.handleOwnerInput(claims.sessionId, ws, msg);
      }
    });

    ws.on("close", () => {
      sessionManager.detachClient(claims.sessionId, ws).catch(() => {});
    });

    ws.on("error", () => {
      sessionManager.detachClient(claims.sessionId, ws).catch(() => {});
    });
  });

  const pingInterval = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25_000);

  wss.on("close", () => {
    clearInterval(pingInterval);
  });

  return wss;
}