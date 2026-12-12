import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import SessionShare from "@/models/SessionShare";
import {
  generateSecureId,
  requireAuthUser,
  signStreamTicket,
} from "@/lib/sessionSecurity";
import {
  getPublicWorkerWsUrl,
  getWorkerSessionStatus,
  stopWorkerSession,
} from "@/lib/workerClient";

const ALIVE_STATUSES = ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"];

export async function GET(_request, context) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 },
      );
    }

    const { sessionId } = await context.params;
    if (!sessionId || typeof sessionId !== "string") {
      return NextResponse.json(
        { error: "Invalid session ID." },
        { status: 400 },
      );
    }

    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503 },
      );
    }

    let session = await BrowserSession.findOne({ sessionId }).lean();
    if (!session) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }

    // Strict ownership enforcement
    if (String(session.ownerId) !== String(user.userId)) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this session." },
        { status: 403 },
      );
    }

    const now = new Date();
    if (
      ALIVE_STATUSES.includes(session.status) &&
      new Date(session.expiresAt) <= now
    ) {
      session = await BrowserSession.findOneAndUpdate(
        { sessionId },
        {
          $set: {
            status: "EXPIRED",
            browserStatus: "SESSION_EXPIRED",
            connectionStatus: "OFFLINE",
            ownerConnected: false,
            activeViewerCount: 0,
            statusReason: "Session reached its maximum configured lifetime.",
          },
        },
        { new: true },
      ).lean();
    } else if (ALIVE_STATUSES.includes(session.status)) {
      // Sync live state directly from worker if reachable
      try {
        const live = await getWorkerSessionStatus(sessionId);
        if (live && live.status) {
          session = await BrowserSession.findOneAndUpdate(
            { sessionId },
            {
              $set: {
                status: live.status,
                browserStatus: live.browserStatus || session.browserStatus,
                currentUrl: live.currentUrl || session.currentUrl,
                pageTitle: live.pageTitle ?? session.pageTitle,
                statusReason: live.statusReason ?? session.statusReason,
                lastHeartbeatAt: new Date(),
              },
            },
            { new: true },
          ).lean();
        }
      } catch (err) {
        if (err.status === 404) {
          session = await BrowserSession.findOneAndUpdate(
            { sessionId },
            {
              $set: {
                status: "FAILED",
                browserStatus: "CRASHED",
                connectionStatus: "OFFLINE",
                ownerConnected: false,
                activeViewerCount: 0,
                statusReason:
                  "Browser worker no longer holds this context (worker restarted or browser crashed).",
              },
            },
            { new: true },
          ).lean();
        }
      }
    }

    const [shares, participants] = await Promise.all([
      SessionShare.find({ sessionId, revokedAt: null })
        .sort({ createdAt: -1 })
        .select(
          "shareId tokenHint label role requireAuth expiresAt maxUses useCount lastUsedAt createdAt",
        )
        .lean(),
      SessionParticipant.find({ sessionId, revokedAt: null })
        .sort({ joinedAt: 1 })
        .select(
          "participantId shareId userId displayName role connectionStatus joinedAt lastSeenAt",
        )
        .lean(),
    ]);

    let streamTicket = null;
    let ownerParticipantId = null;

    if (ALIVE_STATUSES.includes(session.status)) {
      let ownerParticipant = participants.find((p) => p.role === "OWNER");
      if (!ownerParticipant) {
        const created = await SessionParticipant.create({
          participantId: generateSecureId("prt"),
          sessionId,
          userId: user.userId,
          displayName: user.fullName || user.email || "Session Owner",
          role: "OWNER",
          connectionStatus: "DISCONNECTED",
        });
        ownerParticipant = created.toObject();
      }

      ownerParticipantId = ownerParticipant.participantId;
      streamTicket = await signStreamTicket({
        sessionId,
        participantId: ownerParticipantId,
        userId: user.userId,
        role: "OWNER",
        displayName: user.fullName || user.email || "Session Owner",
      });
    }

    return NextResponse.json(
      {
        session: JSON.parse(JSON.stringify(session)),
        shares: JSON.parse(JSON.stringify(shares)),
        participants: JSON.parse(JSON.stringify(participants)),
        participantId: ownerParticipantId,
        role: "OWNER",
        streamTicket,
        workerWsUrl: getPublicWorkerWsUrl(),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/browser-sessions/[sessionId] error:", error);
    return NextResponse.json(
      { error: "Failed to retrieve session details." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request, context) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 },
      );
    }

    const { sessionId } = await context.params;
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503 },
      );
    }

    const session = await BrowserSession.findOne({ sessionId }).lean();
    if (!session) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }

    if (String(session.ownerId) !== String(user.userId)) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this session." },
        { status: 403 },
      );
    }

    // Attempt graceful browser teardown on the VPS worker
    try {
      await stopWorkerSession(sessionId);
    } catch (err) {
      console.warn(`Worker stop warning for ${sessionId}:`, err.message);
    }

    const now = new Date();
    const updated = await BrowserSession.findOneAndUpdate(
      { sessionId },
      {
        $set: {
          status: "STOPPED",
          browserStatus: "CLOSED",
          connectionStatus: "OFFLINE",
          ownerConnected: false,
          activeViewerCount: 0,
          stoppedAt: now,
          statusReason: "Stopped by session owner.",
        },
      },
      { new: true },
    ).lean();

    await SessionParticipant.updateMany(
      { sessionId },
      { $set: { connectionStatus: "DISCONNECTED", lastSeenAt: now } },
    );

    return NextResponse.json(
      {
        success: true,
        session: JSON.parse(JSON.stringify(updated)),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("DELETE /api/browser-sessions/[sessionId] error:", error);
    return NextResponse.json(
      { error: "Failed to stop browser session." },
      { status: 500 },
    );
  }
}
