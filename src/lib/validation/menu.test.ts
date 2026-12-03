import { describe, expect, it } from "vitest";

import {
  menuCategoryCreateSchema,
  menuItemCreateSchema,
  menuItemUpdateSchema,
  outletItemStateUpdateSchema,
} from "./menu";

describe("menu management validation", () => {
  const validItem = {
    outletId: "507f1f77bcf86cd799439011",
    categoryId: "507f1f77bcf86cd799439012",
    name: "Cappuccino",
    isVeg: true,
    station: "bar",
    basePriceMinor: 450,
    taxRateBp: 0,
  };

  it("rejects client-supplied tenant scope", () => {
    expect(
      menuCategoryCreateSchema.safeParse({
        name: "Coffee",
        tenantId: "507f1f77bcf86cd799439013",
      }).success,
    ).toBe(false);
    expect(
      menuItemCreateSchema.safeParse({
        ...validItem,
        tenantId: "507f1f77bcf86cd799439013",
      }).success,
    ).toBe(false);
  });

  it("requires valid tenant object references and integer minor-unit prices", () => {
    expect(
      menuItemCreateSchema.safeParse({
        ...validItem,
        categoryId: "not-an-object-id",
      }).success,
    ).toBe(false);
    expect(
      menuItemCreateSchema.safeParse({
        ...validItem,
        basePriceMinor: 450.5,
      }).success,
    ).toBe(false);
  });

  it("rejects empty or tenant-overriding updates", () => {
    expect(menuItemUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      menuItemUpdateSchema.safeParse({ tenantId: validItem.outletId }).success,
    ).toBe(false);
    expect(
      outletItemStateUpdateSchema.safeParse({
        outletId: validItem.outletId,
        tenantId: validItem.outletId,
        available: false,
      }).success,
    ).toBe(false);
  });
});
