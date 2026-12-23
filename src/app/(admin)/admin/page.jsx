import { Suspense } from "react";
import { requireAdminPage } from "@/lib/adminAuth";
import { getAdminOverviewData } from "@/lib/adminOverview";
import AdminOverviewClient from "@/components/admin/AdminOverviewClient";

async function AdminOverviewContent() {
  const { admin, dbError, error } = await requireAdminPage("/admin");

  if (dbError || !admin) {
    return (
      <div className="p-6 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300">
        {error || "Unable to connect to MongoDB."}
      </div>
    );
  }

  const overviewData = await getAdminOverviewData();

  return (
    <AdminOverviewClient
      initialData={overviewData}
      adminName={admin.fullName}
    />
  );
}

function AdminOverviewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-20 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 h-64 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
        <div className="lg:col-span-7 h-64 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<AdminOverviewSkeleton />}>
      <AdminOverviewContent />
    </Suspense>
  );
}