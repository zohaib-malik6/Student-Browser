import { Suspense } from "react";
import { connectDB } from "@/lib/db";
import { requireAuthUser } from "@/lib/sessionSecurity";
import { getPublicWorkerWsUrl } from "@/lib/workerClient";
import BrowserSession from "@/models/BrowserSession";
import BrowserGatewayClient from "@/components/browser/BrowserGatewayClient";

async function BrowserGatewayContent() {
  const user = await requireAuthUser();
  const workerWsUrl = getPublicWorkerWsUrl();

  if (!user) {
    return (
      <BrowserGatewayClient
        user={null}
        isAuthenticated={false}
        initialSessions={[]}
        workerWsUrl={workerWsUrl}
      />
    );
  }

  const db = await connectDB();
  let sessions = [];

  if (db) {
    const now = new Date();
    await BrowserSession.updateMany(
      {
        ownerId: user.userId,
        status: { $in: ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"] },
        expiresAt: { $lte: now },
      },
      {
        $set: {
          status: "EXPIRED",
          browserStatus: "SESSION_EXPIRED",
          connectionStatus: "OFFLINE",
          ownerConnected: false,
          activeViewerCount: 0,
          statusReason: "Session reached its maximum configured lifetime.",
        },
      },
    );

    const docs = await BrowserSession.find({ ownerId: user.userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    sessions = JSON.parse(JSON.stringify(docs));
  }

  return (
    <BrowserGatewayClient
      user={user}
      isAuthenticated={true}
      initialSessions={sessions}
      workerWsUrl={workerWsUrl}
    />
  );
}

function BrowserGatewaySkeleton() {
  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-12">
      <div className="h-[340px] rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse" />
    </div>
  );
}

export default function BrowserEntryPage() {
  return (
    <Suspense fallback={<BrowserGatewaySkeleton />}>
      <BrowserGatewayContent />
    </Suspense>
  );
}
