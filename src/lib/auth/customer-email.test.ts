import { afterEach, describe, expect, it, vi } from "vitest";

import {
  sendCustomerVerificationEmail,
  sendOwnerLoginCodeEmail,
} from "./customer-email";

const originalEnvironment = {
  APP_BASE_URL: process.env.APP_BASE_URL,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
};

function restoreEnvironment() {
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  restoreEnvironment();
});

describe("customer email verification delivery", () => {
  it("sends a one-time verification link through Resend", async () => {
    process.env.APP_BASE_URL = "https://cafe.example";
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.RESEND_FROM_EMAIL = "Cafe Ops <noreply@example.com>";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendCustomerVerificationEmail("customer@example.com", "token_value");

    const request = fetchMock.mock.calls[0];
    expect(request?.[0]).toBe("https://api.resend.com/emails");
    expect(request?.[1]?.headers).toMatchObject({
      Authorization: "Bearer test-resend-key",
    });
    const payload = JSON.parse(String(request?.[1]?.body)) as {
      to: string[];
      text: string;
      html: string;
    };
    expect(payload.to).toEqual(["customer@example.com"]);
    expect(payload.text).toContain(
      "https://cafe.example/api/v1/auth/customer/verify-email?token=token_value",
    );
    expect(payload.html).toContain("token_value");
  });

  it("reports provider failures without treating them as successful delivery", async () => {
    process.env.APP_BASE_URL = "https://cafe.example";
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.RESEND_FROM_EMAIL = "Cafe Ops <noreply@example.com>";

    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(
      sendCustomerVerificationEmail("customer@example.com", "token_value"),
    ).rejects.toThrow("Customer verification email failed with status 401");
  });
});

describe("owner sign-in email delivery", () => {
  it("sends a sign-in code through Resend without requiring the app base URL", async () => {
    delete process.env.APP_BASE_URL;
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.RESEND_FROM_EMAIL = "Cafe Ops <noreply@example.com>";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendOwnerLoginCodeEmail("owner@example.com", "123456");

    const request = fetchMock.mock.calls[0];
    expect(request?.[0]).toBe("https://api.resend.com/emails");
    const payload = JSON.parse(String(request?.[1]?.body)) as {
      to: string[];
      subject: string;
      text: string;
      html: string;
    };
    expect(payload.to).toEqual(["owner@example.com"]);
    expect(payload.subject).toContain("sign-in code");
    expect(payload.text).toContain("123456");
    expect(payload.html).toContain("123456");
  });

  it("reports failed owner-code delivery", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.RESEND_FROM_EMAIL = "Cafe Ops <noreply@example.com>";

    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(
      sendOwnerLoginCodeEmail("owner@example.com", "123456"),
    ).rejects.toThrow("Owner sign-in code email failed with status 401");
  });

  it("includes only the provider error code for rejected owner-code delivery", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.RESEND_FROM_EMAIL = "Cafe Ops <noreply@example.com>";

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json(
          {
            name: "restricted_api_key",
            message: "Sensitive provider details are not logged",
          },
          { status: 403 },
        ),
      ),
    );

    await expect(
      sendOwnerLoginCodeEmail("owner@example.com", "123456"),
    ).rejects.toThrow(
      "Owner sign-in code email failed with status 403 (restricted_api_key)",
    );
  });
});
