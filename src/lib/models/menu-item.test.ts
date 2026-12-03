import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { MenuItem } from "./menu-item";

describe("MenuItem", () => {
  const validItem = {
    tenantId: new Types.ObjectId(),
    categoryId: new Types.ObjectId(),
    name: "Cappuccino",
    isVeg: true,
    basePriceMinor: 15000,
    taxRateBp: 0,
  };

  it("accepts integer minor-unit prices", async () => {
    const item = new MenuItem(validItem);

    await expect(item.validate()).resolves.toBeUndefined();
  });

  it("rejects fractional minor-unit prices", async () => {
    const item = new MenuItem({ ...validItem, basePriceMinor: 15000.5 });

    await expect(item.validate()).rejects.toThrow("basePriceMinor");
  });

  it("requires a tenant and category", async () => {
    const item = new MenuItem({
      name: "Cappuccino",
      isVeg: true,
      basePriceMinor: 15000,
      taxRateBp: 0,
    });

    await expect(item.validate()).rejects.toMatchObject({
      errors: {
        tenantId: expect.anything(),
        categoryId: expect.anything(),
      },
    });
  });
});
