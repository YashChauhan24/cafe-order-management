import "server-only";

import { Types } from "mongoose";

import type { StaffRole } from "@/lib/models/staff-user";
import { ACCESS_COOKIE } from "@/lib/auth/constants";
import { getCookie } from "@/lib/auth/cookies";
import { AuthSession } from "@/lib/models/auth-session";
import { StaffUser } from "@/lib/models/staff-user";
import { connectToDatabase } from "@/lib/mongodb";
import { verifyConsoleAccessToken } from "@/lib/auth/tokens";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

export type AuthenticatedStaff = {
  tenantId: Types.ObjectId;
  staffUserId: Types.ObjectId;
  sessionId: Types.ObjectId;
  role: StaffRole;
  outletIds: Types.ObjectId[];
};

export async function authorizeConsoleToken(
  accessToken: string | null,
  allowedRoles: readonly StaffRole[],
): Promise<AuthenticatedStaff | null> {
  if (!accessToken) {
    return null;
  }

  const claims = await verifyConsoleAccessToken(accessToken);
  if (!claims || !allowedRoles.includes(claims.role)) {
    return null;
  }

  const tenantId = new Types.ObjectId(claims.tenantId);
  const staffUserId = new Types.ObjectId(claims.sub);
  const sessionId = new Types.ObjectId(claims.sessionId);
  await connectToDatabase();

  const session = await AuthSession.findOne({
    _id: sessionId,
    tenantId,
    staffUserId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select("_id")
    .lean()
    .exec();
  if (!session) {
    return null;
  }

  const staffUser = await StaffUser.findOne(
    withTenantScope(
      { tenantId },
      { _id: staffUserId, role: claims.role, active: true },
    ),
  )
    .select("role outletIds")
    .lean()
    .exec();
  if (!staffUser) {
    return null;
  }

  return {
    tenantId,
    staffUserId,
    sessionId,
    role: staffUser.role,
    outletIds: staffUser.outletIds,
  };
}

export function authorizeConsoleRequest(
  request: Request,
  allowedRoles: readonly StaffRole[],
): Promise<AuthenticatedStaff | null> {
  return authorizeConsoleToken(
    getCookie(request.headers.get("cookie"), ACCESS_COOKIE),
    allowedRoles,
  );
}
