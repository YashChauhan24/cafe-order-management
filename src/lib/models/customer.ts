import { model, models, Schema, type Model } from "mongoose";

export type CustomerRecord = {
  googleSubject?: string;
  email: string;
  name: string;
  emailVerified: boolean;
  passwordHash?: string;
  pictureUrl?: string;
  phone?: string;
  active: boolean;
  failedAttempts: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
};

const customerSchema = new Schema<CustomerRecord>(
  {
    googleSubject: { type: String, trim: true },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    emailVerified: { type: Boolean, default: false },
    passwordHash: { type: String, select: false },
    pictureUrl: { type: String, trim: true, maxlength: 2048 },
    phone: { type: String, trim: true, match: /^\+[1-9]\d{7,14}$/ },
    active: { type: Boolean, default: true },
    failedAttempts: { type: Number, min: 0, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

customerSchema.index(
  { googleSubject: 1 },
  {
    unique: true,
    partialFilterExpression: { googleSubject: { $type: "string" } },
  },
);
customerSchema.index({ email: 1 }, { unique: true });

export const Customer =
  (models.Customer as Model<CustomerRecord> | undefined) ??
  model<CustomerRecord>("Customer", customerSchema);
