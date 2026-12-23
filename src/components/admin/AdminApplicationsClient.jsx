"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  APPLICATION_STATUS_STYLES,
  formatDateShort,
  formatDateTime,
  formatEnumLabel,
  formatRelativeTime,
} from "@/lib/adminFormat";

const STATUS_OPTIONS = ["SUBMITTED", "IN_PROGRESS", "COMPLETED"];

function StatusBadge({ value }) {
  const cls =
    APPLICATION_STATUS_STYLES[value] ||
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${cls}`}
    >
      {formatEnumLabel(value)}
    </span>
  );
}

export default function AdminApplicationsClient({ initialData }) {
  const router = useRouter();

  const [data, setData] = useState(initialData);
  const [searchInput, setSearchInput] = useState(
    initialData.filters?.search || "",
  );
  const [statusFilter, setStatusFilter] = useState(
    initialData.filters?.status || "ALL",
  );
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");

  // Drawer state
  const [selectedApp, setSelectedApp] = useState(null);
  const [draftStatus, setDraftStatus] = useState("SUBMITTED");
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);

  const fetchApplications = async ({ search, status, page }) => {
    setLoadingList(true);
    setListError("");
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (status && status !== "ALL") qs.set("status", status);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/applications?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Unable to fetch applications.");
        return;
      }
      setData(json);
    } catch {
      setListError("Network error while loading applications.");
    } finally {
      setLoadingList(false);
    }
  };

  const openDrawer = (app) => {
    setSelectedApp(app);
    setDraftStatus(app.status);
    setSaveFeedback(null);
  };

  const closeDrawer = () => {
    setSelectedApp(null);
    setSaveFeedback(null);
  };

  useEffect(() => {
    if (!selectedApp) return;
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
  }, [selectedApp]);

  const handleSaveStatus = async () => {
    if (!selectedApp || saving) return;
    setSaving(true);
    setSaveFeedback(null);

    try {
      const res = await fetch(`/api/admin/applications/${selectedApp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: draftStatus }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setSaveFeedback({
          type: "error",
          text: json.error || "Unable to update application status.",
        });
        return;
      }

      setSelectedApp((prev) =>
        prev
          ? {
              ...prev,
              status: json.application.status,
              updatedAt: json.application.updatedAt,
            }
          : prev,
      );
      setSaveFeedback({
        type: "success",
        text: json.message || "Application status saved.",
      });

      await fetchApplications({
        search: data.filters?.search || searchInput,
        status: statusFilter,
        page: data.pagination.page,
      });
      router.refresh();
    } catch {
      setSaveFeedback({
        type: "error",
        text: "Network error while saving status.",
      });
    } finally {
      setSaving(false);
    }
  };

  const { applications, counts, pagination } = data;

  return (
    <div className="space-y-5 animate-enter">
      {/* Filters & Search */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "ALL", label: "All", count: counts.total },
              { key: "SUBMITTED", label: "Submitted", count: counts.SUBMITTED },
              {
                key: "IN_PROGRESS",
                label: "In Progress",
                count: counts.IN_PROGRESS,
              },
              { key: "COMPLETED", label: "Completed", count: counts.COMPLETED },
            ].map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    fetchApplications({
                      search: searchInput,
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
            disabled={loadingList}
            onClick={() =>
              fetchApplications({
                search: searchInput,
                status: statusFilter,
                page: pagination.page,
              })
            }
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] disabled:opacity-50 transition cursor-pointer"
          >
            {loadingList ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchApplications({
              search: searchInput,
              status: statusFilter,
              page: 1,
            });
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by licence number, location, centre, or student email..."
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  fetchApplications({
                    search: "",
                    status: statusFilter,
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
            disabled={loadingList}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 transition cursor-pointer shrink-0"
          >
            Search
          </button>
        </form>
      </div>

      {listError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
        >
          {listError}
        </div>
      )}

      {/* Applications Table */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
        {applications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No applications found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Student booking preference submissions will appear here.
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loadingList ? "opacity-60" : ""}`}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Licence No.</th>
                  <th className="py-3 px-4 font-semibold">
                    Location / Centres
                  </th>
                  <th className="py-3 px-4 font-semibold">Date Window</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Updated</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {applications.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-[var(--bg-card-muted)]/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-main)] truncate max-w-[160px]">
                        {app.userName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[190px]">
                        {app.userEmail}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[var(--text-main)] whitespace-nowrap">
                      {app.licenceNumber || "—"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[var(--text-main)] truncate max-w-[180px]">
                        {app.preferredLocation || "—"}
                      </div>
                      {app.centres.length > 0 && (
                        <div className="text-[10px] text-[var(--text-muted)]">
                          +{app.centres.length} centre
                          {app.centres.length === 1 ? "" : "s"}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateShort(app.startDate)} →{" "}
                      {formatDateShort(app.endDate)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={app.status} />
                    </td>
                    <td
                      className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap"
                      suppressHydrationWarning
                    >
                      {formatRelativeTime(app.updatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDrawer(app)}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>
            Showing page{" "}
            <strong className="text-[var(--text-main)]">
              {pagination.page}
            </strong>{" "}
            of{" "}
            <strong className="text-[var(--text-main)]">
              {pagination.totalPages}
            </strong>{" "}
            ({pagination.total} matching)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!pagination.hasPrev || loadingList}
              onClick={() =>
                fetchApplications({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  page: pagination.page - 1,
                })
              }
              className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
            >
              ← Prev
            </button>
            <button
              type="button"
              disabled={!pagination.hasNext || loadingList}
              onClick={() =>
                fetchApplications({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  page: pagination.page + 1,
                })
              }
              className="px-3 py-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* Application Detail & Status Update Drawer */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={closeDrawer}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Application Details"
            className="relative z-10 w-full max-w-lg h-full bg-[var(--bg-card)] border-l border-[var(--border-soft)] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-main)] truncate">
                  Application Details
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">
                  {selectedApp.licenceNumber || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close drawer"
                className="w-8 h-8 rounded-lg border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer shrink-0"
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

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Student Summary */}
              <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[var(--text-main)]">
                      {selectedApp.userName}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {selectedApp.userEmail}
                    </p>
                    {selectedApp.userPhone && (
                      <p className="text-[var(--text-muted)]">
                        {selectedApp.userPhone}
                      </p>
                    )}
                  </div>
                  <StatusBadge value={selectedApp.status} />
                </div>
                {selectedApp.userEmail && (
                  <div className="flex gap-2 pt-1 text-[11px]">
                    <Link
                      href={`/admin/users?search=${encodeURIComponent(selectedApp.userEmail)}`}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      View Student →
                    </Link>
                    <span className="text-[var(--text-muted)]">•</span>
                    <Link
                      href={`/admin/payments?search=${encodeURIComponent(selectedApp.userEmail)}`}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Check Payments →
                    </Link>
                  </div>
                )}
              </div>

              {/* Status Update Control */}
              <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-3">
                <label
                  htmlFor="app-status-select"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Update Application Status
                </label>
                <div className="flex gap-2">
                  <select
                    id="app-status-select"
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    disabled={saving}
                    className="flex-1 px-3 py-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {formatEnumLabel(opt)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={saving || draftStatus === selectedApp.status}
                    onClick={handleSaveStatus}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-45 transition cursor-pointer shrink-0"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
                {saveFeedback && (
                  <div
                    className={`p-2.5 rounded-lg border text-xs ${
                      saveFeedback.type === "error"
                        ? "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                        : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {saveFeedback.text}
                  </div>
                )}
              </div>

              {/* Booking Details */}
              <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Booking Preferences
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Licence Number
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-main)]">
                      {selectedApp.licenceNumber || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Preferred Location
                    </span>
                    <span className="text-[var(--text-main)]">
                      {selectedApp.preferredLocation || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Start Date
                    </span>
                    <span className="text-[var(--text-main)]">
                      {formatDateShort(selectedApp.startDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      End Date
                    </span>
                    <span className="text-[var(--text-main)]">
                      {formatDateShort(selectedApp.endDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Terms Agreed
                    </span>
                    <span className="text-[var(--text-main)]">
                      {selectedApp.agreedTerms ? "Yes" : "No"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Last Updated
                    </span>
                    <span className="text-[var(--text-main)]">
                      {formatDateTime(selectedApp.updatedAt)}
                    </span>
                  </div>
                </div>

                {selectedApp.centres.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-soft)]">
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block mb-1.5">
                      Selected Centres
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApp.centres.map((centre, idx) => (
                        <span
                          key={`${centre}-${idx}`}
                          className="px-2.5 py-1 rounded-lg bg-[var(--bg-card-muted)] border border-[var(--border-soft)] text-[11px] text-[var(--text-main)]"
                        >
                          {centre}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedApp.alertNumbers.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-soft)]">
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block mb-1.5">
                      Alert Numbers
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApp.alertNumbers.map((num, idx) => (
                        <span
                          key={`${num}-${idx}`}
                          className="px-2.5 py-1 rounded-lg font-mono bg-[var(--bg-card-muted)] border border-[var(--border-soft)] text-[11px] text-[var(--text-main)]"
                        >
                          {num}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
