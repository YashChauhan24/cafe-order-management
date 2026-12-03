import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { Types } from "mongoose";

import {
  ACCESS_TOKEN_TTL_SECONDS,
  OWNER_ROLES,
  OTP_MAX_ATTEMPTS,
  REFRESH_TOKEN_TTL_SECONDS,
} from "@/lib/auth/constants";
import { AuthHttpError } from "@/lib/auth/errors";
import {
  decryptOwnerLoginSecret,
  InvalidOwnerLoginSecretError,
  OwnerLoginCryptoConfigError,
  ownerLoginSecretEnvelopeSchema,
} from "@/lib/auth/owner-login-crypto";
import { isSameOrigin } from "@/lib/auth/origin";
import { consumeOtpLimit } from "@/lib/auth/rate-limit";
import { setConsoleCookies } from "@/lib/auth/cookies";
import { hashAuthValue, signConsoleAccessToken } from "@/lib/auth/tokens";
import { AuthSession } from "@/lib/models/auth-session";
import { OtpRequest } from "@/lib/models/otp-request";
import { StaffUser } from "@/lib/models/staff-user";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import { withTenantScope } from "@/lib/repositories/tenant-scope";

const requestSchema = z.object({
  challengeId: z.string().min(32).max(128),
  encryptedCode: ownerLoginSecretEnvelopeSchema,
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
      { error: "Invalid encrypted verification code" },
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

  throw error;
}

function matchesCode(expectedHash: string, suppliedHash: string): boolean {
  const expected = Buffer.from(expectedHash, "hex");
  const supplied = Buffer.from(suppliedHash, "hex");
  return (
    expected.length === supplied.length &&
    timingSafeEqual(expected, supplied)
  );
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
    return Response.json({ error: "Invalid verification details" }, {
      status: 400,
    });
  }

  const { challengeId, encryptedCode } = parsed.data;

  try {
    await consumeOtpLimit("verify", challengeId);
    const code = decryptOwnerLoginSecret(encryptedCode);
    if (!/^\d{6}$/.test(code)) {
      throw new InvalidOwnerLoginSecretError();
    }

    await connectToDatabase();

    const now = new Date();
    const challenge = await OtpRequest.findOne({
      challengeId,
      purpose: "owner_login",
      consumedAt: null,
      expiresAt: { $gt: now },
      attempts: { $lt: OTP_MAX_ATTEMPTS },
    })
      .select("+codeHash")
      .exec();

    if (!challenge) {
      throw new AuthHttpError(401, "Invalid or expired sign-in code");
    }

    const tenant = await Tenant.findOne({
      _id: challenge.tenantId,
      status: "active",
    })
      .select("_id")
      .lean()
      .exec();
    if (!tenant) {
      throw new AuthHttpError(401, "Invalid or expired sign-in code");
    }

    const suppliedHash = hashAuthValue(
      "owner-login-otp",
      `${challengeId}:${code}`,
    );
    if (!matchesCode(challenge.codeHash, suppliedHash)) {
      const attempts = challenge.attempts + 1;
      await OtpRequest.updateOne(
        {
          _id: challenge._id,
          tenantId: tenant._id,
          attempts: challenge.attempts,
          consumedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $inc: { attempts: 1 },
          ...(attempts >= OTP_MAX_ATTEMPTS
            ? { $set: { consumedAt: now } }
            : {}),
        },
      ).exec();

      throw new AuthHttpError(401, "Invalid or expired sign-in code");
    }

    const consumed = await OtpRequest.findOneAndUpdate(
      {
        _id: challenge._id,
        tenantId: tenant._id,
        codeHash: challenge.codeHash,
        consumedAt: null,
        expiresAt: { $gt: now },
        attempts: { $lt: OTP_MAX_ATTEMPTS },
      },
      { $set: { consumedAt: now } },
      { new: true },
    )
      .select("_id staffUserId")
      .lean()
      .exec();
    if (!consumed) {
      throw new AuthHttpError(401, "Invalid or expired sign-in code");
    }

    const staffUser = await StaffUser.findOne(
      withTenantScope(
        { tenantId: tenant._id },
        {
          _id: consumed.staffUserId,
          active: true,
          role: { $in: OWNER_ROLES },
        },
      ),
    )
      .select("role outletIds")
      .lean()
      .exec();
    if (!staffUser) {
      throw new AuthHttpError(401, "This account is no longer active");
    }

    const sessionId = new Types.ObjectId();
    const refreshToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000,
    );
    const accessToken = await signConsoleAccessToken({
      userId: consumed.staffUserId.toString(),
      tenantId: tenant._id.toString(),
      sessionId: sessionId.toString(),
      role: staffUser.role,
      outletIds: staffUser.outletIds.map((id) => id.toString()),
    });

    await AuthSession.create({
      _id: sessionId,
      tenantId: tenant._id,
      staffUserId: consumed.staffUserId,
      refreshTokenHash: hashAuthValue("refresh-token", refreshToken),
      expiresAt,
    });
    await StaffUser.updateOne(
      withTenantScope(
        { tenantId: tenant._id },
        { _id: consumed.staffUserId },
      ),
      { $set: { failedAttempts: 0, lockedUntil: null, lastLoginAt: now } },
    ).exec();

    const response = Response.json(
      { authenticated: true, expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS },
      { headers: { "Cache-Control": "no-store" } },
    );
    return setConsoleCookies(response, accessToken, refreshToken);
  } catch (error) {
    return errorResponse(error);
  }
}
