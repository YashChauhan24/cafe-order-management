import "server-only";

import { Types } from "mongoose";

import { canAccessOutlet } from "@/lib/auth/outlet-access";
import type { AuthenticatedStaff } from "@/lib/auth/authorization";
import { DiningTable } from "@/lib/models/dining-table";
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

export async function findAuthorizedTable(
  staff: AuthenticatedStaff,
  tableId: Types.ObjectId,
) {
  const table = await DiningTable.findOne(
    withTenantScope({ tenantId: staff.tenantId }, { _id: tableId }),
  )
    .select("_id outletId active")
    .lean()
    .exec();
  if (!table || !(await findAuthorizedOutlet(staff, table.outletId))) {
    return null;
  }

  return {
    ...table,
    scope: {
      tenantId: staff.tenantId,
      outletId: table.outletId,
    },
  };
}
