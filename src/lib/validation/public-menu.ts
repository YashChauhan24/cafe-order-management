import { z } from "zod";

const publicMenuItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  imageUrl: z.string().nullable(),
  isVeg: z.boolean(),
  priceMinor: z.number().int().safe().nonnegative(),
  available: z.boolean(),
  unavailableOptionIds: z.array(z.string()),
  variants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      priceMinor: z.number().int().safe().nonnegative(),
    }),
  ),
  modifierGroups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      min: z.number().int(),
      max: z.number().int(),
      options: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          priceMinor: z.number().int().safe().nonnegative(),
        }),
      ),
    }),
  ),
});

export const publicMenuResponseSchema = z.object({
  tenant: z.object({
    name: z.string(),
    theme: z.object({
      logoUrl: z.string().nullable(),
      primary: z.string().nullable(),
      accent: z.string().nullable(),
      tagline: z.string().nullable(),
    }),
  }),
  outlet: z.object({
    name: z.string(),
    currency: z.string(),
    orderingPaused: z.boolean(),
    payAtCounter: z.boolean(),
  }),
  table: z.object({ label: z.string() }),
  categories: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      items: z.array(publicMenuItemSchema),
    }),
  ),
});

export type PublicMenuData = z.infer<typeof publicMenuResponseSchema>;
