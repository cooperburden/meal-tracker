import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Person } from "@/lib/supabase/types";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/session-cookie";

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(name: Person): Promise<string> {
  return new SignJWT({ name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<Person | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const name = payload.name;
    return name === "Cooper" || name === "Tia" ? name : null;
  } catch {
    return null;
  }
}

/** Reads and verifies the session cookie. Use in Server Components / server actions. */
export async function getSession(): Promise<Person | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function setSessionCookie(name: Person) {
  const token = await createSessionToken(name);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Throws if there's no valid session. Use at the top of write-path server actions. */
export async function requireSession(): Promise<Person> {
  const person = await getSession();
  if (!person) throw new Error("Not authenticated");
  return person;
}
