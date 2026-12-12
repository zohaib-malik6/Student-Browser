"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Browser", href: "/browser", hasLiveDot: true },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/contact" },
];

const USER_MENU_LINKS = [
  {
    label: "Student Dashboard",
    desc: "Applications & payment status",
    href: "/dashboard",
    icon: "dashboard",
  },
  {
    label: "Cloud Browser",
    desc: "Live persistent UK session",
    href: "/browser",
    icon: "browser",
    showLiveBadge: true,
  },
  {
    label: "Home & Centres",
    desc: "Configure test centres & dates",
    href: "/",
    icon: "home",
  },
  {
    label: "Guides & Blog",
    desc: "Latest DVSA & portal updates",
    href: "/blog",
    icon: "blog",
  },
  {
    label: "Contact Support",
    desc: "Get help with your booking",
    href: "/contact",
    icon: "contact",
  },
];

export function CloudSparkleLogo({ className = "w-8 h-8" }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="studyportal-cloud-grad"
          x1="4"
          y1="8"
          x2="32"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1D70B8" />
          <stop offset="55%" stopColor="#177867" />
          <stop offset="100%" stopColor="#14573F" />
        </linearGradient>
      </defs>
      <path
        d="M11.5 27.5H25.2C28.4 27.5 31 24.9 31 21.7C31 18.8 28.9 16.4 26.1 16C25.3 11.7 21.5 8.5 17 8.5C12 8.5 8 12.4 7.8 17.3C5.6 18 4 20 4 22.5C4 25.3 6.2 27.5 9 27.5H11.5Z"
        fill="url(#studyportal-cloud-grad)"
      />
      <path
        d="M27.5 5.5L28.4 7.6L30.5 8.5L28.4 9.4L27.5 11.5L26.6 9.4L24.5 8.5L26.6 7.6L27.5 5.5Z"
        fill="#14573F"
      />
      <circle cx="23.5" cy="18.5" r="1.4" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
}

function MenuItemIcon({ name }) {
  switch (name) {
    case "dashboard":
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z"
          />
        </svg>
      );
    case "browser":
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zm0 3h18"
          />
        </svg>
      );
    case "admin":
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
          />
        </svg>
      );
    case "blog":
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2"
          />
        </svg>
      );
    case "contact":
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
          />
        </svg>
      );
    default:
      return (
        <svg
          className="w-4 h-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.9"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
        </svg>
      );
  }
}

function getUserInitials(user) {
  const name = (user?.fullName || "").trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const email = (user?.email || "").trim();
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return "SP";
}

