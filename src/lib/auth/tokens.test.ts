import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hashAuthValue, signConsoleAccessToken, verifyConsoleAccessToken } from "./tokens";

const originalSecret = process.env.AUTH_JWT_SECRET;
const testSecret = "test-auth-secret-with-at-least-32-bytes";
const claims = {
  userId: "507f1f77bcf86cd799439011",
  tenantId: "507f1f77bcf86cd799439012",
  sessionId: "507f1f77bcf86cd799439013",
  role: "owner" as const,
  outletIds: ["507f1f77bcf86cd799439014"],
};

beforeEach(() => {
  process.env.AUTH_JWT_SECRET = testSecret;
});

afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.AUTH_JWT_SECRET;
  } else {
    process.env.AUTH_JWT_SECRET = originalSecret;
  }
});

describe("console access tokens", () => {
  it("verifies signed claims and rejects a modified token", async () => {
    const token = await signConsoleAccessToken(claims);

    await expect(verifyConsoleAccessToken(token)).resolves.toMatchObject({
      sub: claims.userId,
      tenantId: claims.tenantId,
      sessionId: claims.sessionId,
      role: claims.role,
      outletIds: claims.outletIds,
    });
    await expect(verifyConsoleAccessToken(`${token}x`)).resolves.toBeNull();
  });
});

describe("authentication value hashes", () => {
  it("separates values by purpose", () => {
    expect(hashAuthValue("otp", "value")).not.toBe(
      hashAuthValue("refresh-token", "value"),
    );
    expect(hashAuthValue("otp", "value")).toBe(hashAuthValue("otp", "value"));
  });
});
