import { Suspense } from "react";
import { requireAdminPage } from "@/lib/adminAuth";
import { getPaymentsList } from "@/lib/adminQueries";
import AdminPaymentsClient from "@/components/admin/AdminPaymentsClient";

async function PaymentsContent({ searchParams }) {
  const { admin, dbError, error } = await requireAdminPage("/admin/payments");
  if (dbError || !admin) {
    return (
      <div className="p-6 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300">
        {error || "Unable to connect to MongoDB."}
      </div>
    );
  }

  const sp = await searchParams;
  const initialData = await getPaymentsList({
    search: typeof sp?.search === "string" ? sp.search : "",
    status: typeof sp?.status === "string" ? sp.status : "ALL",
    method: typeof sp?.method === "string" ? sp.method : "ALL",
    page: typeof sp?.page === "string" ? sp.page : 1,
    limit: 15,
  });

  return <AdminPaymentsClient initialData={initialData} />;
}

function PaymentsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]"
          />
        ))}
      </div>
      <div className="h-28 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="h-96 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
    </div>
  );
}

export default function AdminPaymentsPage({ searchParams }) {
  return (
    <Suspense fallback={<PaymentsSkeleton />}>
      <PaymentsContent searchParams={searchParams} />
    </Suspense>
  );
}