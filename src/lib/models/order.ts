import { model, models, Schema, Types, type Model } from "mongoose";

import { integerNumberPath } from "./schema-helpers";

export const ORDER_STATUSES = [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "served",
  "cancelled",
] as const;

const selectedModifierSchema = new Schema(
  {
    groupId: { type: String, required: true },
    groupName: { type: String, required: true },
    optionId: { type: String, required: true },
    name: { type: String, required: true },
    priceMinor: integerNumberPath(),
  },
  { _id: false },
);

const orderItemSchema = new Schema(
  {
    menuItemId: {
      type: Schema.Types.ObjectId,
      ref: "MenuItem",
      required: true,
    },
    name: { type: String, required: true },
    quantity: integerNumberPath({ min: 1, max: 20 }),
    unitPriceMinor: integerNumberPath(),
    lineSubtotalMinor: integerNumberPath(),
    taxRateBp: integerNumberPath({ max: 10000 }),
    taxMinor: integerNumberPath(),
    totalMinor: integerNumberPath(),
    selectedVariant: {
      type: new Schema(
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    modifiers: { type: [selectedModifierSchema], default: [] },
  },
  { _id: false },
);

const statusHistorySchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    actorType: {
      type: String,
      enum: ["guest", "staff", "system"],
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "StaffUser",
      default: null,
    },
    at: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false },
);

export type OrderRecord = {
  createdAt?: Date;
  updatedAt?: Date;
  tenantId: Types.ObjectId;
  outletId: Types.ObjectId;
  tableId: Types.ObjectId;
  tableLabel: string;
  currency: string;
  tradingDate: string;
  items: Array<{
    menuItemId: Types.ObjectId;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineSubtotalMinor: number;
    taxRateBp: number;
    taxMinor: number;
    totalMinor: number;
    selectedVariant?: { id: string; name: string } | null;
    modifiers: Array<{
      groupId: string;
      groupName: string;
      optionId: string;
      name: string;
      priceMinor: number;
    }>;
  }>;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  status: (typeof ORDER_STATUSES)[number];
  statusHistory: Array<{
    status: (typeof ORDER_STATUSES)[number];
    actorType: "guest" | "staff" | "system";
    actorId: Types.ObjectId | null;
    at: Date;
    note?: string;
  }>;
  paymentMethod: "pay_at_counter";
  paymentStatus: "unpaid" | "pending" | "paid" | "failed" | "refunded";
  idempotencyKey: string;
  requestHash: string;
  trackingTokenHash: string;
};

const orderSchema = new Schema<OrderRecord>(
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
    tableId: {
      type: Schema.Types.ObjectId,
      ref: "DiningTable",
      required: true,
    },
    tableLabel: { type: String, required: true },
    currency: { type: String, required: true, uppercase: true },
    tradingDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    items: { type: [orderItemSchema], required: true, minlength: 1 },
    subtotalMinor: integerNumberPath(),
    taxMinor: integerNumberPath(),
    totalMinor: integerNumberPath(),
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: "placed",
    },
    statusHistory: { type: [statusHistorySchema], required: true },
    paymentMethod: {
      type: String,
      enum: ["pay_at_counter"],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "paid", "failed", "refunded"],
      required: true,
      default: "unpaid",
    },
    idempotencyKey: { type: String, required: true, select: false },
    requestHash: { type: String, required: true, select: false },
    trackingTokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
  },
  { timestamps: true },
);

orderSchema.index(
  { tenantId: 1, outletId: 1, idempotencyKey: 1 },
  { unique: true },
);
orderSchema.index({ tenantId: 1, outletId: 1, status: 1, createdAt: 1 });
orderSchema.index({ tenantId: 1, outletId: 1, tradingDate: 1 });

export const Order =
  (models.Order as Model<OrderRecord> | undefined) ??
  model<OrderRecord>("Order", orderSchema);
