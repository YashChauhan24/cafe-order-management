import { model, models, Schema } from "mongoose";

const otpRequestSchema = new Schema(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    staffUserId: {
      type: Schema.Types.ObjectId,
      ref: "StaffUser",
      required: true,
    },
    challengeId: { type: String, required: true, unique: true },
    purpose: { type: String, enum: ["owner_login"], required: true },
    codeHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, min: 0, default: 0 },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

otpRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpRequest =
  models.OtpRequest ?? model("OtpRequest", otpRequestSchema);
