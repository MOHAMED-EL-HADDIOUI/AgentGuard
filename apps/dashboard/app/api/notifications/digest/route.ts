import { NextResponse } from "next/server";

import { sendWeeklyDigest } from "../../../../lib/digest";
import { authenticateRequest, isHttpResponse, requireAuth } from "../../../../lib/http";
import { logger } from "../../../../lib/logger";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const payload = (await request.json().catch(() => null)) as unknown;
    const orgId = orgIdInput(payload);
    const target = targetInput(payload);

    if (orgId && orgId !== auth.orgId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await sendWeeklyDigest({
      ...(orgId ? { orgId } : {}),
      ...(target ? { target } : {})
    });
    return NextResponse.json(result);
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/notifications/digest",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function orgIdInput(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const value = (payload as Record<string, unknown>)["orgId"];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function targetInput(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const value = (payload as Record<string, unknown>)["target"];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}