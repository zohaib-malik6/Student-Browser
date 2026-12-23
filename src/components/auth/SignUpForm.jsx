"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AuthSplitShell from "@/components/auth/AuthSplitShell";

const COUNTRY_CODES = [
  { code: "+44", label: "UK (+44)" },
  { code: "+92", label: "PK (+92)" },
  { code: "+1", label: "US/CA (+1)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+966", label: "KSA (+966)" },
];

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

function evaluatePasswordStrength(pwd) {
  if (!pwd) {
    return { score: 0, label: "", barColor: "bg-transparent", checks: {} };
  }

  const checks = {
    minLength: pwd.length >= 6,
    strongLength: pwd.length >= 10,
    hasUpperOrLower: /[a-z]/.test(pwd) && /[A-Z]/.test(pwd),
    hasNumberOrSymbol: /[\d\W_]/.test(pwd),
  };

  let score = 0;
  if (checks.minLength) score += 1;
  if (checks.strongLength) score += 1;
  if (checks.hasUpperOrLower) score += 1;
  if (checks.hasNumberOrSymbol) score += 1;

  if (score <= 1) {
    return { score: 1, label: "Weak", barColor: "bg-rose-500", checks };
  }
  if (score === 2) {
    return { score: 2, label: "Fair", barColor: "bg-amber-500", checks };
  }
  if (score === 3) {
    return { score: 3, label: "Good", barColor: "bg-sky-500", checks };
  }
  return { score: 4, label: "Strong", barColor: "bg-emerald-500", checks };
}

export default function SignUpForm({ redirectTo = "" }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+44");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const strength = useMemo(
    () => evaluatePasswordStrength(password),
    [password],
  );

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const handleKeyState = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const cleanedLocalPhone = phoneLocal.trim().replace(/^0+/, "");

    if (!trimmedName || trimmedName.length < 2) {
      setErrorMsg("Please enter your full name (at least 2 characters).");
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (cleanedLocalPhone.replace(/\D/g, "").length < 7) {
      setErrorMsg("Please enter a valid phone or WhatsApp number.");
      return;
    }

    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match. Please re-enter carefully.");
      return;
    }

    if (!agreedTerms) {
      setErrorMsg(
        "Please confirm that you will use the cloud browser only for authorised GOV.UK / DVSA access.",
      );
      return;
    }

    const fullPhone = cleanedLocalPhone.startsWith("+")
      ? cleanedLocalPhone
      : `${countryCode} ${cleanedLocalPhone}`;

    setLoading(true);
    setErrorMsg("");

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: trimmedName,
          email: trimmedEmail,
          phone: fullPhone,
          password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMsg(data.error || "Unable to create your account.");
        return;
      }

      const safeTarget = sanitizeRedirectPath(redirectTo);
      const pathnameOnly = safeTarget.split("?")[0].split("#")[0];
      const blockedTarget =
        pathnameOnly === "/admin" ||
        pathnameOnly.startsWith("/admin/") ||
        pathnameOnly === "/signin" ||
        pathnameOnly === "/signup" ||
        pathnameOnly === "/login" ||
        pathnameOnly === "/register";

      router.push(safeTarget && !blockedTarget ? safeTarget : "/");
      router.refresh();
    } catch {
      setErrorMsg("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badge="New Student Registration"
      title="Create your account"
      subtitle="Register once to save your test centre preferences, verify payments, and launch persistent remote browser sessions."
      footerText="Already have an account?"
      footerLinkText="Sign in →"
      footerLinkHref={
        redirectTo
          ? `/signin?redirect=${encodeURIComponent(redirectTo)}`
          : "/signin"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="signup-fullname"
              className="block text-xs font-semibold text-[var(--text-main)]"
            >
              Full Name
            </label>
            <input
              id="signup-fullname"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading}
              placeholder="e.g. Zohaib Malik"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-[var(--text-main)]"
            >
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
            />
          </div>
        </div>

        {/* Phone / WhatsApp Number with Country Prefix */}
        <div className="space-y-1.5">
          <label
            htmlFor="signup-phone"
            className="block text-xs font-semibold text-[var(--text-main)]"
          >
            Phone / WhatsApp Number
          </label>
          <div className="flex gap-2">
            <select
              aria-label="Country code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              disabled={loading}
              className="px-3 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] shrink-0"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              id="signup-phone"
              type="tel"
              autoComplete="tel-national"
              required
              value={phoneLocal}
              onChange={(e) => setPhoneLocal(e.target.value)}
              disabled={loading}
              placeholder="7700 900077 or 300 1234567"
              className="flex-1 px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
            />
          </div>
        </div>

        {/* Password + Confirm Password */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="signup-password"
                className="block text-xs font-semibold text-[var(--text-main)]"
              >
                Password
              </label>
              {capsLockOn && (
                <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                  Caps Lock ON
                </span>
              )}
            </div>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyState}
                onKeyUp={handleKeyState}
                disabled={loading}
                placeholder="Min 6 characters"
                className="w-full px-3.5 py-2.5 pr-14 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="signup-confirm-password"
                className="block text-xs font-semibold text-[var(--text-main)]"
              >
                Confirm Password
              </label>
              {confirmPassword.length > 0 && (
                <span
                  className={`text-[10px] font-semibold ${
                    passwordsMatch
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {passwordsMatch ? "Matches" : "Mismatch"}
                </span>
              )}
            </div>
            <input
              id="signup-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={loading}
              placeholder="Re-enter password"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-soft)] bg-[var(--bg-page)] text-[var(--text-main)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent)] transition"
            />
          </div>
        </div>

        {/* Live Password Strength Indicator */}
        {password.length > 0 && (
          <div className="p-3 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">
                Password strength
              </span>
              <span className="font-semibold text-[var(--text-main)]">
                {strength.label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((level) => (
                <div
                  key={level}
                  className={`h-1.5 rounded-full transition-colors ${
                    strength.score >= level
                      ? strength.barColor
                      : "bg-[var(--border-soft)]"
                  }`}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
              <span
                className={
                  strength.checks.minLength
                    ? "text-emerald-700 dark:text-emerald-300 font-medium"
                    : ""
                }
              >
                ✓ 6+ characters
              </span>
              <span
                className={
                  strength.checks.hasUpperOrLower
                    ? "text-emerald-700 dark:text-emerald-300 font-medium"
                    : ""
                }
              >
                ✓ Upper & lowercase
              </span>
              <span
                className={
                  strength.checks.hasNumberOrSymbol
                    ? "text-emerald-700 dark:text-emerald-300 font-medium"
                    : ""
                }
              >
                ✓ Number or symbol
              </span>
            </div>
          </div>
        )}

        {/* Authorised Usage Confirmation */}
        <label className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={agreedTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
            disabled={loading}
            className="mt-0.5 rounded border-[var(--border-soft)] accent-[var(--accent)]"
          />
          <span className="leading-relaxed">
            I confirm that I am registering with accurate personal details and
            will use isolated cloud browser sessions strictly for legitimate,
            authorised GOV.UK / DVSA portal access.
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-[48px] px-5 rounded-xl text-sm font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 btn-shimmer transition cursor-pointer flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              <span>Creating Your Account...</span>
            </>
          ) : (
            <span>Create Student Account →</span>
          )}
        </button>
      </form>
    </AuthSplitShell>
  );
}
