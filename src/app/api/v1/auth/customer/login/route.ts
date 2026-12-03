import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

import { CUSTOMER_SESSION_TTL_SECONDS } from "@/lib/auth/constants";
import { AuthHttpError } from "@/lib/auth/errors";
import { createCustomerSession } from "@/lib/auth/customer-session";
import { setCustomerSessionCookie } from "@/lib/auth/customer-cookies";
import { hashPassword, verifyPassword } from "@/lib/auth/passwords";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { isSameOrigin } from "@/lib/auth/origin";
import { Customer } from "@/lib/models/customer";
import { connectToDatabase } from "@/lib/mongodb";

const requestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(1024),
});

let dummyPasswordHash: Promise<string> | undefined;

function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= hashPassword(
    randomBytes(32).toString("base64url"),
  );
  return dummyPasswordHash;
}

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
    return Response.json(
      { error: "Enter a valid email address and password." },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;
  const rateLimitKey = createHash("sha256").update(email).digest("hex");

  try {
    await consumeAuthRateLimit("customer-password-login", rateLimitKey);
    await connectToDatabase();

    const customer = await Customer.findOne({ email })
      .select("+passwordHash emailVerified failedAttempts lockedUntil active")
      .exec();
    const now = new Date();
    const locked =
      customer?.lockedUntil instanceof Date && customer.lockedUntil > now;
    const hashToVerify =
      customer?.passwordHash && !locked
        ? customer.passwordHash
        : await getDummyPasswordHash();
    const passwordMatches = await verifyPassword(hashToVerify, password);

    if (
      customer?.passwordHash &&
      !passwordMatches &&
      !locked &&
      customer.active
    ) {
      const failedAttempts = customer.failedAttempts + 1;
      await Customer.updateOne(
        {
          _id: customer._id,
          failedAttempts: customer.failedAttempts,
          active: true,
        },
        {
          $set: {
            failedAttempts,
            lockedUntil:
              failedAttempts >= 10
                ? new Date(now.getTime() + 15 * 60 * 1000)
                : null,
          },
        },
      ).exec();
    }

    if (
      !customer ||
      !customer.passwordHash ||
      !customer.active ||
      locked ||
      !passwordMatches
    ) {
      throw new AuthHttpError(401, "Invalid email or password");
    }

    if (!customer.emailVerified) {
      return Response.json(
        {
          verificationRequired: true,
          error: "Verify your email before signing in.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const updated = await Customer.updateOne(
      { _id: customer._id, active: true, emailVerified: true },
      {
        $set: {
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
      },
    ).exec();
    if (updated.matchedCount !== 1) {
      throw new AuthHttpError(401, "Invalid email or password");
    }

    const session = await createCustomerSession(customer._id);
    const response = Response.json(
      {
        authenticated: true,
        expiresInSeconds: CUSTOMER_SESSION_TTL_SECONDS,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    return setCustomerSessionCookie(response, session.token);
  } catch (error) {
    return errorResponse(error);
  }
}
