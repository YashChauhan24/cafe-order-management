import { createHash } from "node:crypto";
import { z } from "zod";

import { EmailDeliveryError } from "@/lib/auth/errors";
import { sendCustomerVerificationLink } from "@/lib/auth/customer-email-verification";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { isSameOrigin } from "@/lib/auth/origin";
import { Customer } from "@/lib/models/customer";
import { connectToDatabase } from "@/lib/mongodb";

const requestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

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
    return Response.json({ error: "Enter a valid email address." }, {
      status: 400,
    });
  }

  const { email } = parsed.data;
  const rateLimitKey = createHash("sha256").update(email).digest("hex");

  try {
    await consumeAuthRateLimit(
      "customer-verification-resend",
      rateLimitKey,
    );
    await connectToDatabase();

    const customer = await Customer.findOne({
      email,
      active: true,
      emailVerified: false,
      passwordHash: { $exists: true },
    })
      .select("_id email")
      .lean()
      .exec();

    if (customer) {
      await sendCustomerVerificationLink(customer._id, customer.email);
    }

    return Response.json(
      { verificationSent: true },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      return Response.json(
        { error: "Could not send the verification email. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
