import { createHmac } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

import {
  ACCESS_TOKEN_TTL_SECONDS,
  STAFF_ROLES,
} from "./constants";

const claimsSchema = z.object({
  tenantId: z.string().regex(/^[\da-f]{24}$/i),
  sessionId: z.string().regex(/^[\da-f]{24}$/i),
  role: z.enum(STAFF_ROLES),
  outletIds: z.array(z.string().regex(/^[\da-f]{24}$/i)),
  sub: z.string().regex(/^[\da-f]{24}$/i),
});

export type ConsoleClaims = z.infer<typeof claimsSchema>;

function getSigningKey(): Uint8Array {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_JWT_SECRET must contain at least 32 bytes");
  }

  return new TextEncoder().encode(secret);
}

export async function signConsoleAccessToken(
  claims: Omit<ConsoleClaims, "sub"> & { userId: string },
): Promise<string> {
  const { userId, ...tokenClaims } = claims;

  return new SignJWT(tokenClaims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer("cafe-order-management")
    .setAudience("cafe-console")
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getSigningKey());
}

export async function verifyConsoleAccessToken(
  token: string,
): Promise<ConsoleClaims | null> {
  const key = getSigningKey();

  try {
    const { payload } = await jwtVerify(token, key, {
      issuer: "cafe-order-management",
      audience: "cafe-console",
      algorithms: ["HS256"],
    });
    const result = claimsSchema.safeParse(payload);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function hashAuthValue(purpose: string, value: string): string {
  return createHmac("sha256", getSigningKey())
    .update(`${purpose}:${value}`)
    .digest("hex");
}
