import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { ACTIVE_BROWSER_STATUSES } from "@/lib/adminOverview";
import { escapeRegex, parsePagination, toIso } from "@/lib/adminQueries";
import User from "@/models/User";
import BrowserSession from "@/models/BrowserSession";
import SessionParticipant from "@/models/SessionParticipant";
import SessionShare from "@/models/SessionShare";
import Session from "@/models/Session";
import SupportMessage from "@/models/SupportMessage";

export const ALLOWED_BROWSER_STATUS_FILTERS = [
  "ALL",
  "ACTIVE",
  "PROVISIONING",
  "RUNNING",
  "IDLE",
  "DISCONNECTED",
  "STOPPED",
  "EXPIRED",
  "FAILED",
];

export const ALLOWED_LEGACY_STATUSES = ["ACTIVE", "PAUSED", "CLOSED"];

export const ALLOWED_SUPPORT_STATUSES = ["OPEN", "RESOLVED"];

export const ALLOWED_SUPPORT_CATEGORIES = [
  "PAYMENT_VERIFICATION",
  "CLOUD_BROWSER_ACCESS",
  "BOOKING_PREFERENCES",
  "GENERAL_INQUIRY",
];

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
        JSON.stringify(item)
      );
    }
    return String(item ?? "");
  });
}

function serializeFoundSlot(slot) {
  if (!slot) return "";
  if (typeof slot === "string" || typeof slot === "number") return String(slot);
  if (slot instanceof Date) return toIso(slot) || "";
  if (typeof slot === "object") {
    try {
      return JSON.stringify(slot);
    } catch {
      return String(slot);
    }
  }
  return String(slot);
}

/**
 * Paginated live/historical Cloud Browser sessions with batched participant & share counts.
 */
