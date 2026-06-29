import { NextResponse } from "next/server";

import { getDashboardData } from "../../../../../lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const data = await getDashboardData(id);

  if (!data) {
    return NextResponse.json({ error: "org not found" }, { status: 404 });
  }

  return NextResponse.json(data);
}
