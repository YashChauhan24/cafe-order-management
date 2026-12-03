import { createHash } from "node:crypto";
import { z } from "zod";

import { AuthHttpError, EmailDeliveryError } from "@/lib/auth/errors";
import { sendCustomerVerificationLink } from "@/lib/auth/customer-email-verification";
import { hashPassword } from "@/lib/auth/passwords";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { isSameOrigin } from "@/lib/auth/origin";
import { Customer } from "@/lib/models/customer";
import { connectToDatabase } from "@/lib/mongodb";

const requestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(1024),
});

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === 11000;
}

function errorResponse(error: unknown): Response {
  if (error instanceof AuthHttpError) {
    const headers = new Headers();
    if (error.retryAfterSeconds) {
      headers.set("Retry-After", String(error.retryAfterSeconds));
    }
    return Response.json(
      { error: error.message },
      { status: error.status, headers },
    );
  }
  if (error instanceof EmailDeliveryError) {
    return Response.json(
      {
        verificationRequired: true,
        error: "Could not send the verification email. You can try again.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  throw error;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          "Enter your name, a valid email address, and a password of at least 12 characters.",
      },
      { status: 400 },
    );
  }

  const { name, email, password } = parsed.data;
  const rateLimitKey = createHash("sha256").update(email).digest("hex");

  try {
    await consumeAuthRateLimit("customer-password-register", rateLimitKey);
    await connectToDatabase();

    const existing = await Customer.exists({ email });
    if (existing) {
      throw new AuthHttpError(
        409,
        "An account already uses this email. Sign in or continue with Google.",
      );
    }

    const passwordHash = await hashPassword(password);
    let customer;
    try {
      customer = await Customer.create({
        email,
        name,
        passwordHash,
        emailVerified: false,
        active: true,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new AuthHttpError(
          409,
          "An account already uses this email. Sign in or continue with Google.",
        );
      }
      throw error;
    }

    await sendCustomerVerificationLink(customer._id, email);
    return Response.json(
      { verificationRequired: true },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
