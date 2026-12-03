import { z } from "zod";

import { objectIdSchema } from "./menu";

const orderStatusSchema = z.enum([
  "placed",
  "accepted",
  "preparing",
  "ready",
  "served",
  "cancelled",
]);

export const staffOrderQueueResponseSchema = z.object({
  outlets: z.array(
    z.object({
      id: objectIdSchema,
      name: z.string(),
    }),
  ),
  selectedOutletId: objectIdSchema.nullable(),
  orders: z.array(
    z.object({
      id: objectIdSchema,
      outletName: z.string(),
      tableLabel: z.string(),
      status: orderStatusSchema,
      currency: z.string(),
      totalMinor: z.number().int().safe().nonnegative(),
      items: z.array(
        z.object({
          name: z.string(),
          quantity: z.number().int().positive(),
          selectedVariant: z.string().nullable(),
          modifiers: z.array(
            z.object({
              groupName: z.string(),
              name: z.string(),
            }),
          ),
        }),
      ),
      createdAt: z.string(),
    }),
  ),
});

export const staffOrderStatusUpdateSchema = z
  .object({
    status: z.enum(["accepted", "preparing", "ready", "served", "cancelled"]),
  })
  .strict();

export const staffOrderStatusUpdateResponseSchema = z.object({
  orderId: objectIdSchema,
  status: orderStatusSchema,
  updatedAt: z.string(),
});

export type StaffOrderQueueResponse = z.infer<
  typeof staffOrderQueueResponseSchema
>;
export type StaffOrderStatusUpdate = z.infer<
  typeof staffOrderStatusUpdateSchema
>;
