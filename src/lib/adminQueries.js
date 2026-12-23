import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import Application from "@/models/Application";
import Payment from "@/models/Payment";
import BrowserSession from "@/models/BrowserSession";
import Session from "@/models/Session";
import SupportMessage from "@/models/SupportMessage";

export const ALLOWED_USER_ROLES = ["STUDENT", "ADMIN"];
export const ALLOWED_APP_STATUSES = ["SUBMITTED", "IN_PROGRESS", "COMPLETED"];
export const ALLOWED_PAYMENT_STATUSES = ["PENDING", "APPROVED", "REJECTED"];
export const ALLOWED_PAYMENT_METHODS = [
  "JAZZCASH",
  "EASYPAISA",
  "BANK_TRANSFER",
];

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parsePagination(
  rawPage,
  rawLimit,
  defaultLimit = 15,
  maxLimit = 50,
) {
  const pageNum = Number.parseInt(String(rawPage ?? "1"), 10);
  const limitNum = Number.parseInt(
    String(rawLimit ?? String(defaultLimit)),
    10,
  );

  const page = Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1;
  const limit =
    Number.isFinite(limitNum) && limitNum > 0
      ? Math.min(limitNum, maxLimit)
      : defaultLimit;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function buildPaginationMeta(page, limit, total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page: Math.min(page, totalPages),
    limit,
    total,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

function serializePlainList(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    if (typeof item === "string" || typeof item === "number")
      return String(item);
    if (item && typeof item === "object") {
      return (
        item.name ||
        item.label ||
        item.title ||
        item.centre ||
        item.number ||
        item.phone ||
        JSON.stringify(item)
      );
    }
    return String(item ?? "");
  });
}

/**
 * Paginated Users list with batched application/payment/session summaries.
 */
export async function getUsersList({
  search = "",
  role = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedRole = ALLOWED_USER_ROLES.includes(role) ? role : "ALL";
  const { page, limit, skip } = parsePagination(rawPage, rawLimit, 15, 50);

  const filter = {};
  if (normalizedRole !== "ALL") {
    filter.role = normalizedRole;
  }
  if (trimmedSearch) {
    const rx = new RegExp(escapeRegex(trimmedSearch), "i");
    filter.$or = [{ fullName: rx }, { email: rx }, { phone: rx }];
  }

  const [roleAgg, total, userDocs] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    User.countDocuments(filter),
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select("_id fullName email phone role createdAt updatedAt")
      .lean(),
  ]);

  const counts = { total: 0, STUDENT: 0, ADMIN: 0 };
  for (const row of roleAgg) {
    const c = Number(row.count) || 0;
    counts.total += c;
    if (row._id in counts) counts[row._id] = c;
  }

  const objectIds = userDocs.map((u) => u._id);

  let appByUser = new Map();
  let paymentByUser = new Map();
  let sessionsByUser = new Map();

  if (objectIds.length > 0) {
    const [appDocs, paymentAgg, sessionAgg] = await Promise.all([
      Application.find({ userId: { $in: objectIds } })
        .select("userId status licenceNumber")
        .lean(),
      Payment.aggregate([
        { $match: { userId: { $in: objectIds } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: "$userId",
            latestStatus: { $first: "$status" },
            count: { $sum: 1 },
            approvedCount: {
              $sum: { $cond: [{ $eq: ["$status", "APPROVED"] }, 1, 0] },
            },
          },
        },
      ]),
      BrowserSession.aggregate([
        { $match: { ownerId: { $in: objectIds } } },
        { $group: { _id: "$ownerId", count: { $sum: 1 } } },
      ]),
    ]);

    appByUser = new Map(appDocs.map((a) => [a.userId.toString(), a]));
    paymentByUser = new Map(paymentAgg.map((p) => [p._id.toString(), p]));
    sessionsByUser = new Map(
      sessionAgg.map((s) => [s._id.toString(), s.count]),
    );
  }

  const users = userDocs.map((u) => {
    const id = u._id.toString();
    const app = appByUser.get(id);
    const pay = paymentByUser.get(id);
    return {
      id,
      fullName: u.fullName || "Unnamed User",
      email: u.email || "",
      phone: u.phone || "",
      role: u.role || "STUDENT",
      hasApplication: Boolean(app),
      applicationStatus: app?.status || null,
      licenceNumber: app?.licenceNumber || "",
      paymentCount: Number(pay?.count) || 0,
      hasApprovedPayment: Number(pay?.approvedCount) > 0,
      latestPaymentStatus: pay?.latestStatus || null,
      browserSessionCount: Number(sessionsByUser.get(id)) || 0,
      createdAt: toIso(u.createdAt),
      updatedAt: toIso(u.updatedAt),
    };
  });

  return {
    users,
    counts,
    pagination: buildPaginationMeta(page, limit, total),
    filters: { search: trimmedSearch, role: normalizedRole },
  };
}

