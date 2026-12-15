import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthUser } from "@/lib/sessionSecurity";
import { connectDB } from "@/lib/db";
import { getFallbackSession } from "@/lib/fallbackStore";
import Session from "@/models/Session";
import Navbar from "@/components/student/Navbar";
import Footer from "@/components/layout/Footer";
import ChatWidget from "@/components/layout/ChatWidget";

async function StudentLayoutContent({ children }) {
  const [user, authUser] = await Promise.all([
    getCurrentUser(),
    requireAuthUser(),
  ]);
  const db = await connectDB();

  let hasActiveSession = false;
  if (db) {
    const activeSession = await Session.findOne({
      userId: user.userId,
      status: "ACTIVE",
    })
      .select("_id")
      .lean();
    hasActiveSession = Boolean(activeSession);
  } else {
    const fallbackSession = getFallbackSession(user.userId);
    hasActiveSession = fallbackSession?.status === "ACTIVE";
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
      <div data-student-navbar="true">
        <Navbar hasActiveSession={hasActiveSession} user={authUser} />
      </div>
      <main className="flex-1">{children}</main>
      <Footer />
      <ChatWidget />
    </div>
  );
}

export default function StudentLayout({ children }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#14573F]/20 border-t-[#14573F] animate-spin" />
        </div>
      }
    >
      <StudentLayoutContent>{children}</StudentLayoutContent>
    </Suspense>
  );
}
