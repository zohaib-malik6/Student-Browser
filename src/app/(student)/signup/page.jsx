import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuthUser } from "@/lib/sessionSecurity";
import SignUpForm from "@/components/auth/SignUpForm";

export const metadata = {
  title: "Create Account | Study Portal",
  description:
    "Create your Study Portal account to manage UK test booking preferences and isolated remote browser sessions.",
};

async function SignUpContent({ searchParams }) {
  const user = await requireAuthUser();
  if (user) {
    redirect(user.role === "ADMIN" ? "/admin" : "/dashboard");
  }

  const resolvedParams = await searchParams;
  const redirectTo =
    typeof resolvedParams?.redirect === "string" ? resolvedParams.redirect : "";

  return <SignUpForm redirectTo={redirectTo} />;
}

function SignUpSkeleton() {
  return (
    <section className="max-w-[1120px] mx-auto px-4 sm:px-6 py-12">
      <div className="h-[540px] rounded-[24px] bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse" />
    </section>
  );
}

export default function SignUpPage({ searchParams }) {
  return (
    <Suspense fallback={<SignUpSkeleton />}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}
