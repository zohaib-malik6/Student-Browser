"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BROWSER_STATUS_STYLES,
  PAYMENT_STATUS_STYLES,
  ROLE_STYLES,
  SUPPORT_STATUS_STYLES,
  formatDateTime,
  formatEnumLabel,
  formatPKR,
  formatRelativeTime,
} from "@/lib/adminFormat";

function StatusBadge({ value, styles }) {
  const cls =
    styles?.[value] ||
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${cls}`}
    >
      {formatEnumLabel(value)}
    </span>
  );
}

function BreakdownBar({ label, count, total, barClass, meta = "" }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--text-main)]">{label}</span>
        <span className="text-[var(--text-muted)] tabular-nums">
          <strong className="text-[var(--text-main)]">{count}</strong>
          {meta ? ` • ${meta}` : ""} ({pct}%)
        </span>
      </div>
      <div className="h-2 rounded-full bg-[var(--bg-card-muted)] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtext,
  href,
  accentClass = "bg-[var(--accent-tint)] text-[var(--accent-tint-text)]",
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 sm:p-5 hover:border-[var(--accent)]/50 hover:shadow-sm transition flex flex-col justify-between gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-muted)]">
          {title}
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${accentClass}`}
        >
          View →
        </span>
      </div>
      <div className="space-y-1">
        <div className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--text-main)] tabular-nums">
          {value}
        </div>
        <p className="text-[11px] text-[var(--text-muted)] leading-snug">
          {subtext}
        </p>
      </div>
    </Link>
  );
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url || "—";
  }
}

