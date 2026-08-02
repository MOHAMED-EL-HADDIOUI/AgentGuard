import { NextResponse } from "next/server";

import { authenticateRequest, isHttpResponse, requireAuth } from "../../../lib/http";
import { logger } from "../../../lib/logger";
import { getOrgIssues } from "../../../lib/store";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const issues = await getOrgIssues(auth.orgId);

    return NextResponse.json({ issues });
  } catch (error) {
    logger.error("Route error", {
      route: "GET /api/issues",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}
