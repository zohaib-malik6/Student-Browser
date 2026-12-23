"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BROWSER_STATUS_STYLES,
  formatDateShort,
  formatDateTime,
  formatEnumLabel,
  formatRelativeTime,
} from "@/lib/adminFormat";

const LEGACY_STATUS_STYLES = {
  ACTIVE:
    "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  PAUSED:
    "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  CLOSED:
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25",
};

const PARTICIPANT_ROLE_STYLES = {
  OWNER:
    "bg-[var(--accent-tint)] text-[var(--accent-tint-text)] border-[var(--accent)]/30",
  EDITOR: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  VIEWER:
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25",
};

function StatusBadge({ value, styles = BROWSER_STATUS_STYLES }) {
  const cls =
    styles[value] ||
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${cls}`}
    >
      {formatEnumLabel(value)}
    </span>
  );
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url || "—";
  }
}

export default function AdminSessionsClient({
  initialTab = "browser",
  initialBrowserData,
  initialLegacyData,
}) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState(
    initialTab === "legacy" ? "legacy" : "browser",
  );

  // Cloud Browser sessions state
  const [browserData, setBrowserData] = useState(initialBrowserData);
  const [browserSearch, setBrowserSearch] = useState(
    initialBrowserData.filters?.search || "",
  );
  const [browserStatus, setBrowserStatus] = useState(
    initialBrowserData.filters?.status || "ALL",
  );
  const [loadingBrowser, setLoadingBrowser] = useState(false);
  const [browserError, setBrowserError] = useState("");

  // Legacy sessions state
  const [legacyData, setLegacyData] = useState(initialLegacyData);
  const [legacySearch, setLegacySearch] = useState(
    initialLegacyData.filters?.search || "",
  );
  const [legacyStatus, setLegacyStatus] = useState(
    initialLegacyData.filters?.status || "ALL",
  );
  const [loadingLegacy, setLoadingLegacy] = useState(false);
  const [legacyError, setLegacyError] = useState("");
  const [legacyUpdatingId, setLegacyUpdatingId] = useState("");
  const [legacyFeedback, setLegacyFeedback] = useState(null);

  // Browser session detail drawer state
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [drawerFeedback, setDrawerFeedback] = useState(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [kickingParticipantId, setKickingParticipantId] = useState("");
  const [revokingShareId, setRevokingShareId] = useState("");

  const fetchBrowserSessions = async ({ search, status, page }) => {
    setLoadingBrowser(true);
    setBrowserError("");
    try {
      const qs = new URLSearchParams({ kind: "browser" });
      if (search.trim()) qs.set("search", search.trim());
      if (status && status !== "ALL") qs.set("status", status);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/sessions?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBrowserError(
          json.error || "Unable to fetch cloud browser sessions.",
        );
        return;
      }
      setBrowserData(json);
    } catch {
      setBrowserError("Network error while loading cloud browser sessions.");
    } finally {
      setLoadingBrowser(false);
    }
  };

  const fetchLegacySessions = async ({ search, status, page }) => {
    setLoadingLegacy(true);
    setLegacyError("");
    try {
      const qs = new URLSearchParams({ kind: "legacy" });
      if (search.trim()) qs.set("search", search.trim());
      if (status && status !== "ALL") qs.set("status", status);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/sessions?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLegacyError(json.error || "Unable to fetch legacy sessions.");
        return;
      }
      setLegacyData(json);
    } catch {
      setLegacyError("Network error while loading legacy sessions.");
    } finally {
      setLoadingLegacy(false);
    }
  };

  const loadSessionDetail = async (id, { preserveFeedback = false } = {}) => {
    setSelectedId(id);
    if (!preserveFeedback) {
      setDrawerFeedback(null);
      setConfirmStop(false);
    }
    setDetailError("");
    setLoadingDetail(true);

    try {
      const res = await fetch(`/api/admin/sessions/${id}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailError(json.error || "Unable to load session details.");
        return;
      }
      setDetail(json);
    } catch {
      setDetailError("Network error while loading session details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeDrawer = () => {
    setSelectedId(null);
    setDetail(null);
    setDetailError("");
    setDrawerFeedback(null);
    setConfirmStop(false);
  };

  useEffect(() => {
    if (!selectedId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedId]);

  const handleForceStop = async () => {
    if (!detail?.session || stopping) return;
    setStopping(true);
    setDrawerFeedback(null);

    try {
      const res = await fetch(`/api/admin/sessions/${detail.session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "browser", action: "STOP" }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDrawerFeedback({
          type: "error",
          text: json.error || "Unable to stop session.",
        });
        return;
      }

      setConfirmStop(false);
      setDrawerFeedback({
        type: json.workerNotice ? "warning" : "success",
        text: json.workerNotice
          ? `${json.message} ${json.workerNotice}`
          : json.message || "Session stopped.",
      });

      await Promise.all([
        loadSessionDetail(detail.session.id, { preserveFeedback: true }),
        fetchBrowserSessions({
          search: browserData.filters?.search || browserSearch,
          status: browserStatus,
          page: browserData.pagination.page,
        }),
      ]);
      router.refresh();
    } catch {
      setDrawerFeedback({
        type: "error",
        text: "Network error while stopping session.",
      });
    } finally {
      setStopping(false);
    }
  };

  const handleKickParticipant = async (participant) => {
    if (!detail?.session || kickingParticipantId) return;
    setKickingParticipantId(participant.participantId);
    setDrawerFeedback(null);

    try {
      const res = await fetch(
        `/api/admin/sessions/${detail.session.id}/participants/${encodeURIComponent(participant.participantId)}`,
        { method: "POST" },
      );
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDrawerFeedback({
          type: "error",
          text: json.error || "Unable to kick participant.",
        });
        return;
      }

      setDrawerFeedback({
        type: json.workerNotice ? "warning" : "success",
        text: json.workerNotice
          ? `${json.message} ${json.workerNotice}`
          : json.message || "Participant updated.",
      });

      await Promise.all([
        loadSessionDetail(detail.session.id, { preserveFeedback: true }),
        fetchBrowserSessions({
          search: browserData.filters?.search || browserSearch,
          status: browserStatus,
          page: browserData.pagination.page,
        }),
      ]);
      router.refresh();
    } catch {
      setDrawerFeedback({
        type: "error",
        text: "Network error while kicking participant.",
      });
    } finally {
      setKickingParticipantId("");
    }
  };

  const handleRevokeShare = async (share) => {
    if (!detail?.session || revokingShareId) return;
    setRevokingShareId(share.shareId);
    setDrawerFeedback(null);

    try {
      const res = await fetch(
        `/api/admin/sessions/${detail.session.id}/shares/${encodeURIComponent(share.shareId)}`,
        { method: "POST" },
      );
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDrawerFeedback({
          type: "error",
          text: json.error || "Unable to revoke share link.",
        });
        return;
      }

      setDrawerFeedback({
        type: json.workerNotice ? "warning" : "success",
        text: json.workerNotice
          ? `${json.message} ${json.workerNotice}`
          : `${json.message || "Share link revoked."}${json.affectedParticipants ? ` (${json.affectedParticipants} participant${json.affectedParticipants === 1 ? "" : "s"} disconnected)` : ""}`,
      });

      await Promise.all([
        loadSessionDetail(detail.session.id, { preserveFeedback: true }),
        fetchBrowserSessions({
          search: browserData.filters?.search || browserSearch,
          status: browserStatus,
          page: browserData.pagination.page,
        }),
      ]);
      router.refresh();
    } catch {
      setDrawerFeedback({
        type: "error",
        text: "Network error while revoking share link.",
      });
    } finally {
      setRevokingShareId("");
    }
  };

  const handleLegacyStatusUpdate = async (sessionId, nextStatus) => {
    if (legacyUpdatingId) return;
    setLegacyUpdatingId(sessionId);
    setLegacyFeedback(null);

    try {
      const res = await fetch(`/api/admin/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "legacy", status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setLegacyFeedback({
          type: "error",
          text: json.error || "Unable to update legacy session.",
        });
        return;
      }

      setLegacyFeedback({
        type: "success",
        text: json.message || "Legacy session updated.",
      });
      await fetchLegacySessions({
        search: legacyData.filters?.search || legacySearch,
        status: legacyStatus,
        page: legacyData.pagination.page,
      });
      router.refresh();
    } catch {
      setLegacyFeedback({
        type: "error",
        text: "Network error while updating legacy session.",
      });
    } finally {
      setLegacyUpdatingId("");
    }
  };

  return (
    <div className="space-y-5 animate-enter">
      {/* Main Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("browser")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === "browser"
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            Cloud Browser ({browserData.counts.total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("legacy")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === "legacy"
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            Legacy Sessions ({legacyData.counts.total})
          </button>
        </div>

        <Link
          href="/admin/settings"
          className="text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          Check Worker Health →
        </Link>
      </div>

      {/* TAB 1: Cloud Browser Sessions */}
      {activeTab === "browser" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: "ALL", label: "All", count: browserData.counts.total },
                  {
                    key: "ACTIVE",
                    label: "Active",
                    count: browserData.counts.ACTIVE,
                  },
                  {
                    key: "STOPPED",
                    label: "Stopped",
                    count: browserData.counts.STOPPED,
                  },
                  {
                    key: "EXPIRED",
                    label: "Expired",
                    count: browserData.counts.EXPIRED,
                  },
                  {
                    key: "FAILED",
                    label: "Failed",
                    count: browserData.counts.FAILED,
                  },
                ].map((tab) => {
                  const active = browserStatus === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setBrowserStatus(tab.key);
                        fetchBrowserSessions({
                          search: browserSearch,
                          status: tab.key,
                          page: 1,
                        });
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                          : "bg-[var(--bg-page)] text-[var(--text-muted)] border-[var(--border-soft)] hover:text-[var(--text-main)] hover:border-[var(--accent)]/50"
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={loadingBrowser}
                onClick={() =>
                  fetchBrowserSessions({
                    search: browserSearch,
                    status: browserStatus,
                    page: browserData.pagination.page,
                  })
                }
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
              >
                {loadingBrowser ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchBrowserSessions({
                  search: browserSearch,
                  status: browserStatus,
                  page: 1,
                });
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  value={browserSearch}
                  onChange={(e) => setBrowserSearch(e.target.value)}
                  placeholder="Search by session ID, owner name/email, worker ID, or URL..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                {browserSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setBrowserSearch("");
                      fetchBrowserSessions({
                        search: "",
                        status: browserStatus,
                        page: 1,
                      });
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={loadingBrowser}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 cursor-pointer shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {browserError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
            >
              {browserError}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
            {browserData.sessions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-main)]">
                  No cloud browser sessions found
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Try clearing your search or switching status filters.
                </p>
              </div>
            ) : (
              <div
                className={`overflow-x-auto ${loadingBrowser ? "opacity-60" : ""}`}
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-4 font-semibold">
                        Owner / Session
                      </th>
                      <th className="py-3 px-4 font-semibold">Current Site</th>
                      <th className="py-3 px-4 font-semibold">Audience</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Last Active</th>
                      <th className="py-3 px-4 font-semibold text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-soft)]">
                    {browserData.sessions.map((sess) => (
                      <tr
                        key={sess.id}
                        className="hover:bg-[var(--bg-card-muted)]/40 transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--text-main)] truncate max-w-[170px]">
                            {sess.ownerName}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[180px]">
                            {sess.ownerEmail}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]/80 truncate max-w-[180px]">
                            {sess.sessionId}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[var(--text-main)] truncate max-w-[170px]">
                            {getHostname(sess.currentUrl)}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[170px]">
                            {sess.workerId || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[var(--text-main)]">
                            {sess.connectedCount} live •{" "}
                            {sess.activeViewerCount} viewer
                            {sess.activeViewerCount === 1 ? "" : "s"}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {sess.activeShareCount} active share
                            {sess.activeShareCount === 1 ? "" : "s"}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <StatusBadge value={sess.status} />
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {sess.ownerConnected
                                ? "Owner online"
                                : "Owner offline"}
                            </div>
                          </div>
                        </td>
                        <td
                          className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap"
                          suppressHydrationWarning
                        >
                          {formatRelativeTime(sess.lastActivityAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => loadSessionDetail(sess.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                              sess.isActive
                                ? "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
                                : "border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)]"
                            }`}
                          >
                            {sess.isActive ? "Control" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-4 py-3 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                Showing page{" "}
                <strong className="text-[var(--text-main)]">
                  {browserData.pagination.page}
                </strong>{" "}
                of{" "}
                <strong className="text-[var(--text-main)]">
                  {browserData.pagination.totalPages}
                </strong>{" "}
                ({browserData.pagination.total} matching)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!browserData.pagination.hasPrev || loadingBrowser}
                  onClick={() =>
                    fetchBrowserSessions({
                      search: browserData.filters?.search || "",
                      status: browserStatus,
                      page: browserData.pagination.page - 1,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={!browserData.pagination.hasNext || loadingBrowser}
                  onClick={() =>
                    fetchBrowserSessions({
                      search: browserData.filters?.search || "",
                      status: browserStatus,
                      page: browserData.pagination.page + 1,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Legacy Sessions */}
      {activeTab === "legacy" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: "ALL", label: "All", count: legacyData.counts.total },
                  {
                    key: "ACTIVE",
                    label: "Active",
                    count: legacyData.counts.ACTIVE,
                  },
                  {
                    key: "PAUSED",
                    label: "Paused",
                    count: legacyData.counts.PAUSED,
                  },
                  {
                    key: "CLOSED",
                    label: "Closed",
                    count: legacyData.counts.CLOSED,
                  },
                ].map((tab) => {
                  const active = legacyStatus === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setLegacyStatus(tab.key);
                        fetchLegacySessions({
                          search: legacySearch,
                          status: tab.key,
                          page: 1,
                        });
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                          : "bg-[var(--bg-page)] text-[var(--text-muted)] border-[var(--border-soft)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={loadingLegacy}
                onClick={() =>
                  fetchLegacySessions({
                    search: legacySearch,
                    status: legacyStatus,
                    page: legacyData.pagination.page,
                  })
                }
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-50 cursor-pointer"
              >
                {loadingLegacy ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchLegacySessions({
                  search: legacySearch,
                  status: legacyStatus,
                  page: 1,
                });
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={legacySearch}
                onChange={(e) => setLegacySearch(e.target.value)}
                placeholder="Search by label, URL, or student name/email..."
                className="flex-1 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={loadingLegacy}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 cursor-pointer shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {legacyError && (
            <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
              {legacyError}
            </div>
          )}

          {legacyFeedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs ${
                legacyFeedback.type === "error"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {legacyFeedback.text}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
            {legacyData.sessions.length === 0 ? (
              <div className="p-10 text-center text-xs text-[var(--text-muted)]">
                No legacy session records found.
              </div>
            ) : (
              <div
                className={`overflow-x-auto ${loadingLegacy ? "opacity-60" : ""}`}
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Label / URL</th>
                      <th className="py-3 px-4 font-semibold">Window</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">
                        Set Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-soft)]">
                    {legacyData.sessions.map((sess) => (
                      <tr
                        key={sess.id}
                        className="hover:bg-[var(--bg-card-muted)]/40 transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--text-main)]">
                            {sess.userName}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {sess.userEmail}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[var(--text-main)] truncate max-w-[200px]">
                            {sess.sessionLabel || "—"}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[200px]">
                            {getHostname(sess.browserUrl)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateShort(sess.startDate)} →{" "}
                          {formatDateShort(sess.endDate)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge
                            value={sess.status}
                            styles={LEGACY_STATUS_STYLES}
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <select
                            aria-label={`Update status for ${sess.userName}`}
                            value={sess.status}
                            disabled={legacyUpdatingId === sess.id}
                            onChange={(e) =>
                              handleLegacyStatusUpdate(sess.id, e.target.value)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] text-[11px] font-medium focus:outline-none focus:border-[var(--accent)] disabled:opacity-50"
                          >
                            <option value="ACTIVE">Active</option>
                            <option value="PAUSED">Paused</option>
                            <option value="CLOSED">Closed</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-4 py-3 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                Showing page{" "}
                <strong className="text-[var(--text-main)]">
                  {legacyData.pagination.page}
                </strong>{" "}
                of{" "}
                <strong className="text-[var(--text-main)]">
                  {legacyData.pagination.totalPages}
                </strong>{" "}
                ({legacyData.pagination.total} matching)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!legacyData.pagination.hasPrev || loadingLegacy}
                  onClick={() =>
                    fetchLegacySessions({
                      search: legacyData.filters?.search || "",
                      status: legacyStatus,
                      page: legacyData.pagination.page - 1,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={!legacyData.pagination.hasNext || loadingLegacy}
                  onClick={() =>
                    fetchLegacySessions({
                      search: legacyData.filters?.search || "",
                      status: legacyStatus,
                      page: legacyData.pagination.page + 1,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Browser Session Control Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={closeDrawer}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Browser Session Control"
            className="relative z-10 w-full max-w-2xl h-full bg-[var(--bg-card)] border-l border-[var(--border-soft)] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-main)] truncate">
                  Cloud Session Control
                </h2>
                <p className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                  {detail?.session?.sessionId || "Loading..."}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={loadingDetail}
                  onClick={() =>
                    loadSessionDetail(selectedId, { preserveFeedback: true })
                  }
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-50 cursor-pointer"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close drawer"
                  className="w-8 h-8 rounded-lg border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {drawerFeedback && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border ${
                    drawerFeedback.type === "error"
                      ? "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                      : drawerFeedback.type === "warning"
                        ? "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300"
                        : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {drawerFeedback.text}
                </div>
              )}

              {loadingDetail && !detail ? (
                <div className="py-12 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-[var(--accent)]/25 border-t-[var(--accent)] animate-spin" />
                </div>
              ) : detailError && !detail ? (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300">
                  {detailError}
                </div>
              ) : detail ? (
                <>
                  {/* Session Summary & Force Stop */}
                  <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--text-main)]">
                          {detail.session.ownerName}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          {detail.session.ownerEmail}
                        </p>
                      </div>
                      <StatusBadge value={detail.session.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border-soft)]">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                          Worker
                        </span>
                        <span className="font-mono text-[var(--text-main)]">
                          {detail.session.workerId || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                          Connection
                        </span>
                        <span className="text-[var(--text-main)]">
                          {detail.session.connectionStatus} •{" "}
                          {detail.session.browserStatus || "—"}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                          Current URL
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-main)] break-all">
                          {detail.session.currentUrl || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                          Last Activity
                        </span>
                        <span className="text-[var(--text-main)]">
                          {formatDateTime(detail.session.lastActivityAt)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                          Expires / Stopped
                        </span>
                        <span className="text-[var(--text-main)]">
                          {detail.session.stoppedAt
                            ? formatDateTime(detail.session.stoppedAt)
                            : formatDateTime(detail.session.expiresAt)}
                        </span>
                      </div>
                    </div>

                    {detail.session.statusReason && (
                      <p className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-soft)] text-[11px] text-[var(--text-muted)]">
                        {detail.session.statusReason}
                      </p>
                    )}

                    {detail.session.isActive && (
                      <div className="pt-2 border-t border-[var(--border-soft)]">
                        {!confirmStop ? (
                          <button
                            type="button"
                            onClick={() => setConfirmStop(true)}
                            className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
                          >
                            Force Stop Session
                          </button>
                        ) : (
                          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2.5">
                            <p className="text-rose-800 dark:text-rose-200 leading-relaxed">
                              Force-stop this live browser session immediately?
                              The owner and all connected viewers will be
                              disconnected right away.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={stopping}
                                onClick={handleForceStop}
                                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
                              >
                                {stopping
                                  ? "Stopping..."
                                  : "Confirm Force Stop"}
                              </button>
                              <button
                                type="button"
                                disabled={stopping}
                                onClick={() => setConfirmStop(false)}
                                className="px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Participants */}
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Participants ({detail.participants.length})
                    </h3>
                    {detail.participants.length === 0 ? (
                      <div className="p-5 rounded-xl border border-[var(--border-soft)] text-center text-[var(--text-muted)]">
                        No participants recorded for this session.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {detail.participants.map((p) => {
                          const isOwner = p.role === "OWNER";
                          const isRevoked = Boolean(p.revokedAt);
                          const isBusy =
                            kickingParticipantId === p.participantId;
                          const canAct = isOwner
                            ? detail.session.isActive &&
                              p.connectionStatus === "CONNECTED"
                            : !isRevoked;

                          return (
                            <div
                              key={p.id}
                              className="p-3.5 rounded-xl border border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-[var(--text-main)] truncate">
                                    {p.displayName}
                                  </span>
                                  <StatusBadge
                                    value={p.role}
                                    styles={PARTICIPANT_ROLE_STYLES}
                                  />
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      isRevoked
                                        ? "text-rose-600 dark:text-rose-400"
                                        : p.connectionStatus === "CONNECTED"
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : "text-[var(--text-muted)]"
                                    }`}
                                  >
                                    {isRevoked
                                      ? "Revoked"
                                      : p.connectionStatus === "CONNECTED"
                                        ? "Live"
                                        : "Disconnected"}
                                  </span>
                                </div>
                                <div
                                  className="text-[10px] text-[var(--text-muted)]"
                                  suppressHydrationWarning
                                >
                                  {p.userEmail ? `${p.userEmail} • ` : ""}
                                  Last seen {formatRelativeTime(p.lastSeenAt)}
                                </div>
                              </div>

                              {canAct && (
                                <button
                                  type="button"
                                  disabled={Boolean(kickingParticipantId)}
                                  onClick={() => handleKickParticipant(p)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {isBusy
                                    ? "Working..."
                                    : isOwner
                                      ? "Disconnect Owner"
                                      : "Kick & Revoke"}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Share Links */}
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Share Links ({detail.shares.length})
                    </h3>
                    {detail.shares.length === 0 ? (
                      <div className="p-5 rounded-xl border border-[var(--border-soft)] text-center text-[var(--text-muted)]">
                        No share links generated for this session.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {detail.shares.map((sh) => {
                          const isRevoked = Boolean(sh.revokedAt);
                          const isBusy = revokingShareId === sh.shareId;
                          return (
                            <div
                              key={sh.id}
                              className="p-3.5 rounded-xl border border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-[var(--text-main)] truncate">
                                    {sh.label}
                                  </span>
                                  <StatusBadge
                                    value={sh.role}
                                    styles={PARTICIPANT_ROLE_STYLES}
                                  />
                                  {isRevoked ? (
                                    <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                      Revoked
                                    </span>
                                  ) : sh.isExpired ? (
                                    <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                      Expired
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)]">
                                  Uses: {sh.useCount}
                                  {sh.maxUses ? ` / ${sh.maxUses}` : ""} • Hint:{" "}
                                  <span className="font-mono">
                                    {sh.tokenHint || "—"}
                                  </span>{" "}
                                  {sh.expiresAt
                                    ? `• Expires ${formatDateTime(sh.expiresAt)}`
                                    : ""}
                                </div>
                              </div>

                              {!isRevoked && (
                                <button
                                  type="button"
                                  disabled={Boolean(revokingShareId)}
                                  onClick={() => handleRevokeShare(sh)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {isBusy ? "Revoking..." : "Revoke Link"}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
