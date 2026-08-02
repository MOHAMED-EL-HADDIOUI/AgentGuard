import { NextResponse } from "next/server";

import { logger } from "../../../../../lib/logger";
import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../../lib/http";
import { getDashboardData } from "../../../../../lib/store";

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

    const data = await getDashboardData(id);

    if (!data) {
      return NextResponse.json({ error: "Org not found" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error) {
    logger.error("Route error", {
      route: "GET /api/orgs/:id/overview",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}
