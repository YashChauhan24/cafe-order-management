import "server-only";

import { DiningTable } from "@/lib/models/dining-table";
import { MenuCategory } from "@/lib/models/menu-category";
import { MenuItem } from "@/lib/models/menu-item";
import { Outlet } from "@/lib/models/outlet";
import { OutletItemState } from "@/lib/models/outlet-item-state";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import {
  withOutletScope,
  withTenantScope,
} from "@/lib/repositories/tenant-scope";

export type PublicMenuItem = {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  isVeg: boolean;
  priceMinor: number;
  available: boolean;
  unavailableOptionIds: string[];
  variants: Array<{ id: string; name: string; priceMinor: number }>;
  modifierGroups: Array<{
    id: string;
    name: string;
    min: number;
    max: number;
    options: Array<{ id: string; name: string; priceMinor: number }>;
  }>;
};

export type PublicMenu = {
  tenant: {
    name: string;
    theme: {
      logoUrl: string | null;
      primary: string | null;
      accent: string | null;
      tagline: string | null;
    };
  };
  outlet: {
    name: string;
    currency: string;
    orderingPaused: boolean;
    payAtCounter: boolean;
  };
  table: { label: string };
  categories: Array<{
    id: string;
    name: string;
    items: PublicMenuItem[];
  }>;
};

export async function findPublicMenuByQrToken(
  qrToken: string,
): Promise<PublicMenu | null> {
  await connectToDatabase();

  const table = await DiningTable.findOne({ qrToken, active: true })
    .select("tenantId outletId label")
    .lean()
    .exec();
  if (!table) {
    return null;
  }

  const tenant = await Tenant.findOne({
    _id: table.tenantId,
    status: "active",
  })
    .select("name theme")
    .lean()
    .exec();
  if (!tenant) {
    return null;
  }

  const outlet = await Outlet.findOne(
    withTenantScope(
      { tenantId: table.tenantId },
      { _id: table.outletId },
    ),
  )
    .select("name currency orderingPaused settings.payAtCounter")
    .lean()
    .exec();
  if (!outlet) {
    return null;
  }

  const tenantScope = { tenantId: table.tenantId };
  const categories = await MenuCategory.find(
    withTenantScope(tenantScope, { active: true }),
  )
    .sort({ sortOrder: 1, name: 1 })
    .select("name")
    .lean()
    .exec();
  const categoryIds = categories.map((category) => category._id);
  const items = await MenuItem.find(
    withTenantScope(tenantScope, {
      active: true,
      categoryId: { $in: categoryIds },
    }),
  )
    .sort({ sortOrder: 1, name: 1 })
    .select(
      "categoryId name description imageUrl isVeg basePriceMinor variants modifierGroups",
    )
    .lean()
    .exec();
  const itemIds = items.map((item) => item._id);
  const states = await OutletItemState.find(
    withOutletScope(
      { tenantId: table.tenantId, outletId: table.outletId },
      { itemId: { $in: itemIds } },
    ),
  )
    .select("itemId available unavailableOptionIds priceOverrideMinor")
    .lean()
    .exec();

  const statesByItemId = new Map(
    states.map((state) => [state.itemId.toString(), state]),
  );
  const itemsByCategoryId = new Map<string, PublicMenuItem[]>();

  for (const item of items) {
    const state = statesByItemId.get(item._id.toString());
    const categoryId = item.categoryId.toString();
    const categoryItems = itemsByCategoryId.get(categoryId) ?? [];

    categoryItems.push({
      id: item._id.toString(),
      name: item.name,
      description: item.description ?? "",
      imageUrl: item.imageUrl ?? null,
      isVeg: item.isVeg,
      priceMinor: state?.priceOverrideMinor ?? item.basePriceMinor,
      available: state?.available ?? true,
      unavailableOptionIds: state?.unavailableOptionIds ?? [],
      variants: (item.variants ?? []).map(({ id, name, priceMinor }) => ({
        id,
        name,
        priceMinor,
      })),
      modifierGroups: (item.modifierGroups ?? []).map(
        ({ id, name, min, max, options }) => ({
          id,
          name,
          min,
          max,
          options: options.map(({ id: optionId, name: optionName, priceMinor }) => ({
            id: optionId,
            name: optionName,
            priceMinor,
          })),
        }),
      ),
    });

    itemsByCategoryId.set(categoryId, categoryItems);
  }

  return {
    tenant: {
      name: tenant.name,
      theme: {
        logoUrl: tenant.theme?.logoUrl ?? null,
        primary: tenant.theme?.primary ?? null,
        accent: tenant.theme?.accent ?? null,
        tagline: tenant.theme?.tagline ?? null,
      },
    },
    outlet: {
      name: outlet.name,
      currency: outlet.currency,
      orderingPaused: outlet.orderingPaused,
      payAtCounter: outlet.settings?.payAtCounter ?? true,
    },
    table: { label: table.label },
    categories: categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      items: itemsByCategoryId.get(category._id.toString()) ?? [],
    })),
  };
}
