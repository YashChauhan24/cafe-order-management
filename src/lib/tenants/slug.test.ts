import { describe, expect, it, vi } from "vitest";

import { generateUniqueCafeSlug, slugifyCafeName } from "./slug";

describe("cafe slug generation", () => {
  it("normalizes the cafe name into a URL-safe slug", () => {
    expect(slugifyCafeName("  Café Crème & Co. ")).toBe("cafe-creme-co");
  });

  it("uses a safe fallback when the name has no ASCII letters or numbers", () => {
    expect(slugifyCafeName("東京 ☕")).toBe("cafe");
  });

  it("adds a numeric suffix when a generated slug is already taken", async () => {
    const isTaken = vi.fn(
      async (slug: string) => slug === "blue-tokai" || slug === "blue-tokai-2",
    );

    await expect(generateUniqueCafeSlug("Blue Tokai", isTaken)).resolves.toBe(
      "blue-tokai-3",
    );
    expect(isTaken).toHaveBeenCalledTimes(3);
  });

  it("keeps suffixed slugs within the tenant slug limit", async () => {
    const longName = "a".repeat(90);

    await expect(
      generateUniqueCafeSlug(longName, async (slug) => !slug.endsWith("-2")),
    ).resolves.toBe(`${"a".repeat(78)}-2`);
  });
});
