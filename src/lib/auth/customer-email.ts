import { EmailDeliveryError } from "./errors";

type CustomerEmailConfig = {
  apiKey: string;
  from: string;
  baseUrl: string;
};

function getCustomerEmailConfig(): CustomerEmailConfig {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const configuredBaseUrl = process.env.APP_BASE_URL?.trim();

  if (!apiKey || !from || !configuredBaseUrl) {
    throw new EmailDeliveryError(
      "RESEND_API_KEY, RESEND_FROM_EMAIL, and APP_BASE_URL are required",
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

  return { apiKey, from, baseUrl: baseUrl.origin };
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
    throw new EmailDeliveryError(
      `Customer verification email failed with status ${response.status}`,
    );
  }
}