export default function AdminOverviewClient({
  initialData,
  adminName = "Admin",
}) {
  const [data, setData] = useState(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setErrorMsg("");

    try {
      const response = await fetch("/api/admin/overview", {
        method: "GET",
        cache: "no-store",
      });
      const json = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMsg(json.error || "Failed to refresh overview metrics.");
        return;
      }

      setData(json);
    } catch {
      setErrorMsg("Network error while refreshing dashboard data.");
    } finally {
      setRefreshing(false);
    }
  };

  const { stats, recent, workerHealth, generatedAt } = data;
  const workerCapacityPct =
    workerHealth.maxConcurrentSessions > 0
      ? Math.min(
          100,
          Math.round(
            (workerHealth.activeSessions / workerHealth.maxConcurrentSessions) *
              100,
          ),
        )
      : 0;

  return (
    <div className="space-y-6 animate-enter">
      {/* Greeting & Live Refresh Bar */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--text-main)]">
            Welcome back, {adminName.split(" ")[0]}
          </h2>
          <p
            className="text-xs text-[var(--text-muted)]"
            suppressHydrationWarning
          >
            Live snapshot from MongoDB & browser worker • Last updated{" "}
            <strong className="text-[var(--text-main)]">
              {formatDateTime(generatedAt)}
            </strong>{" "}
            PKT
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/admin/payments"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] transition"
          >
            Review Payments ({stats.payments.PENDING})
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 transition cursor-pointer"
          >
            <svg
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
              />
            </svg>
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Approved Revenue"
          value={formatPKR(stats.payments.approvedRevenue)}
          subtext={`${stats.payments.APPROVED} verified payment${stats.payments.APPROVED === 1 ? "" : "s"}`}
          href="/admin/payments"
          accentClass="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
        />
        <KpiCard
          title="Pending Payments"
          value={stats.payments.PENDING}
          subtext={`${formatPKR(stats.payments.pendingAmount)} awaiting admin verification`}
          href="/admin/payments"
          accentClass="bg-amber-500/12 text-amber-700 dark:text-amber-300"
        />
        <KpiCard
          title="Registered Users"
          value={stats.users.total}
          subtext={`${stats.users.students} students • ${stats.users.admins} admin${stats.users.admins === 1 ? "" : "s"}`}
          href="/admin/users"
        />
        <KpiCard
          title="Student Applications"
          value={stats.applications.total}
          subtext={`${stats.applications.SUBMITTED} submitted • ${stats.applications.IN_PROGRESS} in progress`}
          href="/admin/applications"
          accentClass="bg-sky-500/12 text-sky-700 dark:text-sky-300"
        />
        <KpiCard
          title="Active Browser Sessions"
          value={stats.browserSessions.active}
          subtext={`${stats.browserSessions.total} total cloud sessions • ${stats.legacySessions.ACTIVE} legacy active`}
          href="/admin/sessions"
          accentClass="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
        />
        <KpiCard
          title="Open Support Tickets"
          value={stats.support.OPEN}
          subtext={`${stats.support.RESOLVED} resolved • ${stats.support.total} total tickets`}
          href="/admin/support"
          accentClass="bg-amber-500/12 text-amber-700 dark:text-amber-300"
        />
      </div>

      {/* Live Infrastructure & Worker Health Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Browser Worker Card */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
                Browser Worker Health
              </h3>
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5 truncate max-w-[240px]">
                {workerHealth.url}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                workerHealth.reachable && workerHealth.ok
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                  : "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  workerHealth.reachable && workerHealth.ok
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-rose-500"
                }`}
              />
              {workerHealth.reachable && workerHealth.ok ? "Online" : "Offline"}
            </span>
          </div>

          {workerHealth.reachable ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)]">
                  <div className="text-[10px] text-[var(--text-muted)] uppercase font-semibold">
                    Worker ID
                  </div>
                  <div className="font-mono font-semibold text-[var(--text-main)] mt-1 truncate">
                    {workerHealth.workerId || "—"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)]">
                  <div className="text-[10px] text-[var(--text-muted)] uppercase font-semibold">
                    Chromium
                  </div>
                  <div className="font-semibold text-[var(--text-main)] mt-1">
                    {workerHealth.browserConnected
                      ? "Connected"
                      : "Idle / Down"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)]">
                  <div className="text-[10px] text-[var(--text-muted)] uppercase font-semibold">
                    Proxy
                  </div>
                  <div className="font-semibold text-[var(--text-main)] mt-1">
                    {workerHealth.proxyConfigured ? "Configured" : "Direct"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)]">
                  <div className="text-[10px] text-[var(--text-muted)] uppercase font-semibold">
                    MongoDB
                  </div>
                  <div className="font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                    Connected
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    Worker Capacity
                  </span>
                  <span className="font-semibold text-[var(--text-main)] tabular-nums">
                    {workerHealth.activeSessions} /{" "}
                    {workerHealth.maxConcurrentSessions} ({workerCapacityPct}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--bg-card-muted)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      workerCapacityPct >= 80
                        ? "bg-rose-500"
                        : workerCapacityPct >= 50
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    }`}
                    style={{ width: `${workerCapacityPct}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-rose-500/8 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              <p className="font-semibold">Browser worker unreachable</p>
              <p className="opacity-85">
                {workerHealth.error ||
                  "Start browser-worker on port 4100 to monitor live Chromium sessions."}
              </p>
            </div>
          )}

          <div className="pt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span suppressHydrationWarning>
              Checked {formatRelativeTime(workerHealth.checkedAt)}
            </span>
            <Link
              href="/admin/settings"
              className="font-semibold text-[var(--accent)] hover:underline"
            >
              System details →
            </Link>
          </div>
        </div>

        {/* Status Breakdowns Card */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
                Payments Breakdown
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                {stats.payments.total} total
              </span>
            </div>
            <BreakdownBar
              label="Approved"
              count={stats.payments.APPROVED}
              total={stats.payments.total}
              meta={formatPKR(stats.payments.approvedRevenue)}
              barClass="bg-emerald-500"
            />
            <BreakdownBar
              label="Pending Review"
              count={stats.payments.PENDING}
              total={stats.payments.total}
              meta={formatPKR(stats.payments.pendingAmount)}
              barClass="bg-amber-500"
            />
            <BreakdownBar
              label="Rejected"
              count={stats.payments.REJECTED}
              total={stats.payments.total}
              meta={formatPKR(stats.payments.rejectedAmount)}
              barClass="bg-rose-500"
            />
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
                Applications & Sessions
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                DB Status
              </span>
            </div>
            <BreakdownBar
              label="Apps: Submitted"
              count={stats.applications.SUBMITTED}
              total={stats.applications.total}
              barClass="bg-sky-500"
            />
            <BreakdownBar
              label="Apps: In Progress"
              count={stats.applications.IN_PROGRESS}
              total={stats.applications.total}
              barClass="bg-amber-500"
            />
            <BreakdownBar
              label="Apps: Completed"
              count={stats.applications.COMPLETED}
              total={stats.applications.total}
              barClass="bg-emerald-500"
            />
            <BreakdownBar
              label="Cloud Sessions: Active"
              count={stats.browserSessions.active}
              total={stats.browserSessions.total}
              barClass="bg-[var(--accent)]"
            />
          </div>
        </div>
      </div>

      {/* Recent Payments + Recent Browser Sessions */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Recent Payments */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Recent Payments
            </h3>
            <Link
              href="/admin/payments"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Manage all →
            </Link>
          </div>
          {recent.payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No payment submissions yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 px-4 font-semibold">Student</th>
                    <th className="py-2.5 px-4 font-semibold">Method / TID</th>
                    <th className="py-2.5 px-4 font-semibold">Amount</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]">
                  {recent.payments.map((pay) => (
                    <tr
                      key={pay.id}
                      className="hover:bg-[var(--bg-card-muted)]/40 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--text-main)] truncate max-w-[160px]">
                          {pay.userName}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[160px]">
                          {pay.userEmail}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--text-main)]">
                          {formatEnumLabel(pay.paymentMethod)}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[130px]">
                          {pay.transactionId}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-[var(--text-main)] whitespace-nowrap tabular-nums">
                        {formatPKR(pay.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          value={pay.status}
                          styles={PAYMENT_STATUS_STYLES}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Browser Sessions */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Recent Cloud Browser Sessions
            </h3>
            <Link
              href="/admin/sessions"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Monitor all →
            </Link>
          </div>
          {recent.sessions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No cloud browser sessions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 px-4 font-semibold">Owner</th>
                    <th className="py-2.5 px-4 font-semibold">Current Site</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold">Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]">
                  {recent.sessions.map((sess) => (
                    <tr
                      key={sess.id}
                      className="hover:bg-[var(--bg-card-muted)]/40 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--text-main)] truncate max-w-[150px]">
                          {sess.ownerName}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[150px]">
                          {sess.sessionId.slice(0, 18)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[var(--text-main)] truncate max-w-[150px]">
                          {getHostname(sess.currentUrl)}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {sess.activeViewerCount} viewer
                          {sess.activeViewerCount === 1 ? "" : "s"}
                          {sess.ownerConnected ? " • Owner live" : ""}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          value={sess.status}
                          styles={BROWSER_STATUS_STYLES}
                        />
                      </td>
                      <td
                        className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap"
                        suppressHydrationWarning
                      >
                        {formatRelativeTime(sess.lastActivityAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Users + Recent Tickets + Recent Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Users */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Newest Users
            </h3>
            <Link
              href="/admin/users"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              All →
            </Link>
          </div>
          {recent.users.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              No users registered yet.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-soft)]">
              {recent.users.map((u) => (
                <li
                  key={u.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                      {u.fullName}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {u.email}
                    </p>
                  </div>
                  <StatusBadge value={u.role} styles={ROLE_STYLES} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Support Tickets */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Support Tickets
            </h3>
            <Link
              href="/admin/support"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              All →
            </Link>
          </div>
          {recent.tickets.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              No support messages yet.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-soft)]">
              {recent.tickets.map((t) => (
                <li
                  key={t.id}
                  className="px-5 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                      {t.subject}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {t.ticketNumber} • {t.fullName}
                    </p>
                  </div>
                  <StatusBadge
                    value={t.status}
                    styles={SUPPORT_STATUS_STYLES}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Audit Logs */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Admin Audit Trail
            </h3>
            <Link
              href="/admin/logs"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              All →
            </Link>
          </div>
          {recent.logs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              Admin actions will appear here automatically.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-soft)]">
              {recent.logs.map((log) => (
                <li key={log.id} className="px-5 py-3 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                      {formatEnumLabel(log.action)}
                    </span>
                    <span
                      className="text-[10px] text-[var(--text-muted)] shrink-0"
                      suppressHydrationWarning
                    >
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {log.adminName} → {log.targetLabel || log.targetType}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
