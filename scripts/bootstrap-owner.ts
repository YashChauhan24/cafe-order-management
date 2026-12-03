import mongoose from "mongoose";

import { hashPassword } from "../src/lib/auth/passwords";
import { Outlet } from "../src/lib/models/outlet";
import { StaffUser } from "../src/lib/models/staff-user";
import { Tenant } from "../src/lib/models/tenant";

function requiredValue(name: string, trim = true): string {
  const rawValue = process.env[name];
  if (!rawValue?.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trim ? rawValue.trim() : rawValue;
}

async function bootstrapOwner(): Promise<void> {
  const mongoUri = requiredValue("MONGODB_URI");
  const tenantName = requiredValue("BOOTSTRAP_TENANT_NAME");
  const tenantSlug = requiredValue("BOOTSTRAP_TENANT_SLUG").toLowerCase();
  const ownerName = requiredValue("BOOTSTRAP_OWNER_NAME");
  const ownerEmail = requiredValue("BOOTSTRAP_OWNER_EMAIL").toLowerCase();
  const ownerPhone = requiredValue("BOOTSTRAP_OWNER_PHONE");
  const ownerPassword = requiredValue("BOOTSTRAP_OWNER_PASSWORD", false);

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantSlug)) {
    throw new Error("BOOTSTRAP_TENANT_SLUG must be a lowercase URL-safe slug");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    throw new Error("BOOTSTRAP_OWNER_EMAIL must be a valid email address");
  }
  if (!/^\+[1-9]\d{7,14}$/.test(ownerPhone)) {
    throw new Error("BOOTSTRAP_OWNER_PHONE must use E.164 format");
  }
  if (ownerPassword.length < 12 || ownerPassword.length > 1024) {
    throw new Error(
      "BOOTSTRAP_OWNER_PASSWORD must be between 12 and 1024 characters",
    );
  }

  const passwordHash = await hashPassword(ownerPassword);
  await mongoose.connect(mongoUri);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const [tenant] = await Tenant.create(
        [{ name: tenantName, slug: tenantSlug }],
        { session },
      );
      const [outlet] = await Outlet.create(
        [
          {
            tenantId: tenant._id,
            name: "Main Outlet",
            timezone: "Asia/Kolkata",
            currency: "INR",
          },
        ],
        { session },
      );
      await StaffUser.create(
        [
          {
            tenantId: tenant._id,
            name: ownerName,
            email: ownerEmail,
            role: "owner",
            outletIds: [outlet._id],
            passwordHash,
            mfa: { method: "whatsapp", phone: ownerPhone },
            active: true,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  console.info("Tenant, main outlet, and owner account created successfully.");
}

bootstrapOwner()
  .catch((error: unknown) => {
    console.error(
      "Owner bootstrap failed:",
      error instanceof Error ? error.message : "Unexpected error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
