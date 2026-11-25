import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { SESSION_COOKIE } from "@/lib/session-cookie";

const PROTECTED_PREFIXES = [
  "/add-meal",
  "/edit-meal",
  "/add-home-pin",
  "/add-home-meal",
  "/edit-home-meal",
];

export async function proxy(request: NextRequest) {
  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    request.nextUrl.pathname.startsWith(prefix)
  );
  if (!isProtected) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const valid = token && (await verify(token));

  if (!valid) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

async function verify(token: string): Promise<boolean> {
  try {
    await jwtVerify(token, new TextEncoder().encode(process.env.AUTH_SECRET));
    return true;
  } catch {
    return false;
  }
}

export const config = {
  matcher: [
    "/add-meal/:path*",
    "/edit-meal/:path*",
    "/add-home-pin/:path*",
    "/add-home-meal/:path*",
    "/edit-home-meal/:path*",
  ],
};
