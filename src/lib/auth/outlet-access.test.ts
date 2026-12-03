import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { canAccessOutlet } from "./outlet-access";

describe("outlet access", () => {
  it("allows managers only their assigned outlets", () => {
    const assignedOutletId = new Types.ObjectId();
    const otherOutletId = new Types.ObjectId();

    expect(
      canAccessOutlet("manager", [assignedOutletId], assignedOutletId),
    ).toBe(true);
    expect(canAccessOutlet("manager", [assignedOutletId], otherOutletId)).toBe(
      false,
    );
  });

  it("allows owners to access any tenant outlet", () => {
    expect(canAccessOutlet("owner", [], new Types.ObjectId())).toBe(true);
  });
});
