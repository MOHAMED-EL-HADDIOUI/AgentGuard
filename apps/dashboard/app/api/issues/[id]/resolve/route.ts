import { NextResponse } from "next/server";

import { resolveIssue, type IssueStatus } from "../../../../../lib/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const payload = (await request.json()) as unknown;
  const status = resolveStatus(payload);

  if (!status) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }

  const issue = await resolveIssue(id, status);

  if (!issue) {
    return NextResponse.json({ error: "issue not found" }, { status: 404 });
  }

  return NextResponse.json(issue);
}

function resolveStatus(payload: unknown): IssueStatus | undefined {
  if (!payload || typeof payload !== "object") {
    return "fixed";
  }

  const status = (payload as Record<string, unknown>)["status"];

  if (status === undefined) {
    return "fixed";
  }

  return status === "fixed" || status === "ignored" || status === "open"
    ? status
    : undefined;
}
