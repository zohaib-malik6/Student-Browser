import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { ALLOWED_APP_STATUSES, toIso } from "@/lib/adminQueries";
import Application from "@/models/Application";

export async function PATCH(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: "Invalid application ID." },
      { status: 400 },
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nextStatus = String(body?.status || "")
    .trim()
    .toUpperCase();
  if (!ALLOWED_APP_STATUSES.includes(nextStatus)) {
    return NextResponse.json(
      {
        error:
          "Invalid status. Allowed values are SUBMITTED, IN_PROGRESS, or COMPLETED.",
      },
      { status: 400 },
    );
  }

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database is unavailable." },
        { status: 503 },
      );
    }

    const existing = await Application.findById(id)
      .populate("userId", "fullName email")
      .lean();

    if (!existing) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 },
      );
    }

    if (existing.status === nextStatus) {
      return NextResponse.json(
        {
          message: `Application is already ${nextStatus}.`,
          application: {
            id: existing._id.toString(),
            status: existing.status,
            updatedAt: toIso(existing.updatedAt),
          },
        },
        { status: 200 },
      );
    }

    const updated = await Application.findByIdAndUpdate(
      id,
      { $set: { status: nextStatus } },
      { new: true, runValidators: true },
    )
      .populate("userId", "fullName email phone")
      .lean();

    const targetLabel = updated?.userId?.email || updated?.licenceNumber || id;

    await logAdminAction({
      admin,
      action: "APPLICATION_STATUS_UPDATED",
      targetType: "APPLICATION",
      targetId: id,
      targetLabel,
      metadata: {
        previousStatus: existing.status,
        newStatus: nextStatus,
        licenceNumber: updated?.licenceNumber || "",
      },
      request,
    });

    return NextResponse.json(
      {
        message: "Application status updated.",
        application: {
          id: updated._id.toString(),
          status: updated.status,
          updatedAt: toIso(updated.updatedAt),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[Admin Application PATCH Error]:", error);
    return NextResponse.json(
      { error: "Unable to update application status." },
      { status: 500 },
    );
  }
}
