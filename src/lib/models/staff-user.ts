import { model, models, Schema, Types, type Model } from "mongoose";

export type StaffRole = "staff" | "cashier" | "manager" | "owner";

export type StaffUserRecord = {
  tenantId: Types.ObjectId;
  name: string;
  role: StaffRole;
  outletIds: Types.ObjectId[];
  email?: string;
  passwordHash?: string;
  pinHash?: string;
  active: boolean;
  failedAttempts: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
};

const staffUserSchema = new Schema<StaffUserRecord>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: {
      type: String,
      enum: ["staff", "cashier", "manager", "owner"],
      required: true,
    },
    outletIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Outlet" }],
      default: [],
    },
    email: { type: String, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    pinHash: { type: String, select: false },
    active: { type: Boolean, default: true },
    failedAttempts: { type: Number, min: 0, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

staffUserSchema.index(
  { tenantId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
  },
);

staffUserSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      email: { $type: "string" },
      role: { $in: ["owner", "manager"] },
    },
  },
);

export const StaffUser =
  (models.StaffUser as Model<StaffUserRecord> | undefined) ??
  model<StaffUserRecord>("StaffUser", staffUserSchema);
