import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import SessionShare from "@/models/SessionShare";
import {
  checkRateLimit,
  generateSecureId,
  requireAuthUser,
  resolveAuthorizedTargetUrl,
  signStreamTicket,
} from "@/lib/sessionSecurity";
import { getPublicWorkerWsUrl, startWorkerSession } from "@/lib/workerClient";

const DEFAULT_SESSION_TTL_MINUTES = 120;
const MAX_SESSIONS_PER_USER = 2;

function getMaxConcurrentSessions() {
  const parsed = Number(process.env.MAX_CONCURRENT_SESSIONS || 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
}

function getSessionTtlMinutes() {
  const parsed = Number(
    process.env.BROWSER_SESSION_TTL_MINUTES || DEFAULT_SESSION_TTL_MINUTES,
  );
  return Number.isFinite(parsed) && parsed >= 5
    ? parsed
    : DEFAULT_SESSION_TTL_MINUTES;
}

export async function GET() {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 },
      );
    }

    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        {
          error:
            "Database unavailable. Configure MONGODB_URI for live sessions.",
        },
        { status: 503 },
      );
    }

    const now = new Date();

    // Mark expired sessions honestly before returning list
    await BrowserSession.updateMany(
      {
        ownerId: user.userId,
        status: { $in: ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"] },
        expiresAt: { $lte: now },
      },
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
    );

    const sessions = await BrowserSession.find({ ownerId: user.userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const sessionIds = sessions.map((s) => s.sessionId);

    const [activeShares, activeParticipants] =
      sessionIds.length > 0
        ? await Promise.all([
            SessionShare.find({
              sessionId: { $in: sessionIds },
              revokedAt: null,
              $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
            })
              .select("sessionId shareId")
              .lean(),
            SessionParticipant.find({
              sessionId: { $in: sessionIds },
              revokedAt: null,
            })
              .select("sessionId role connectionStatus")
              .lean(),
          ])
        : [[], []];

    const shareCountMap = new Map();
    for (const share of activeShares) {
      shareCountMap.set(
        share.sessionId,
        (shareCountMap.get(share.sessionId) || 0) + 1,
      );
    }

    const participantCountMap = new Map();
    for (const p of activeParticipants) {
      participantCountMap.set(
        p.sessionId,
        (participantCountMap.get(p.sessionId) || 0) + 1,
      );
    }

    const enriched = sessions.map((s) => ({
      ...JSON.parse(JSON.stringify(s)),
      activeShareLinksCount: shareCountMap.get(s.sessionId) || 0,
      participantCount: participantCountMap.get(s.sessionId) || 1,
    }));

    return NextResponse.json({ sessions: enriched }, { status: 200 });
  } catch (error) {
    console.error("GET /api/browser-sessions error:", error);
    return NextResponse.json(
      { error: "Failed to load browser sessions." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 },
      );
    }

    const rl = checkRateLimit({
      key: `create-session:${user.userId}`,
      limit: 6,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many session creation requests. Try again in ${rl.retryAfterSec}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec) },
        },
      );
    }

    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        {
          error:
            "Database unavailable. Configure MONGODB_URI for live sessions.",
        },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const targetCheck = resolveAuthorizedTargetUrl(body.targetUrl);
    if (!targetCheck.valid) {
      return NextResponse.json({ error: targetCheck.error }, { status: 400 });
    }

    const now = new Date();

    // Clean up any stale expired sessions first so capacity counts are accurate
    await BrowserSession.updateMany(
      {
        status: { $in: ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"] },
        expiresAt: { $lte: now },
      },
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
    );

    const activeStatuses = ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"];

    const [userActiveCount, totalActiveCount] = await Promise.all([
      BrowserSession.countDocuments({
        ownerId: user.userId,
        status: { $in: activeStatuses },
      }),
      BrowserSession.countDocuments({
        status: { $in: activeStatuses },
      }),
    ]);

    if (userActiveCount >= MAX_SESSIONS_PER_USER) {
      return NextResponse.json(
        {
          error: `You already have ${userActiveCount} active browser session(s). Stop an existing session before creating another.`,
        },
        { status: 409 },
      );
    }

    const maxGlobal = getMaxConcurrentSessions();
    if (totalActiveCount >= maxGlobal) {
      return NextResponse.json(
        {
          error:
            "All remote browser slots are currently in use. Please try again shortly.",
        },
        { status: 503 },
      );
    }

    const sessionId = generateSecureId("bs");
    const ownerParticipantId = generateSecureId("prt");
    const expiresAt = new Date(now.getTime() + getSessionTtlMinutes() * 60_000);

    const createdSession = await BrowserSession.create({
      sessionId,
      ownerId: user.userId,
      status: "PROVISIONING",
      browserStatus: "LAUNCHING",
      connectionStatus: "OFFLINE",
      targetUrl: targetCheck.url,
      currentUrl: targetCheck.url,
      lastActivityAt: now,
      expiresAt,
    });

    await SessionParticipant.create({
      participantId: ownerParticipantId,
      sessionId,
      userId: user.userId,
      displayName: user.fullName || user.email || "Session Owner",
      role: "OWNER",
      connectionStatus: "DISCONNECTED",
      joinedAt: now,
      lastSeenAt: now,
    });

    let workerData;
    try {
      workerData = await startWorkerSession({
        sessionId,
        targetUrl: targetCheck.url,
        expiresAt,
      });
    } catch (workerErr) {
      await BrowserSession.updateOne(
        { sessionId },
        {
          $set: {
            status: "FAILED",
            browserStatus: "CRASHED",
            connectionStatus: "OFFLINE",
            statusReason:
              workerErr.message || "Browser worker failed to launch session.",
          },
        },
      );

      return NextResponse.json(
        {
          error:
            workerErr.message ||
            "Unable to provision remote browser on worker node.",
        },
        { status: 502 },
      );
    }

    const updatedSession = await BrowserSession.findOneAndUpdate(
      { sessionId },
      {
        $set: {
          workerId: workerData.workerId || "worker-1",
          status: workerData.status || "RUNNING",
          browserStatus: workerData.browserStatus || "READY",
          currentUrl: workerData.currentUrl || targetCheck.url,
          pageTitle: workerData.pageTitle || "",
          lastHeartbeatAt: new Date(),
          lastActivityAt: new Date(),
        },
      },
      { new: true },
    ).lean();

    const streamTicket = await signStreamTicket({
      sessionId,
      participantId: ownerParticipantId,
      userId: user.userId,
      role: "OWNER",
      displayName: user.fullName || user.email || "Session Owner",
    });

    return NextResponse.json(
      {
        success: true,
        session: JSON.parse(JSON.stringify(updatedSession || createdSession)),
        participantId: ownerParticipantId,
        role: "OWNER",
        streamTicket,
        workerWsUrl: getPublicWorkerWsUrl(),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/browser-sessions error:", error);
    return NextResponse.json(
      { error: "Failed to create browser session." },
      { status: 500 },
    );
  }
}