/**
 * Full single-user profile with related records (never returns password).
 */
export async function getUserDetail(userId) {
  if (!mongoose.isValidObjectId(userId)) return null;

  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const user = await User.findById(userId)
    .select("_id fullName email phone role createdAt updatedAt")
    .lean();

  if (!user) return null;

  const [application, payments, browserSessions, legacySession, tickets] =
    await Promise.all([
      Application.findOne({ userId: user._id }).lean(),
      Payment.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
      BrowserSession.find({ ownerId: user._id })
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .limit(20)
        .select(
          "_id sessionId status browserStatus connectionStatus currentUrl targetUrl activeViewerCount lastActivityAt createdAt",
        )
        .lean(),
      Session.findOne({ userId: user._id })
        .select(
          "_id sessionLabel status browserUrl startDate endDate foundSlot createdAt",
        )
        .lean(),
      SupportMessage.find({ userId: user._id })
        .sort({ createdAt: -1 })
        .limit(10)
        .select("_id ticketNumber category subject status createdAt")
        .lean(),
    ]);

  return {
    user: {
      id: user._id.toString(),
      fullName: user.fullName || "Unnamed User",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role || "STUDENT",
      createdAt: toIso(user.createdAt),
      updatedAt: toIso(user.updatedAt),
    },
    application: application
      ? {
          id: application._id.toString(),
          licenceNumber: application.licenceNumber || "",
          preferredLocation: application.preferredLocation || "",
          centres: serializePlainList(application.centres),
          alertNumbers: serializePlainList(application.alertNumbers),
          agreedTerms: Boolean(application.agreedTerms),
          startDate: toIso(application.startDate),
          endDate: toIso(application.endDate),
          status: application.status || "SUBMITTED",
          createdAt: toIso(application.createdAt),
          updatedAt: toIso(application.updatedAt),
        }
      : null,
    payments: payments.map((p) => ({
      id: p._id.toString(),
      paymentMethod: p.paymentMethod || "",
      amount: Number(p.amount) || 0,
      transactionId: p.transactionId || "",
      hasReceipt: Boolean(p.receiptUrl),
      status: p.status || "PENDING",
      rejectionReason: p.rejectionReason || "",
      reviewedAt: toIso(p.reviewedAt),
      createdAt: toIso(p.createdAt),
    })),
    browserSessions: browserSessions.map((s) => ({
      id: s._id.toString(),
      sessionId: s.sessionId || "",
      status: s.status || "STOPPED",
      browserStatus: s.browserStatus || "",
      connectionStatus: s.connectionStatus || "OFFLINE",
      currentUrl: s.currentUrl || s.targetUrl || "",
      activeViewerCount: Number(s.activeViewerCount) || 0,
      lastActivityAt: toIso(s.lastActivityAt),
      createdAt: toIso(s.createdAt),
    })),
    legacySession: legacySession
      ? {
          id: legacySession._id.toString(),
          sessionLabel: legacySession.sessionLabel || "",
          status: legacySession.status || "CLOSED",
          browserUrl: legacySession.browserUrl || "",
          startDate: toIso(legacySession.startDate),
          endDate: toIso(legacySession.endDate),
          foundSlot: legacySession.foundSlot
            ? String(legacySession.foundSlot)
            : "",
          createdAt: toIso(legacySession.createdAt),
        }
      : null,
    tickets: tickets.map((t) => ({
      id: t._id.toString(),
      ticketNumber: t.ticketNumber || "",
      category: t.category || "GENERAL_INQUIRY",
      subject: t.subject || "",
      status: t.status || "OPEN",
      createdAt: toIso(t.createdAt),
    })),
  };
}

/**
 * Paginated Applications list with search across licence, location, centres, and student info.
 */
