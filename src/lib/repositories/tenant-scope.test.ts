import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { withOutletScope, withTenantScope } from "./tenant-scope";

describe("tenant-scoped filters", () => {
  it("does not allow a supplied filter to replace the tenant", () => {
    const tenantId = new Types.ObjectId();
    const otherTenantId = new Types.ObjectId();

    expect(
      withTenantScope(
        { tenantId },
        { tenantId: otherTenantId, active: true },
      ),
    ).toEqual({ tenantId, active: true });
  });

  it("keeps outlet state scoped to both tenant and outlet", () => {
    const tenantId = new Types.ObjectId();
    const outletId = new Types.ObjectId();
    const otherTenantId = new Types.ObjectId();
    const otherOutletId = new Types.ObjectId();

    expect(
      withOutletScope(
        { tenantId, outletId },
        { tenantId: otherTenantId, outletId: otherOutletId },
      ),
    ).toEqual({ tenantId, outletId });
  });
});
