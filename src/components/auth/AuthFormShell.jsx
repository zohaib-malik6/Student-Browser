"use client";

import Link from "next/link";

export default function AuthFormShell({
  badge,
  title,
  subtitle,
  children,
  footerText,
  footerLinkText,
  footerLinkHref,
}) {
  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] flex flex-col justify-between px-4 py-8 sm:px-6">
      {/* Top Minimal Brand Bar */}
      <header className="max-w-[1120px] w-full mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 group focus:outline-none"
        >
          <span className="w-9 h-9 rounded-xl bg-[var(--accent)] text-white font-display font-bold text-base flex items-center justify-center shadow-sm group-hover:bg-[var(--accent-hover)] transition">
            SP
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-[var(--text-main)]">
            Study Portal
          </span>
        </Link>

        <Link
          href="/"
          className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
        >
          ← Back to Home
        </Link>
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-[460px] mx-auto my-8 animate-enter">
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-2">
            {badge && (
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
                {badge}
              </span>
            )}
            <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text-main)]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>

          {children}

          <div className="pt-4 border-t border-[var(--border-soft)] text-center text-xs text-[var(--text-muted)]">
            {footerText}{" "}
            <Link
              href={footerLinkHref}
              className="font-semibold text-[var(--accent)] hover:underline"
            >
              {footerLinkText}
            </Link>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-[11px] text-[var(--text-muted)]">
        Protected session authentication • Isolated UK Cloud Browser Access
      </footer>
    </div>
  );
}