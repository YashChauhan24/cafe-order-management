import { EmailDeliveryError } from "./errors";

type ResendConfig = {
  apiKey: string;
  from: string;
};

type CustomerEmailConfig = ResendConfig & {
  baseUrl: string;
};

function getResendConfig(): ResendConfig {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();

  if (!apiKey || !from) {
    throw new EmailDeliveryError(
      "RESEND_API_KEY and RESEND_FROM_EMAIL are required",
    );
  }

  return { apiKey, from };
}

async function getResendErrorCode(
  response: Response,
): Promise<string | undefined> {
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return undefined;
  }

  const code =
    "name" in body && typeof body.name === "string"
      ? body.name
      : "code" in body && typeof body.code === "string"
        ? body.code
        : undefined;

  return code && /^[a-zA-Z0-9_-]{1,64}$/.test(code) ? code : undefined;
}

function getCustomerEmailConfig(): CustomerEmailConfig {
  const resendConfig = getResendConfig();
  const configuredBaseUrl = process.env.APP_BASE_URL?.trim();

  if (!configuredBaseUrl) {
    throw new EmailDeliveryError(
      "APP_BASE_URL is required",
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredBaseUrl);
  } catch {
    throw new EmailDeliveryError("APP_BASE_URL must be a valid URL");
  }

  if (
    baseUrl.pathname !== "/" ||
    baseUrl.search ||
    baseUrl.hash ||
    baseUrl.username ||
    baseUrl.password ||
    (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") ||
    (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:")
  ) {
    throw new EmailDeliveryError(
      "APP_BASE_URL must be an origin and use HTTPS in production",
    );
  }

  return { ...resendConfig, baseUrl: baseUrl.origin };
}

export async function sendCustomerVerificationEmail(
  email: string,
  token: string,
): Promise<void> {
  const config = getCustomerEmailConfig();
  const verificationUrl = new URL(
    "/api/v1/auth/customer/verify-email",
    config.baseUrl,
  );
  verificationUrl.searchParams.set("token", token);

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: [email],
        subject: "Verify your Cafe Ops account",
        text: `Verify your email address by opening this link: ${verificationUrl.toString()}\n\nThis link expires in 30 minutes. If you did not create an account, you can ignore this email.`,
        html: `<p>Verify your email address to finish creating your Cafe Ops account.</p><p><a href="${verificationUrl.toString()}">Verify email address</a></p><p>This link expires in 30 minutes. If you did not create an account, you can ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
  } catch {
    throw new EmailDeliveryError("Customer verification email could not be sent");
  }

  if (!response.ok) {
    const errorCode = await getResendErrorCode(response);
    throw new EmailDeliveryError(
      `Customer verification email failed with status ${response.status}${errorCode ? ` (${errorCode})` : ""}`,
    );
  }
}

export async function sendOwnerLoginCodeEmail(
  email: string,
  code: string,
): Promise<void> {
  const { apiKey, from } = getResendConfig();

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Your Cafe Ops sign-in code",
        text: `Your owner sign-in verification code is ${code}. It expires in 5 minutes. If you did not request this code, you can ignore this email.`,
        html: `<p>Your owner sign-in verification code is <strong>${code}</strong>.</p><p>It expires in 5 minutes. If you did not request this code, you can ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
  } catch {
    throw new EmailDeliveryError("Owner sign-in code email could not be sent");
  }

  if (!response.ok) {
    const errorCode = await getResendErrorCode(response);
    throw new EmailDeliveryError(
      `Owner sign-in code email failed with status ${response.status}${errorCode ? ` (${errorCode})` : ""}`,
    );
  }
}
