import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const SESSION_SECRET = process.env.MANUFACTURER_SESSION_SECRET || "";
const COOKIE_NAME = "mp_manufacturer_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 8;

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyManufacturerCredentials(_email: string, _password: string) {
  // Hardcoded demo credentials are no longer accepted.
  return false;
}

function signSession(expiry: number) {
  const payload = String(expiry);
  if (!SESSION_SECRET) throw new Error("MANUFACTURER_SESSION_SECRET is not configured.");
  const signature = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function isValidSession(token: string | undefined) {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || !/^\d+$/.test(payload)) return false;

  if (!SESSION_SECRET) return false;
  const expectedSignature = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  if (!safeEqual(signature, expectedSignature)) return false;

  const expiry = Number(payload);
  return Number.isSafeInteger(expiry) && expiry > Math.floor(Date.now() / 1000);
}

export async function createManufacturerSession() {
  const expiry = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, signSession(expiry), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/manufacturer",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearManufacturerSession() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/manufacturer",
    maxAge: 0,
  });
}

export async function isManufacturerAuthenticated() {
  const cookieStore = await cookies();
  return isValidSession(cookieStore.get(COOKIE_NAME)?.value);
}
