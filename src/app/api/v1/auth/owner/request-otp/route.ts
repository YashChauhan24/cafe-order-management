import { createHash, randomBytes, randomInt } from "node:crypto";
import { verify } from "@node-rs/argon2";
import { z } from "zod";

import { OWNER_ROLES, OTP_TTL_SECONDS } from "@/lib/auth/constants";
import { AuthHttpError, EmailDeliveryError } from "@/lib/auth/errors";
import {
  decryptOwnerLoginSecret,
  InvalidOwnerLoginSecretError,
  OwnerLoginCryptoConfigError,
  ownerLoginSecretEnvelopeSchema,
} from "@/lib/auth/owner-login-crypto";
import { isSameOrigin } from "@/lib/auth/origin";
import { consumeOtpLimit } from "@/lib/auth/rate-limit";
import { hashAuthValue } from "@/lib/auth/tokens";
import { sendOwnerLoginCodeEmail } from "@/lib/auth/customer-email";
import { OtpRequest } from "@/lib/models/otp-request";
import { StaffUser } from "@/lib/models/staff-user";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

const requestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  encryptedPassword: ownerLoginSecretEnvelopeSchema,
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

  if (error instanceof InvalidOwnerLoginSecretError) {
    return Response.json(
      { error: "Invalid encrypted sign-in details" },
      { status: 400 },
    );
  }

  if (error instanceof OwnerLoginCryptoConfigError) {
    console.error("Owner login encryption key is unavailable.");
    return Response.json(
      { error: "Secure sign-in is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (error instanceof EmailDeliveryError) {
    console.error("Owner sign-in email delivery failed:", error.message);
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

  const { email, encryptedPassword } = parsed.data;

  try {
    const limitKey = createHash("sha256")
      .update(`owner-login:${email}`)
      .digest("hex");
    await consumeOtpLimit("request", limitKey);

    const password = decryptOwnerLoginSecret(encryptedPassword);
    if (!password || password.length > 1024) {
      throw new InvalidOwnerLoginSecretError();
    }

    await connectToDatabase();

    const matchingUsers = await StaffUser.find({
      email,
      role: { $in: OWNER_ROLES },
    })
      .select("+passwordHash")
      .limit(2)
      .exec();
    const user =
      matchingUsers.length === 1 && matchingUsers[0].active
        ? matchingUsers[0]
        : null;
    const tenant = user
      ? await Tenant.findOne({ _id: user.tenantId, status: "active" })
          .select("_id")
          .lean()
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
          withTenantScope(
            { tenantId: tenant._id },
            { _id: user._id, failedAttempts: user.failedAttempts },
          ),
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

    if (!user.email) {
      throw new AuthHttpError(
        409,
        "Owner email address is not configured",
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
      await sendOwnerLoginCodeEmail(user.email, code);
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
