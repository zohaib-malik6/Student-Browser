"use client";

import Link from "next/link";

const HIGHLIGHTS = [
  {
    title: "Persistent UK Cloud Browser",
    desc: "Isolated Chromium sessions stay active on the server even if you refresh or close your tab.",
  },
  {
    title: "View-Only Live Screen Sharing",
    desc: "Generate revocable, expiring share links for instructors or family without sharing passwords.",
  },
  {
    title: "Unified Application & Payment Tracking",
    desc: "Manage preferred UK test centres, date windows, and verified payment proofs in one portal.",
  },
];

export default function AuthSplitShell({
  badge,
  title,
  subtitle,
  children,
  footerText,
  footerLinkText,
  footerLinkHref,
}) {
  return (
    <section className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8 sm:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Column: Portal Value & Security Overview */}
        <div className="lg:col-span-5 rounded-[24px] bg-[#14573F] text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden shadow-sm animate-enter">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -bottom-16 w-56 h-56 rounded-full bg-emerald-300/10 blur-2xl"
          />

          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/12 border border-white/15 text-[11px] font-semibold tracking-wide uppercase">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              UK Gateway & Student Portal
            </div>

            <div className="space-y-2.5">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-tight text-white">
                Secure access to your remote browser & booking workspace.
              </h2>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                Sign in with your personal student account to isolate your
                browser sessions, track application progress, and control who
                can view your live screen.
              </p>
            </div>

            <div className="space-y-4 pt-2">
              {HIGHLIGHTS.map((item, idx) => (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/8 border border-white/10"
                >
                  <span className="w-6 h-6 rounded-lg bg-emerald-400/20 border border-emerald-300/30 text-emerald-200 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    0{idx + 1}
                  </span>
                  <div className="space-y-0.5">
                    <h3 className="text-xs sm:text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-white/75 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative pt-6 mt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/75">
            <span>Encrypted HTTP-Only Session</span>
            <span>•</span>
            <span>Isolated Contexts</span>
            <span>•</span>
            <span>GOV.UK Authorised</span>
          </div>
        </div>

        {/* Right Column: Interactive Auth Form Card */}
        <div className="lg:col-span-7 rounded-[24px] border border-[var(--border-soft)] bg-[var(--bg-card)] p-6 sm:p-9 shadow-sm flex flex-col justify-between animate-enter-1">
          <div className="space-y-6">
            <div className="space-y-2">
              {badge && (
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
                  {badge}
                </span>
              )}
              <h1 className="font-display text-2xl sm:text-[30px] font-semibold tracking-tight text-[var(--text-main)]">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>

            {children}
          </div>

          <div className="pt-6 mt-6 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>
              {footerText}{" "}
              <Link
                href={footerLinkHref}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                {footerLinkText}
              </Link>
            </span>

            <Link
              href="/"
              className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
            >
              ← Back to Home
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
