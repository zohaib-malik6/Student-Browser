import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuthUser } from "@/lib/sessionSecurity";
import SignInForm from "@/components/auth/SignInForm";

export const metadata = {
  title: "Sign In | Study Portal",
  description:
    "Sign in to Study Portal to access your dashboard, booking preferences, and persistent UK cloud browser sessions.",
};

async function SignInContent({ searchParams }) {
  const user = await requireAuthUser();
  if (user) {
    redirect(user.role === "ADMIN" ? "/admin" : "/dashboard");
  }

  const resolvedParams = await searchParams;
  const redirectTo =
    typeof resolvedParams?.redirect === "string" ? resolvedParams.redirect : "";

  return <SignInForm redirectTo={redirectTo} />;
}

function SignInSkeleton() {
  return (
    <section className="max-w-[1120px] mx-auto px-4 sm:px-6 py-12">
      <div className="h-[460px] rounded-[24px] bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse" />
    </section>
  );
}

export default function SignInPage({ searchParams }) {
  return (
    <Suspense fallback={<SignInSkeleton />}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}
