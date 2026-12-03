import "server-only";

import { Types } from "mongoose";

import { canAccessOutlet } from "@/lib/auth/outlet-access";
import type { AuthenticatedStaff } from "@/lib/auth/authorization";
import { Outlet } from "@/lib/models/outlet";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

export async function findAuthorizedOutlet(
  staff: AuthenticatedStaff,
  outletId: Types.ObjectId,
) {
  if (!canAccessOutlet(staff.role, staff.outletIds, outletId)) {
    return null;
  }

  return Outlet.findOne(
    withTenantScope({ tenantId: staff.tenantId }, { _id: outletId }),
  )
    .select("_id")
    .lean()
    .exec();
}
