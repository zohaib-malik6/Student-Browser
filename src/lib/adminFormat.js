export function formatPKR(amount) {
  const num = Number(amount) || 0;
  return `PKR ${num.toLocaleString("en-PK")}`;
}

export function formatEnumLabel(value) {
  if (!value) return "—";
  return String(value)
    .toLowerCase()
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Karachi",
  }).format(date);
}

export function formatDateShort(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  }).format(date);
}

export function formatRelativeTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 10) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;

  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}d ago`;

  return formatDateShort(value);
}

export const PAYMENT_STATUS_STYLES = {
  PENDING:
    "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  APPROVED:
    "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  REJECTED:
    "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

export const APPLICATION_STATUS_STYLES = {
  SUBMITTED: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  IN_PROGRESS:
    "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  COMPLETED:
    "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
};

export const BROWSER_STATUS_STYLES = {
  PROVISIONING:
    "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  RUNNING:
    "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  IDLE: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  DISCONNECTED:
    "bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25",
  STOPPED:
    "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25",
  EXPIRED:
    "bg-amber-600/12 text-amber-800 dark:text-amber-300 border-amber-600/25",
  FAILED: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

export const SUPPORT_STATUS_STYLES = {
  OPEN: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  RESOLVED:
    "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
};

export const ROLE_STYLES = {
  ADMIN:
    "bg-[var(--accent-tint)] text-[var(--accent-tint-text)] border-[var(--accent)]/30",
  STUDENT:
    "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
};