"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PAYMENT_STATUS_STYLES,
  formatDateTime,
  formatEnumLabel,
  formatPKR,
  formatRelativeTime,
} from "@/lib/adminFormat";

const REJECTION_PRESETS = [
  "Blurry or unreadable receipt screenshot",
  "Transaction ID does not match bank/wallet statement",
  "Incorrect fee amount transferred",
  "Duplicate or unverified transfer proof",
];

function StatusBadge({ value }) {
  const cls =
    PAYMENT_STATUS_STYLES[value] ||
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${cls}`}
    >
      {formatEnumLabel(value)}
    </span>
  );
}

export default function AdminPaymentsClient({ initialData }) {
  const router = useRouter();

  const [data, setData] = useState(initialData);
  const [searchInput, setSearchInput] = useState(
    initialData.filters?.search || "",
  );
  const [statusFilter, setStatusFilter] = useState(
    initialData.filters?.status || "ALL",
  );
  const [methodFilter, setMethodFilter] = useState(
    initialData.filters?.method || "ALL",
  );
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");
  const [copiedId, setCopiedId] = useState("");

  // Review drawer state
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [receiptFailed, setReceiptFailed] = useState(false);
  const [receiptZoom, setReceiptZoom] = useState(false);
  const [decisionMode, setDecisionMode] = useState(null); // null | "APPROVE" | "REJECT"
  const [rejectionReason, setRejectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);

  const fetchPayments = async ({ search, status, method, page }) => {
    setLoadingList(true);
    setListError("");
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (status && status !== "ALL") qs.set("status", status);
      if (method && method !== "ALL") qs.set("method", method);
      qs.set("page", String(page || 1));
      qs.set("limit", "15");

      const res = await fetch(`/api/admin/payments?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Unable to fetch payments.");
        return;
      }
      setData(json);
    } catch {
      setListError("Network error while loading payments.");
    } finally {
      setLoadingList(false);
    }
  };

  const openReview = (payment) => {
    setSelectedPayment(payment);
    setReceiptFailed(false);
    setReceiptZoom(false);
    setDecisionMode(null);
    setRejectionReason("");
    setActionFeedback(null);
  };

  const closeReview = () => {
    setSelectedPayment(null);
    setReceiptZoom(false);
    setDecisionMode(null);
    setRejectionReason("");
    setActionFeedback(null);
  };

  useEffect(() => {
    if (!selectedPayment) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (receiptZoom) setReceiptZoom(false);
        else closeReview();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedPayment, receiptZoom]);

  const handleCopyTid = async (tid) => {
    try {
      await navigator.clipboard.writeText(tid);
      setCopiedId(tid);
      setTimeout(() => setCopiedId(""), 1500);
    } catch {}
  };

  const submitDecision = async (action) => {
    if (!selectedPayment || submitting) return;

    if (action === "REJECT" && rejectionReason.trim().length < 3) {
      setActionFeedback({
        type: "error",
        text: "Please enter a clear rejection reason (at least 3 characters).",
      });
      return;
    }

    setSubmitting(true);
    setActionFeedback(null);

    try {
      const res = await fetch(`/api/admin/payments/${selectedPayment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "APPROVE"
            ? { action: "APPROVE" }
            : { action: "REJECT", rejectionReason: rejectionReason.trim() },
        ),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setActionFeedback({
          type: "error",
          text: json.error || "Unable to complete payment review.",
        });
        return;
      }

      setSelectedPayment(json.payment);
      setDecisionMode(null);
      setRejectionReason("");
      setActionFeedback({
        type: "success",
        text: json.message || "Payment updated.",
      });

      await fetchPayments({
        search: data.filters?.search || searchInput,
        status: statusFilter,
        method: methodFilter,
        page: data.pagination.page,
      });
      router.refresh();
    } catch {
      setActionFeedback({
        type: "error",
        text: "Network error while submitting payment decision.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const { payments, counts, totals, pagination } = data;
  const receiptUrl = selectedPayment
    ? `/api/admin/payments/${selectedPayment.id}/receipt`
    : "";

  return (
    <div className="space-y-5 animate-enter">
      {/* Queue Totals Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Pending Review
          </p>
          <p className="font-display text-2xl font-semibold text-[var(--text-main)] tabular-nums">
            {counts.PENDING}
          </p>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {formatPKR(totals.pendingAmount)} awaiting verification
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Approved Revenue
          </p>
          <p className="font-display text-2xl font-semibold text-[var(--text-main)] tabular-nums">
            {formatPKR(totals.approvedRevenue)}
          </p>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {counts.APPROVED} verified payment{counts.APPROVED === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
            Rejected
          </p>
          <p className="font-display text-2xl font-semibold text-[var(--text-main)] tabular-nums">
            {counts.REJECTED}
          </p>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {formatPKR(totals.rejectedAmount)} rejected total
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "ALL", label: "All", count: counts.total },
              { key: "PENDING", label: "Pending", count: counts.PENDING },
              { key: "APPROVED", label: "Approved", count: counts.APPROVED },
              { key: "REJECTED", label: "Rejected", count: counts.REJECTED },
            ].map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    fetchPayments({
                      search: searchInput,
                      status: tab.key,
                      method: methodFilter,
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
              fetchPayments({
                search: searchInput,
                status: statusFilter,
                method: methodFilter,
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
            fetchPayments({
              search: searchInput,
              status: statusFilter,
              method: methodFilter,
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
              placeholder="Search by Transaction ID, student name, or email..."
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  fetchPayments({
                    search: "",
                    status: statusFilter,
                    method: methodFilter,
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
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(e) => {
              const nextMethod = e.target.value;
              setMethodFilter(nextMethod);
              fetchPayments({
                search: searchInput,
                status: statusFilter,
                method: nextMethod,
                page: 1,
              });
            }}
            className="px-3 py-2.5 rounded-xl text-xs border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] shrink-0"
          >
            <option value="ALL">All Methods</option>
            <option value="JAZZCASH">JazzCash</option>
            <option value="EASYPAISA">Easypaisa</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
          </select>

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

      {/* Payments Table */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] overflow-hidden">
        {payments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No payments found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Try adjusting your status, method, or search filters.
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loadingList ? "opacity-60" : ""}`}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold">Transaction ID</th>
                  <th className="py-3 px-4 font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Submitted</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {payments.map((pay) => (
                  <tr
                    key={pay.id}
                    className="hover:bg-[var(--bg-card-muted)]/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-main)] truncate max-w-[160px]">
                        {pay.userName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[190px]">
                        {pay.userEmail}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--text-main)] whitespace-nowrap">
                      {formatEnumLabel(pay.paymentMethod)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-[var(--text-main)]">
                          {pay.transactionId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyTid(pay.transactionId)}
                          title="Copy Transaction ID"
                          className="text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {copiedId === pay.transactionId ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[var(--text-main)] whitespace-nowrap tabular-nums">
                      {formatPKR(pay.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge value={pay.status} />
                    </td>
                    <td
                      className="py-3 px-4 text-[11px] text-[var(--text-muted)] whitespace-nowrap"
                      suppressHydrationWarning
                    >
                      {formatRelativeTime(pay.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openReview(pay)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          pay.status === "PENDING"
                            ? "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
                            : "border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {pay.status === "PENDING" ? "Verify" : "View"}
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
                fetchPayments({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  method: methodFilter,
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
                fetchPayments({
                  search: data.filters?.search || "",
                  status: statusFilter,
                  method: methodFilter,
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

      {/* Secure Receipt Review Drawer */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={closeReview}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Payment Review"
            className="relative z-10 w-full max-w-xl h-full bg-[var(--bg-card)] border-l border-[var(--border-soft)] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-main)] truncate">
                  Payment Verification
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)] truncate">
                  TID: {selectedPayment.transactionId}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReview}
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
              {actionFeedback && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border ${
                    actionFeedback.type === "error"
                      ? "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {actionFeedback.text}
                </div>
              )}

              {/* Payment Meta */}
              <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card-muted)]/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[var(--text-main)]">
                      {selectedPayment.userName}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {selectedPayment.userEmail}
                    </p>
                    {selectedPayment.userPhone && (
                      <p className="text-[var(--text-muted)]">
                        {selectedPayment.userPhone}
                      </p>
                    )}
                  </div>
                  <StatusBadge value={selectedPayment.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border-soft)]">
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Amount
                    </span>
                    <span className="font-semibold text-sm text-[var(--text-main)] tabular-nums">
                      {formatPKR(selectedPayment.amount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Method
                    </span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {formatEnumLabel(selectedPayment.paymentMethod)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Submitted
                    </span>
                    <span className="text-[var(--text-main)]">
                      {formatDateTime(selectedPayment.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] uppercase block">
                      Reviewed At
                    </span>
                    <span className="text-[var(--text-main)]">
                      {selectedPayment.reviewedAt
                        ? formatDateTime(selectedPayment.reviewedAt)
                        : "Not reviewed yet"}
                    </span>
                  </div>
                </div>

                {selectedPayment.rejectionReason && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300">
                    <strong>Rejection Reason:</strong>{" "}
                    {selectedPayment.rejectionReason}
                  </div>
                )}

                {selectedPayment.userEmail && (
                  <Link
                    href={`/admin/users?search=${encodeURIComponent(selectedPayment.userEmail)}`}
                    className="inline-block text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    Open Student Profile →
                  </Link>
                )}
              </div>

              {/* Secure Receipt Preview */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Uploaded Receipt Proof
                  </h3>
                  {selectedPayment.hasReceipt && !receiptFailed && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setReceiptZoom(true)}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Zoom
                      </button>
                      <a
                        href={`${receiptUrl}?download=1`}
                        className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:underline"
                      >
                        Download
                      </a>
                    </div>
                  )}
                </div>

                {!selectedPayment.hasReceipt ? (
                  <div className="p-8 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-page)] text-center text-[var(--text-muted)]">
                    No receipt file attached to this payment.
                  </div>
                ) : receiptFailed ? (
                  <div className="p-6 rounded-xl border border-rose-500/25 bg-rose-500/10 text-center space-y-1 text-rose-700 dark:text-rose-300">
                    <p className="font-semibold">
                      Receipt image could not be loaded
                    </p>
                    <p className="text-[11px] opacity-85">
                      Verify the file exists inside public/uploads/receipts/ on
                      the server.
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReceiptZoom(true)}
                    className="block w-full rounded-xl overflow-hidden border border-[var(--border-soft)] bg-[var(--bg-page)] hover:border-[var(--accent)] transition cursor-zoom-in"
                  >
                    <img
                      src={receiptUrl}
                      alt={`Receipt for transaction ${selectedPayment.transactionId}`}
                      onError={() => setReceiptFailed(true)}
                      className="w-full max-h-[380px] object-contain mx-auto"
                    />
                  </button>
                )}
              </div>

              {/* Admin Decision Controls */}
              {selectedPayment.status === "PENDING" && (
                <div className="rounded-xl border border-[var(--border-soft)] p-4 space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Admin Decision
                  </h3>

                  {decisionMode === null && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionMode("APPROVE");
                          setActionFeedback(null);
                        }}
                        className="py-2.5 px-4 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
                      >
                        Approve Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionMode("REJECT");
                          setActionFeedback(null);
                        }}
                        className="py-2.5 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
                      >
                        Reject Payment
                      </button>
                    </div>
                  )}

                  {decisionMode === "APPROVE" && (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                      <p className="text-emerald-800 dark:text-emerald-200 leading-relaxed">
                        Confirm verifying{" "}
                        <strong>{formatPKR(selectedPayment.amount)}</strong> for{" "}
                        <strong>{selectedPayment.userName}</strong> (TID:{" "}
                        <span className="font-mono">
                          {selectedPayment.transactionId}
                        </span>
                        )? This unlocks verified status immediately.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => submitDecision("APPROVE")}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Approving..." : "Confirm Approval"}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setDecisionMode(null)}
                          className="px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {decisionMode === "REJECT" && (
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 space-y-3">
                      <label
                        htmlFor="payment-reject-reason"
                        className="block font-semibold text-rose-800 dark:text-rose-200"
                      >
                        Rejection Reason (visible to student)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {REJECTION_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectionReason(preset)}
                            className="px-2 py-1 rounded-md text-[10px] border border-rose-500/25 bg-[var(--bg-card)] text-[var(--text-main)] hover:border-rose-500/60 cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        id="payment-reject-reason"
                        rows={3}
                        maxLength={300}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Explain clearly why this payment proof was rejected..."
                        className="w-full px-3 py-2 rounded-lg border border-rose-500/30 bg-[var(--bg-card)] text-[var(--text-main)] text-xs focus:outline-none focus:border-rose-500"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            submitting || rejectionReason.trim().length < 3
                          }
                          onClick={() => submitDecision("REJECT")}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Rejecting..." : "Confirm Rejection"}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setDecisionMode(null)}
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
          </div>

          {/* Fullscreen Receipt Lightbox */}
          {receiptZoom && (
            <div
              className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
              onClick={() => setReceiptZoom(false)}
            >
              <button
                type="button"
                onClick={() => setReceiptZoom(false)}
                aria-label="Close zoomed receipt"
                className="absolute top-4 right-4 px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs font-semibold hover:bg-white/25 cursor-pointer"
              >
                Close (Esc)
              </button>
              <img
                src={receiptUrl}
                alt={`Receipt ${selectedPayment.transactionId}`}
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
