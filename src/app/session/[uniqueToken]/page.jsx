import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import {
  getFallbackApplication,
  getFallbackSessionByToken,
} from "@/lib/fallbackStore";
import { buildSharePath, decodeSessionSnapshot } from "@/lib/sessionShare";
import Session from "@/models/Session";
import Application from "@/models/Application";
import Navbar from "@/components/student/Navbar";
import Footer from "@/components/layout/Footer";
import ChatWidget from "@/components/layout/ChatWidget";
import CloudBrowserView from "@/components/browser/CloudBrowserView";
import SharedSessionViewerClient from "@/components/browser/SharedSessionViewerClient";

async function CloudSessionContent({ params, searchParams }) {
  const { uniqueToken } = await params;
  const resolvedSearchParams = await searchParams;
  const snapshotParam =
    typeof resolvedSearchParams?.s === "string" ? resolvedSearchParams.s : "";

  if (!uniqueToken) {
    redirect("/browser");
  }

  // Check if this is a legacy static snapshot link
  const snapshot = snapshotParam ? decodeSessionSnapshot(snapshotParam) : null;
  let legacySession = null;
  let legacyApplication = null;

  if (snapshot || uniqueToken.startsWith("sb-")) {
    const db = await connectDB();
    if (db) {
      const sessionDoc = await Session.findOne({ uniqueToken }).lean();
      if (sessionDoc) {
        legacySession = JSON.parse(JSON.stringify(sessionDoc));
        const appDoc = await Application.findOne({
          userId: legacySession.userId,
        }).lean();
        legacyApplication = appDoc ? JSON.parse(JSON.stringify(appDoc)) : null;
      }
    } else {
      legacySession = getFallbackSessionByToken(uniqueToken);
      if (legacySession) {
        legacyApplication = getFallbackApplication(legacySession.userId);
      }
    }
  }

  if (legacySession || snapshot) {
    const centres =
      (legacySession?.centres?.length > 0 ? legacySession.centres : null) ||
      (legacyApplication?.centres?.length > 0
        ? legacyApplication.centres
        : null) ||
      snapshot?.centres ||
      [];
    const startDate =
      legacySession?.startDate ||
      legacyApplication?.startDate ||
      snapshot?.startDate ||
      "";
    const endDate =
      legacySession?.endDate ||
      legacyApplication?.endDate ||
      snapshot?.endDate ||
      "";
    const foundSlot = legacySession?.foundSlot || snapshot?.foundSlot || null;
    const alertsActive =
      (legacySession?.status || snapshot?.status || "ACTIVE") === "ACTIVE";

    const sharePath = buildSharePath(uniqueToken, {
      centres,
      startDate,
      endDate,
      foundSlot,
      status: alertsActive ? "ACTIVE" : "PAUSED",
    });

    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
        <Navbar hasActiveSession={alertsActive} />
        <main className="flex-1">
          <CloudBrowserView
            centres={centres}
            startDate={startDate}
            endDate={endDate}
            foundSlot={foundSlot}
            uniqueToken={uniqueToken}
            sharePath={sharePath}
            alertsActive={alertsActive}
          />
        </main>
        <Footer />
        <ChatWidget />
      </div>
    );
  }

  // Live persistent shared browser session (server-validated via /api/browser-sessions/join)
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
      <Navbar hasActiveSession={true} />
      <main className="flex-1">
        <SharedSessionViewerClient token={uniqueToken} />
      </main>
      <Footer />
      <ChatWidget />
    </div>
  );
}

function SessionLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)]/25 border-t-[var(--accent)] animate-spin" />
    </div>
  );
}

export default function CloudSessionPage({ params, searchParams }) {
  return (
    <Suspense fallback={<SessionLoadingSkeleton />}>
      <CloudSessionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
