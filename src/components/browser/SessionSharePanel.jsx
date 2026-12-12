"use client";

import { useCallback, useEffect, useState } from "react";

export default function SessionSharePanel({ sessionId, disabled = false }) {
  const [shares, setShares] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [permission, setPermission] = useState("CONTROL");
  const [expiresInMinutes, setExpiresInMinutes] = useState("60");
  const [requireAuth, setRequireAuth] = useState(false);
  const [latestCreatedUrl, setLatestCreatedUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [revokingId, setRevokingId] = useState("");

  const fetchSharingData = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(sessionId)}/shares`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (res.ok) {
        setShares(data.shares || []);
        setParticipants(data.participants || []);
      }
    } catch {
      // Silent background refresh
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchSharingData();
    const timer = setInterval(fetchSharingData, 12000);
    return () => clearInterval(timer);
  }, [fetchSharingData]);

  const handleCreateLink = async (e) => {
    e.preventDefault();
    if (disabled || creating) return;
    setCreating(true);
    setErrorMsg("");
    setCopied(false);

    const canControl = permission === "CONTROL";

    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(sessionId)}/shares`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label:
              label.trim() ||
              (canControl
                ? "Interactive co-browse link"
                : "View-only share link"),
            permission,
            canControl,
            expiresInMinutes: expiresInMinutes
              ? Number(expiresInMinutes)
              : null,
            requireAuth,
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not generate sharing link.");
        return;
      }

      const fullUrl = `${window.location.origin}${data.sharePath}`;
      setLatestCreatedUrl(fullUrl);
      setLabel("");
      await fetchSharingData();
    } catch {
      setErrorMsg("Network error while creating sharing link.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopyUrl = async (urlToCopy) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg(
        "Unable to copy automatically. Please copy the link manually.",
      );
    }
  };

  const handleRevokeShare = async (shareId) => {
    if (!shareId || revokingId) return;
    setRevokingId(shareId);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(
          sessionId,
        )}/shares?shareId=${encodeURIComponent(shareId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to revoke share link.");
        return;
      }
      setLatestCreatedUrl("");
      await fetchSharingData();
    } catch {
      setErrorMsg("Network error while revoking link.");
    } finally {
      setRevokingId("");
    }
  };

  const handleKickParticipant = async (participantId) => {
    if (!participantId || revokingId) return;
    setRevokingId(participantId);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/browser-sessions/${encodeURIComponent(
          sessionId,
        )}/shares?participantId=${encodeURIComponent(participantId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to remove participant.");
        return;
      }
      await fetchSharingData();
    } catch {
      setErrorMsg("Network error while removing participant.");
    } finally {
      setRevokingId("");
    }
  };

  const guests = participants.filter((p) => p.role !== "OWNER");

  return (
    <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-5 shadow-sm space-y-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-[var(--text-main)]">
            Share Live Browser Session
          </h3>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
            Co-Browse Enabled
          </span>
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Share a live link so another person can click, type, scroll, and
          modify pages inside this browser session with you. You can revoke
          their access anytime.
        </p>
      </div>

      {/* Create Share Link Form */}
      <form
        onSubmit={handleCreateLink}
        className="p-4 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)] space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">
              Access Permission
            </label>
            <select
              value={permission}
              onChange={(e) => setPermission(e.target.value)}
              disabled={disabled || creating}
              className="w-full px-3 py-2 rounded-lg text-xs border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="CONTROL">
                Full Control (Can Click, Type & Edit)
              </option>
              <option value="VIEW">View-Only (Read Only)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">
              Link Expiry
            </label>
            <select
              value={expiresInMinutes}
              onChange={(e) => setExpiresInMinutes(e.target.value)}
              disabled={disabled || creating}
              className="w-full px-3 py-2 rounded-lg text-xs border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">1 hour</option>
              <option value="120">2 hours</option>
              <option value="">Until session stops</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">
            Link Label (Optional)
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            disabled={disabled || creating}
            placeholder="e.g. Friend / Partner Co-Browsing"
            maxLength={80}
            className="w-full px-3 py-2 rounded-lg text-xs border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={requireAuth}
              onChange={(e) => setRequireAuth(e.target.checked)}
              disabled={disabled || creating}
              className="rounded border-[var(--border-soft)] accent-[var(--accent)]"
            />
            Require user to be signed in
          </label>

          <button
            type="submit"
            disabled={disabled || creating}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition cursor-pointer"
          >
            {creating ? "Generating..." : "Generate Share Link"}
          </button>
        </div>
      </form>

      {/* Newly Generated Link Box */}
      {latestCreatedUrl && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              Share Link Ready (Copy now)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={latestCreatedUrl}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono border border-emerald-500/30 bg-[var(--bg-card)] text-[var(--text-main)]"
            />
            <button
              type="button"
              onClick={() => handleCopyUrl(latestCreatedUrl)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] shrink-0 transition cursor-pointer"
            >
              {copied ? "Copied!" : "Copy Link"}
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Active Share Links List */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Active Share Links ({shares.length})
        </h4>

        {loading ? (
          <p className="text-xs text-[var(--text-muted)]">Loading links...</p>
        ) : shares.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No active share links. Generate one above to share control.
          </p>
        ) : (
          <div className="space-y-2">
            {shares.map((share) => {
              const isControlLink =
                share.permission === "CONTROL" || share.canControl !== false;
              return (
                <div
                  key={share.shareId}
                  className="p-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-page)] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                        {share.label}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          isControlLink
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {isControlLink ? "Full Control" : "View-Only"}
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-muted)]">
                        {share.tokenHint}••••
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Joined {share.useCount || 0} time
                      {share.useCount === 1 ? "" : "s"}
                      {share.expiresAt
                        ? ` • Expires ${new Date(
                            share.expiresAt,
                          ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`
                        : " • Active until stopped"}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={revokingId === share.shareId}
                    onClick={() => handleRevokeShare(share.shareId)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 transition cursor-pointer"
                  >
                    {revokingId === share.shareId
                      ? "Revoking..."
                      : "Revoke Link"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Connected / Joined Guests List */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-soft)]">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Shared Participants ({guests.length})
        </h4>

        {guests.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No participants have joined yet.
          </p>
        ) : (
          <div className="space-y-2">
            {guests.map((guest) => (
              <div
                key={guest.participantId}
                className="p-2.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-page)] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      guest.connectionStatus === "CONNECTED"
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    }`}
                  />
                  <span className="text-xs font-medium text-[var(--text-main)] truncate">
                    {guest.displayName}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    (
                    {guest.connectionStatus === "CONNECTED"
                      ? "Active"
                      : "Offline"}
                    )
                  </span>
                </div>

                <button
                  type="button"
                  disabled={revokingId === guest.participantId}
                  onClick={() => handleKickParticipant(guest.participantId)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
