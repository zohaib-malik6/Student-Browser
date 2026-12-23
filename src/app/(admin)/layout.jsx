import { Suspense } from "react";
import Link from "next/link";
import { requireAdminPage } from "@/lib/adminAuth";
import { getAdminSidebarCounts } from "@/lib/adminOverview";
import AdminShell from "@/components/admin/AdminShell";

export const metadata = {
  title: "Admin Console | Study Portal",
  description: "Isolated administrator management dashboard for Study Portal.",
  robots: { index: false, follow: false },
};

async function AdminLayoutContent({ children }) {
  const { admin, dbError, error } = await requireAdminPage("/admin");

  if (dbError || !admin) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-6 sm:p-8 shadow-sm text-center space-y-4">
          <div className="w-11 h-11 mx-auto rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <h1 className="font-display text-xl font-semibold">
            Admin Database Unavailable
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            {error || "Could not connect to MongoDB. Please ensure MongoDB is running and MONGODB_URI is configured."}
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition"
            >
              Retry
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--accent)] transition"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sidebarCounts = await getAdminSidebarCounts();

  return (
    <AdminShell admin={admin} sidebarCounts={sidebarCounts}>
      {children}
    </AdminShell>
  );
}

function AdminLayoutSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)]/20 border-t-[var(--accent)] animate-spin" />
    </div>
  );
}

export default function AdminLayout({ children }) {
  return (
    <Suspense fallback={<AdminLayoutSkeleton />}>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </Suspense>
  );
}