import { NextResponse } from "next/server";

import { logger } from "../../../../lib/logger";
import { authenticateRequest, isHttpResponse, requireAuth } from "../../../../lib/http";
import {
  sendTestNotification,
  type NotificationChannel,
  type NotificationInput
} from "../../../../lib/notifications";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const payload = notificationInput(
      (await request.json().catch(() => null)) as unknown
    );

    return NextResponse.json(await sendTestNotification(payload));
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/notifications/test",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function notificationInput(payload: unknown): NotificationInput {
  if (!payload || typeof payload !== "object") {
    return { channel: "slack" };
  }

  const candidate = payload as Record<string, unknown>;
  const input: NotificationInput = {
    channel: channelInput(candidate["channel"])
  };
  const target = stringInput(candidate["target"]);
  const subject = stringInput(candidate["subject"]);
  const message = stringInput(candidate["message"]);

  if (target) {
    input.target = target;
  }

  if (subject) {
    input.subject = subject;
  }

  if (message) {
    input.message = message;
  }

  return input;
}

function channelInput(value: unknown): NotificationChannel {
  return value === "discord" || value === "email" || value === "slack"
    ? value
    : "slack";
}

function stringInput(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
