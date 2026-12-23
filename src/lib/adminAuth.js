import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getClientIp, requireAuthUser } from "@/lib/sessionSecurity";
import User from "@/models/User";
import AdminAuditLog from "@/models/AdminAuditLog";

/**
 * Verifies the signed-in cookie and confirms role === "ADMIN" directly in MongoDB.
 */
export async function getVerifiedAdmin() {
  const sessionUser = await requireAuthUser();
  if (!sessionUser || !sessionUser.userId) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Please sign in.",
    };
  }

  if (!mongoose.isValidObjectId(sessionUser.userId)) {
    return {
      ok: false,
      status: 401,
      error: "Invalid session identifier. Please sign in again.",
    };
  }

  const db = await connectDB();
  if (!db) {
    return {
      ok: false,
      status: 503,
      error: "Database is unavailable. Admin access requires MongoDB.",
    };
  }

  const dbUser = await User.findById(sessionUser.userId)
    .select("_id fullName email phone role createdAt")
    .lean();

  if (!dbUser) {
    return {
      ok: false,
      status: 401,
      error: "Account no longer exists. Please sign in again.",
    };
  }

  if (dbUser.role !== "ADMIN") {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Administrator privileges required.",
    };
  }

  return {
    ok: true,
    admin: {
      id: dbUser._id.toString(),
      userId: dbUser._id.toString(),
      fullName: dbUser.fullName,
      email: dbUser.email,
      phone: dbUser.phone || "",
      role: dbUser.role,
    },
  };
}

/**
 * Guard for /api/admin/** route handlers.
 */
export async function requireAdminApi() {
  const result = await getVerifiedAdmin();
  if (!result.ok) {
    return {
      admin: null,
      errorResponse: NextResponse.json(
        { error: result.error },
        { status: result.status },
      ),
    };
  }

  return { admin: result.admin, errorResponse: null };
}

/**
 * Guard for src/app/(admin)/** Server Components.
 * Redirects unauthenticated users to /signin and non-admins to /.
 * Returns { admin: null, dbError: true, error } if MongoDB is unreachable.
 */
export async function requireAdminPage(redirectPath = "/admin") {
  const result = await getVerifiedAdmin();

  if (!result.ok) {
    if (result.status === 401) {
      const target =
        typeof redirectPath === "string" && redirectPath.startsWith("/admin")
          ? redirectPath
          : "/admin";
      redirect(`/signin?redirect=${encodeURIComponent(target)}`);
    }

    if (result.status === 403) {
      redirect("/");
    }

    return {
      admin: null,
      dbError: true,
      error: result.error,
    };
  }

  return {
    admin: result.admin,
    dbError: false,
    error: null,
  };
}

/**
 * Writes an audit record without failing the parent mutation if logging throws.
 * Never pass passwords, raw share tokens, or secrets into metadata.
 */
export async function logAdminAction({
  admin,
  action,
  targetType,
  targetId,
  targetLabel = "",
  metadata = {},
  request = null,
}) {
  if (!admin?.id || !action || !targetType || !targetId) return null;
  if (mongoose.connection.readyState !== 1) return null;

  try {
    const ipAddress = request ? getClientIp(request) : "";
    return await AdminAuditLog.create({
      adminId: admin.id,
      adminEmail: String(admin.email || "")
        .toLowerCase()
        .trim(),
      adminName: String(admin.fullName || "")
        .trim()
        .slice(0, 120),
      action: String(action).trim().slice(0, 80),
      targetType,
      targetId: String(targetId).trim().slice(0, 120),
      targetLabel: String(targetLabel || "")
        .trim()
        .slice(0, 180),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
      ipAddress: String(ipAddress || "").slice(0, 80),
    });
  } catch (error) {
    console.warn("[AdminAuditLog] Failed to record action:", error?.message);
    return null;
  }
}
