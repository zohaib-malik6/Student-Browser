"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LiveBrowserWorkspace from "@/components/browser/LiveBrowserWorkspace";

export default function SharedSessionViewerClient({ token }) {
  const [joinData, setJoinData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [displayName, setDisplayName] = useState("");
  const [nameSubmitted, setNameSubmitted] = useState(false);

  const storageKey = `portal_viewer_pid_${token.slice(0, 12)}`;

  const joinSession = useCallback(
    async (customName = "") => {
      setLoading(true);
      setErrorState(null);

      let savedParticipantId = "";
      try {
        savedParticipantId = sessionStorage.getItem(storageKey) || "";
      } catch {}

      try {
        const res = await fetch("/api/browser-sessions/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            displayName: customName,
            participantId: savedParticipantId,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setErrorState({
            status: res.status,
            code: data.code || "JOIN_ERROR",
            message:
              data.error || "Unable to join this shared browser session.",
          });
          setJoinData(null);
          return null;
        }

        if (data.participant?.participantId) {
          try {
            sessionStorage.setItem(storageKey, data.participant.participantId);
          } catch {}
        }

        setJoinData(data);
        return data.streamTicket || null;
      } catch {
        setErrorState({
          status: 500,
          code: "NETWORK_ERROR",
          message: "Network error while connecting to the shared session.",
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [storageKey, token],
  );

  useEffect(() => {
    joinSession("");
  }, [joinSession]);

  const handleRequestFreshTicket = useCallback(async () => {
    return await joinSession(displayName);
  }, [displayName, joinSession]);

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    setNameSubmitted(true);
    await joinSession(displayName.trim());
  };

  if (loading && !joinData) {
    return (
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-20 text-center">
        <div className="w-9 h-9 rounded-full border-2 border-[var(--accent)]/25 border-t-[var(--accent)] animate-spin mx-auto mb-4" />
        <p className="text-sm font-medium text-[var(--text-main)]">
          Validating shared session link...
        </p>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Verifying access permissions and preparing live browser stream.
        </p>
      </div>
    );
  }

  if (errorState && !joinData) {
    return (
      <div className="max-w-[620px] mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-8 text-center shadow-sm space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
            {errorState.status === 401
              ? "Sign In Required"
              : errorState.status === 403
                ? "Link Revoked"
                : errorState.status === 410
                  ? "Link or Session Expired"
                  : "Invalid Share Link"}
          </span>

          <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
            Unable to Open Shared Browser
          </h1>

          <p className="text-sm text-[var(--text-muted)]">
            {errorState.message}
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {errorState.code === "AUTH_REQUIRED" && (
              <Link
                href="/signin"
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition"
              >
                Sign In to Continue
              </Link>
            )}
            <Link
              href="/browser"
              className="px-5 py-2.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] transition"
            >
              Go to Cloud Browser Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hasInteractiveControl =
    typeof joinData?.canControl === "boolean"
      ? joinData.canControl
      : joinData?.role === "EDITOR" ||
        joinData?.role === "OWNER" ||
        joinData?.participant?.canControl === true;

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 space-y-5">
      {/* Shared Participant Top Info Strip */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                hasInteractiveControl
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                  : "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25"
              }`}
            >
              {hasInteractiveControl
                ? "Shared Live Co-Browser (Interactive)"
                : "Shared Live Session (View-Only)"}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Joined as{" "}
              <strong className="text-[var(--text-main)]">
                {joinData?.participant?.displayName || "Guest"}
              </strong>
            </span>
          </div>
          <h1 className="font-display text-xl font-semibold text-[var(--text-main)] mt-1">
            {hasInteractiveControl
              ? "Live Remote Browser — Click, Type & Edit Enabled"
              : "Live Remote Browser (View-Only)"}
          </h1>
        </div>

        {!nameSubmitted && (
          <form
            onSubmit={handleRenameSubmit}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name (optional)"
              maxLength={60}
              className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-card-muted)] text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              Set Name
            </button>
          </form>
        )}
      </div>

      {joinData?.session && (
        <LiveBrowserWorkspace
          session={joinData.session}
          role={hasInteractiveControl ? "EDITOR" : "VIEWER"}
          canControl={hasInteractiveControl}
          streamTicket={joinData.streamTicket}
          workerWsUrl={joinData.workerWsUrl}
          onRequestFreshTicket={handleRequestFreshTicket}
        />
      )}
    </div>
  );
}
