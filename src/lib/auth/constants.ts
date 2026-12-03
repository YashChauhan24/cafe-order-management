export const ACCESS_COOKIE = "cafe_console_access";
export const REFRESH_COOKIE = "cafe_console_refresh";
export const CUSTOMER_SESSION_COOKIE = "cafe_customer_session";

export const GOOGLE_OAUTH_STATE_COOKIE = "cafe_google_oauth_state";
export const GOOGLE_OAUTH_NONCE_COOKIE = "cafe_google_oauth_nonce";
export const GOOGLE_OAUTH_VERIFIER_COOKIE = "cafe_google_oauth_verifier";
export const GOOGLE_OAUTH_CALLBACK_PATH =
  "/api/v1/auth/customer/google/callback";

export const OWNER_ROLES = ["owner", "manager"] as const;
export const STAFF_ROLES = ["staff", "cashier", "manager", "owner"] as const;

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
export const CUSTOMER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const GOOGLE_OAUTH_TTL_SECONDS = 10 * 60;
export const CUSTOMER_EMAIL_VERIFICATION_TTL_SECONDS = 30 * 60;
export const OTP_TTL_SECONDS = 5 * 60;
export const OTP_MAX_ATTEMPTS = 5;
