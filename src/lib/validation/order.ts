import { z } from "zod";

import { objectIdSchema } from "./menu";

export const orderItemInputSchema = z
  .object({
    itemId: objectIdSchema,
    quantity: z.number().int().min(1).max(20),
    variantId: z.string().min(1).max(80).optional(),
    modifierSelections: z
      .array(
        z
          .object({
            groupId: z.string().min(1).max(80),
            optionIds: z.array(z.string().min(1).max(80)).max(20),
          })
          .strict(),
      )
      .max(20)
      .default([]),
  })
  .strict();

export const orderCreateSchema = z
  .object({
    qrToken: z.string().min(24).max(128),
    items: z.array(orderItemInputSchema).min(1).max(30),
  })
  .strict();

export const orderCreateResponseSchema = z.object({
  orderId: objectIdSchema,
  trackingToken: z.string().length(64).regex(/^[a-f\d]+$/i),
  status: z.enum([
    "placed",
    "accepted",
    "preparing",
    "ready",
    "served",
    "cancelled",
  ]),
  currency: z.string(),
  totalMinor: z.number().int().safe().nonnegative(),
});

export const orderTrackingResponseSchema = z.object({
  orderId: objectIdSchema,
  tableLabel: z.string(),
  status: z.enum([
    "placed",
    "accepted",
    "preparing",
    "ready",
    "served",
    "cancelled",
  ]),
  paymentMethod: z.literal("pay_at_counter"),
  paymentStatus: z.enum(["unpaid", "pending", "paid", "failed", "refunded"]),
  currency: z.string(),
  subtotalMinor: z.number().int().safe().nonnegative(),
  taxMinor: z.number().int().safe().nonnegative(),
  totalMinor: z.number().int().safe().nonnegative(),
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().positive(),
      unitPriceMinor: z.number().int().safe().nonnegative(),
      lineSubtotalMinor: z.number().int().safe().nonnegative(),
      taxMinor: z.number().int().safe().nonnegative(),
      totalMinor: z.number().int().safe().nonnegative(),
      selectedVariant: z
        .object({ id: z.string(), name: z.string() })
        .nullable(),
      modifiers: z.array(
        z.object({
          groupName: z.string(),
          name: z.string(),
          priceMinor: z.number().int().safe().nonnegative(),
        }),
      ),
    }),
  ),
  statusHistory: z.array(
    z.object({
      status: z.enum([
        "placed",
        "accepted",
        "preparing",
        "ready",
        "served",
        "cancelled",
      ]),
      at: z.string(),
      note: z.string().nullable(),
    }),
  ),
  createdAt: z.string(),
});

export type OrderCreateInput = z.infer<typeof orderCreateSchema>;
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type OrderCreateResponse = z.infer<typeof orderCreateResponseSchema>;
export type OrderTrackingResponse = z.infer<
  typeof orderTrackingResponseSchema
>;
