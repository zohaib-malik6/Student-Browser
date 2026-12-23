import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { toIso } from "@/lib/adminQueries";
import Payment from "@/models/Payment";

export async function PATCH(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid payment ID." }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body?.action || "")
    .trim()
    .toUpperCase();
  if (action !== "APPROVE" && action !== "REJECT") {
    return NextResponse.json(
      { error: "Invalid action. Allowed values are APPROVE or REJECT." },
      { status: 400 },
    );
  }

  const rejectionReason = String(body?.rejectionReason || "").trim();
  if (action === "REJECT") {
    if (rejectionReason.length < 3 || rejectionReason.length > 300) {
      return NextResponse.json(
        {
          error:
            "Please provide a rejection reason between 3 and 300 characters.",
        },
        { status: 400 },
      );
    }
  }

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database is unavailable." },
        { status: 503 },
      );
    }

    const existing = await Payment.findById(id)
      .select("_id userId transactionId amount paymentMethod status")
      .lean();

    if (!existing) {
      return NextResponse.json(
        { error: "Payment not found." },
        { status: 404 },
      );
    }

    if (existing.status !== "PENDING") {
      return NextResponse.json(
        {
          error: `Payment is already ${existing.status.toLowerCase()} and cannot be modified.`,
        },
        { status: 409 },
      );
    }

    if (action === "APPROVE") {
      const otherApproved = await Payment.findOne({
        userId: existing.userId,
        status: "APPROVED",
        _id: { $ne: existing._id },
      })
        .select("_id transactionId")
        .lean();

      if (otherApproved) {
        return NextResponse.json(
          {
            error: `This student already has an approved payment (TID: ${otherApproved.transactionId}).`,
          },
          { status: 409 },
        );
      }
    }

    const updateFields =
      action === "APPROVE"
        ? {
            status: "APPROVED",
            rejectionReason: "",
            reviewedAt: new Date(),
          }
        : {
            status: "REJECTED",
            rejectionReason,
            reviewedAt: new Date(),
          };

    const updated = await Payment.findOneAndUpdate(
      { _id: id, status: "PENDING" },
      { $set: updateFields },
      { new: true, runValidators: true },
    )
      .populate("userId", "fullName email phone")
      .lean();

    if (!updated) {
      return NextResponse.json(
        {
          error:
            "This payment was already reviewed by another administrator. Please refresh.",
        },
        { status: 409 },
      );
    }

    await logAdminAction({
      admin,
      action: action === "APPROVE" ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED",
      targetType: "PAYMENT",
      targetId: updated._id.toString(),
      targetLabel: `${updated.transactionId} (${updated.userId?.email || "student"})`,
      metadata: {
        amount: Number(updated.amount) || 0,
        paymentMethod: updated.paymentMethod,
        transactionId: updated.transactionId,
        ...(action === "REJECT" ? { rejectionReason } : {}),
      },
      request,
    });

    return NextResponse.json(
      {
        message:
          action === "APPROVE"
            ? "Payment approved successfully."
            : "Payment rejected.",
        payment: {
          id: updated._id.toString(),
          userId: updated.userId?._id ? updated.userId._id.toString() : "",
          userName: updated.userId?.fullName || "Deleted User",
          userEmail: updated.userId?.email || "",
          userPhone: updated.userId?.phone || "",
          paymentMethod: updated.paymentMethod || "",
          amount: Number(updated.amount) || 0,
          transactionId: updated.transactionId || "",
          hasReceipt: Boolean(updated.receiptUrl),
          status: updated.status,
          rejectionReason: updated.rejectionReason || "",
          reviewedAt: toIso(updated.reviewedAt),
          createdAt: toIso(updated.createdAt),
          updatedAt: toIso(updated.updatedAt),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[Admin Payment PATCH Error]:", error);
    return NextResponse.json(
      { error: "Unable to process payment decision." },
      { status: 500 },
    );
  }
}
