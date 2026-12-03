import "server-only";

import { randomBytes } from "node:crypto";
import { Types } from "mongoose";

import { hashAuthValue } from "./tokens";
import { CUSTOMER_EMAIL_VERIFICATION_TTL_SECONDS } from "./constants";
import { sendCustomerVerificationEmail } from "./customer-email";
import { CustomerEmailVerification } from "@/lib/models/customer-email-verification";
import { connectToDatabase } from "@/lib/mongodb";

export async function sendCustomerVerificationLink(
  customerId: Types.ObjectId,
  email: string,
): Promise<void> {
  await connectToDatabase();
  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  await CustomerEmailVerification.create({
    customerId,
    tokenHash: hashAuthValue("customer-email-verification", token),
    expiresAt: new Date(
      now.getTime() + CUSTOMER_EMAIL_VERIFICATION_TTL_SECONDS * 1000,
    ),
  });

  await sendCustomerVerificationEmail(email, token);
}
