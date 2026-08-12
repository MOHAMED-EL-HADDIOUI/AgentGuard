import { NextResponse } from "next/server";

import { getSession } from "../../../../lib/auth";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: session.userId,
      name: session.name,
      email: session.email
    },
    orgId: session.orgId,
    role: session.role
  });
}