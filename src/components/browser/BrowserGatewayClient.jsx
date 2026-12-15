"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LiveBrowserWorkspace from "@/components/browser/LiveBrowserWorkspace";
import SessionSharePanel from "@/components/browser/SessionSharePanel";

const DEFAULT_PORTAL_URL = "https://www.gov.uk/book-driving-test";

const STATUS_BADGES = {
  PROVISIONING:
    "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  RUNNING:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  IDLE: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
  DISCONNECTED:
    "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  EXPIRED:
    "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
  STOPPED:
    "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
  FAILED: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

const ALIVE_STATUSES = ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"];

export default function BrowserGatewayClient({
  user,
  isAuthenticated = false,
  initialSessions = [],
  workerWsUrl = "",
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [activeWorkspace, setActiveWorkspace] = useState(null); // { session, streamTicket, workerWsUrl }
  const [creating, setCreating] = useState(false);
  const [openingId, setOpeningId] = useState("");
  const [stoppingId, setStoppingId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [targetUrl, setTargetUrl] = useState(DEFAULT_PORTAL_URL);

  const hasActiveWorkspace = Boolean(activeWorkspace?.session);

  useEffect(() => {
    if (hasActiveWorkspace) {
      document.body.classList.add("hide-student-navbar");
    } else {
      document.body.classList.remove("hide-student-navbar");
    }

    return () => {
      document.body.classList.remove("hide-student-navbar");
    };
  }, [hasActiveWorkspace]);

  const refreshSessionsList = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await fetch("/api/browser-sessions", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {}
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = setInterval(refreshSessionsList, 15000);
    return () => clearInterval(timer);
  }, [isAuthenticated, refreshSessionsList]);

  const handleCreateSession = async (e) => {
    e?.preventDefault();
    if (!isAuthenticated || creating) return;

    setCreating(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/browser-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to start remote browser session.");
        return;
      }

      setActiveWorkspace({
        session: data.session,
        streamTicket: data.streamTicket,
        workerWsUrl: data.workerWsUrl || workerWsUrl,
      });

      await refreshSessionsList();
    } catch {
      setErrorMsg("Network error while provisioning remote browser.");
    } finally {
      setCreating(false);
    }
  };

  const handleOpenSession = async (sessionId) => {
    if (!sessionId || openingId) return;
    setOpeningId(sessionId);
    setErrorMsg("");

    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(sessionId)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to attach to browser session.");
        await refreshSessionsList();
        return;
      }

      setActiveWorkspace({
        session: data.session,
        streamTicket: data.streamTicket,
        workerWsUrl: data.workerWsUrl || workerWsUrl,
      });
    } catch {
      setErrorMsg("Network error while connecting to browser session.");
    } finally {
      setOpeningId("");
    }
  };

  const handleStopSession = useCallback(
    async (sessionId) => {
      if (!sessionId || stoppingId) return;
      setStoppingId(sessionId);
      setErrorMsg("");

      try {
        const res = await fetch(
          `/api/browser-sessions/${encodeURIComponent(sessionId)}`,
          { method: "DELETE" },
        );
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to stop session.");
          return;
        }

        setActiveWorkspace((prev) =>
          prev && prev.session?.sessionId === sessionId
            ? {
                ...prev,
                session: data.session,
              }
            : prev,
        );

        await refreshSessionsList();
      } catch {
        setErrorMsg("Network error while stopping session.");
      } finally {
        setStoppingId("");
      }
    },
    [stoppingId, refreshSessionsList],
  );

  const handleRefreshActiveTicket = useCallback(async () => {
    const sid = activeWorkspace?.session?.sessionId;
    if (!sid) return null;
    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(sid)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (res.ok && data.streamTicket) {
        setActiveWorkspace((prev) =>
          prev
            ? {
                ...prev,
                session: data.session || prev.session,
                streamTicket: data.streamTicket,
              }
            : null,
        );
        return data.streamTicket;
      }
    } catch {}
    return null;
  }, [activeWorkspace?.session?.sessionId]);

  const handleWorkspaceSessionStateChange = useCallback((updated) => {
    setActiveWorkspace((prev) =>
      prev
        ? {
            ...prev,
            session: { ...prev.session, ...updated },
          }
        : null,
    );
  }, []);

  const handleBackToSessionsList = useCallback(() => {
    setActiveWorkspace(null);
    refreshSessionsList();
  }, [refreshSessionsList]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-[680px] mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-8 text-center shadow-sm space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
            Isolated UK Cloud Browser
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-main)]">
            Sign In to Launch Your Remote Browser
          </h1>
          <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
            Each browser session runs in an isolated server environment that
            stays alive across page refreshes and allows secure view-only screen
            sharing.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              href="/signin"
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-5 py-2.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] transition"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Active Live Stream Workspace View
  if (activeWorkspace?.session) {
    const isAlive = ALIVE_STATUSES.includes(activeWorkspace.session.status);

    return (
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8">
            <LiveBrowserWorkspace
              session={activeWorkspace.session}
              role="OWNER"
              streamTicket={activeWorkspace.streamTicket}
              workerWsUrl={activeWorkspace.workerWsUrl}
              onRequestFreshTicket={handleRefreshActiveTicket}
              onStopSession={handleStopSession}
              onSessionStateChange={handleWorkspaceSessionStateChange}
              onBackToList={handleBackToSessionsList}
            />
          </div>

          <div className="xl:col-span-4 space-y-5">
            <SessionSharePanel
              sessionId={activeWorkspace.session.sessionId}
              disabled={!isAlive}
            />

            <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 text-xs text-[var(--text-muted)] space-y-1.5">
              <div className="font-semibold text-[var(--text-main)]">
                Session Persistence Active
              </div>
              <p>
                Session ID:{" "}
                <span className="font-mono text-[var(--text-main)]">
                  {activeWorkspace.session.sessionId}
                </span>
              </p>
              <p>
                Closing this browser tab or refreshing the page will{" "}
                <strong className="text-[var(--text-main)]">not</strong> close
                your remote browser. Return here anytime to resume.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeSessions = sessions.filter((s) =>
    ALIVE_STATUSES.includes(s.status),
  );
  const pastSessions = sessions.filter(
    (s) => !ALIVE_STATUSES.includes(s.status),
  );

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header & Session Launcher Card */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
              Persistent Remote Browser • UK Gateway
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-main)]">
              Remote Cloud Browser Sessions
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Welcome back,{" "}
              <span className="font-medium text-[var(--text-main)]">
                {user?.fullName || user?.email}
              </span>
              . Start an isolated browser session to navigate the official UK
              portal, persist your progress across refreshes, and share a live
              view-only stream with others.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateSession}
          className="p-4 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)] flex flex-col md:flex-row items-stretch md:items-end gap-3"
        >
          <div className="flex-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">
              Authorised Target Portal (GOV.UK)
            </label>
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              disabled={creating}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            onClick={handleCreateSession}
            disabled={creating}
            className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 shrink-0 transition cursor-pointer"
          >
            {creating
              ? "Launching Isolated Browser..."
              : "+ Launch Live Browser Session"}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Active Persistent Sessions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[var(--text-main)]">
            Active Browser Sessions ({activeSessions.length})
          </h2>
          <button
            type="button"
            onClick={refreshSessionsList}
            className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            Refresh Status
          </button>
        </div>

        {activeSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--bg-card)] p-8 text-center">
            <p className="text-sm font-medium text-[var(--text-main)]">
              No active remote browser sessions
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Click &ldquo;Launch Live Browser Session&rdquo; above to start an
              isolated browser context.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSessions.map((item) => {
              const badge =
                STATUS_BADGES[item.status] || STATUS_BADGES.DISCONNECTED;
              return (
                <div
                  key={item.sessionId}
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge}`}
                      >
                        {item.status}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {item.sessionId}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-[var(--text-main)] truncate">
                      {item.pageTitle || "GOV.UK — Remote Browser"}
                    </h3>

                    <p className="text-xs font-mono text-[var(--text-muted)] truncate">
                      {item.currentUrl || item.targetUrl}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] pt-1">
                      <span>
                        Share links: {item.activeShareLinksCount || 0}
                      </span>
                      <span>•</span>
                      <span>
                        Expires{" "}
                        {new Date(item.expiresAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-soft)]">
                    <button
                      type="button"
                      disabled={openingId === item.sessionId}
                      onClick={() => handleOpenSession(item.sessionId)}
                      className="flex-1 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition cursor-pointer"
                    >
                      {openingId === item.sessionId
                        ? "Attaching..."
                        : "Open & Control Live Screen"}
                    </button>

                    <button
                      type="button"
                      disabled={stoppingId === item.sessionId}
                      onClick={() => handleStopSession(item.sessionId)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 transition cursor-pointer"
                    >
                      {stoppingId === item.sessionId ? "..." : "Stop"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent / Ended Sessions History */}
      {pastSessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
            Recent Ended Sessions
          </h2>
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] divide-y divide-[var(--border-soft)]">
            {pastSessions.slice(0, 6).map((item) => {
              const badge = STATUS_BADGES[item.status] || STATUS_BADGES.STOPPED;
              return (
                <div
                  key={item.sessionId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[var(--text-main)]">
                      {item.sessionId}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] ml-2 truncate">
                      {item.statusReason || item.currentUrl}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge}`}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
