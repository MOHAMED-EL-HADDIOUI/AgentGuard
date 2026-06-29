import { NextResponse } from "next/server";

import { handleStripeWebhook } from "../../../../lib/billing";

export async function POST(request: Request): Promise<NextResponse> {
  const payload = await request.text();

  try {
    return NextResponse.json(
      await handleStripeWebhook(payload, request.headers.get("stripe-signature"))
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "invalid webhook" },
      { status: 400 }
    );
  }
}
