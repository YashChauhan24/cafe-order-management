import { connection } from "next/server";
import { z } from "zod";

import { hashAuthValue } from "@/lib/auth/tokens";
import { redirectToPath } from "@/lib/auth/redirect-response";
import { Customer } from "@/lib/models/customer";
import { CustomerEmailVerification } from "@/lib/models/customer-email-verification";
import { connectToDatabase } from "@/lib/mongodb";

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export async function GET(request: Request) {
  await connection();
  const token = new URL(request.url).searchParams.get("token");
  if (!tokenSchema.safeParse(token).success || !token) {
    return redirectToPath("/account/login?error=verification", 303);
  }

  await connectToDatabase();
  const now = new Date();
  const verification = await CustomerEmailVerification.findOneAndUpdate(
    {
      tokenHash: hashAuthValue("customer-email-verification", token),
      consumedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { consumedAt: now } },
    { new: true },
  )
    .select("customerId")
    .lean()
    .exec();

  if (!verification) {
    return redirectToPath("/account/login?error=verification", 303);
  }

  const updated = await Customer.updateOne(
    { _id: verification.customerId, active: true },
    { $set: { emailVerified: true } },
  ).exec();
  if (updated.matchedCount !== 1) {
    return redirectToPath("/account/login?error=verification", 303);
  }

  return redirectToPath("/account/login?verified=1", 303);
}
