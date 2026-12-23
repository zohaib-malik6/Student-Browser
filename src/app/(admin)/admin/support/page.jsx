import { Suspense } from "react";
import { requireAdminPage } from "@/lib/adminAuth";
import { getSupportTicketsList } from "@/lib/adminOpsQueries";
import AdminSupportClient from "@/components/admin/AdminSupportClient";

async function SupportContent({ searchParams }) {
  const { admin, dbError, error } = await requireAdminPage("/admin/support");
  if (dbError || !admin) {
    return (
      <div className="p-6 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300">
        {error || "Unable to connect to MongoDB."}
      </div>
    );
  }

  const sp = await searchParams;
  const initialData = await getSupportTicketsList({
    search: typeof sp?.search === "string" ? sp.search : "",
    status: typeof sp?.status === "string" ? sp.status : "ALL",
    category: typeof sp?.category === "string" ? sp.category : "ALL",
    page: typeof sp?.page === "string" ? sp.page : 1,
    limit: 15,
  });

  return <AdminSupportClient initialData={initialData} />;
}

function SupportSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-28 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="h-96 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
    </div>
  );
}

export default function AdminSupportPage({ searchParams }) {
  return (
    <Suspense fallback={<SupportSkeleton />}>
      <SupportContent searchParams={searchParams} />
    </Suspense>
  );
}