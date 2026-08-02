import { NextResponse } from "next/server";

import { logger } from "../../../../../lib/logger";
import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../../lib/http";
import {
  getIssueOrgId,
  resolveIssue,
  type IssueStatus
} from "../../../../../lib/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const { id } = await params;
    const issueOrgId = await getIssueOrgId(id);

    if (!issueOrgId) {
      return NextResponse.json({ error: "Issue not found" }, { status: 404 });
    }

    const forbidden = requireOrgAccess(auth, issueOrgId);
    if (forbidden) return forbidden;

    const payload = (await request.json().catch(() => null)) as unknown;
    const status = resolveStatus(payload);

    if (!status) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const issue = await resolveIssue(id, status);

    if (!issue) {
      return NextResponse.json({ error: "Issue not found" }, { status: 404 });
    }

    return NextResponse.json(issue);
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/issues/:id/resolve",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function resolveStatus(payload: unknown): IssueStatus | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }

  const status = (payload as Record<string, unknown>)["status"];

  if (status === undefined) {
    return "fixed";
  }

  return status === "fixed" || status === "ignored" || status === "open"
    ? status
    : undefined;
}
