import { Suspense } from "react";
import { requireAdminPage } from "@/lib/adminAuth";
import {
  getBrowserSessionsList,
  getLegacySessionsList,
} from "@/lib/adminOpsQueries";
import AdminSessionsClient from "@/components/admin/AdminSessionsClient";

async function SessionsContent({ searchParams }) {
  const { admin, dbError, error } = await requireAdminPage("/admin/sessions");
  if (dbError || !admin) {
    return (
      <div className="p-6 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300">
        {error || "Unable to connect to MongoDB."}
      </div>
    );
  }

  const sp = await searchParams;
  const tab = sp?.tab === "legacy" ? "legacy" : "browser";
  const search = typeof sp?.search === "string" ? sp.search : "";
  const status = typeof sp?.status === "string" ? sp.status : "ALL";
  const page = typeof sp?.page === "string" ? sp.page : 1;

  const [browserData, legacyData] = await Promise.all([
    getBrowserSessionsList({
      search: tab === "browser" ? search : "",
      status: tab === "browser" ? status : "ALL",
      page: tab === "browser" ? page : 1,
      limit: 15,
    }),
    getLegacySessionsList({
      search: tab === "legacy" ? search : "",
      status: tab === "legacy" ? status : "ALL",
      page: tab === "legacy" ? page : 1,
      limit: 15,
    }),
  ]);

  return (
    <AdminSessionsClient
      initialTab={tab}
      initialBrowserData={browserData}
      initialLegacyData={legacyData}
    />
  );
}

function SessionsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-12 w-72 rounded-xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="h-28 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
      <div className="h-96 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)]" />
    </div>
  );
}

export default function AdminSessionsPage({ searchParams }) {
  return (
    <Suspense fallback={<SessionsSkeleton />}>
      <SessionsContent searchParams={searchParams} />
    </Suspense>
  );
}