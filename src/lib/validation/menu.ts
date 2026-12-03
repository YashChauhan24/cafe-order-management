import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const minorUnitSchema = z.number().int().safe().nonnegative();

export const menuCategoryCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    sortOrder: z.number().int().safe().default(0),
  })
  .strict();

export const menuCategoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.number().int().safe().optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

const menuItemFieldsSchema = z
  .object({
    categoryId: objectIdSchema,
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000),
    imageUrl: z.union([z.string().url().max(2048), z.literal("")]).optional(),
    isVeg: z.boolean(),
    station: z.enum(["bar", "kitchen"]),
    active: z.boolean(),
    sortOrder: z.number().int().safe(),
    basePriceMinor: minorUnitSchema,
    taxRateBp: z.number().int().safe().min(0).max(10000),
  })
  .strict();

export const menuItemCreateSchema = menuItemFieldsSchema
  .extend({
    description: z.string().trim().max(1000).default(""),
    active: z.boolean().default(true),
    sortOrder: z.number().int().safe().default(0),
    outletId: objectIdSchema,
  });

export const menuItemUpdateSchema = menuItemFieldsSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0);

export const outletItemStateUpdateSchema = z
  .object({
    outletId: objectIdSchema,
    available: z.boolean().optional(),
    unavailableOptionIds: z.array(z.string().min(1).max(80)).max(100).optional(),
    priceOverrideMinor: minorUnitSchema.nullable().optional(),
  })
  .strict()
  .refine((value) =>
    Object.keys(value).some((key) => key !== "outletId"),
  );

const modifierOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  priceMinor: minorUnitSchema,
});

const modifierGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  min: z.number().int(),
  max: z.number().int(),
  options: z.array(modifierOptionSchema),
});

const menuItemDtoSchema = z.object({
  id: objectIdSchema,
  categoryId: objectIdSchema,
  name: z.string(),
  description: z.string(),
  imageUrl: z.string().nullable(),
  isVeg: z.boolean(),
  station: z.enum(["bar", "kitchen"]),
  active: z.boolean(),
  sortOrder: z.number().int(),
  basePriceMinor: minorUnitSchema,
  taxRateBp: z.number().int(),
  variants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      priceMinor: minorUnitSchema,
    }),
  ),
  modifierGroups: z.array(modifierGroupSchema),
});

const outletItemStateDtoSchema = z.object({
  available: z.boolean(),
  unavailableOptionIds: z.array(z.string()),
  priceOverrideMinor: minorUnitSchema.nullable(),
});

export const ownerMenuResponseSchema = z.object({
  role: z.enum(["owner", "manager"]),
  outlets: z.array(
    z.object({
      id: objectIdSchema,
      name: z.string(),
      currency: z.string(),
    }),
  ),
  selectedOutletId: objectIdSchema.nullable(),
  categories: z.array(
    z.object({
      id: objectIdSchema,
      name: z.string(),
      sortOrder: z.number().int(),
      active: z.boolean(),
    }),
  ),
  items: z.array(menuItemDtoSchema),
  outletStates: z.record(z.string(), outletItemStateDtoSchema),
});

export type OwnerMenuData = z.infer<typeof ownerMenuResponseSchema>;
