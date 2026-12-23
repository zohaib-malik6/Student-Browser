import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { kickWorkerParticipantAdmin } from "@/lib/adminWorker";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";

export async function POST(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id, participantId: rawParticipantId } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  let participantId = "";
  try {
    participantId = decodeURIComponent(String(rawParticipantId || "")).trim();
  } catch {
    return NextResponse.json(
      { error: "Malformed participant ID." },
      { status: 400 }
    );
  }

  if (!participantId || participantId.length > 160) {
    return NextResponse.json(
      { error: "Invalid participant ID." },
      { status: 400 }
    );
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
      .select("_id sessionId status")
      .lean();

    if (!session) {
      return NextResponse.json(
        { error: "Browser session not found." },
        { status: 404 }
      );
    }

    const participant = await SessionParticipant.findOne({
      sessionId: session.sessionId,
      participantId,
    }).lean();

    if (!participant) {
      return NextResponse.json(
        { error: "Participant not found on this session." },
        { status: 404 }
      );
    }

    if (participant.role !== "OWNER" && participant.revokedAt) {
      return NextResponse.json(
        { error: "Participant access is already revoked." },
        { status: 409 }
      );
    }

    const workerResult = await kickWorkerParticipantAdmin(
      session.sessionId,
      participantId
    );

    const now = new Date();
    const isOwner = participant.role === "OWNER";

    // Owners are disconnected without permanent revokedAt so they can still manage their own session.
    const updateFields = isOwner
      ? { connectionStatus: "DISCONNECTED", lastSeenAt: now }
      : { connectionStatus: "DISCONNECTED", revokedAt: now, lastSeenAt: now };

    await SessionParticipant.findByIdAndUpdate(participant._id, {
      $set: updateFields,
    });

    if (isOwner) {
      await BrowserSession.findByIdAndUpdate(session._id, {
        $set: { ownerConnected: false },
      });
    } else {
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
      action: isOwner ? "OWNER_DISCONNECTED" : "PARTICIPANT_KICKED",
      targetType: "PARTICIPANT",
      targetId: participantId,
      targetLabel: `${participant.displayName || "Participant"} (${participant.role})`,
      metadata: {
        sessionId: session.sessionId,
        role: participant.role,
        workerReachable: workerResult.reachable,
        workerOk: workerResult.ok,
        kickedSockets: workerResult.kicked,
      },
      request,
    });

    const workerNotice = !workerResult.reachable
      ? "Database updated, but browser worker was unreachable."
      : !workerResult.ok
        ? `Database updated (worker notice: ${workerResult.error}).`
        : null;

    return NextResponse.json(
      {
        message: isOwner
          ? "Owner disconnected from live stream."
          : "Participant kicked and access revoked.",
        workerNotice,
        kicked: workerResult.kicked,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Admin Kick Participant Error]:", error);
    return NextResponse.json(
      { error: "Unable to kick participant." },
      { status: 500 }
    );
  }
}