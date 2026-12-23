import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { kickWorkerParticipantAdmin } from "@/lib/adminWorker";
import BrowserSession from "@/models/BrowserSession";
import SessionShare from "@/models/SessionShare";
import SessionParticipant from "@/models/SessionParticipant";

export async function POST(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id, shareId: rawShareId } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  let shareId = "";
  try {
    shareId = decodeURIComponent(String(rawShareId || "")).trim();
  } catch {
    return NextResponse.json({ error: "Malformed share ID." }, { status: 400 });
  }

  if (!shareId || shareId.length > 160) {
    return NextResponse.json({ error: "Invalid share ID." }, { status: 400 });
  }

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database is unavailable." },
        { status: 503 }
      );
    }

    const session = await BrowserSession.findById(id)
      .select("_id sessionId")
      .lean();

    if (!session) {
      return NextResponse.json(
        { error: "Browser session not found." },
        { status: 404 }
      );
    }

    const now = new Date();
    const revokedShare = await SessionShare.findOneAndUpdate(
      {
        sessionId: session.sessionId,
        shareId,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: now,
          revokedBy: admin.id,
        },
      },
      { new: true }
    )
      .select("_id shareId label role tokenHint")
      .lean();

    if (!revokedShare) {
      return NextResponse.json(
        { error: "Share link not found or already revoked." },
        { status: 404 }
      );
    }

    // Revoke and disconnect any participants who joined using this share link
    const affectedParticipants = await SessionParticipant.find({
      sessionId: session.sessionId,
      shareId,
      revokedAt: null,
    })
      .select("_id participantId")
      .lean();

    let workerUnreachable = false;
    let kickedCount = 0;

    if (affectedParticipants.length > 0) {
      await SessionParticipant.updateMany(
        { _id: { $in: affectedParticipants.map((p) => p._id) } },
        {
          $set: {
            revokedAt: now,
            connectionStatus: "DISCONNECTED",
            lastSeenAt: now,
          },
        }
      );

      for (const participant of affectedParticipants) {
        const res = await kickWorkerParticipantAdmin(
          session.sessionId,
          participant.participantId
        );
        if (!res.reachable) workerUnreachable = true;
        kickedCount += res.kicked || 0;
      }

      const remainingViewers = await SessionParticipant.countDocuments({
        sessionId: session.sessionId,
        role: { $in: ["EDITOR", "VIEWER"] },
        connectionStatus: "CONNECTED",
        revokedAt: null,
      });
      await BrowserSession.findByIdAndUpdate(session._id, {
        $set: { activeViewerCount: remainingViewers },
      });
    }

    await logAdminAction({
      admin,
      action: "SESSION_SHARE_REVOKED",
      targetType: "SESSION_SHARE",
      targetId: shareId,
      targetLabel: `${revokedShare.label || "Share link"} (${revokedShare.role})`,
      metadata: {
        sessionId: session.sessionId,
        affectedParticipants: affectedParticipants.length,
        kickedSockets: kickedCount,
      },
      request,
    });

    return NextResponse.json(
      {
        message: "Share link revoked.",
        affectedParticipants: affectedParticipants.length,
        workerNotice: workerUnreachable
          ? "Link revoked in DB, but browser worker could not be reached to drop active sockets."
          : null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Admin Revoke Share Error]:", error);
    return NextResponse.json(
      { error: "Unable to revoke share link." },
      { status: 500 }
    );
  }
}