import { model, models, Schema } from "mongoose";

const outletItemStateSchema = new Schema(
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
    itemId: {
      type: Schema.Types.ObjectId,
      ref: "MenuItem",
      required: true,
    },
    available: { type: Boolean, default: true },
    unavailableOptionIds: { type: [String], default: [] },
    priceOverrideMinor: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: (value: number | null) =>
          value === null || Number.isSafeInteger(value),
        message: "Price override must be a whole number of minor units",
      },
    },
  },
  { timestamps: true },
);

outletItemStateSchema.index(
  { tenantId: 1, outletId: 1, itemId: 1 },
  { unique: true },
);

export const OutletItemState =
  models.OutletItemState ??
  model("OutletItemState", outletItemStateSchema);
