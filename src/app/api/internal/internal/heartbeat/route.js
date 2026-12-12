import crypto from "crypto";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import BrowserSession, {
  BROWSER_STATUSES,
  CONNECTION_STATUSES,
  SESSION_STATUSES,
} from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";

function verifyWorkerSecret(headerSecret) {
  const expected =
    process.env.BROWSER_WORKER_SECRET ||
    "local-dev-browser-worker-shared-secret";
  if (!headerSecret || typeof headerSecret !== "string") return false;

  const digestA = crypto.createHash("sha256").update(expected).digest();
  const digestB = crypto.createHash("sha256").update(headerSecret).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export async function POST(request) {
  try {
    const providedSecret = request.headers.get("x-worker-secret");
    if (!verifyWorkerSecret(providedSecret)) {
      return NextResponse.json(
        { error: "Unauthorized worker." },
        { status: 401 },
      );
    }

    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const updates = Array.isArray(body.sessions)
      ? body.sessions
      : body.sessionId
        ? [body]
        : [];

    if (updates.length === 0) {
      return NextResponse.json({ ok: true, updated: 0 }, { status: 200 });
    }

    const now = new Date();
    let updatedCount = 0;

    for (const item of updates) {
      if (!item?.sessionId) continue;

      const setFields = {
        lastHeartbeatAt: now,
      };

      if (typeof body.workerId === "string" && body.workerId) {
        setFields.workerId = body.workerId;
      } else if (typeof item.workerId === "string" && item.workerId) {
        setFields.workerId = item.workerId;
      }

      if (SESSION_STATUSES.includes(item.status)) {
        setFields.status = item.status;
      }
      if (BROWSER_STATUSES.includes(item.browserStatus)) {
        setFields.browserStatus = item.browserStatus;
      }
      if (CONNECTION_STATUSES.includes(item.connectionStatus)) {
        setFields.connectionStatus = item.connectionStatus;
      }
      if (typeof item.currentUrl === "string") {
        setFields.currentUrl = item.currentUrl.slice(0, 2000);
      }
      if (typeof item.pageTitle === "string") {
        setFields.pageTitle = item.pageTitle.slice(0, 300);
      }
      if (typeof item.statusReason === "string") {
        setFields.statusReason = item.statusReason.slice(0, 500);
      }
      if (typeof item.ownerConnected === "boolean") {
        setFields.ownerConnected = item.ownerConnected;
      }
      if (typeof item.activeViewerCount === "number") {
        setFields.activeViewerCount = Math.max(
          0,
          Math.floor(item.activeViewerCount),
        );
      }
      if (item.lastActivityAt) {
        const parsedActivity = new Date(item.lastActivityAt);
        if (!Number.isNaN(parsedActivity.getTime())) {
          setFields.lastActivityAt = parsedActivity;
        }
      }

      const res = await BrowserSession.updateOne(
        {
          sessionId: item.sessionId,
          status: { $ne: "STOPPED" },
        },
        { $set: setFields },
      );

      if (res.matchedCount > 0) {
        updatedCount += 1;
      }

      if (Array.isArray(item.connectedParticipantIds)) {
        const connectedIds = item.connectedParticipantIds.filter(
          (id) => typeof id === "string",
        );

        await SessionParticipant.updateMany(
          {
            sessionId: item.sessionId,
            participantId: { $in: connectedIds },
            revokedAt: null,
          },
          { $set: { connectionStatus: "CONNECTED", lastSeenAt: now } },
        );

        await SessionParticipant.updateMany(
          {
            sessionId: item.sessionId,
            participantId: { $nin: connectedIds },
          },
          { $set: { connectionStatus: "DISCONNECTED" } },
        );
      }
    }

    return NextResponse.json(
      { ok: true, updated: updatedCount },
      { status: 200 },
    );
  } catch (error) {
    console.error("POST /api/internal/worker/heartbeat error:", error);
    return NextResponse.json(
      { error: "Failed to process worker heartbeat." },
      { status: 500 },
    );
  }
}
