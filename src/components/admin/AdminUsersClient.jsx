"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  APPLICATION_STATUS_STYLES,
  BROWSER_STATUS_STYLES,
  PAYMENT_STATUS_STYLES,
  ROLE_STYLES,
  SUPPORT_STATUS_STYLES,
  formatDateShort,
  formatDateTime,
  formatEnumLabel,
  formatPKR,
  formatRelativeTime,
} from "@/lib/adminFormat";

function StatusBadge({ value, styles }) {
  if (!value)
    return <span className="text-[11px] text-[var(--text-muted)]">—</span>;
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

export default function AdminUsersClient({ initialData, currentAdminId }) {
  const router = useRouter();

  const [data, setData] = useState(initialData);
  const [searchInput, setSearchInput] = useState(
    initialData.filters?.search || "",
  );
  const [roleFilter, setRoleFilter] = useState(
    initialData.filters?.role || "ALL",
  );
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");

  // Drawer state
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailTab, setDetailTab] = useState("overview");
  const [roleUpdating, setRoleUpdating] = useState(false);
  const [roleFeedback, setRoleFeedback] = useState(null);

  const fetchUsers = async ({ search, role, page }) => {
    setLoadingList(true);
    setListError("");
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (role && role !== "ALL") qs.set("role", role);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/users?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Unable to fetch users.");
        return;
      }
      setData(json);
    } catch {
      setListError("Network error while loading users.");
    } finally {
      setLoadingList(false);
    }
  };

  const openUserDetail = async (userId) => {
    setSelectedUserId(userId);
    setDetail(null);
    setDetailError("");
    setRoleFeedback(null);
    setDetailTab("overview");
    setLoadingDetail(true);

    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailError(json.error || "Unable to load user details.");
        return;
      }
      setDetail(json);
    } catch {
      setDetailError("Network error while loading user details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeDrawer = () => {
    setSelectedUserId(null);
    setDetail(null);
    setDetailError("");
    setRoleFeedback(null);
  };

  useEffect(() => {
    if (!selectedUserId) return;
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
  }, [selectedUserId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchUsers({ search: searchInput, role: roleFilter, page: 1 });
  };

  const handleRoleFilter = (nextRole) => {
    setRoleFilter(nextRole);
    fetchUsers({ search: searchInput, role: nextRole, page: 1 });
  };

  const handleClearSearch = () => {
    setSearchInput("");
    fetchUsers({ search: "", role: roleFilter, page: 1 });
  };

  const handleRoleToggle = async (targetRole) => {
    if (!detail?.user || roleUpdating) return;
    if (detail.user.id === currentAdminId && targetRole !== "ADMIN") return;

    setRoleUpdating(true);
    setRoleFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${detail.user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setRoleFeedback({
          type: "error",
          text: json.error || "Unable to update user role.",
        });
        return;
      }

      setDetail((prev) =>
        prev ? { ...prev, user: { ...prev.user, role: json.user.role } } : prev,
      );
      setRoleFeedback({
        type: "success",
        text: json.message || `Role updated to ${json.user.role}.`,
      });

      await fetchUsers({
        search: data.filters?.search || searchInput,
        role: roleFilter,
        page: data.pagination.page,
      });
      router.refresh();
    } catch {
      setRoleFeedback({
        type: "error",
        text: "Network error while updating role.",
      });
    } finally {
      setRoleUpdating(false);
    }
  };

  const { users, counts, pagination } = data;

  return (
    <div className="space-y-5 animate-enter">
      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "ALL", label: "All Users", count: counts.total },
              { key: "STUDENT", label: "Students", count: counts.STUDENT },
              { key: "ADMIN", label: "Admins", count: counts.ADMIN },
            ].map((tab) => {
              const active = roleFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleRoleFilter(tab.key)}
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
            onClick={() =>
              fetchUsers({
                search: searchInput,
                role: roleFilter,
                page: pagination.page,
              })
            }
            disabled={loadingList}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] disabled:opacity-50 transition cursor-pointer"
          >
            {loadingList ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, email, or phone number..."
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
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

      {/* Users Table */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
        {users.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No users found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Try clearing your search or changing the role filter.
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loadingList ? "opacity-60" : ""}`}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Application</th>
                  <th className="py-3 px-4 font-semibold">Payment</th>
                  <th className="py-3 px-4 font-semibold">Sessions</th>
                  <th className="py-3 px-4 font-semibold">Joined</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className="hover:bg-[var(--bg-card-muted)]/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                        <span className="truncate max-w-[180px]">
                          {u.fullName}
                        </span>
                        {u.id === currentAdminId && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[210px]">
                        {u.email}
                      </div>
                      {u.phone && (
                        <div className="text-[10px] text-[var(--text-muted)]/80">
                          {u.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={u.role} styles={ROLE_STYLES} />
                    </td>
                    <td className="py-3 px-4">
                      {u.hasApplication ? (
                        <div className="space-y-1">
                          <StatusBadge
                            value={u.applicationStatus}
                            styles={APPLICATION_STATUS_STYLES}
                          />
                          {u.licenceNumber && (
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              {u.licenceNumber}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          None
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {u.paymentCount > 0 ? (
                        <div className="space-y-1">
                          <StatusBadge
                            value={u.latestPaymentStatus}
                            styles={PAYMENT_STATUS_STYLES}
                          />
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {u.paymentCount} record
                            {u.paymentCount === 1 ? "" : "s"}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          None
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium text-[var(--text-main)]">
                      {u.browserSessionCount}
                    </td>
                    <td className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateShort(u.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openUserDetail(u.id)}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
                      >
                        Manage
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
                fetchUsers({
                  search: data.filters?.search || "",
                  role: roleFilter,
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
                fetchUsers({
                  search: data.filters?.search || "",
                  role: roleFilter,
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

      {/* User Detail Slide-Over Drawer */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={closeDrawer}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="User Details"
            className="relative z-10 w-full max-w-xl h-full bg-[var(--bg-card)] border-l border-[var(--border-soft)] shadow-2xl flex flex-col"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-main)] truncate">
                  {detail?.user?.fullName || "User Profile"}
                </h2>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  {detail?.user?.email || "Loading details..."}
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

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loadingDetail ? (
                <div className="py-12 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-[var(--accent)]/25 border-t-[var(--accent)] animate-spin" />
                </div>
              ) : detailError ? (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
                  {detailError}
                </div>
              ) : detail ? (
                <>
                  {/* Role Control Card */}
                  <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Account Role
                        </p>
                        <div className="mt-1">
                          <StatusBadge
                            value={detail.user.role}
                            styles={ROLE_STYLES}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {detail.user.role === "STUDENT" ? (
                          <button
                            type="button"
                            disabled={roleUpdating}
                            onClick={() => handleRoleToggle("ADMIN")}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 transition cursor-pointer"
                          >
                            {roleUpdating ? "Updating..." : "Promote to Admin"}
                          </button>
                        ) : detail.user.id === currentAdminId ? (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Cannot demote your own account
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={roleUpdating}
                            onClick={() => handleRoleToggle("STUDENT")}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                          >
                            {roleUpdating ? "Updating..." : "Demote to Student"}
                          </button>
                        )}
                      </div>
                    </div>

                    {roleFeedback && (
                      <div
                        className={`p-2.5 rounded-lg text-xs border ${
                          roleFeedback.type === "error"
                            ? "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {roleFeedback.text}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border-soft)] text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase font-semibold block">
                          Phone
                        </span>
                        <span className="text-[var(--text-main)]">
                          {detail.user.phone || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] uppercase font-semibold block">
                          Joined
                        </span>
                        <span className="text-[var(--text-main)]">
                          {formatDateTime(detail.user.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        href={`/admin/applications?search=${encodeURIComponent(detail.user.email)}`}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                      >
                        View in Applications →
                      </Link>
                      <span className="text-[var(--text-muted)]">•</span>
                      <Link
                        href={`/admin/payments?search=${encodeURIComponent(detail.user.email)}`}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                      >
                        View in Payments →
                      </Link>
                    </div>
                  </div>

                  {/* Drawer Tabs */}
                  <div className="flex gap-1.5 border-b border-[var(--border-soft)] pb-2 overflow-x-auto no-scrollbar">
                    {[
                      { id: "overview", label: "Application" },
                      {
                        id: "payments",
                        label: `Payments (${detail.payments.length})`,
                      },
                      {
                        id: "sessions",
                        label: `Sessions (${detail.browserSessions.length})`,
                      },
                      {
                        id: "support",
                        label: `Tickets (${detail.tickets.length})`,
                      },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition cursor-pointer ${
                          detailTab === t.id
                            ? "bg-[var(--accent-tint)] text-[var(--accent-tint-text)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab Contents */}
                  {detailTab === "overview" && (
                    <div className="space-y-4">
                      {detail.application ? (
                        <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-semibold text-[var(--text-main)]">
                              Booking Application
                            </h3>
                            <StatusBadge
                              value={detail.application.status}
                              styles={APPLICATION_STATUS_STYLES}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                                Licence Number
                              </span>
                              <span className="font-mono font-semibold text-[var(--text-main)]">
                                {detail.application.licenceNumber || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                                Preferred Location
                              </span>
                              <span className="text-[var(--text-main)]">
                                {detail.application.preferredLocation || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                                Start Date
                              </span>
                              <span className="text-[var(--text-main)]">
                                {formatDateShort(detail.application.startDate)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                                End Date
                              </span>
                              <span className="text-[var(--text-main)]">
                                {formatDateShort(detail.application.endDate)}
                              </span>
                            </div>
                          </div>
                          {detail.application.centres.length > 0 && (
                            <div>
                              <span className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">
                                Centres
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {detail.application.centres.map((c, idx) => (
                                  <span
                                    key={`${c}-${idx}`}
                                    className="px-2 py-0.5 rounded-md bg-[var(--bg-card-muted)] border border-[var(--border-soft)] text-[11px]"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-6 rounded-xl border border-[var(--border-soft)] text-center text-xs text-[var(--text-muted)]">
                          No booking application submitted yet.
                        </div>
                      )}

                      {detail.legacySession && (
                        <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <h3 className="font-semibold text-[var(--text-main)]">
                              Legacy Session Record
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-[var(--border-soft)] bg-[var(--bg-card-muted)]">
                              {formatEnumLabel(detail.legacySession.status)}
                            </span>
                          </div>
                          <p className="text-[var(--text-muted)]">
                            {detail.legacySession.sessionLabel || "—"}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {detailTab === "payments" && (
                    <div className="space-y-2.5">
                      {detail.payments.length === 0 ? (
                        <div className="p-6 rounded-xl border border-[var(--border-soft)] text-center text-xs text-[var(--text-muted)]">
                          No payments submitted by this user.
                        </div>
                      ) : (
                        detail.payments.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-[var(--border-soft)] p-3.5 text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-main)]">
                                {formatPKR(p.amount)} •{" "}
                                {formatEnumLabel(p.paymentMethod)}
                              </span>
                              <StatusBadge
                                value={p.status}
                                styles={PAYMENT_STATUS_STYLES}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                              <span className="font-mono">
                                {p.transactionId}
                              </span>
                              <span>{formatDateShort(p.createdAt)}</span>
                            </div>
                            {p.rejectionReason && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                Reason: {p.rejectionReason}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {detailTab === "sessions" && (
                    <div className="space-y-2.5">
                      {detail.browserSessions.length === 0 ? (
                        <div className="p-6 rounded-xl border border-[var(--border-soft)] text-center text-xs text-[var(--text-muted)]">
                          No cloud browser sessions launched yet.
                        </div>
                      ) : (
                        detail.browserSessions.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-xl border border-[var(--border-soft)] p-3.5 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[var(--text-main)] truncate">
                                {s.sessionId}
                              </span>
                              <StatusBadge
                                value={s.status}
                                styles={BROWSER_STATUS_STYLES}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                              <span>
                                {s.activeViewerCount} viewer
                                {s.activeViewerCount === 1 ? "" : "s"}
                              </span>
                              <span suppressHydrationWarning>
                                {formatRelativeTime(s.lastActivityAt)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {detailTab === "support" && (
                    <div className="space-y-2.5">
                      {detail.tickets.length === 0 ? (
                        <div className="p-6 rounded-xl border border-[var(--border-soft)] text-center text-xs text-[var(--text-muted)]">
                          No support tickets submitted by this user.
                        </div>
                      ) : (
                        detail.tickets.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-[var(--border-soft)] p-3.5 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-main)] truncate">
                                {t.subject}
                              </span>
                              <StatusBadge
                                value={t.status}
                                styles={SUPPORT_STATUS_STYLES}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                              <span>
                                {t.ticketNumber} • {formatEnumLabel(t.category)}
                              </span>
                              <span>{formatDateShort(t.createdAt)}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
