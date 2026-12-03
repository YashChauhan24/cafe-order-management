import { randomBytes } from "node:crypto";

import {
  OWNER_ROLES,
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
} from "@/lib/auth/constants";
import {
  clearConsoleCookies,
  getCookie,
  setConsoleCookies,
} from "@/lib/auth/cookies";
import { isSameOrigin } from "@/lib/auth/origin";
import { hashAuthValue, signConsoleAccessToken } from "@/lib/auth/tokens";
import { AuthSession } from "@/lib/models/auth-session";
import { StaffUser } from "@/lib/models/staff-user";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const refreshToken = getCookie(
    request.headers.get("cookie"),
    REFRESH_COOKIE,
  );
  if (!refreshToken) {
    return clearConsoleCookies(
      Response.json({ error: "Authentication required" }, { status: 401 }),
    );
  }

  await connectToDatabase();
  const now = new Date();
  const currentHash = hashAuthValue("refresh-token", refreshToken);
  const session = await AuthSession.findOne({
    refreshTokenHash: currentHash,
    revokedAt: null,
    expiresAt: { $gt: now },
  })
    .lean()
    .exec();
  if (!session) {
    return clearConsoleCookies(
      Response.json({ error: "Authentication required" }, { status: 401 }),
    );
  }

  const tenant = await Tenant.findOne({
    _id: session.tenantId,
    status: "active",
  })
    .select("_id")
    .lean()
    .exec();
  const staffUser = tenant
    ? await StaffUser.findOne(
        withTenantScope(
          { tenantId: tenant._id },
          {
            _id: session.staffUserId,
            active: true,
            role: { $in: OWNER_ROLES },
          },
        ),
      )
        .select("role outletIds")
        .lean()
        .exec()
    : null;

  if (!tenant || !staffUser) {
    await AuthSession.updateOne(
      { _id: session._id, tenantId: session.tenantId },
      { $set: { revokedAt: now } },
    ).exec();
    return clearConsoleCookies(
      Response.json({ error: "Authentication required" }, { status: 401 }),
    );
  }

  const nextRefreshToken = randomBytes(32).toString("base64url");
  const nextRefreshHash = hashAuthValue(
    "refresh-token",
    nextRefreshToken,
  );
  const nextExpiresAt = new Date(
    now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000,
  );
  const accessToken = await signConsoleAccessToken({
    userId: staffUser._id.toString(),
    tenantId: tenant._id.toString(),
    sessionId: session._id.toString(),
    role: staffUser.role,
    outletIds: staffUser.outletIds.map((id) => id.toString()),
  });

  const rotated = await AuthSession.updateOne(
    {
      _id: session._id,
      tenantId: session.tenantId,
      staffUserId: session.staffUserId,
      refreshTokenHash: currentHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: nextRefreshHash,
        expiresAt: nextExpiresAt,
        lastUsedAt: now,
      },
    },
  ).exec();
  if (rotated.modifiedCount !== 1) {
    return clearConsoleCookies(
      Response.json({ error: "Authentication required" }, { status: 401 }),
    );
  }

  return setConsoleCookies(
    Response.json(
      { authenticated: true },
      { headers: { "Cache-Control": "no-store" } },
    ),
    accessToken,
    nextRefreshToken,
  );
}
