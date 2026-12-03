import { z } from "zod";

import { objectIdSchema } from "./menu";

export const tableCreateSchema = z
  .object({
    outletId: objectIdSchema,
    label: z.string().trim().min(1).max(40),
  })
  .strict();

export const tableUpdateSchema = z
  .object({
    label: z.string().trim().min(1).max(40).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const tableManagementResponseSchema = z.object({
  role: z.enum(["owner", "manager"]),
  outlets: z.array(
    z.object({
      id: objectIdSchema,
      name: z.string(),
    }),
  ),
  selectedOutletId: objectIdSchema.nullable(),
  tables: z.array(
    z.object({
      id: objectIdSchema,
      label: z.string(),
      qrToken: z.string(),
      active: z.boolean(),
    }),
  ),
});

export type TableManagementData = z.infer<
  typeof tableManagementResponseSchema
>;
