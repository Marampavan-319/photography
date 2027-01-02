import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { isTrustedBffOrigin } from "@/lib/bff-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GUEST_COOKIE_NAME = "mp_chat_guest_v1";
const CUSTOMER_COOKIE_NAME = "mp_secure_customer_v1";
const WELCOME_COOKIE_NAME = "mp_chat_welcome_seen_v1";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 16 * 1024;
const BACKEND_TIMEOUT_MS = 15_000;

export function isAllowedChatbotRoute(
  segments: string[],
  method: string,
): { allowed: boolean; targetPath?: string; localOnly?: boolean; customerOnly?: boolean } {
  if (!segments.length || segments.some((s) => !s || s.includes("..") || s.includes("%") || s.includes("\\"))) {
    return { allowed: false };
  }
  const m = method.toUpperCase();
  if (segments.length === 1 && segments[0] === "welcome-state" && m === "GET") {
    return { allowed: true, targetPath: "/welcome-state", localOnly: true };
  }
  if (segments.length === 1 && segments[0] === "welcome-dismiss" && m === "POST") {
    return { allowed: true, targetPath: "/welcome-dismiss", localOnly: true };
  }
  if (segments.length === 1 && segments[0] === "health" && m === "GET") {
    return { allowed: true, targetPath: "/health" };
  }
  if (segments.length === 1 && segments[0] === "faqs" && m === "GET") {
    return { allowed: true, targetPath: "/faqs" };
  }
  if (segments.length === 1 && segments[0] === "sessions" && (m === "GET" || m === "POST")) {
    return { allowed: true, targetPath: "/sessions" };
  }
  if (
    segments.length === 3 &&
    segments[0] === "sessions" &&
    UUID_PATTERN.test(segments[1]!) &&
    segments[2] === "messages" &&
    m === "GET"
  ) {
    return { allowed: true, targetPath: `/sessions/${segments[1]}/messages` };
  }
  if (segments.length === 1 && segments[0] === "messages" && m === "POST") {
    return { allowed: true, targetPath: "/messages" };
  }
  if (segments.length === 1 && segments[0] === "feedback" && m === "POST") {
    return { allowed: true, targetPath: "/feedback" };
  }
  if (
    segments.length === 2 &&
    segments[0] === "actions" &&
    (segments[1] === "prepare" || segments[1] === "confirm" || segments[1] === "cancel") &&
    m === "POST"
  ) {
    return { allowed: true, targetPath: `/actions/${segments[1]}`, customerOnly: true };
  }
  return { allowed: false };
}

function readCustomerSession(request: NextRequest): {
  token?: string;
  sessionHash?: string;
  invalid: boolean;
} {
  const raw = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  if (!raw) return { invalid: false };
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      access_token?: unknown;
      client_session_id?: unknown;
      expires_at?: unknown;
    };
    if (typeof parsed.access_token === "string" && parsed.access_token.length > 0) {
      if (typeof parsed.expires_at === "number" && Number.isFinite(parsed.expires_at)) {
        const expiresAtMs = parsed.expires_at > 1e12 ? parsed.expires_at : parsed.expires_at * 1000;
        if (expiresAtMs <= Date.now()) {
          return { invalid: true };
        }
      }
      const idSource =
        typeof parsed.client_session_id === "string" && parsed.client_session_id.length > 0
          ? parsed.client_session_id
          : parsed.access_token;
      const sessionHash = createHash("sha256").update(idSource).digest("hex");
      return { token: parsed.access_token, sessionHash, invalid: false };
    }
    return { invalid: true };
  } catch {
    return { invalid: true };
  }
}

function buildSanitizedQuery(request: NextRequest): string {
  const out = new URLSearchParams();
  for (const key of ["category", "limit", "offset"]) {
    const val = request.nextUrl.searchParams.get(key);
    if (val !== null && val.length <= 60) {
      out.set(key, val);
    }
  }
  const str = out.toString();
  return str ? `?${str}` : "";
}

type RouteContext = { params: Promise<{ path: string[] }> };

