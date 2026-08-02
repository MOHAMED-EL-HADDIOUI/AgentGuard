import { NextResponse } from "next/server";

import { logger } from "../../../../../lib/logger";
import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../../lib/http";
import { getRepoHealth, getRepoOrgId } from "../../../../../lib/store";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const { id } = await params;
    const repoOrgId = await getRepoOrgId(id);

    if (!repoOrgId) {
      return NextResponse.json({ error: "Repo not found" }, { status: 404 });
    }

    const forbidden = requireOrgAccess(auth, repoOrgId);
    if (forbidden) return forbidden;

    return NextResponse.json(await getRepoHealth(id));
  } catch (error) {
    logger.error("Route error", {
      route: "GET /api/repos/:id/health",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}
