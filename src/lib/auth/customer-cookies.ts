import {
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_SESSION_TTL_SECONDS,
  GOOGLE_OAUTH_CALLBACK_PATH,
  GOOGLE_OAUTH_NONCE_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_OAUTH_VERIFIER_COOKIE,
} from "./constants";
import type { GoogleOAuthAttempt } from "./google-oauth";

function cookieAttributes(
  path: string,
  sameSite: "Lax" | "Strict",
  maxAge: number,
): string {
  const secure = process.env.NODE_ENV === "production";
  return `Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=${sameSite}${secure ? "; Secure" : ""}`;
}

export function setGoogleOAuthCookies(
  response: Response,
  attempt: GoogleOAuthAttempt,
): Response {
  const attributes = cookieAttributes(
    GOOGLE_OAUTH_CALLBACK_PATH,
    "Lax",
    attempt.maxAge,
  );
  response.headers.append(
    "Set-Cookie",
    `${GOOGLE_OAUTH_STATE_COOKIE}=${attempt.state}; ${attributes}`,
  );
  response.headers.append(
    "Set-Cookie",
    `${GOOGLE_OAUTH_NONCE_COOKIE}=${attempt.nonce}; ${attributes}`,
  );
  response.headers.append(
    "Set-Cookie",
    `${GOOGLE_OAUTH_VERIFIER_COOKIE}=${attempt.verifier}; ${attributes}`,
  );
  return response;
}

export function clearGoogleOAuthCookies(response: Response): Response {
  const attributes = cookieAttributes(GOOGLE_OAUTH_CALLBACK_PATH, "Lax", 0);
  for (const name of [
    GOOGLE_OAUTH_STATE_COOKIE,
    GOOGLE_OAUTH_NONCE_COOKIE,
    GOOGLE_OAUTH_VERIFIER_COOKIE,
  ]) {
    response.headers.append("Set-Cookie", `${name}=; ${attributes}`);
  }
  return response;
}

export function setCustomerSessionCookie(
  response: Response,
  token: string,
): Response {
  const attributes = cookieAttributes(
    "/",
    "Lax",
    CUSTOMER_SESSION_TTL_SECONDS,
  );
  response.headers.append(
    "Set-Cookie",
    `${CUSTOMER_SESSION_COOKIE}=${token}; ${attributes}`,
  );
  return response;
}

export function clearCustomerSessionCookie(response: Response): Response {
  const attributes = cookieAttributes("/", "Lax", 0);
  response.headers.append(
    "Set-Cookie",
    `${CUSTOMER_SESSION_COOKIE}=; ${attributes}`,
  );
  return response;
}
