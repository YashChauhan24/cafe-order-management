import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { Order } from "./order";

describe("Order", () => {
  const validOrder = {
    tenantId: new Types.ObjectId(),
    outletId: new Types.ObjectId(),
    tableId: new Types.ObjectId(),
    tableLabel: "Table 1",
    currency: "INR",
    tradingDate: "2026-12-03",
    items: [
      {
        menuItemId: new Types.ObjectId(),
        name: "Latte",
        quantity: 2,
        unitPriceMinor: 250,
        lineSubtotalMinor: 500,
        taxRateBp: 0,
        taxMinor: 0,
        totalMinor: 500,
        selectedVariant: null,
        modifiers: [],
      },
    ],
    subtotalMinor: 500,
    taxMinor: 0,
    totalMinor: 500,
    status: "placed",
    statusHistory: [
      {
        status: "placed",
        actorType: "guest",
        actorId: null,
        at: new Date(),
      },
    ],
    paymentMethod: "pay_at_counter",
    paymentStatus: "unpaid",
    idempotencyKey: "5ebd6c1a-d854-49fc-a629-08d16d15c20d",
    requestHash: "a".repeat(64),
    trackingTokenHash: "b".repeat(64),
  } as const;

  it("accepts an immutable pay-at-counter order snapshot", async () => {
    const order = new Order(validOrder);

    await expect(order.validate()).resolves.toBeUndefined();
  });

  it("rejects fractional minor-unit totals", async () => {
    const order = new Order({ ...validOrder, totalMinor: 500.5 });

    await expect(order.validate()).rejects.toThrow("totalMinor");
  });
});
