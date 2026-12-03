import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";

import {
  GOOGLE_OAUTH_CALLBACK_PATH,
  GOOGLE_OAUTH_TTL_SECONDS,
} from "./constants";

export type GoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type GoogleIdentity = {
  subject: string;
  email: string;
  name: string;
  pictureUrl?: string;
};

export type GoogleOAuthAttempt = {
  authorizationUrl: URL;
  state: string;
  nonce: string;
  verifier: string;
  maxAge: number;
};

export class GoogleOAuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleOAuthConfigurationError";
  }
}

const googleJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

const identitySchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.union([z.string(), z.array(z.string())]),
  azp: z.string().optional(),
  sub: z.string().min(1),
  nonce: z.string().min(1),
  email: z.string().email(),
  email_verified: z.literal(true),
  name: z.string().trim().min(1).max(120).optional(),
  picture: z.string().url().optional(),
});

function isSameValue(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();

  if (!clientId || !clientSecret || !redirectUri) {
    throw new GoogleOAuthConfigurationError(
      "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_OAUTH_REDIRECT_URI are required",
    );
  }

  let callback: URL;
  try {
    callback = new URL(redirectUri);
  } catch {
    throw new GoogleOAuthConfigurationError(
      "GOOGLE_OAUTH_REDIRECT_URI must be a valid URL",
    );
  }

  if (
    callback.pathname !== GOOGLE_OAUTH_CALLBACK_PATH ||
    callback.search ||
    callback.hash ||
    callback.username ||
    callback.password ||
    (callback.protocol !== "http:" && callback.protocol !== "https:") ||
    (process.env.NODE_ENV === "production" && callback.protocol !== "https:")
  ) {
    throw new GoogleOAuthConfigurationError(
      `GOOGLE_OAUTH_REDIRECT_URI must use the ${GOOGLE_OAUTH_CALLBACK_PATH} callback`,
    );
  }

  return { clientId, clientSecret, redirectUri: callback.toString() };
}

export function createGoogleOAuthAttempt(
  config: GoogleOAuthConfig,
): GoogleOAuthAttempt {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");

  const authorizationUrl = new URL(
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  authorizationUrl.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();

  return {
    authorizationUrl,
    state,
    nonce,
    verifier,
    maxAge: GOOGLE_OAUTH_TTL_SECONDS,
  };
}

export async function exchangeGoogleCode(
  config: GoogleOAuthConfig,
  code: string,
  verifier: string,
): Promise<string | null> {
  let response: Response;
  try {
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
  } catch {
    return null;
  }

  if (!response.ok) {
    return null;
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return null;
  }

  const result = z.object({ id_token: z.string().min(1) }).safeParse(body);
  return result.success ? result.data.id_token : null;
}

export async function verifyGoogleIdentityToken(
  idToken: string,
  config: GoogleOAuthConfig,
  expectedNonce: string,
): Promise<GoogleIdentity | null> {
  try {
    const { payload, protectedHeader } = await jwtVerify(
      idToken,
      googleJwks,
      {
        algorithms: ["RS256"],
        audience: config.clientId,
        issuer: ["https://accounts.google.com", "accounts.google.com"],
      },
    );
    if (protectedHeader.alg !== "RS256") {
      return null;
    }

    const result = identitySchema.safeParse(payload);
    if (!result.success || !isSameValue(result.data.nonce, expectedNonce)) {
      return null;
    }

    const audiences = Array.isArray(result.data.aud)
      ? result.data.aud
      : [result.data.aud];
    if (
      (audiences.length > 1 && result.data.azp !== config.clientId) ||
      (result.data.azp && result.data.azp !== config.clientId)
    ) {
      return null;
    }

    return {
      subject: result.data.sub,
      email: result.data.email.toLowerCase(),
      name: result.data.name ?? result.data.email.split("@")[0],
      ...(result.data.picture ? { pictureUrl: result.data.picture } : {}),
    };
  } catch {
    return null;
  }
}