export async function getBrowserSessionsList({
  search = "",
  status = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedStatus = ALLOWED_BROWSER_STATUS_FILTERS.includes(status)
    ? status
    : "ALL";
  const { page, limit, skip } = parsePagination(rawPage, rawLimit, 15, 50);

  const filter = {};
  if (normalizedStatus === "ACTIVE") {
    filter.status = { $in: ACTIVE_BROWSER_STATUSES };
  } else if (normalizedStatus !== "ALL") {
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
      { sessionId: rx },
      { workerId: rx },
      { currentUrl: rx },
      { pageTitle: rx },
    ];
    if (userIds.length > 0) {
      orClauses.push({ ownerId: { $in: userIds } });
    }
    filter.$or = orClauses;
  }

  const [statusAgg, total, sessionDocs] = await Promise.all([
    BrowserSession.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    BrowserSession.countDocuments(filter),
    BrowserSession.find(filter)
      .sort({ lastActivityAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("ownerId", "fullName email phone")
      .lean(),
  ]);

  const counts = {
    total: 0,
    ACTIVE: 0,
    PROVISIONING: 0,
    RUNNING: 0,
    IDLE: 0,
    DISCONNECTED: 0,
    STOPPED: 0,
    EXPIRED: 0,
    FAILED: 0,
  };

  for (const row of statusAgg) {
    const c = Number(row.count) || 0;
    counts.total += c;
    if (row._id in counts) counts[row._id] = c;
    if (ACTIVE_BROWSER_STATUSES.includes(row._id)) counts.ACTIVE += c;
  }

  const sessionIds = sessionDocs.map((s) => s.sessionId).filter(Boolean);
  let participantCounts = new Map();
  let activeShareCounts = new Map();

  if (sessionIds.length > 0) {
    const now = new Date();
    const [pAgg, sAgg] = await Promise.all([
      SessionParticipant.aggregate([
        { $match: { sessionId: { $in: sessionIds }, revokedAt: null } },
        {
          $group: {
            _id: "$sessionId",
            total: { $sum: 1 },
            connected: {
              $sum: {
                $cond: [{ $eq: ["$connectionStatus", "CONNECTED"] }, 1, 0],
              },
            },
          },
        },
      ]),
      SessionShare.aggregate([
        {
          $match: {
            sessionId: { $in: sessionIds },
            revokedAt: null,
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
          },
        },
        { $group: { _id: "$sessionId", count: { $sum: 1 } } },
      ]),
    ]);

    participantCounts = new Map(pAgg.map((r) => [r._id, r]));
    activeShareCounts = new Map(sAgg.map((r) => [r._id, Number(r.count) || 0]));
  }

  const sessions = sessionDocs.map((s) => {
    const pStats = participantCounts.get(s.sessionId);
    return {
      id: s._id.toString(),
      sessionId: s.sessionId || "",
      ownerId: s.ownerId?._id ? s.ownerId._id.toString() : "",
      ownerName: s.ownerId?.fullName || "Deleted User",
      ownerEmail: s.ownerId?.email || "",
      workerId: s.workerId || "",
      status: s.status || "STOPPED",
      isActive: ACTIVE_BROWSER_STATUSES.includes(s.status),
      browserStatus: s.browserStatus || "",
      connectionStatus: s.connectionStatus || "OFFLINE",
      targetUrl: s.targetUrl || "",
      currentUrl: s.currentUrl || s.targetUrl || "",
      pageTitle: s.pageTitle || "",
      statusReason: s.statusReason || "",
      ownerConnected: Boolean(s.ownerConnected),
      activeViewerCount: Number(s.activeViewerCount) || 0,
      participantCount: Number(pStats?.total) || 0,
      connectedCount: Number(pStats?.connected) || 0,
      activeShareCount: Number(activeShareCounts.get(s.sessionId)) || 0,
      lastActivityAt: toIso(s.lastActivityAt),
      lastHeartbeatAt: toIso(s.lastHeartbeatAt),
      expiresAt: toIso(s.expiresAt),
      stoppedAt: toIso(s.stoppedAt),
      createdAt: toIso(s.createdAt),
    };
  });

  return {
    sessions,
    counts,
    pagination: buildPaginationMeta(page, limit, total),
    filters: { search: trimmedSearch, status: normalizedStatus },
  };
}

/**
 * Full single BrowserSession detail including participants and share links
 * (never exposes tokenHash).
 */
export async function getBrowserSessionDetail(id) {
  if (!mongoose.isValidObjectId(id)) return null;

  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const session = await BrowserSession.findById(id)
    .populate("ownerId", "fullName email phone")
    .lean();

  if (!session) return null;

  const [participants, shares] = await Promise.all([
    SessionParticipant.find({ sessionId: session.sessionId })
      .sort({ revokedAt: 1, lastSeenAt: -1, joinedAt: -1 })
      .populate("userId", "fullName email")
      .lean(),
    SessionShare.find({ sessionId: session.sessionId })
      .sort({ revokedAt: 1, createdAt: -1 })
      .select(
        "_id shareId sessionId tokenHint label role requireAuth expiresAt revokedAt revokedBy maxUses useCount lastUsedAt createdAt",
      )
      .lean(),
  ]);

  const now = Date.now();

  return {
    session: {
      id: session._id.toString(),
      sessionId: session.sessionId || "",
      ownerId: session.ownerId?._id ? session.ownerId._id.toString() : "",
      ownerName: session.ownerId?.fullName || "Deleted User",
      ownerEmail: session.ownerId?.email || "",
      ownerPhone: session.ownerId?.phone || "",
      workerId: session.workerId || "",
      status: session.status || "STOPPED",
      isActive: ACTIVE_BROWSER_STATUSES.includes(session.status),
      browserStatus: session.browserStatus || "",
      connectionStatus: session.connectionStatus || "OFFLINE",
      targetUrl: session.targetUrl || "",
      currentUrl: session.currentUrl || session.targetUrl || "",
      pageTitle: session.pageTitle || "",
      statusReason: session.statusReason || "",
      ownerConnected: Boolean(session.ownerConnected),
      activeViewerCount: Number(session.activeViewerCount) || 0,
      lastActivityAt: toIso(session.lastActivityAt),
      lastHeartbeatAt: toIso(session.lastHeartbeatAt),
      expiresAt: toIso(session.expiresAt),
      stoppedAt: toIso(session.stoppedAt),
      createdAt: toIso(session.createdAt),
    },
    participants: participants.map((p) => ({
      id: p._id.toString(),
      participantId: p.participantId || "",
      shareId: p.shareId || "",
      userId: p.userId?._id ? p.userId._id.toString() : "",
      userEmail: p.userId?.email || "",
      displayName: p.displayName || p.userId?.fullName || "Participant",
      role: p.role || "VIEWER",
      connectionStatus: p.connectionStatus || "DISCONNECTED",
      joinedAt: toIso(p.joinedAt),
      lastSeenAt: toIso(p.lastSeenAt),
      revokedAt: toIso(p.revokedAt),
    })),
    shares: shares.map((sh) => {
      const expiresAtIso = toIso(sh.expiresAt);
      const isExpired = Boolean(
        sh.expiresAt && new Date(sh.expiresAt).getTime() <= now,
      );
      return {
        id: sh._id.toString(),
        shareId: sh.shareId || "",
        tokenHint: sh.tokenHint || "",
        label: sh.label || "Shared Access Link",
        role: sh.role || "VIEWER",
        requireAuth: Boolean(sh.requireAuth),
        maxUses: sh.maxUses ?? null,
        useCount: Number(sh.useCount) || 0,
        expiresAt: expiresAtIso,
        isExpired,
        revokedAt: toIso(sh.revokedAt),
        lastUsedAt: toIso(sh.lastUsedAt),
        createdAt: toIso(sh.createdAt),
      };
    }),
  };
}

/**
 * Paginated legacy Session records (uniqueToken is never exposed).
 */
export async function getLegacySessionsList({
  search = "",
  status = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedStatus = ALLOWED_LEGACY_STATUSES.includes(status)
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

    const orClauses = [{ sessionLabel: rx }, { browserUrl: rx }];
    if (userIds.length > 0) {
      orClauses.push({ userId: { $in: userIds } });
    }
    filter.$or = orClauses;
  }

  const [statusAgg, total, sessionDocs] = await Promise.all([
    Session.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Session.countDocuments(filter),
    Session.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select(
        "_id userId sessionLabel browserUrl status centres startDate endDate foundSlot createdAt updatedAt",
      )
      .populate("userId", "fullName email phone")
      .lean(),
  ]);

  const counts = { total: 0, ACTIVE: 0, PAUSED: 0, CLOSED: 0 };
  for (const row of statusAgg) {
    const c = Number(row.count) || 0;
    counts.total += c;
    if (row._id in counts) counts[row._id] = c;
  }

  const sessions = sessionDocs.map((s) => ({
    id: s._id.toString(),
    userId: s.userId?._id ? s.userId._id.toString() : "",
    userName: s.userId?.fullName || "Deleted User",
    userEmail: s.userId?.email || "",
    sessionLabel: s.sessionLabel || "",
    browserUrl: s.browserUrl || "",
    status: s.status || "CLOSED",
    centres: serializePlainList(s.centres),
    startDate: toIso(s.startDate),
    endDate: toIso(s.endDate),
    foundSlot: serializeFoundSlot(s.foundSlot),
    createdAt: toIso(s.createdAt),
    updatedAt: toIso(s.updatedAt),
  }));

  return {
    sessions,
    counts,
    pagination: buildPaginationMeta(page, limit, total),
    filters: { search: trimmedSearch, status: normalizedStatus },
  };
}

/**
 * Paginated SupportMessage tickets queue with status & category filters.
 */
export async function getSupportTicketsList({
  search = "",
  status = "ALL",
  category = "ALL",
  page: rawPage = 1,
  limit: rawLimit = 15,
} = {}) {
  const db = await connectDB();
  if (!db) throw new Error("Database is unavailable.");

  const trimmedSearch = String(search || "").trim();
  const normalizedStatus = ALLOWED_SUPPORT_STATUSES.includes(status)
    ? status
    : "ALL";
  const normalizedCategory = ALLOWED_SUPPORT_CATEGORIES.includes(category)
    ? category
    : "ALL";
  const { page, limit, skip } = parsePagination(rawPage, rawLimit, 15, 50);

  const filter = {};
  if (normalizedStatus !== "ALL") {
    filter.status = normalizedStatus;
  }
  if (normalizedCategory !== "ALL") {
    filter.category = normalizedCategory;
  }
  if (trimmedSearch) {
    const rx = new RegExp(escapeRegex(trimmedSearch), "i");
    filter.$or = [
      { ticketNumber: rx },
      { fullName: rx },
      { email: rx },
      { subject: rx },
      { message: rx },
    ];
  }

  const [statusAgg, total, ticketDocs] = await Promise.all([
    SupportMessage.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    SupportMessage.countDocuments(filter),
    SupportMessage.find(filter)
      .sort({ status: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const counts = { total: 0, OPEN: 0, RESOLVED: 0 };
  for (const row of statusAgg) {
    const c = Number(row.count) || 0;
    counts.total += c;
    if (row._id in counts) counts[row._id] = c;
  }

  const tickets = ticketDocs.map((t) => ({
    id: t._id.toString(),
    userId: t.userId ? t.userId.toString() : "",
    ticketNumber: t.ticketNumber || "",
    fullName: t.fullName || "Guest",
    email: t.email || "",
    category: t.category || "GENERAL_INQUIRY",
    subject: t.subject || "",
    message: t.message || "",
    status: t.status || "OPEN",
    createdAt: toIso(t.createdAt),
    updatedAt: toIso(t.updatedAt),
  }));

  return {
    tickets,
    counts,
    pagination: buildPaginationMeta(page, limit, total),
    filters: {
      search: trimmedSearch,
      status: normalizedStatus,
      category: normalizedCategory,
    },
  };
}
