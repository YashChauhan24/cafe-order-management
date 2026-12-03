import { createHash, randomBytes, randomInt } from "node:crypto";
import { verify } from "@node-rs/argon2";
import { z } from "zod";

import { OWNER_ROLES, OTP_TTL_SECONDS } from "@/lib/auth/constants";
import { AuthHttpError, WhatsAppDeliveryError } from "@/lib/auth/errors";
import { isSameOrigin } from "@/lib/auth/origin";
import { consumeOtpLimit } from "@/lib/auth/rate-limit";
import { hashAuthValue } from "@/lib/auth/tokens";
import { sendOwnerLoginCode } from "@/lib/auth/whatsapp";
import { OtpRequest } from "@/lib/models/otp-request";
import { StaffUser } from "@/lib/models/staff-user";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

const requestSchema = z.object({
  tenantSlug: z.string().trim().toLowerCase().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(1024),
});

function errorResponse(error: unknown): Response {
  if (error instanceof AuthHttpError) {
    const headers = new Headers();
    if (error.retryAfterSeconds) {
      headers.set("Retry-After", String(error.retryAfterSeconds));
    }

    return Response.json(
      { error: error.message },
      { status: error.status, headers },
    );
  }

  if (error instanceof WhatsAppDeliveryError) {
    return Response.json(
      { error: "Could not send the sign-in code. Try again later." },
      { status: 503 },
    );
  }

  throw error;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid sign-in details" }, { status: 400 });
  }

  const { tenantSlug, email, password } = parsed.data;

  try {
    const limitKey = createHash("sha256")
      .update(`${tenantSlug}:${email}`)
      .digest("hex");
    await consumeOtpLimit("request", limitKey);
    await connectToDatabase();

    const tenant = await Tenant.findOne({
      slug: tenantSlug,
      status: "active",
    })
      .select("_id")
      .lean()
      .exec();
    const user = tenant
      ? await StaffUser.findOne(
          withTenantScope(
            { tenantId: tenant._id },
            { email, role: { $in: OWNER_ROLES }, active: true },
          ),
        )
          .select("+passwordHash")
          .exec()
      : null;

    const now = new Date();
    const locked =
      user?.lockedUntil instanceof Date && user.lockedUntil > now;
    const passwordMatches =
      user?.passwordHash && !locked
        ? await verify(user.passwordHash, password)
        : false;

    if (!tenant || !user || !passwordMatches) {
      if (tenant && user && !locked) {
        const failedAttempts = user.failedAttempts + 1;
        await StaffUser.updateOne(
          {
            _id: user._id,
            tenantId: tenant._id,
            failedAttempts: user.failedAttempts,
          },
          {
            $set: {
              failedAttempts,
              lockedUntil:
                failedAttempts >= 5
                  ? new Date(now.getTime() + 15 * 60 * 1000)
                  : null,
            },
          },
        ).exec();
      }

      throw new AuthHttpError(401, "Invalid email or password");
    }

    if (!user.mfa?.phone) {
      throw new AuthHttpError(
        409,
        "Owner WhatsApp number is not configured",
      );
    }

    const challengeId = randomBytes(24).toString("base64url");
    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);
    const challenge = await OtpRequest.create({
      tenantId: tenant._id,
      staffUserId: user._id,
      challengeId,
      purpose: "owner_login",
      codeHash: hashAuthValue("owner-login-otp", `${challengeId}:${code}`),
      expiresAt,
    });

    try {
      await sendOwnerLoginCode(user.mfa.phone, code);
    } catch (error) {
      await OtpRequest.deleteOne({
        _id: challenge._id,
        tenantId: tenant._id,
      }).exec();
      throw error;
    }

    return Response.json(
      { challengeId, expiresInSeconds: OTP_TTL_SECONDS },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
