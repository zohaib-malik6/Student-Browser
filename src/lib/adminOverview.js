import { connectDB } from "@/lib/db";
import { getWorkerHealth } from "@/lib/adminWorker";
import User from "@/models/User";
import Application from "@/models/Application";
import Payment from "@/models/Payment";
import BrowserSession from "@/models/BrowserSession";
import Session from "@/models/Session";
import SupportMessage from "@/models/SupportMessage";
import AdminAuditLog from "@/models/AdminAuditLog";

export const ACTIVE_BROWSER_STATUSES = [
  "PROVISIONING",
  "RUNNING",
  "IDLE",
  "DISCONNECTED",
];

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Lightweight badge counts for the Admin sidebar.
 */
export async function getAdminSidebarCounts() {
  const db = await connectDB();
  if (!db) {
    return {
      pendingPayments: 0,
      openTickets: 0,
      activeSessions: 0,
    };
  }

  const [pendingPayments, openTickets, activeSessions] = await Promise.all([
    Payment.countDocuments({ status: "PENDING" }),
    SupportMessage.countDocuments({ status: "OPEN" }),
    BrowserSession.countDocuments({ status: { $in: ACTIVE_BROWSER_STATUSES } }),
  ]);

  return {
    pendingPayments,
    openTickets,
    activeSessions,
  };
}

/**
 * Fetches full Admin Overview metrics, breakdowns, live worker health,
 * and recent records. Safe to pass directly into Client Components.
 */
