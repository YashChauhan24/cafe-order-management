import { RateLimiterRedis, RateLimiterRes } from "rate-limiter-flexible";

import {
  getRateLimitRedisConnection,
  waitForRateLimitRedisReady,
} from "@/lib/redis";
import { AuthHttpError } from "./errors";

type AuthRateLimitKind =
  | "owner-otp-request"
  | "owner-otp-verify"
  | "customer-password-login"
  | "customer-password-register"
  | "customer-verification-resend"
  | "guest-order-create";

const limiterSettings: Record<
  AuthRateLimitKind,
  { keyPrefix: string; points: number; duration: number }
> = {
  "owner-otp-request": {
    keyPrefix: "cafe_auth_otp_request",
    points: 5,
    duration: 15 * 60,
  },
  "owner-otp-verify": {
    keyPrefix: "cafe_auth_otp_verify",
    points: 10,
    duration: 15 * 60,
  },
  "customer-password-login": {
    keyPrefix: "cafe_customer_password_login",
    points: 10,
    duration: 15 * 60,
  },
  "customer-password-register": {
    keyPrefix: "cafe_customer_password_register",
    points: 5,
    duration: 60 * 60,
  },
  "customer-verification-resend": {
    keyPrefix: "cafe_customer_verification_resend",
    points: 3,
    duration: 60 * 60,
  },
  "guest-order-create": {
    keyPrefix: "cafe_guest_order_create",
    points: 30,
    duration: 10 * 60,
  },
};

const limiters: Partial<Record<AuthRateLimitKind, RateLimiterRedis>> = {};

function getLimiter(kind: AuthRateLimitKind): RateLimiterRedis {
  limiters[kind] ??= new RateLimiterRedis({
    storeClient: getRateLimitRedisConnection(),
    ...limiterSettings[kind],
  });
  return limiters[kind];
}

export async function consumeAuthRateLimit(
  kind: AuthRateLimitKind,
  key: string,
): Promise<void> {
  try {
    await waitForRateLimitRedisReady();
    await getLimiter(kind).consume(key);
  } catch (error) {
    if (error instanceof RateLimiterRes) {
      const retryAfterSeconds = Math.ceil(error.msBeforeNext / 1000);
      throw new AuthHttpError(
        429,
        "Too many attempts. Try again later.",
        retryAfterSeconds,
      );
    }

    throw error;
  }
}

export function consumeOtpLimit(
  kind: "request" | "verify",
  key: string,
): Promise<void> {
  return consumeAuthRateLimit(
    kind === "request" ? "owner-otp-request" : "owner-otp-verify",
    key,
  );
}
