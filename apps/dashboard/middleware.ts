import { type NextRequest, NextResponse } from "next/server";

function randomUUID(): string {
  // Use Web Crypto API (available in Edge Runtime)
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for older environments
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function rateLimitWindow(): number {
  const value = Number(process.env["AGENTGUARD_RATE_LIMIT_WINDOW_MS"]);
  return Number.isFinite(value) && value > 0 ? value : 60_000;
}

function rateLimitMax(): number {
  const value = Number(process.env["AGENTGUARD_RATE_LIMIT_MAX"]);
  return Number.isFinite(value) && value > 0 ? value : 100;
}

const rateCounters = new Map<string, { count: number; resetAt: number }>();

let lastPrune = Date.now();
const PRUNE_INTERVAL = 120_000;

function pruneExpiredEntries(): void {
  const now = Date.now();

  if (now - lastPrune < PRUNE_INTERVAL) {
    return;
  }

  lastPrune = now;

  for (const [key, entry] of rateCounters) {
    if (now >= entry.resetAt) {
      rateCounters.delete(key);
    }
  }
}

export function middleware(request: NextRequest) {
  if (request.method === "OPTIONS") {
    return applyCorsHeaders(new NextResponse(null, { status: 204 }), request);
  }

  const response = applyCorsHeaders(NextResponse.next(), request);
  const reqId = request.headers.get("x-request-id") ?? randomUUID();
  response.headers.set("X-Request-Id", reqId);

  if (isApiRoute(request)) {
    const rateResult = applyRateLimit(request, response);
    if (rateResult) return rateResult;
  }

  return response;
}

export const config = {
  matcher: ["/api/:path*"]
};

function isApiRoute(request: NextRequest): boolean {
  return request.nextUrl.pathname.startsWith("/api/");
}

function applyCorsHeaders(response: NextResponse, request: NextRequest): NextResponse {
  const origin = request.headers.get("origin");

  if (isAllowedOrigin(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin as string);
  }

  response.headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  response.headers.set("Access-Control-Max-Age", "86400");

  return response;
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  const envOrigins = process.env["AGENTGUARD_CORS_ORIGINS"];
  if (envOrigins) {
    const allowed = envOrigins
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return allowed.includes(origin);
  }
  try {
    const url = new URL(origin);
    return (
      origin === "http://localhost:3000" ||
      url.hostname === "agentguard.dev" ||
      url.hostname.endsWith(".agentguard.dev")
    );
  } catch {
    return false;
  }
}

function applyRateLimit(
  request: NextRequest,
  response: NextResponse
): NextResponse | undefined {
  pruneExpiredEntries();

  const ip = clientIp(request);
  const now = Date.now();
  const window = rateLimitWindow();
  const max = rateLimitMax();
  let entry = rateCounters.get(ip);

  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + window };
    rateCounters.set(ip, entry);
  }

  entry.count += 1;

  response.headers.set("X-RateLimit-Limit", String(max));
  response.headers.set("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));
  response.headers.set("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

  if (entry.count > max) {
    response.headers.set("Retry-After", String(Math.ceil(window / 1000)));

    return NextResponse.json(
      {
        error:
          "Rate limit exceeded. Retry after the time specified in the Retry-After header."
      },
      { status: 429, headers: response.headers }
    );
  }
}

function clientIp(request: NextRequest): string {
  if (process.env["AGENTGUARD_BEHIND_PROXY"] === "true") {
    const header = process.env["AGENTGUARD_TRUSTED_PROXY_HEADER"] ?? "x-forwarded-for";
    return request.headers.get(header)?.split(",")[0]?.trim() ?? "unknown";
  }
  return "unknown";
}
