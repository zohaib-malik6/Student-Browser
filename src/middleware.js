import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "portal_auth_token";
const DEFAULT_STUDENT_USER_ID = "000000000000000000000001";

const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || "student-portal-local-fallback-secret"
);

async function verifySessionCookie(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (!payload?.userId || !payload?.role) return null;
    if (String(payload.userId) === DEFAULT_STUDENT_USER_ID) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function middleware(request) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const user = await verifySessionCookie(token);

  const isSignInOrSignUp =
    pathname === "/signin" || pathname === "/signup";
  const isLegacyLogin = pathname === "/login";
  const isLegacyRegister = pathname === "/register";
  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");

  // Logged-in users visiting auth pages go directly to their home
  if (isSignInOrSignUp || isLegacyLogin || isLegacyRegister) {
    if (user) {
      const target = user.role === "ADMIN" ? "/admin" : "/";
      return NextResponse.redirect(new URL(target, request.url));
    }

    if (isLegacyLogin) {
      return NextResponse.redirect(new URL(`/signin${search}`, request.url));
    }

    if (isLegacyRegister) {
      return NextResponse.redirect(new URL(`/signup${search}`, request.url));
    }

    return NextResponse.next();
  }

  // Strictly block logged-out and non-admin requests from /admin/**
  if (isAdminRoute) {
    if (!user) {
      const signInUrl = new URL("/signin", request.url);
      signInUrl.searchParams.set("redirect", `${pathname}${search}`);
      return NextResponse.redirect(signInUrl);
    }

    if (user.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/signin", "/signup", "/login", "/register", "/admin/:path*"],
};