import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./passwords";

describe("customer password credentials", () => {
  it("stores a password hash and verifies only the matching password", async () => {
    const password = "correct horse battery staple";
    const passwordHash = await hashPassword(password);

    expect(passwordHash).not.toBe(password);
    await expect(verifyPassword(passwordHash, password)).resolves.toBe(true);
    await expect(
      verifyPassword(passwordHash, "incorrect password"),
    ).resolves.toBe(false);
  });
});
