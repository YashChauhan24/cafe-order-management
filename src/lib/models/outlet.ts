import { model, models, Schema } from "mongoose";

import { integerNumberPath } from "./schema-helpers";

const addressSchema = new Schema(
  {
    line1: { type: String, trim: true },
    city: { type: String, trim: true },
    pin: { type: String, trim: true },
  },
  { _id: false },
);

const openingHoursSchema = new Schema(
  {
    day: integerNumberPath({ max: 6, min: 0 }),
    open: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    close: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
  },
  { _id: false },
);

const receiptSettingsSchema = new Schema(
  {
    widthMm: { type: Number, enum: [58, 80], default: 80 },
    footer: { type: String, trim: true, maxlength: 240 },
    showTaxId: { type: Boolean, default: false },
  },
  { _id: false },
);

const taxSettingsSchema = new Schema(
  {
    mode: {
      type: String,
      enum: ["none", "inclusive", "exclusive"],
      default: "none",
    },
    rateBp: { ...integerNumberPath({ max: 10000, required: false }), default: 0 },
  },
  { _id: false },
);

const outletSettingsSchema = new Schema(
  {
    autoAccept: { type: Boolean, default: false },
    payAtCounter: { type: Boolean, default: true },
    payOnline: { type: Boolean, default: true },
    unacceptedAlertSec: {
      ...integerNumberPath({ required: false }),
      default: 120,
    },
    receipt: { type: receiptSettingsSchema, default: () => ({}) },
    tax: { type: taxSettingsSchema, default: () => ({}) },
  },
  { _id: false },
);

const printerSchema = new Schema(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ["receipt", "kitchen"], required: true },
    name: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const outletSchema = new Schema(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: addressSchema, default: () => ({}) },
    timezone: { type: String, required: true, default: "Asia/Kolkata" },
    currency: { type: String, required: true, default: "INR", uppercase: true },
    orderingPaused: { type: Boolean, default: false },
    openingHours: { type: [openingHoursSchema], default: [] },
    settings: { type: outletSettingsSchema, default: () => ({}) },
    printers: { type: [printerSchema], default: [] },
  },
  { timestamps: true },
);

outletSchema.index({ tenantId: 1, _id: 1 });

export const Outlet = models.Outlet ?? model("Outlet", outletSchema);
