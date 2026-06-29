import { NextResponse } from "next/server";

import { getRepoScans } from "../../../../../lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  return NextResponse.json({ scans: await getRepoScans(id) });
}
