import { connection } from "next/server";

import {
  createGoogleOAuthAttempt,
  GoogleOAuthConfigurationError,
  getGoogleOAuthConfig,
  type GoogleOAuthConfig,
} from "@/lib/auth/google-oauth";
import { setGoogleOAuthCookies } from "@/lib/auth/customer-cookies";
import { redirectResponse } from "@/lib/auth/redirect-response";

export async function GET() {
  await connection();
  let config: GoogleOAuthConfig;
  try {
    config = getGoogleOAuthConfig();
  } catch (error) {
    if (!(error instanceof GoogleOAuthConfigurationError)) {
      throw error;
    }

    console.error("Google OAuth configuration error:", error.message);
    return new Response(null, {
      status: 303,
      headers: {
        Location: "/account/login?error=configuration",
        "Cache-Control": "no-store",
      },
    });
  }

  const attempt = createGoogleOAuthAttempt(config);
  const response = redirectResponse(attempt.authorizationUrl, 302);
  return setGoogleOAuthCookies(response, attempt);
}
