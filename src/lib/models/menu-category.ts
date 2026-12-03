import { model, models, Schema } from "mongoose";

import { integerNumberPath } from "./schema-helpers";

const menuCategorySchema = new Schema(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    sortOrder: { ...integerNumberPath({ required: false }), default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

menuCategorySchema.index({ tenantId: 1, active: 1, sortOrder: 1 });

export const MenuCategory =
  models.MenuCategory ?? model("MenuCategory", menuCategorySchema);
