import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import SessionShare from "@/models/SessionShare";
import {
  checkRateLimit,
  generateSecureId,
  getClientIp,
  hashShareToken,
  requireAuthUser,
  signStreamTicket,
  timingSafeHashEqual,
} from "@/lib/sessionSecurity";
import { getPublicWorkerWsUrl } from "@/lib/workerClient";

const ALIVE_STATUSES = ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"];

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit({
      key: `join-share:${ip}`,
      limit: 25,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many join attempts. Please try again in ${rl.retryAfterSec}s.`,
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawToken = typeof body.token === "string" ? body.token.trim() : "";
    const requestedName =
      typeof body.displayName === "string" ? body.displayName.trim() : "";
    const existingParticipantId =
      typeof body.participantId === "string" ? body.participantId.trim() : "";

    if (!rawToken || rawToken.length < 20 || rawToken.length > 200) {
      return NextResponse.json(
        { error: "Invalid or missing sharing token." },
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

    const computedHash = hashShareToken(rawToken);
    const share = await SessionShare.findOne({
      tokenHash: computedHash,
    }).lean();

    if (!share || !timingSafeHashEqual(share.tokenHash, computedHash)) {
      return NextResponse.json(
        { error: "This sharing link is invalid or does not exist." },
        { status: 404 },
      );
    }

    if (share.revokedAt) {
      return NextResponse.json(
        { error: "This sharing link has been revoked by the session owner." },
        { status: 403 },
      );
    }

    const now = new Date();
    if (share.expiresAt && new Date(share.expiresAt) <= now) {
      return NextResponse.json(
        { error: "This sharing link has expired." },
        { status: 410 },
      );
    }

    const authUser = await requireAuthUser();
    if (share.requireAuth && !authUser) {
      return NextResponse.json(
        {
          error: "Sign in is required to join this shared browser session.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 },
      );
    }

    const session = await BrowserSession.findOne({
      sessionId: share.sessionId,
    }).lean();

    if (!session) {
      return NextResponse.json(
        { error: "Associated browser session no longer exists." },
        { status: 404 },
      );
    }

    if (
      ALIVE_STATUSES.includes(session.status) &&
      new Date(session.expiresAt) <= now
    ) {
      await BrowserSession.updateOne(
        { sessionId: session.sessionId },
        {
          $set: {
            status: "EXPIRED",
            browserStatus: "SESSION_EXPIRED",
            connectionStatus: "OFFLINE",
            ownerConnected: false,
            activeViewerCount: 0,
          },
        },
      );
      return NextResponse.json(
        {
          error: "This browser session has expired.",
          sessionStatus: "EXPIRED",
        },
        { status: 410 },
      );
    }

    if (!ALIVE_STATUSES.includes(session.status)) {
      return NextResponse.json(
        {
          error: `This browser session is ${session.status.toLowerCase()} and no longer active.`,
          sessionStatus: session.status,
          statusReason: session.statusReason || "",
        },
        { status: 410 },
      );
    }

    const grantedRole = share.role === "VIEWER" ? "VIEWER" : "EDITOR";
    const canControl = grantedRole === "EDITOR";

    // Reuse existing non-revoked participant on page refresh if provided
    let participant = null;
    if (existingParticipantId) {
      participant = await SessionParticipant.findOne({
        participantId: existingParticipantId,
        sessionId: session.sessionId,
        shareId: share.shareId,
        role: { $in: ["EDITOR", "VIEWER"] },
        revokedAt: null,
      }).lean();
    }

    if (!participant) {
      if (share.maxUses && share.useCount >= share.maxUses) {
        return NextResponse.json(
          { error: "This sharing link has reached its maximum usage limit." },
          { status: 410 },
        );
      }

      const displayName = (
        authUser?.fullName ||
        requestedName ||
        `Partner #${share.useCount + 1}`
      ).slice(0, 80);

      const createdParticipant = await SessionParticipant.create({
        participantId: generateSecureId("prt"),
        sessionId: session.sessionId,
        shareId: share.shareId,
        userId: authUser?.userId || null,
        displayName,
        role: grantedRole,
        connectionStatus: "DISCONNECTED",
        joinedAt: now,
        lastSeenAt: now,
      });

      participant = createdParticipant.toObject();

      await SessionShare.updateOne(
        { shareId: share.shareId },
        { $inc: { useCount: 1 }, $set: { lastUsedAt: now } },
      );
    } else {
      const updatedName = requestedName
        ? requestedName.slice(0, 80)
        : participant.displayName;
      await SessionParticipant.updateOne(
        { participantId: participant.participantId },
        {
          $set: {
            lastSeenAt: now,
            displayName: updatedName,
            role: grantedRole,
          },
        },
      );
      participant.displayName = updatedName;
      participant.role = grantedRole;
    }

    const streamTicket = await signStreamTicket({
      sessionId: session.sessionId,
      participantId: participant.participantId,
      userId: authUser?.userId || null,
      role: grantedRole,
      displayName: participant.displayName,
    });

    const sanitizedSession = {
      sessionId: session.sessionId,
      status: session.status,
      browserStatus: session.browserStatus,
      connectionStatus: session.connectionStatus,
      currentUrl: session.currentUrl,
      pageTitle: session.pageTitle,
      statusReason: session.statusReason,
      ownerConnected: session.ownerConnected,
      activeViewerCount: session.activeViewerCount,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
    };

    return NextResponse.json(
      {
        success: true,
        role: grantedRole,
        canControl,
        session: sanitizedSession,
        participant: {
          participantId: participant.participantId,
          role: grantedRole,
          canControl,
          displayName: participant.displayName,
        },
        streamTicket,
        workerWsUrl: getPublicWorkerWsUrl(),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("POST /api/browser-sessions/join error:", error);
    return NextResponse.json(
      { error: "Failed to join shared browser session." },
      { status: 500 },
    );
  }
}
