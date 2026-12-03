import { describe, expect, it } from "vitest";

import {
  buildOrderLine,
  calculateLineAmounts,
  OrderPricingError,
  type MenuItemForOrder,
} from "./pricing";
import { orderItemInputSchema } from "../validation/order";

describe("guest order pricing", () => {
  const item: MenuItemForOrder = {
    _id: { toString: () => "507f1f77bcf86cd799439011" },
    name: "Latte",
    basePriceMinor: 500,
    taxRateBp: 500,
    variants: [
      { id: "large", name: "Large", priceMinor: 700 },
    ],
    modifierGroups: [
      {
        id: "milk",
        name: "Milk",
        min: 1,
        max: 1,
        options: [
          { id: "oat", name: "Oat", priceMinor: 80 },
          { id: "soy", name: "Soy", priceMinor: 50 },
        ],
      },
    ],
  };

  it("uses the chosen variant price and adds modifiers before tax", () => {
    const input = orderItemInputSchema.parse({
      itemId: "507f1f77bcf86cd799439011",
      quantity: 2,
      variantId: "large",
      modifierSelections: [{ groupId: "milk", optionIds: ["oat"] }],
    });
    const line = buildOrderLine(
      item,
      {
        available: true,
        priceOverrideMinor: 400,
      },
      input,
      "exclusive",
    );

    expect(line).toMatchObject({
      unitPriceMinor: 780,
      lineSubtotalMinor: 1560,
      taxMinor: 78,
      totalMinor: 1638,
      selectedVariant: { id: "large", name: "Large" },
    });
  });

  it("rejects missing required choices and unavailable options", () => {
    const missingChoice = orderItemInputSchema.parse({
      itemId: "507f1f77bcf86cd799439011",
      quantity: 1,
      variantId: "large",
    });
    expect(() =>
      buildOrderLine(item, undefined, missingChoice, "none"),
    ).toThrow(OrderPricingError);

    const selectedChoice = orderItemInputSchema.parse({
      itemId: "507f1f77bcf86cd799439011",
      quantity: 1,
      variantId: "large",
      modifierSelections: [{ groupId: "milk", optionIds: ["oat"] }],
    });
    expect(() =>
      buildOrderLine(
        item,
        { available: true, unavailableOptionIds: ["oat"] },
        selectedChoice,
        "none",
      ),
    ).toThrow("Oat is currently unavailable.");
  });

  it("extracts inclusive tax from the displayed gross amount", () => {
    expect(calculateLineAmounts(1100, 1, 1000, "inclusive")).toEqual({
      lineSubtotalMinor: 1000,
      taxMinor: 100,
      totalMinor: 1100,
    });
  });
});
