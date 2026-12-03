import { describe, expect, it } from "vitest";

import { tableCreateSchema, tableUpdateSchema } from "./table";

describe("table management validation", () => {
  it("accepts a table label and outlet, but rejects client tenant scope", () => {
    const table = {
      outletId: "507f1f77bcf86cd799439011",
      label: "Table 1",
    };

    expect(tableCreateSchema.safeParse(table).success).toBe(true);
    expect(
      tableCreateSchema.safeParse({
        ...table,
        tenantId: "507f1f77bcf86cd799439012",
      }).success,
    ).toBe(false);
  });

  it("rejects malformed outlet IDs and empty updates", () => {
    expect(
      tableCreateSchema.safeParse({
        outletId: "not-an-id",
        label: "Table 1",
      }).success,
    ).toBe(false);
    expect(tableUpdateSchema.safeParse({}).success).toBe(false);
  });
});
