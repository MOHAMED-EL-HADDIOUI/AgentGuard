import { NextResponse } from "next/server";

import { sessionFromRequest } from "./auth";
import {
  apiKeyRequired,
  authenticateApiKey,
  defaultOrgId,
  type ApiKeyAuth
} from "./store";

export type RequestAuth =
  | ApiKeyAuth
  | {
      orgId: string;
      userId: string;
      role: "admin" | "member" | "viewer";
    };

export async function authenticateRequest(
  request: Request
): Promise<RequestAuth | NextResponse | undefined> {
  const session = await sessionFromRequest(request);

  if (session) {
    return { orgId: session.orgId, userId: session.userId, role: session.role };
  }

  const token = bearerToken(request);

  if (!token) {
    if (apiKeyRequired()) {
      return NextResponse.json({ error: "Missing API key" }, { status: 401 });
    }

    return { orgId: defaultOrgId(), apiKeyId: "anonymous" };
  }

  const auth = await authenticateApiKey(token);

  if (!auth) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  return auth;
}

export function requireAuth(
  auth: RequestAuth | NextResponse | undefined
): RequestAuth | NextResponse {
  if (auth === undefined) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  return auth;
}

export function requireOrgAccess(
  auth: RequestAuth,
  resourceOrgId: string
): NextResponse | undefined {
  if (auth.orgId !== resourceOrgId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return undefined;
}

export function isHttpResponse(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}

function bearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization");

  if (!header) {
    return undefined;
  }

  const [scheme, token] = header.split(/\s+/, 2);
  return scheme?.toLowerCase() === "bearer" && token ? token : undefined;
}
