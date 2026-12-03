import { randomBytes } from "node:crypto";
import { model, models, Schema } from "mongoose";

const diningTableSchema = new Schema(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    outletId: {
      type: Schema.Types.ObjectId,
      ref: "Outlet",
      required: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    qrToken: {
      type: String,
      required: true,
      unique: true,
      default: () => randomBytes(24).toString("base64url"),
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

diningTableSchema.index(
  { tenantId: 1, outletId: 1, label: 1 },
  { unique: true },
);

export const DiningTable =
  models.DiningTable ?? model("DiningTable", diningTableSchema);
