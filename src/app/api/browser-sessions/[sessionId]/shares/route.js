import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import SessionShare from "@/models/SessionShare";
import {
  checkRateLimit,
  generateSecureId,
  generateShareToken,
  requireAuthUser,
} from "@/lib/sessionSecurity";
import { kickWorkerParticipant } from "@/lib/workerClient";

const ALIVE_STATUSES = ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"];

export async function GET(_request, context) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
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
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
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

    const normalizedShares = JSON.parse(JSON.stringify(shares)).map((s) => ({
      ...s,
      permission: s.role === "VIEWER" ? "VIEW" : "CONTROL",
      canControl: s.role !== "VIEWER",
    }));

    return NextResponse.json(
      {
        shares: normalizedShares,
        participants: JSON.parse(JSON.stringify(participants)),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/browser-sessions/[sessionId]/shares error:", error);
    return NextResponse.json(
      { error: "Failed to load sharing details." },
      { status: 500 },
    );
  }
}

export async function POST(request, context) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const rl = checkRateLimit({
      key: `create-share:${user.userId}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Retry in ${rl.retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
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
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (!ALIVE_STATUSES.includes(session.status)) {
      return NextResponse.json(
        { error: `Cannot share a session in ${session.status} state.` },
        { status: 409 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const isViewOnly = body.permission === "VIEW" || body.canControl === false;
    const shareRole = isViewOnly ? "VIEWER" : "EDITOR";

    const label =
      typeof body.label === "string" && body.label.trim()
        ? body.label.trim().slice(0, 80)
        : isViewOnly
          ? "View-only share link"
          : "Interactive co-browse link";

    const requireAuth = Boolean(body.requireAuth);

    let expiresAt = null;
    if (
      body.expiresInMinutes !== undefined &&
      body.expiresInMinutes !== null &&
      body.expiresInMinutes !== ""
    ) {
      const mins = Number(body.expiresInMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
        return NextResponse.json(
          { error: "Link expiration must be between 1 and 1440 minutes." },
          { status: 400 },
        );
      }
      const candidateExpiry = new Date(Date.now() + mins * 60_000);
      const sessionExpiry = new Date(session.expiresAt);
      expiresAt =
        candidateExpiry < sessionExpiry ? candidateExpiry : sessionExpiry;
    }

    let maxUses = null;
    if (
      body.maxUses !== undefined &&
      body.maxUses !== null &&
      body.maxUses !== ""
    ) {
      const parsedUses = Number(body.maxUses);
      if (!Number.isInteger(parsedUses) || parsedUses < 1 || parsedUses > 50) {
        return NextResponse.json(
          { error: "Max uses must be an integer between 1 and 50." },
          { status: 400 },
        );
      }
      maxUses = parsedUses;
    }

    const { rawToken, tokenHash, tokenHint } = generateShareToken();
    const shareId = generateSecureId("shr");

    const created = await SessionShare.create({
      shareId,
      sessionId,
      ownerId: user.userId,
      tokenHash,
      tokenHint,
      label,
      role: shareRole,
      requireAuth,
      expiresAt,
      maxUses,
    });

    const sanitizedShare = {
      shareId: created.shareId,
      sessionId: created.sessionId,
      tokenHint: created.tokenHint,
      label: created.label,
      role: created.role,
      permission: created.role === "VIEWER" ? "VIEW" : "CONTROL",
      canControl: created.role !== "VIEWER",
      requireAuth: created.requireAuth,
      expiresAt: created.expiresAt,
      maxUses: created.maxUses,
      useCount: created.useCount,
      createdAt: created.createdAt,
    };

    return NextResponse.json(
      {
        success: true,
        share: sanitizedShare,
        sharePath: `/session/${rawToken}`,
        rawToken,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "POST /api/browser-sessions/[sessionId]/shares error:",
      error,
    );
    return NextResponse.json(
      { error: "Failed to create share link." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, context) {
  try {
    const user = await requireAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const { sessionId } = await context.params;
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const shareId = searchParams.get("shareId") || body.shareId || "";
    const participantId =
      searchParams.get("participantId") || body.participantId || "";

    if (!shareId && !participantId) {
      return NextResponse.json(
        { error: "Provide either shareId or participantId to revoke." },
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

    const session = await BrowserSession.findOne({ sessionId }).lean();
    if (!session) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }
    if (String(session.ownerId) !== String(user.userId)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const now = new Date();

    if (shareId) {
      const share = await SessionShare.findOneAndUpdate(
        { shareId, sessionId, revokedAt: null },
        { $set: { revokedAt: now, revokedBy: user.userId } },
        { new: true },
      ).lean();

      if (!share) {
        return NextResponse.json(
          { error: "Active share link not found." },
          { status: 404 },
        );
      }

      const affectedParticipants = await SessionParticipant.find({
        sessionId,
        shareId,
        revokedAt: null,
      })
        .select("participantId")
        .lean();

      await SessionParticipant.updateMany(
        { sessionId, shareId, revokedAt: null },
        { $set: { revokedAt: now, connectionStatus: "DISCONNECTED" } },
      );

      for (const p of affectedParticipants) {
        await kickWorkerParticipant(sessionId, p.participantId).catch(() => {});
      }

      return NextResponse.json(
        {
          success: true,
          revokedShareId: shareId,
          disconnectedParticipants: affectedParticipants.length,
        },
        { status: 200 },
      );
    }

    // Revoke individual guest participant (EDITOR or VIEWER)
    const participant = await SessionParticipant.findOneAndUpdate(
      {
        participantId,
        sessionId,
        role: { $in: ["EDITOR", "VIEWER"] },
        revokedAt: null,
      },
      { $set: { revokedAt: now, connectionStatus: "DISCONNECTED" } },
      { new: true },
    ).lean();

    if (!participant) {
      return NextResponse.json(
        { error: "Active shared participant not found." },
        { status: 404 },
      );
    }

    await kickWorkerParticipant(sessionId, participantId).catch(() => {});

    return NextResponse.json(
      { success: true, revokedParticipantId: participantId },
      { status: 200 },
    );
  } catch (error) {
    console.error(
      "DELETE /api/browser-sessions/[sessionId]/shares error:",
      error,
    );
    return NextResponse.json(
      { error: "Failed to revoke access." },
      { status: 500 },
    );
  }
}
