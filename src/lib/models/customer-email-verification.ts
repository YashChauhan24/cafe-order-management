import { model, models, Schema } from "mongoose";

const customerEmailVerificationSchema = new Schema(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

customerEmailVerificationSchema.index(
  { customerId: 1, expiresAt: 1 },
);
customerEmailVerificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

export const CustomerEmailVerification =
  models.CustomerEmailVerification ??
  model("CustomerEmailVerification", customerEmailVerificationSchema);
