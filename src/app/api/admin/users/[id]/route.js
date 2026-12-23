import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { logAdminAction, requireAdminApi } from "@/lib/adminAuth";
import { ALLOWED_USER_ROLES, getUserDetail, toIso } from "@/lib/adminQueries";
import User from "@/models/User";

export async function GET(_request, { params }) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    const detail = await getUserDetail(id);
    if (!detail) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    return NextResponse.json(detail, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin User Detail GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load user details." },
      { status: 500 },
    );
  }
}

export async function PATCH(request, { params }) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nextRole = String(body?.role || "")
    .trim()
    .toUpperCase();
  if (!ALLOWED_USER_ROLES.includes(nextRole)) {
    return NextResponse.json(
      { error: "Invalid role. Allowed values are STUDENT or ADMIN." },
      { status: 400 },
    );
  }

  if (id === admin.id && nextRole !== "ADMIN") {
    return NextResponse.json(
      { error: "You cannot demote your own administrator account." },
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

    const existing = await User.findById(id)
      .select("_id fullName email phone role createdAt updatedAt")
      .lean();

    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (existing.role === nextRole) {
      return NextResponse.json(
        {
          message: `Account is already ${nextRole}.`,
          user: {
            id: existing._id.toString(),
            fullName: existing.fullName,
            email: existing.email,
            phone: existing.phone || "",
            role: existing.role,
            createdAt: toIso(existing.createdAt),
            updatedAt: toIso(existing.updatedAt),
          },
        },
        { status: 200 },
      );
    }

    if (existing.role === "ADMIN" && nextRole !== "ADMIN") {
      const adminCount = await User.countDocuments({ role: "ADMIN" });
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: "Cannot demote the last remaining administrator." },
          { status: 409 },
        );
      }
    }

    const updated = await User.findOneAndUpdate(
      { _id: id, role: existing.role },
      { $set: { role: nextRole } },
      { new: true, runValidators: true },
    )
      .select("_id fullName email phone role createdAt updatedAt")
      .lean();

    if (!updated) {
      return NextResponse.json(
        { error: "User role was modified concurrently. Please refresh." },
        { status: 409 },
      );
    }

    await logAdminAction({
      admin,
      action: "USER_ROLE_UPDATED",
      targetType: "USER",
      targetId: updated._id.toString(),
      targetLabel: updated.email,
      metadata: { previousRole: existing.role, newRole: nextRole },
      request,
    });

    return NextResponse.json(
      {
        message: `Role updated to ${nextRole}.`,
        user: {
          id: updated._id.toString(),
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone || "",
          role: updated.role,
          createdAt: toIso(updated.createdAt),
          updatedAt: toIso(updated.updatedAt),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[Admin User PATCH Error]:", error);
    return NextResponse.json(
      { error: "Unable to update user role." },
      { status: 500 },
    );
  }
}
