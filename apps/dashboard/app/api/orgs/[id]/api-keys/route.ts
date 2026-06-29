import { NextResponse } from "next/server";

import { createApiKey, listApiKeys } from "../../../../../lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  return NextResponse.json({ apiKeys: await listApiKeys(id) });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const payload = apiKeyInput((await request.json().catch(() => null)) as unknown);
  const created = await createApiKey(id, payload.name);

  return NextResponse.json(created, { status: 201 });
}

function apiKeyInput(payload: unknown): { name?: string } {
  if (!payload || typeof payload !== "object") {
    return {};
  }

  const name = (payload as Record<string, unknown>)["name"];
  return typeof name === "string" && name.trim().length > 0
    ? { name: name.trim() }
    : {};
}
