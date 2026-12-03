import "server-only";

import { randomBytes } from "node:crypto";
import { Types } from "mongoose";

import { CUSTOMER_SESSION_TTL_SECONDS } from "./constants";
import { hashAuthValue } from "./tokens";
import { Customer } from "@/lib/models/customer";
import { CustomerSession } from "@/lib/models/customer-session";
import { connectToDatabase } from "@/lib/mongodb";

export type AuthenticatedCustomer = {
  id: string;
  name: string;
  email: string;
  pictureUrl?: string;
};

export async function createCustomerSession(
  customerId: Types.ObjectId,
): Promise<{ token: string; expiresAt: Date }> {
  await connectToDatabase();

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + CUSTOMER_SESSION_TTL_SECONDS * 1000,
  );

  await CustomerSession.create({
    customerId,
    tokenHash: hashAuthValue("customer-session", token),
    expiresAt,
  });

  return { token, expiresAt };
}

export async function getCustomerForSession(
  token: string | null,
): Promise<AuthenticatedCustomer | null> {
  if (!token) {
    return null;
  }

  await connectToDatabase();
  const now = new Date();
  const session = await CustomerSession.findOne({
    tokenHash: hashAuthValue("customer-session", token),
    revokedAt: null,
    expiresAt: { $gt: now },
  })
    .select("customerId")
    .lean()
    .exec();
  if (!session) {
    return null;
  }

  const customer = await Customer.findOne({
    _id: session.customerId,
    active: true,
  })
    .select("name email pictureUrl")
    .lean()
    .exec();
  if (!customer) {
    return null;
  }

  return {
    id: customer._id.toString(),
    name: customer.name,
    email: customer.email,
    ...(customer.pictureUrl ? { pictureUrl: customer.pictureUrl } : {}),
  };
}

export async function revokeCustomerSession(
  token: string | null,
): Promise<void> {
  if (!token) {
    return;
  }

  await connectToDatabase();
  await CustomerSession.updateOne(
    {
      tokenHash: hashAuthValue("customer-session", token),
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
  ).exec();
}