export async function getAdminOverviewData() {
  const db = await connectDB();
  if (!db) {
    throw new Error("Database is unavailable.");
  }

  const [
    userAgg,
    appAgg,
    paymentAgg,
    browserAgg,
    legacyAgg,
    supportAgg,
    recentUsersDocs,
    recentPaymentsDocs,
    recentTicketsDocs,
    recentSessionsDocs,
    recentLogsDocs,
    workerHealth,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    Application.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Payment.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          totalAmount: { $sum: "$amount" },
        },
      },
    ]),
    BrowserSession.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Session.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    SupportMessage.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    User.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .select("_id fullName email role createdAt")
      .lean(),
    Payment.find({})
      .sort({ createdAt: -1 })
      .limit(6)
      .select("_id userId paymentMethod amount transactionId status createdAt")
      .populate("userId", "fullName email")
      .lean(),
    SupportMessage.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .select("_id ticketNumber fullName email category subject status createdAt")
      .lean(),
    BrowserSession.find({})
      .sort({ lastActivityAt: -1, createdAt: -1 })
      .limit(5)
      .select(
        "_id sessionId ownerId status browserStatus connectionStatus currentUrl targetUrl activeViewerCount ownerConnected lastActivityAt"
      )
      .populate("ownerId", "fullName email")
      .lean(),
    AdminAuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(8)
      .select("_id adminName adminEmail action targetType targetId targetLabel createdAt")
      .lean(),
    getWorkerHealth({ timeoutMs: 3500 }),
  ]);

  // Users summary
  const users = { total: 0, students: 0, admins: 0 };
  for (const row of userAgg) {
    const count = Number(row.count) || 0;
    users.total += count;
    if (row._id === "ADMIN") users.admins += count;
    else if (row._id === "STUDENT") users.students += count;
  }

  // Applications summary
  const applications = { total: 0, SUBMITTED: 0, IN_PROGRESS: 0, COMPLETED: 0 };
  for (const row of appAgg) {
    const count = Number(row.count) || 0;
    applications.total += count;
    if (row._id in applications) applications[row._id] = count;
  }

  // Payments & revenue summary
  const payments = {
    total: 0,
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    approvedRevenue: 0,
    pendingAmount: 0,
    rejectedAmount: 0,
  };
  for (const row of paymentAgg) {
    const count = Number(row.count) || 0;
    const amount = Number(row.totalAmount) || 0;
    payments.total += count;
    if (row._id === "PENDING") {
      payments.PENDING = count;
      payments.pendingAmount = amount;
    } else if (row._id === "APPROVED") {
      payments.APPROVED = count;
      payments.approvedRevenue = amount;
    } else if (row._id === "REJECTED") {
      payments.REJECTED = count;
      payments.rejectedAmount = amount;
    }
  }

  // Browser sessions summary
  const browserSessions = {
    total: 0,
    active: 0,
    PROVISIONING: 0,
    RUNNING: 0,
    IDLE: 0,
    DISCONNECTED: 0,
    STOPPED: 0,
    EXPIRED: 0,
    FAILED: 0,
  };
  for (const row of browserAgg) {
    const count = Number(row.count) || 0;
    browserSessions.total += count;
    if (row._id in browserSessions) browserSessions[row._id] = count;
    if (ACTIVE_BROWSER_STATUSES.includes(row._id)) {
      browserSessions.active += count;
    }
  }

  // Legacy sessions summary
  const legacySessions = { total: 0, ACTIVE: 0, PAUSED: 0, CLOSED: 0 };
  for (const row of legacyAgg) {
    const count = Number(row.count) || 0;
    legacySessions.total += count;
    if (row._id in legacySessions) legacySessions[row._id] = count;
  }

  // Support tickets summary
  const support = { total: 0, OPEN: 0, RESOLVED: 0 };
  for (const row of supportAgg) {
    const count = Number(row.count) || 0;
    support.total += count;
    if (row._id in support) support[row._id] = count;
  }

  return {
    generatedAt: new Date().toISOString(),
    dbConnected: true,
    workerHealth,
    stats: {
      users,
      applications,
      payments,
      browserSessions,
      legacySessions,
      support,
    },
    sidebarCounts: {
      pendingPayments: payments.PENDING,
      openTickets: support.OPEN,
      activeSessions: browserSessions.active,
    },
    recent: {
      users: recentUsersDocs.map((u) => ({
        id: u._id.toString(),
        fullName: u.fullName || "Unnamed User",
        email: u.email || "",
        role: u.role || "STUDENT",
        createdAt: toIso(u.createdAt),
      })),
      payments: recentPaymentsDocs.map((p) => ({
        id: p._id.toString(),
        userName: p.userId?.fullName || "Deleted User",
        userEmail: p.userId?.email || "",
        paymentMethod: p.paymentMethod || "",
        amount: Number(p.amount) || 0,
        transactionId: p.transactionId || "",
        status: p.status || "PENDING",
        createdAt: toIso(p.createdAt),
      })),
      tickets: recentTicketsDocs.map((t) => ({
        id: t._id.toString(),
        ticketNumber: t.ticketNumber || "",
        fullName: t.fullName || "",
        email: t.email || "",
        category: t.category || "GENERAL_INQUIRY",
        subject: t.subject || "",
        status: t.status || "OPEN",
        createdAt: toIso(t.createdAt),
      })),
      sessions: recentSessionsDocs.map((s) => ({
        id: s._id.toString(),
        sessionId: s.sessionId || "",
        ownerName: s.ownerId?.fullName || "Deleted User",
        ownerEmail: s.ownerId?.email || "",
        status: s.status || "STOPPED",
        browserStatus: s.browserStatus || "",
        connectionStatus: s.connectionStatus || "OFFLINE",
        currentUrl: s.currentUrl || s.targetUrl || "",
        activeViewerCount: Number(s.activeViewerCount) || 0,
        ownerConnected: Boolean(s.ownerConnected),
        lastActivityAt: toIso(s.lastActivityAt),
      })),
      logs: recentLogsDocs.map((l) => ({
        id: l._id.toString(),
        adminName: l.adminName || l.adminEmail || "Admin",
        adminEmail: l.adminEmail || "",
        action: l.action || "",
        targetType: l.targetType || "",
        targetId: l.targetId || "",
        targetLabel: l.targetLabel || "",
        createdAt: toIso(l.createdAt),
      })),
    },
  };
}