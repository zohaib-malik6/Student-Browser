import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { ACTIVE_BROWSER_STATUSES } from "@/lib/adminOverview";
import {
  ALLOWED_LEGACY_STATUSES,
  getBrowserSessionDetail,
} from "@/lib/adminOpsQueries";
import { stopWorkerSessionAdmin } from "@/lib/adminWorker";
import { toIso } from "@/lib/adminQueries";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import Session from "@/models/Session";

export async function GET(request, { params }) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  try {
    const detail = await getBrowserSessionDetail(id);
    if (!detail) {
      return NextResponse.json(
        { error: "Browser session not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(detail, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Session Detail GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load session details." },
      { status: 500 },
    );
  }
}

export async function PATCH(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const kind = body?.kind === "legacy" ? "legacy" : "browser";

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database is unavailable." },
        { status: 503 },
      );
    }

    // Legacy Session status update
    if (kind === "legacy") {
      const nextStatus = String(body?.status || "")
        .trim()
        .toUpperCase();
      if (!ALLOWED_LEGACY_STATUSES.includes(nextStatus)) {
        return NextResponse.json(
          {
            error:
              "Invalid status. Allowed values are ACTIVE, PAUSED, or CLOSED.",
          },
          { status: 400 },
        );
      }

      const existing = await Session.findById(id)
        .select("_id sessionLabel status userId")
        .populate("userId", "email")
        .lean();

      if (!existing) {
        return NextResponse.json(
          { error: "Legacy session not found." },
          { status: 404 },
        );
      }

      if (existing.status === nextStatus) {
        return NextResponse.json(
          {
            message: `Session is already ${nextStatus}.`,
            session: {
              id: existing._id.toString(),
              status: existing.status,
            },
          },
          { status: 200 },
        );
      }

      const updated = await Session.findByIdAndUpdate(
        id,
        { $set: { status: nextStatus } },
        { new: true, runValidators: true },
      )
        .select("_id sessionLabel status updatedAt")
        .lean();

      await logAdminAction({
        admin,
        action: "LEGACY_SESSION_STATUS_UPDATED",
        targetType: "LEGACY_SESSION",
        targetId: id,
        targetLabel: existing.userId?.email || existing.sessionLabel || id,
        metadata: { previousStatus: existing.status, newStatus: nextStatus },
        request,
      });

      return NextResponse.json(
        {
          message: `Legacy session marked ${nextStatus}.`,
          session: {
            id: updated._id.toString(),
            status: updated.status,
            updatedAt: toIso(updated.updatedAt),
          },
        },
        { status: 200 },
      );
    }

    // BrowserSession force stop
    const action = String(body?.action || "")
      .trim()
      .toUpperCase();
    if (action !== "STOP") {
      return NextResponse.json(
        { error: "Invalid action. Allowed value for cloud sessions is STOP." },
        { status: 400 },
      );
    }

    const existing = await BrowserSession.findById(id)
      .populate("ownerId", "email fullName")
      .lean();

    if (!existing) {
      return NextResponse.json(
        { error: "Browser session not found." },
        { status: 404 },
      );
    }

    if (!ACTIVE_BROWSER_STATUSES.includes(existing.status)) {
      return NextResponse.json(
        {
          error: `Session is already ${existing.status.toLowerCase()} and cannot be stopped.`,
        },
        { status: 409 },
      );
    }

    const workerResult = await stopWorkerSessionAdmin(existing.sessionId);

    const stopReason = `Force-stopped by administrator (${admin.email}).`;
    const now = new Date();

    const updated = await BrowserSession.findByIdAndUpdate(
      id,
      {
        $set: {
          status: "STOPPED",
          browserStatus: "CLOSED",
          connectionStatus: "OFFLINE",
          ownerConnected: false,
          activeViewerCount: 0,
          statusReason: stopReason,
          stoppedAt: now,
          lastActivityAt: now,
        },
      },
      { new: true },
    ).lean();

    await SessionParticipant.updateMany(
      { sessionId: existing.sessionId, connectionStatus: "CONNECTED" },
      { $set: { connectionStatus: "DISCONNECTED", lastSeenAt: now } },
    );

    await logAdminAction({
      admin,
      action: "BROWSER_SESSION_STOPPED",
      targetType: "BROWSER_SESSION",
      targetId: existing.sessionId,
      targetLabel: `${existing.sessionId.slice(0, 18)} (${existing.ownerId?.email || "owner"})`,
      metadata: {
        previousStatus: existing.status,
        workerReachable: workerResult.reachable,
        workerOk: workerResult.ok,
        workerAlreadyStopped: workerResult.alreadyStopped,
      },
      request,
    });

    const workerNotice = !workerResult.reachable
      ? "Database marked STOPPED, but browser worker was unreachable."
      : !workerResult.ok
        ? `Database marked STOPPED (worker notice: ${workerResult.error}).`
        : workerResult.alreadyStopped
          ? "Session was already closed on the worker; database synced to STOPPED."
          : null;

    return NextResponse.json(
      {
        message: "Browser session force-stopped.",
        workerNotice,
        session: {
          id: updated._id.toString(),
          sessionId: updated.sessionId,
          status: updated.status,
          browserStatus: updated.browserStatus,
          connectionStatus: updated.connectionStatus,
          stoppedAt: toIso(updated.stoppedAt),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[Admin Session PATCH Error]:", error);
    return NextResponse.json(
      { error: "Unable to update session." },
      { status: 500 },
    );
  }
}