export async function getApplicationsList({
  search = "",
  status = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedStatus = ALLOWED_APP_STATUSES.includes(status)
    ? status
    : "ALL";
  const { page, limit, skip } = parsePagination(rawPage, rawLimit, 15, 50);

  const filter = {};
  if (normalizedStatus !== "ALL") {
    filter.status = normalizedStatus;
  }

  if (trimmedSearch) {
    const rx = new RegExp(escapeRegex(trimmedSearch), "i");
    const matchingUsers = await User.find({
      $or: [{ fullName: rx }, { email: rx }, { phone: rx }],
    })
      .select("_id")
      .limit(100)
      .lean();
    const userIds = matchingUsers.map((u) => u._id);

    const orClauses = [
      { licenceNumber: rx },
      { preferredLocation: rx },
      { centres: rx },
    ];
    if (userIds.length > 0) {
      orClauses.push({ userId: { $in: userIds } });
    }
    filter.$or = orClauses;
  }

  const [statusAgg, total, appDocs] = await Promise.all([
    Application.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Application.countDocuments(filter),
    Application.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("userId", "fullName email phone")
      .lean(),
  ]);

  const counts = { total: 0, SUBMITTED: 0, IN_PROGRESS: 0, COMPLETED: 0 };
  for (const row of statusAgg) {
    const c = Number(row.count) || 0;
    counts.total += c;
    if (row._id in counts) counts[row._id] = c;
  }

  const applications = appDocs.map((a) => ({
    id: a._id.toString(),
    userId: a.userId?._id ? a.userId._id.toString() : "",
    userName: a.userId?.fullName || "Deleted User",
    userEmail: a.userId?.email || "",
    userPhone: a.userId?.phone || "",
    licenceNumber: a.licenceNumber || "",
    preferredLocation: a.preferredLocation || "",
    centres: serializePlainList(a.centres),
    alertNumbers: serializePlainList(a.alertNumbers),
    agreedTerms: Boolean(a.agreedTerms),
    startDate: toIso(a.startDate),
    endDate: toIso(a.endDate),
    status: a.status || "SUBMITTED",
    createdAt: toIso(a.createdAt),
    updatedAt: toIso(a.updatedAt),
  }));

  return {
    applications,
    counts,
    pagination: buildPaginationMeta(page, limit, total),
    filters: { search: trimmedSearch, status: normalizedStatus },
  };
}

/**
 * Paginated Payments list with global PKR totals and search across TID & student info.
 */
export async function getPaymentsList({
  search = "",
  status = "ALL",
  method = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedStatus = ALLOWED_PAYMENT_STATUSES.includes(status)
    ? status
    : "ALL";
  const normalizedMethod = ALLOWED_PAYMENT_METHODS.includes(method)
    ? method
    : "ALL";
  const { page, limit, skip } = parsePagination(rawPage, rawLimit, 15, 50);

  const filter = {};
  if (normalizedStatus !== "ALL") {
    filter.status = normalizedStatus;
  }
  if (normalizedMethod !== "ALL") {
    filter.paymentMethod = normalizedMethod;
  }

  if (trimmedSearch) {
    const rx = new RegExp(escapeRegex(trimmedSearch), "i");
    const matchingUsers = await User.find({
      $or: [{ fullName: rx }, { email: rx }, { phone: rx }],
    })
      .select("_id")
      .limit(100)
      .lean();
    const userIds = matchingUsers.map((u) => u._id);

    const orClauses = [{ transactionId: rx }];
    if (userIds.length > 0) {
      orClauses.push({ userId: { $in: userIds } });
    }
    filter.$or = orClauses;
  }

  const [statusAgg, total, paymentDocs] = await Promise.all([
    Payment.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          totalAmount: { $sum: "$amount" },
        },
      },
    ]),
    Payment.countDocuments(filter),
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("userId", "fullName email phone")
      .lean(),
  ]);

  const counts = { total: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 };
  const totals = { approvedRevenue: 0, pendingAmount: 0, rejectedAmount: 0 };

  for (const row of statusAgg) {
    const c = Number(row.count) || 0;
    const amt = Number(row.totalAmount) || 0;
    counts.total += c;
    if (row._id === "PENDING") {
      counts.PENDING = c;
      totals.pendingAmount = amt;
    } else if (row._id === "APPROVED") {
      counts.APPROVED = c;
      totals.approvedRevenue = amt;
    } else if (row._id === "REJECTED") {
      counts.REJECTED = c;
      totals.rejectedAmount = amt;
    }
  }

  const payments = paymentDocs.map((p) => ({
    id: p._id.toString(),
    userId: p.userId?._id ? p.userId._id.toString() : "",
    userName: p.userId?.fullName || "Deleted User",
    userEmail: p.userId?.email || "",
    userPhone: p.userId?.phone || "",
    paymentMethod: p.paymentMethod || "",
    amount: Number(p.amount) || 0,
    transactionId: p.transactionId || "",
    hasReceipt: Boolean(p.receiptUrl),
    status: p.status || "PENDING",
    rejectionReason: p.rejectionReason || "",
    reviewedAt: toIso(p.reviewedAt),
    createdAt: toIso(p.createdAt),
    updatedAt: toIso(p.updatedAt),
  }));

  return {
    payments,
    counts,
    totals,
    pagination: buildPaginationMeta(page, limit, total),
    filters: {
      search: trimmedSearch,
      status: normalizedStatus,
      method: normalizedMethod,
    },
  };
}
