import { NextResponse } from "next/server";

import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../../../lib/http";
import { logger } from "../../../../../../lib/logger";
import { deleteApiKey } from "../../../../../../lib/store";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; keyId: string }> }
): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const { id, keyId } = await params;
    const forbidden = requireOrgAccess(auth, id);
    if (forbidden) return forbidden;

    const deleted = await deleteApiKey(id, keyId);

    if (!deleted) {
      return NextResponse.json({ error: "API key not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error("Route error", {
      route: "DELETE /api/orgs/:id/api-keys/:keyId",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}
