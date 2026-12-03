import "server-only";

import type { GoogleIdentity } from "./google-oauth";
import { Customer } from "@/lib/models/customer";
import { connectToDatabase } from "@/lib/mongodb";

export class CustomerAccountUnavailableError extends Error {
  constructor() {
    super("The customer account is unavailable");
    this.name = "CustomerAccountUnavailableError";
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === 11000
  );
}

export async function findOrCreateGoogleCustomer(identity: GoogleIdentity) {
  await connectToDatabase();

  const now = new Date();
  let customer = await Customer.findOne({
    googleSubject: identity.subject,
  }).exec();

  if (!customer) {
    customer = await Customer.findOne({ email: identity.email }).exec();
  }

  if (customer) {
    if (!customer.active) {
      throw new CustomerAccountUnavailableError();
    }
    if (
      customer.googleSubject &&
      customer.googleSubject !== identity.subject
    ) {
      throw new CustomerAccountUnavailableError();
    }

    customer.googleSubject = identity.subject;
    customer.email = identity.email;
    customer.name = identity.name;
    customer.emailVerified = true;
    customer.pictureUrl = identity.pictureUrl;
    customer.lastLoginAt = now;
    await customer.save();
    return customer;
  }

  try {
    return await Customer.create({
      googleSubject: identity.subject,
      email: identity.email,
      name: identity.name,
      emailVerified: true,
      pictureUrl: identity.pictureUrl,
      active: true,
      lastLoginAt: now,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    customer = await Customer.findOne({
      googleSubject: identity.subject,
    }).exec();
    if (!customer) {
      throw error;
    }

    if (!customer.active) {
      throw new CustomerAccountUnavailableError();
    }
    customer.lastLoginAt = now;
    await customer.save();
    return customer;
  }
}
