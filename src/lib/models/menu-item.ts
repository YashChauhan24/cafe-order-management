import { model, models, Schema, Types, type Model } from "mongoose";

import { integerNumberPath } from "./schema-helpers";

export type MenuVariant = {
  id: string;
  name: string;
  priceMinor: number;
};

export type MenuModifierOption = {
  id: string;
  name: string;
  priceMinor: number;
};

export type MenuModifierGroup = {
  id: string;
  name: string;
  min: number;
  max: number;
  options: MenuModifierOption[];
};

export type MenuItemRecord = {
  tenantId: Types.ObjectId;
  categoryId: Types.ObjectId;
  name: string;
  description: string;
  imageUrl?: string;
  isVeg: boolean;
  station: "bar" | "kitchen";
  active: boolean;
  sortOrder: number;
  basePriceMinor: number;
  costPriceMinor?: number;
  taxRateBp: number;
  variants: MenuVariant[];
  modifierGroups: MenuModifierGroup[];
};

const variantSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    priceMinor: integerNumberPath(),
  },
  { _id: false },
);

const modifierOptionSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    priceMinor: integerNumberPath(),
  },
  { _id: false },
);

const modifierGroupSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    min: { ...integerNumberPath({ required: false }), default: 0 },
    max: { ...integerNumberPath({ required: false }), default: 1 },
    options: { type: [modifierOptionSchema], default: [] },
  },
  { _id: false },
);

const menuItemSchema = new Schema<MenuItemRecord>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "MenuCategory",
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    imageUrl: { type: String, trim: true },
    isVeg: { type: Boolean, required: true },
    station: { type: String, enum: ["bar", "kitchen"], default: "bar" },
    active: { type: Boolean, default: true },
    sortOrder: { ...integerNumberPath({ required: false }), default: 0 },
    basePriceMinor: integerNumberPath(),
    costPriceMinor: { ...integerNumberPath({ required: false }), select: false },
    taxRateBp: integerNumberPath({ max: 10000, required: true }),
    variants: { type: [variantSchema], default: [] },
    modifierGroups: { type: [modifierGroupSchema], default: [] },
  },
  { timestamps: true },
);

menuItemSchema.index({ tenantId: 1, categoryId: 1, sortOrder: 1 });
menuItemSchema.index({ tenantId: 1, active: 1 });

export const MenuItem =
  (models.MenuItem as Model<MenuItemRecord> | undefined) ??
  model<MenuItemRecord>("MenuItem", menuItemSchema);
