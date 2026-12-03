import type { Types } from "mongoose";

import type { StaffRole } from "@/lib/models/staff-user";

export function canAccessOutlet(
  role: StaffRole,
  outletIds: readonly Types.ObjectId[],
  outletId: Types.ObjectId,
): boolean {
  return (
    role === "owner" ||
    (role === "manager" &&
      outletIds.some((assignedId) => assignedId.equals(outletId)))
  );
}
