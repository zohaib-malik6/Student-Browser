"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AuthSplitShell from "@/components/auth/AuthSplitShell";

function sanitizeRedirectPath(rawPath) {
  if (
    typeof rawPath === "string" &&
    rawPath.startsWith("/") &&
    !rawPath.startsWith("//") &&
    !rawPath.includes("\\")
  ) {
    return rawPath;
  }
  return "";
}

function getPathnameOnly(path) {
  return path.split("?")[0].split("#")[0];
}

function isAdminPath(path) {
  const pathname = getPathnameOnly(path);
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isAuthPath(path) {
  const pathname = getPathnameOnly(path);
  return (
    pathname === "/signin" ||
    pathname === "/signup" ||
    pathname === "/login" ||
    pathname === "/register"
  );
}

export default function SignInForm({ redirectTo = "" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleKeyState = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setErrorMsg("Please enter both your email address and password.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMsg(data.error || "Invalid email or password.");
        return;
      }

      const safeTarget = sanitizeRedirectPath(redirectTo);
      const validTarget =
        safeTarget && !isAuthPath(safeTarget) ? safeTarget : "";
      const isAdmin = data.user?.role === "ADMIN";

      const destination = isAdmin
        ? validTarget && isAdminPath(validTarget)
          ? validTarget
          : "/admin"
        : validTarget && !isAdminPath(validTarget)
          ? validTarget
          : "/";

      router.push(destination);
      router.refresh();
    } catch {
      setErrorMsg("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badge="Account Sign In"
      title="Welcome back"
      subtitle="Sign in with your registered email and password to resume your dashboard and live cloud browser sessions."
      footerText="New to Study Portal?"
      footerLinkText="Create an account →"
      footerLinkHref={
        redirectTo
          ? `/signup?redirect=${encodeURIComponent(redirectTo)}`
          : "/signup"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5"
          >
            <span className="font-bold shrink-0">!</span>
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="signin-email"
            className="block text-xs font-semibold text-[var(--text-main)]"
          >
            Email Address
          </label>
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            placeholder="name@example.com"
            className="w-full px-4 py-3 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="signin-password"
              className="block text-xs font-semibold text-[var(--text-main)]"
            >
              Password
            </label>
            {capsLockOn && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Caps Lock is ON
              </span>
            )}
          </div>

          <div className="relative">
            <input
              id="signin-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={handleKeyState}
              onKeyUp={handleKeyState}
              disabled={loading}
              placeholder="Enter your password"
              className="w-full px-4 py-3 pr-16 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              tabIndex={-1}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>
            Session stays active for 7 days via secure HTTP-only cookie.
          </span>
          <span className="font-semibold text-[var(--accent)] shrink-0 ml-2">
            TLS Protected
          </span>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-[48px] px-5 rounded-xl text-sm font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 btn-shimmer transition cursor-pointer flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Sign In to Portal →</span>
          )}
        </button>
      </form>
    </AuthSplitShell>
  );
}
