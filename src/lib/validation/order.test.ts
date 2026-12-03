import { describe, expect, it } from "vitest";

import { orderCreateSchema } from "./order";

describe("guest order request validation", () => {
  const validOrder = {
    qrToken: "0123456789abcdefghjkmnpqrstuvwxy",
    items: [
      {
        itemId: "507f1f77bcf86cd799439011",
        quantity: 2,
      },
    ],
  };

  it("accepts a guest cart without cafe or price fields", () => {
    const result = orderCreateSchema.safeParse(validOrder);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0].modifierSelections).toEqual([]);
    }
  });

  it("rejects client tenant scope, prices, and unreasonable quantities", () => {
    expect(
      orderCreateSchema.safeParse({
        ...validOrder,
        tenantId: "507f1f77bcf86cd799439012",
      }).success,
    ).toBe(false);
    expect(
      orderCreateSchema.safeParse({
        qrToken: validOrder.qrToken,
        items: [{ ...validOrder.items[0], priceMinor: 1 }],
      }).success,
    ).toBe(false);
    expect(
      orderCreateSchema.safeParse({
        qrToken: validOrder.qrToken,
        items: [{ ...validOrder.items[0], quantity: 1000 }],
      }).success,
    ).toBe(false);
  });
});
