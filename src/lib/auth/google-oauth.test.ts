import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  createGoogleOAuthAttempt,
  type GoogleOAuthConfig,
} from "./google-oauth";
import { setGoogleOAuthCookies } from "./customer-cookies";
import { redirectResponse } from "./redirect-response";

const config: GoogleOAuthConfig = {
  clientId: "test-google-client-id",
  clientSecret: "test-google-client-secret",
  redirectUri:
    "http://localhost:3000/api/v1/auth/customer/google/callback",
};

describe("Google OAuth request", () => {
  it("uses state, nonce, and an S256 PKCE challenge without cafe context", () => {
    const attempt = createGoogleOAuthAttempt(config);
    const params = attempt.authorizationUrl.searchParams;
    const expectedChallenge = createHash("sha256")
      .update(attempt.verifier)
      .digest("base64url");

    expect(attempt.authorizationUrl.origin).toBe(
      "https://accounts.google.com",
    );
    expect(params.get("client_id")).toBe(config.clientId);
    expect(params.get("redirect_uri")).toBe(config.redirectUri);
    expect(params.get("response_type")).toBe("code");
    expect(params.get("scope")).toBe("openid email profile");
    expect(params.get("state")).toBe(attempt.state);
    expect(params.get("nonce")).toBe(attempt.nonce);
    expect(params.get("code_challenge")).toBe(expectedChallenge);
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.has("cafeId")).toBe(false);
    expect(params.has("tenantId")).toBe(false);
  });

  it("sets short-lived OAuth cookies on a redirect response", () => {
    const attempt = createGoogleOAuthAttempt(config);
    const response = redirectResponse(attempt.authorizationUrl, 302);

    setGoogleOAuthCookies(response, attempt);

    const cookies = response.headers.get("set-cookie") ?? "";
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      attempt.authorizationUrl.toString(),
    );
    expect(cookies).toContain("cafe_google_oauth_state=");
    expect(cookies).toContain("cafe_google_oauth_nonce=");
    expect(cookies).toContain("cafe_google_oauth_verifier=");
    expect(cookies).toContain("SameSite=Lax");
    expect(cookies).toContain("Max-Age=600");
  });
});
