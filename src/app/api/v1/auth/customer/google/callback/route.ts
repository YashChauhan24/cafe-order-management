import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";

import {
  GOOGLE_OAUTH_NONCE_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_OAUTH_VERIFIER_COOKIE,
} from "@/lib/auth/constants";
import {
  CustomerAccountUnavailableError,
  findOrCreateGoogleCustomer,
} from "@/lib/auth/customer-accounts";
import {
  clearGoogleOAuthCookies,
  setCustomerSessionCookie,
} from "@/lib/auth/customer-cookies";
import { getCookie } from "@/lib/auth/cookies";
import { createCustomerSession } from "@/lib/auth/customer-session";
import {
  exchangeGoogleCode,
  getGoogleOAuthConfig,
  verifyGoogleIdentityToken,
} from "@/lib/auth/google-oauth";
import { redirectResponse } from "@/lib/auth/redirect-response";

function matchesState(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

function loginFailure(
  config: ReturnType<typeof getGoogleOAuthConfig>,
): Response {
  const response = redirectResponse(
    new URL("/account/login?error=google", config.redirectUri),
    303,
  );
  return clearGoogleOAuthCookies(response);
}

export async function GET(request: Request) {
  await connection();
  const config = getGoogleOAuthConfig();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  const cookieHeader = request.headers.get("cookie");
  const state = getCookie(cookieHeader, GOOGLE_OAUTH_STATE_COOKIE);
  const nonce = getCookie(cookieHeader, GOOGLE_OAUTH_NONCE_COOKIE);
  const verifier = getCookie(cookieHeader, GOOGLE_OAUTH_VERIFIER_COOKIE);

  if (
    url.searchParams.has("error") ||
    !code ||
    !returnedState ||
    !state ||
    !nonce ||
    !verifier ||
    !matchesState(state, returnedState)
  ) {
    return loginFailure(config);
  }

  const idToken = await exchangeGoogleCode(config, code, verifier);
  if (!idToken) {
    return loginFailure(config);
  }

  const identity = await verifyGoogleIdentityToken(idToken, config, nonce);
  if (!identity) {
    return loginFailure(config);
  }

  let customer;
  try {
    customer = await findOrCreateGoogleCustomer(identity);
  } catch (error) {
    if (error instanceof CustomerAccountUnavailableError) {
      return loginFailure(config);
    }
    throw error;
  }

  const session = await createCustomerSession(customer._id);
  const response = redirectResponse(
    new URL("/account", config.redirectUri),
    303,
  );
  setCustomerSessionCookie(response, session.token);
  return clearGoogleOAuthCookies(response);
}