export default function Navbar({
  hasActiveSession = true,
  onGetStarted,
  user = null,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const menuRef = useRef(null);
  const hoverCloseTimerRef = useRef(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [currentUser, setCurrentUser] = useState(user);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setCurrentUser(user);
  }, [user]);

  // Sync auth state on routes where `user` prop is not passed directly (e.g. Home page)
  useEffect(() => {
    if (user !== null) return;
    let cancelled = false;

    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setCurrentUser(data?.user || null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pathname, user]);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
      if (hoverCloseTimerRef.current) {
        clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  const handleProfileMouseEnter = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
    }
    setProfileMenuOpen(true);
  };

  const handleProfileMouseLeave = () => {
    hoverCloseTimerRef.current = setTimeout(() => {
      setProfileMenuOpen(false);
    }, 160);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setCurrentUser(null);
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setLoggingOut(false);
    router.push("/signin");
    router.refresh();
  };

  const isActive = (href) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const initials = getUserInitials(currentUser);
  const dropdownLinks =
    currentUser?.role === "ADMIN"
      ? [
          {
            label: "Admin Control Panel",
            desc: "Verify payments & manage users",
            href: "/admin",
            icon: "admin",
          },
          ...USER_MENU_LINKS,
        ]
      : USER_MENU_LINKS;

  return (
    <div className="sticky top-4 z-40 px-3 sm:px-6 pointer-events-none">
      <header
        ref={menuRef}
        className="pointer-events-auto max-w-[1270px] mx-auto relative"
      >
        <nav
          aria-label="Primary navigation"
          className="flex items-center justify-between h-[60px] px-3.5 sm:px-5 rounded-full bg-[var(--bg-nav)] backdrop-blur-xl border border-[var(--border-soft)] shadow-[0_10px_32px_-8px_rgba(20,32,26,0.12)] transition-all"
        >
          {/* LEFT: Brand Logo + Title + UK Badge */}
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-full pr-1"
          >
            <span className="w-9 h-9 rounded-full bg-[var(--accent-tint)] border border-[var(--accent)]/15 flex items-center justify-center group-hover:scale-105 transition-transform">
              <CloudSparkleLogo className="w-6 h-6" />
            </span>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg tracking-tight text-[var(--text-main)]">
                Study Portal
              </span>
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-tint)] text-[var(--accent-tint-text)] border border-[var(--accent)]/15">
                UK
              </span>
            </div>
          </Link>

          {/* CENTER: Modern Pill Track Navigation */}
          <div className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[var(--bg-alt)]/75 border border-[var(--border-soft)]/80">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex items-center gap-2 px-4 py-1.5 rounded-full text-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "bg-[var(--bg-card)] text-[var(--text-main)] font-semibold shadow-xs border border-[var(--border-soft)]/70"
                      : "text-[var(--text-muted)] font-medium hover:text-[var(--text-main)] hover:bg-[var(--bg-card)]/40"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hasLiveDot && hasActiveSession && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                        aria-label="Live browser indicator"
                      />
                      Live
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* RIGHT: Theme Toggle + Either Auth Buttons OR Circular User Profile Menu */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="w-9 h-9 rounded-full border border-[var(--border-soft)] bg-[var(--bg-card)] hover:bg-[var(--bg-alt)] hover:border-[var(--accent)]/40 text-[var(--text-main)] flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {isDark ? (
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                  />
                </svg>
              )}
            </button>

            {currentUser ? (
              /* LOGGED IN: Circular User Avatar with Hover + Click Dropdown */
              <div
                className="relative"
                onMouseEnter={handleProfileMouseEnter}
                onMouseLeave={handleProfileMouseLeave}
              >
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-label="Open account menu"
                  aria-expanded={profileMenuOpen}
                  className="relative w-10 h-10 rounded-full bg-gradient-to-br from-[#14573F] via-[#177867] to-[#1D70B8] text-white font-display font-bold text-xs tracking-wider flex items-center justify-center shadow-sm ring-2 ring-[var(--accent)]/25 hover:ring-[var(--accent)] hover:scale-105 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <span>{initials}</span>
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-card)]"
                    aria-hidden="true"
                  />
                </button>

                {/* Hover / Click Dropdown Card */}
                {profileMenuOpen && (
                  <div className="absolute right-0 top-full pt-2.5 w-76 z-50">
                    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)] shadow-2xl overflow-hidden animate-modal-pop">
                      {/* User Profile Header */}
                      <div className="p-4 bg-[var(--bg-card-muted)] border-b border-[var(--border-soft)] flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#14573F] to-[#1D70B8] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                              {currentUser.fullName || "Portal User"}
                            </p>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--accent-tint)] text-[var(--accent-tint-text)] shrink-0">
                              {currentUser.role === "ADMIN"
                                ? "Admin"
                                : "Student"}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            {currentUser.email}
                          </p>
                        </div>
                      </div>

                      {/* Navigation Links List */}
                      <div className="p-2 space-y-0.5">
                        {dropdownLinks.map((item) => {
                          const active = pathname === item.href;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setProfileMenuOpen(false)}
                              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                                active
                                  ? "bg-[var(--accent-tint)] text-[var(--accent-tint-text)]"
                                  : "text-[var(--text-main)] hover:bg-[var(--bg-alt)]"
                              }`}
                            >
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  active
                                    ? "bg-[var(--accent)] text-white"
                                    : "bg-[var(--bg-alt)] text-[var(--text-muted)]"
                                }`}
                              >
                                <MenuItemIcon name={item.icon} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold truncate">
                                    {item.label}
                                  </span>
                                  {item.showLiveBadge && hasActiveSession && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                      Live
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[var(--text-muted)] truncate">
                                  {item.desc}
                                </p>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      {/* Sign Out Action */}
                      <div className="p-2 border-t border-[var(--border-soft)] bg-[var(--bg-page)]/50">
                        <button
                          type="button"
                          onClick={handleLogout}
                          disabled={loggingOut}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                              />
                            </svg>
                            <span>
                              {loggingOut ? "Signing out..." : "Sign Out"}
                            </span>
                          </span>
                          <span className="text-[10px] opacity-70">→</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* LOGGED OUT: Sign in + Get started buttons */
              <>
                <Link
                  href="/signin"
                  className="px-3.5 py-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-full"
                >
                  Sign in
                </Link>

                {onGetStarted ? (
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold shadow-xs transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
                  >
                    Get started
                  </button>
                ) : (
                  <Link
                    href="/signup"
                    className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2"
                  >
                    Get started
                  </Link>
                )}
              </>
            )}
          </div>

          {/* MOBILE RIGHT: Circular Avatar (if logged in) OR Get started + Hamburger */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Open account menu"
                className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#14573F] to-[#1D70B8] text-white font-display font-bold text-xs flex items-center justify-center ring-2 ring-[var(--accent)]/30 cursor-pointer"
              >
                <span>{initials}</span>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-card)]" />
              </button>
            ) : onGetStarted ? (
              <button
                type="button"
                onClick={onGetStarted}
                className="px-3.5 py-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Get started
              </button>
            ) : (
              <Link
                href="/signup"
                className="px-3.5 py-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors"
              >
                Get started
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="w-9 h-9 rounded-full border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {mobileMenuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 7h16M4 12h16M4 17h16"
                  />
                )}
              </svg>
            </button>
          </div>
        </nav>

        {/* Mobile Full-Width Dropdown Sheet */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-2 p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-soft)] shadow-xl space-y-1.5 animate-modal-pop">
            {currentUser && (
              <div className="p-3 mb-2 rounded-xl bg-[var(--bg-card-muted)] border border-[var(--border-soft)] flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#14573F] to-[#1D70B8] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                    {currentUser.fullName || "Portal User"}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {currentUser.email}
                  </p>
                </div>
              </div>
            )}

            {(currentUser ? dropdownLinks : NAV_LINKS).map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-tint)] text-[var(--accent-tint-text)] font-semibold"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-alt)]"
                  }`}
                >
                  <span>{item.label}</span>
                  {(item.hasLiveDot || item.showLiveBadge) &&
                    hasActiveSession && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    )}
                </Link>
              );
            })}

            <div className="my-2 border-t border-[var(--border-soft)]" />

            <div className="flex items-center justify-between px-2 py-1">
              {currentUser ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="text-xs font-semibold text-rose-700 dark:text-rose-300 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/10 cursor-pointer"
                >
                  {loggingOut ? "Signing out..." : "Sign Out →"}
                </button>
              ) : (
                <Link
                  href="/signin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-2"
                >
                  Sign in
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  isDark ? "Switch to light mode" : "Switch to dark mode"
                }
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-alt)] text-xs font-medium text-[var(--text-main)] cursor-pointer"
              >
                <span>{isDark ? "Dark mode" : "Light mode"}</span>
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
