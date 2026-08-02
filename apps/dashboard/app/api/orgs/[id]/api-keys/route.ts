import { NextResponse } from "next/server";

import { logger } from "../../../../../lib/logger";
import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../../lib/http";
import { createApiKey, listApiKeys } from "../../../../../lib/store";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const { id } = await params;
    const forbidden = requireOrgAccess(auth, id);
    if (forbidden) return forbidden;

    return NextResponse.json({ apiKeys: await listApiKeys(id) });
  } catch (error) {
    logger.error("Route error", {
      route: "GET /api/orgs/:id/api-keys",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const { id } = await params;
    const forbidden = requireOrgAccess(auth, id);
    if (forbidden) return forbidden;

    const payload = apiKeyInput((await request.json().catch(() => null)) as unknown);
    const created = await createApiKey(id, payload.name);

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/orgs/:id/api-keys",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function apiKeyInput(payload: unknown): { name?: string } {
  if (!payload || typeof payload !== "object") {
    return {};
  }

  const name = (payload as Record<string, unknown>)["name"];
  return typeof name === "string" && name.trim().length > 0 && name.trim().length <= 100
    ? { name: name.trim() }
    : {};
}
