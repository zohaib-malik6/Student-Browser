import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { ALLOWED_SUPPORT_STATUSES } from "@/lib/adminOpsQueries";
import { toIso } from "@/lib/adminQueries";
import SupportMessage from "@/models/SupportMessage";

export async function PATCH(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nextStatus = String(body?.status || "").trim().toUpperCase();
  if (!ALLOWED_SUPPORT_STATUSES.includes(nextStatus)) {
    return NextResponse.json(
      { error: "Invalid status. Allowed values are OPEN or RESOLVED." },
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

    const existing = await SupportMessage.findById(id)
      .select("_id ticketNumber email subject status")
      .lean();

    if (!existing) {
      return NextResponse.json(
        { error: "Support ticket not found." },
        { status: 404 }
      );
    }

    if (existing.status === nextStatus) {
      return NextResponse.json(
        {
          message: `Ticket is already ${nextStatus}.`,
          ticket: {
            id: existing._id.toString(),
            status: existing.status,
          },
        },
        { status: 200 }
      );
    }

    const updated = await SupportMessage.findByIdAndUpdate(
      id,
      { $set: { status: nextStatus } },
      { new: true, runValidators: true }
    ).lean();

    await logAdminAction({
      admin,
      action:
        nextStatus === "RESOLVED"
          ? "SUPPORT_TICKET_RESOLVED"
          : "SUPPORT_TICKET_REOPENED",
      targetType: "SUPPORT_TICKET",
      targetId: updated._id.toString(),
      targetLabel: `${updated.ticketNumber} (${updated.email})`,
      metadata: {
        previousStatus: existing.status,
        newStatus: nextStatus,
        subject: updated.subject,
      },
      request,
    });

    return NextResponse.json(
      {
        message:
          nextStatus === "RESOLVED"
            ? "Support ticket marked as resolved."
            : "Support ticket reopened.",
        ticket: {
          id: updated._id.toString(),
          userId: updated.userId ? updated.userId.toString() : "",
          ticketNumber: updated.ticketNumber || "",
          fullName: updated.fullName || "Guest",
          email: updated.email || "",
          category: updated.category || "GENERAL_INQUIRY",
          subject: updated.subject || "",
          message: updated.message || "",
          status: updated.status,
          createdAt: toIso(updated.createdAt),
          updatedAt: toIso(updated.updatedAt),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Admin Support PATCH Error]:", error);
    return NextResponse.json(
      { error: "Unable to update ticket status." },
      { status: 500 }
    );
  }
}