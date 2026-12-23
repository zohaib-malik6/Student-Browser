"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SUPPORT_STATUS_STYLES,
  formatDateTime,
  formatEnumLabel,
  formatRelativeTime,
} from "@/lib/adminFormat";

const CATEGORY_OPTIONS = [
  { value: "ALL", label: "All Categories" },
  { value: "PAYMENT_VERIFICATION", label: "Payment Verification" },
  { value: "CLOUD_BROWSER_ACCESS", label: "Cloud Browser Access" },
  { value: "BOOKING_PREFERENCES", label: "Booking Preferences" },
  { value: "GENERAL_INQUIRY", label: "General Inquiry" },
];

function StatusBadge({ value }) {
  const cls =
    SUPPORT_STATUS_STYLES[value] ||
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${cls}`}
    >
      {formatEnumLabel(value)}
    </span>
  );
}

export default function AdminSupportClient({ initialData }) {
  const router = useRouter();

  const [data, setData] = useState(initialData);
  const [searchInput, setSearchInput] = useState(
    initialData.filters?.search || "",
  );
  const [statusFilter, setStatusFilter] = useState(
    initialData.filters?.status || "ALL",
  );
  const [categoryFilter, setCategoryFilter] = useState(
    initialData.filters?.category || "ALL",
  );
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");

  // Drawer state
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchTickets = async ({ search, status, category, page }) => {
    setLoadingList(true);
    setListError("");
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (status && status !== "ALL") qs.set("status", status);
      if (category && category !== "ALL") qs.set("category", category);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/support?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Unable to fetch support tickets.");
        return;
      }
      setData(json);
    } catch {
      setListError("Network error while loading support tickets.");
    } finally {
      setLoadingList(false);
    }
  };

  const openTicket = (ticket) => {
    setSelectedTicket(ticket);
    setFeedback(null);
  };

  const closeTicket = () => {
    setSelectedTicket(null);
    setFeedback(null);
  };

  useEffect(() => {
    if (!selectedTicket) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") closeTicket();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedTicket]);

  const handleToggleStatus = async (nextStatus) => {
    if (!selectedTicket || updating) return;
    setUpdating(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/support/${selectedTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "Unable to update ticket status.",
        });
        return;
      }

      setSelectedTicket(json.ticket);
      setFeedback({
        type: "success",
        text: json.message || "Ticket updated.",
      });

      await fetchTickets({
        search: data.filters?.search || searchInput,
        status: statusFilter,
        category: categoryFilter,
        page: data.pagination.page,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating ticket.",
      });
    } finally {
      setUpdating(false);
    }
  };

  const { tickets, counts, pagination } = data;

  return (
    <div className="space-y-5 animate-enter">
      {/* Filters & Search */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "ALL", label: "All Tickets", count: counts.total },
              { key: "OPEN", label: "Open", count: counts.OPEN },
              { key: "RESOLVED", label: "Resolved", count: counts.RESOLVED },
            ].map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    fetchTickets({
                      search: searchInput,
                      status: tab.key,
                      category: categoryFilter,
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
              fetchTickets({
                search: searchInput,
                status: statusFilter,
                category: categoryFilter,
                page: pagination.page,
              })
            }
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
          >
            {loadingList ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchTickets({
              search: searchInput,
              status: statusFilter,
              category: categoryFilter,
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
              placeholder="Search by ticket #, email, name, subject, or message..."
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  fetchTickets({
                    search: "",
                    status: statusFilter,
                    category: categoryFilter,
                    page: 1,
                  });
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              const nextCat = e.target.value;
              setCategoryFilter(nextCat);
              fetchTickets({
                search: searchInput,
                status: statusFilter,
                category: nextCat,
                page: 1,
              });
            }}
            className="px-3 py-2.5 rounded-xl text-xs border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] shrink-0"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={loadingList}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 cursor-pointer shrink-0"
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

      {/* Tickets Table */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
        {tickets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No support tickets found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Student support messages will appear here as soon as they are
              submitted.
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loadingList ? "opacity-60" : ""}`}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-semibold">Ticket / Sender</th>
                  <th className="py-3 px-4 font-semibold">Subject</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Submitted</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    className="hover:bg-[var(--bg-card-muted)]/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] font-semibold text-[var(--text-main)]">
                        {t.ticketNumber}
                      </div>
                      <div className="text-[11px] text-[var(--text-main)] truncate max-w-[160px]">
                        {t.fullName}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[180px]">
                        {t.email}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-main)] truncate max-w-[240px]">
                        {t.subject}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[240px]">
                        {t.message}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatEnumLabel(t.category)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={t.status} />
                    </td>
                    <td
                      className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap"
                      suppressHydrationWarning
                    >
                      {formatRelativeTime(t.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openTicket(t)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          t.status === "OPEN"
                            ? "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
                            : "border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {t.status === "OPEN" ? "Review" : "View"}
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
                fetchTickets({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  category: categoryFilter,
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
                fetchTickets({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  category: categoryFilter,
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

      {/* Ticket Detail Slide-Over Drawer */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={closeTicket}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Support Ticket Details"
            className="relative z-10 w-full max-w-lg h-full bg-[var(--bg-card)] border-l border-[var(--border-soft)] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-main)] truncate">
                  {selectedTicket.ticketNumber}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {formatEnumLabel(selectedTicket.category)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeTicket}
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
              {feedback && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border ${
                    feedback.type === "error"
                      ? "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[var(--text-main)]">
                      {selectedTicket.fullName}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {selectedTicket.email}
                    </p>
                  </div>
                  <StatusBadge value={selectedTicket.status} />
                </div>

                <div className="text-[11px] text-[var(--text-muted)]">
                  Submitted {formatDateTime(selectedTicket.createdAt)} PKT
                </div>

                <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                  {selectedTicket.email && (
                    <>
                      <a
                        href={`mailto:${encodeURIComponent(selectedTicket.email)}?subject=${encodeURIComponent(`Re: [${selectedTicket.ticketNumber}] ${selectedTicket.subject}`)}`}
                        className="font-semibold text-[var(--accent)] hover:underline"
                      >
                        Reply via Email →
                      </a>
                      <span className="text-[var(--text-muted)]">•</span>
                      <Link
                        href={`/admin/users?search=${encodeURIComponent(selectedTicket.email)}`}
                        className="font-semibold text-[var(--accent)] hover:underline"
                      >
                        Lookup User →
                      </Link>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--text-main)]">
                  {selectedTicket.subject}
                </h3>
                <p className="text-xs sm:text-[13px] text-[var(--text-main)] leading-relaxed whitespace-pre-wrap break-words">
                  {selectedTicket.message}
                </p>
              </div>

              <div className="pt-1">
                {selectedTicket.status === "OPEN" ? (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleToggleStatus("RESOLVED")}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition cursor-pointer"
                  >
                    {updating ? "Updating..." : "Mark Ticket as Resolved"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleToggleStatus("OPEN")}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold border border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 transition cursor-pointer"
                  >
                    {updating ? "Updating..." : "Reopen Ticket"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
