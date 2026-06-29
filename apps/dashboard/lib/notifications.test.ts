import { afterEach, describe, expect, it } from "vitest";

import { sendTestNotification } from "./notifications";

const ORIGINAL_SLACK_WEBHOOK = process.env["SLACK_WEBHOOK_URL"];
const ORIGINAL_RESEND_API_KEY = process.env["RESEND_API_KEY"];
const ORIGINAL_TEST_EMAIL = process.env["AGENTGUARD_TEST_EMAIL"];

afterEach(() => {
  restoreEnv("SLACK_WEBHOOK_URL", ORIGINAL_SLACK_WEBHOOK);
  restoreEnv("RESEND_API_KEY", ORIGINAL_RESEND_API_KEY);
  restoreEnv("AGENTGUARD_TEST_EMAIL", ORIGINAL_TEST_EMAIL);
});

describe("notifications", () => {
  it("returns a local result when Slack is not configured", async () => {
    delete process.env["SLACK_WEBHOOK_URL"];

    const result = await sendTestNotification({ channel: "slack" });

    expect(result.delivered).toBe(false);
    expect(result.provider).toBe("local");
  });

  it("returns a local result when email is not configured", async () => {
    delete process.env["RESEND_API_KEY"];
    delete process.env["AGENTGUARD_TEST_EMAIL"];

    const result = await sendTestNotification({ channel: "email" });

    expect(result.delivered).toBe(false);
    expect(result.provider).toBe("local");
  });
});

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  process.env[name] = value;
}