async function handleChatbotProxy(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  if (!isTrustedBffOrigin(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json(
      { error: "Origin not permitted." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { path } = await params;
  const routeCheck = isAllowedChatbotRoute(path ?? [], request.method);
  if (!routeCheck.allowed || !routeCheck.targetPath) {
    return NextResponse.json(
      { error: "Chatbot endpoint or method not permitted." },
      { status: 404, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  // Never downgrade an invalid or expired authenticated customer cookie into a guest session.
  const customerAuth = readCustomerSession(request);
  if (routeCheck.localOnly) {
    const secureCookie = process.env.NODE_ENV === "production" || request.nextUrl.protocol === "https:";
    if (customerAuth.invalid || !customerAuth.sessionHash) {
      return NextResponse.json(
        { data: { shouldShow: false } },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (routeCheck.targetPath === "/welcome-state") {
      const seenHash = request.cookies.get(WELCOME_COOKIE_NAME)?.value;
      const shouldShow = seenHash !== customerAuth.sessionHash;
      return NextResponse.json(
        { data: { shouldShow } },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const response = NextResponse.json(
      { data: { dismissed: true } },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
    response.cookies.set(WELCOME_COOKIE_NAME, customerAuth.sessionHash, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: "strict",
      path: "/api/chatbot",
      maxAge: 604800,
    });
    return response;
  }

  const backendBase = process.env.BACKEND_API_URL?.replace(/\/+$/, "");
  const gatewayKey = process.env.PORTAL_GATEWAY_KEY;
  if (!backendBase || !gatewayKey || gatewayKey.length < 32) {
    return NextResponse.json(
      { error: "Chatbot service is currently unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (customerAuth.invalid) {
    return NextResponse.json(
      { error: "Session expired. Please sign in again." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (routeCheck.customerOnly && !customerAuth.token) {
    return NextResponse.json(
      { error: "Authenticated Customer session required." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let bodyBuffer: ArrayBuffer | undefined;
  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type must be application/json." },
        { status: 415, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    bodyBuffer = await request.arrayBuffer();
    if (bodyBuffer.byteLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request payload too large." },
        { status: 413, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }

  const existingGuestToken = request.cookies.get(GUEST_COOKIE_NAME)?.value;
  let newGuestToken: string | undefined;
  if (!customerAuth.token && !existingGuestToken && routeCheck.targetPath === "/sessions" && request.method === "POST") {
    newGuestToken = randomBytes(32).toString("base64url");
  }
  const guestTokenToForward = !customerAuth.token ? (existingGuestToken ?? newGuestToken) : undefined;

  const rawIdempotency = request.headers.get("idempotency-key")?.trim();
  const safeIdempotency =
    rawIdempotency && /^[a-zA-Z0-9._:-]{8,128}$/.test(rawIdempotency) ? rawIdempotency : undefined;

  const headers: Record<string, string> = {
    "X-MP-Gateway-Key": gatewayKey,
    Accept: "application/json",
    ...(request.method === "POST" ? { "Content-Type": "application/json" } : {}),
    ...(safeIdempotency ? { "Idempotency-Key": safeIdempotency } : {}),
    ...(customerAuth.token ? { Authorization: `Bearer ${customerAuth.token}` } : {}),
    ...(guestTokenToForward ? { Cookie: `${GUEST_COOKIE_NAME}=${encodeURIComponent(guestTokenToForward)}` } : {}),
  };

  try {
    const upstream = await fetch(
      `${backendBase}/chatbot${routeCheck.targetPath}${buildSanitizedQuery(request)}`,
      {
        method: request.method,
        headers,
        body: bodyBuffer,
        cache: "no-store",
        signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
      },
    );

    const responseHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
    });
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) {
      responseHeaders.set("Retry-After", retryAfter);
    }

    const rawText = await upstream.text();
    let safeBody = rawText;
    if (upstream.status >= 500) {
      safeBody = JSON.stringify({
        error: "Chatbot service is temporarily unavailable.",
      });
    }

    const response = new NextResponse(safeBody, {
      status: upstream.status,
      headers: responseHeaders,
    });

    if (newGuestToken && upstream.ok) {
      response.cookies.set(GUEST_COOKIE_NAME, newGuestToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production" || request.nextUrl.protocol === "https:",
        sameSite: "strict",
        path: "/api/chatbot",
        maxAge: 60 * 60 * 24,
      });
    }

    return response;
  } catch {
    return NextResponse.json(
      { error: "Chatbot service is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export { handleChatbotProxy as GET, handleChatbotProxy as POST };
