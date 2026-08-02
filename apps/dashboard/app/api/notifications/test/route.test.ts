import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn()
}));

vi.mock("../../../../lib/notifications", () => ({
  sendTestNotification: vi.fn()
}));

import { authenticateApiKey } from "../../../../lib/store";
import { sendTestNotification } from "../../../../lib/notifications";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockNotify = sendTestNotification as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(body: unknown = {}, token = "ag_test_key"): Request {
  return new Request("http://localhost/api/notifications/test", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/notifications/test", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/notifications/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    });

    const res = await POST(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("sends test notification with default channel", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({ delivered: false, provider: "local" });

    const res = await POST(requestWithAuth({}));

    expect(res.status).toBe(200);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "slack" })
    );
  });

  it("sends notification with specified channel", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({ delivered: false, provider: "local" });

    const res = await POST(
      requestWithAuth({ channel: "discord", message: "Test alert" })
    );

    expect(res.status).toBe(200);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "discord", message: "Test alert" })
    );
  });

  it("returns 500 when notification fails", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockRejectedValue(new Error("Slack API error"));

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("Slack API error");
  });

  it("returns full result on successful Slack notification", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({
      delivered: true,
      channel: "slack",
      target: "https://hooks.slack.com/test",
      provider: "slack",
      message: "Test notification sent successfully"
    });

    const res = await POST(requestWithAuth({}));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["delivered"]).toBe(true);
    expect(body["channel"]).toBe("slack");
    expect(body["provider"]).toBe("slack");
  });

  it("returns full result on successful Discord notification", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({
      delivered: true,
      channel: "discord",
      target: "https://discord.com/api/webhooks/test",
      provider: "discord",
      message: "Test notification sent successfully"
    });

    const res = await POST(
      requestWithAuth({
        channel: "discord",
        target: "https://discord.com/api/webhooks/test"
      })
    );
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["delivered"]).toBe(true);
    expect(body["channel"]).toBe("discord");
    expect(body["provider"]).toBe("discord");
  });

  it("returns provider=local when no webhook configured", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({
      delivered: false,
      channel: "slack",
      target: "local",
      provider: "local",
      message: "No webhook configured"
    });

    const res = await POST(requestWithAuth({}));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["delivered"]).toBe(false);
    expect(body["provider"]).toBe("local");
  });

  it("passes subject and message to notification service", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockNotify.mockResolvedValue({ delivered: true, provider: "slack" });

    await POST(
      requestWithAuth({
        subject: "Alert",
        message: "Disk space low"
      })
    );

    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Alert",
        message: "Disk space low"
      })
    );
  });
});
