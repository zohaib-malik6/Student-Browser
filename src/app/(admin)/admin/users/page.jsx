import { Suspense } from "react";
import { requireAdminPage } from "@/lib/adminAuth";
import { getUsersList } from "@/lib/adminQueries";
import AdminUsersClient from "@/components/admin/AdminUsersClient";

async function UsersContent({ searchParams }) {
  const { admin, dbError, error } = await requireAdminPage("/admin/users");
  if (dbError || !admin) {
    return (
      <div className="p-6 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300">
        {error || "Unable to connect to MongoDB."}
      </div>
    );
  }

  const sp = await searchParams;
  const initialData = await getUsersList({
    search: typeof sp?.search === "string" ? sp.search : "",
    role: typeof sp?.role === "string" ? sp.role : "ALL",
    page: typeof sp?.page === "string" ? sp.page : 1,
    limit: 15,
  });

  return (
    <AdminUsersClient initialData={initialData} currentAdminId={admin.id} />
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-28 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="h-96 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
    </div>
  );
}

export default function AdminUsersPage({ searchParams }) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <UsersContent searchParams={searchParams} />
    </Suspense>
  );
}