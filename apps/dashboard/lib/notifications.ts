export type NotificationChannel = "slack" | "discord" | "email";

export interface NotificationInput {
  channel: NotificationChannel;
  target?: string;
  subject?: string;
  message?: string;
}

export interface NotificationResult {
  delivered: boolean;
  channel: NotificationChannel;
  target: string | null;
  provider: "slack" | "discord" | "resend" | "local";
  message: string;
}

const DEFAULT_MESSAGE =
  "AgentGuard notification test: repository health alerts are configured.";

export async function sendTestNotification(
  input: NotificationInput
): Promise<NotificationResult> {
  if (input.channel === "slack") {
    const target = input.target ?? process.env["SLACK_WEBHOOK_URL"];
    return sendWebhookNotification({
      channel: "slack",
      body: { text: input.message ?? DEFAULT_MESSAGE },
      ...(target ? { target } : {})
    });
  }

  if (input.channel === "discord") {
    const target = input.target ?? process.env["DISCORD_WEBHOOK_URL"];
    return sendWebhookNotification({
      channel: "discord",
      body: { content: input.message ?? DEFAULT_MESSAGE },
      ...(target ? { target } : {})
    });
  }

  return sendEmailNotification(input);
}

async function sendWebhookNotification(input: {
  channel: "slack" | "discord";
  target?: string;
  body: Record<string, string>;
}): Promise<NotificationResult> {
  if (!input.target) {
    return localResult(input.channel, "No webhook URL is configured.");
  }

  const response = await fetch(input.target, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input.body)
  });

  return {
    delivered: response.ok,
    channel: input.channel,
    target: redactTarget(input.target),
    provider: input.channel,
    message: response.ok
      ? "Notification delivered."
      : `Provider returned HTTP ${response.status}.`
  };
}

async function sendEmailNotification(
  input: NotificationInput
): Promise<NotificationResult> {
  const apiKey = process.env["RESEND_API_KEY"];
  const to = input.target ?? process.env["AGENTGUARD_TEST_EMAIL"];
  const from = process.env["RESEND_FROM_EMAIL"] ?? "AgentGuard <alerts@agentguard.dev>";

  if (!apiKey || !to) {
    return localResult("email", "Set RESEND_API_KEY and a target email.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      from,
      to,
      subject: input.subject ?? "AgentGuard notification test",
      text: input.message ?? DEFAULT_MESSAGE
    })
  });

  return {
    delivered: response.ok,
    channel: "email",
    target: redactEmail(to),
    provider: "resend",
    message: response.ok
      ? "Notification delivered."
      : `Provider returned HTTP ${response.status}.`
  };
}

function localResult(
  channel: NotificationChannel,
  message: string
): NotificationResult {
  return {
    delivered: false,
    channel,
    target: null,
    provider: "local",
    message
  };
}

function redactTarget(target: string): string {
  return target.length > 16 ? `${target.slice(0, 12)}...${target.slice(-4)}` : "***";
}

function redactEmail(email: string): string {
  const [name, domain] = email.split("@", 2);

  if (!name || !domain) {
    return "***";
  }

  return `${name.slice(0, 2)}***@${domain}`;
}
