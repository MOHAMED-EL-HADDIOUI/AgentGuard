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

function isPrivateUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    let hostname = url.hostname.toLowerCase();

    if (
      hostname.startsWith("::ffff:") &&
      /^\d+\.\d+\.\d+\.\d+$/.test(hostname.slice(7))
    ) {
      hostname = hostname.slice(7);
    }

    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0.0.0.0"
    ) {
      return true;
    }

    if (
      hostname.startsWith("10.") ||
      hostname.startsWith("192.168.") ||
      hostname.startsWith("172.")
    ) {
      const secondOctet = Number.parseInt(hostname.split(".")[1] ?? "", 10);
      if (hostname.startsWith("172.") && secondOctet >= 16 && secondOctet <= 31) {
        return true;
      }
      if (hostname.startsWith("10.") || hostname.startsWith("192.168.")) {
        return true;
      }
    }

    if (
      hostname.startsWith("fc00:") ||
      hostname.startsWith("fd00:") ||
      hostname.startsWith("fe80:") ||
      hostname === "::"
    ) {
      return true;
    }

    if (hostname === "169.254.169.254" || hostname.endsWith(".internal")) {
      return true;
    }

    return false;
  } catch {
    return true;
  }
}

async function sendWebhookNotification(input: {
  channel: "slack" | "discord";
  target?: string;
  body: Record<string, string>;
}): Promise<NotificationResult> {
  if (!input.target) {
    return localResult(input.channel, "No webhook URL is configured.");
  }

  if (isPrivateUrl(input.target)) {
    return localResult(
      input.channel,
      "Webhook target URL points to a private network address."
    );
  }

  const response = await fetch(input.target, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input.body),
    signal: AbortSignal.timeout(15_000)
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
  const to = input.target ?? process.env["AGENTGUARD_TEST_EMAIL"];

  if (!to) {
    return localResult("email", "Set RESEND_API_KEY and a target email.");
  }

  return sendEmailMessage({
    to,
    subject: input.subject ?? "AgentGuard notification test",
    text: input.message ?? DEFAULT_MESSAGE
  });
}

export async function sendEmailMessage(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<EmailResult> {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["RESEND_FROM_EMAIL"] ?? "AgentGuard <alerts@agentguard.dev>";

  if (!apiKey) {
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
      to: input.to,
      subject: input.subject,
      text: input.text
    }),
    signal: AbortSignal.timeout(15_000)
  });

  return {
    delivered: response.ok,
    channel: "email",
    target: redactEmail(input.to),
    provider: "resend",
    message: response.ok
      ? "Notification delivered."
      : `Provider returned HTTP ${response.status}.`
  };
}

export type EmailResult = Omit<NotificationResult, "provider"> & {
  provider: "resend" | "local";
};

export function localResult(
  channel: "email",
  message: string
): EmailResult;
export function localResult(
  channel: NotificationChannel,
  message: string
): NotificationResult;
export function localResult(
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
