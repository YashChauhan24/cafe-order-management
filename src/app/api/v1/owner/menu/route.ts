import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { MenuCategory } from "@/lib/models/menu-category";
import { MenuItem } from "@/lib/models/menu-item";
import { Outlet } from "@/lib/models/outlet";
import { OutletItemState } from "@/lib/models/outlet-item-state";
import {
  withOutletScope,
  withTenantScope,
} from "@/lib/repositories/tenant-scope";
import { ownerMenuResponseSchema } from "@/lib/validation/menu";

export async function GET(request: Request) {
  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (staff.role !== "owner" && staff.role !== "manager") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const outlets = await Outlet.find(
    withTenantScope(
      { tenantId: staff.tenantId },
      staff.role === "owner" ? {} : { _id: { $in: staff.outletIds } },
    ),
  )
    .select("name currency")
    .sort({ name: 1 })
    .lean()
    .exec();
  const params = new URL(request.url).searchParams;
  const requestedOutletId = params.get("outletId");
  const selectedOutlet = requestedOutletId
    ? outlets.find((outlet) => outlet._id.toString() === requestedOutletId)
    : outlets[0];

  if (requestedOutletId && !selectedOutlet) {
    return Response.json({ error: "Outlet not found" }, { status: 404 });
  }

  const categories = await MenuCategory.find({
    tenantId: staff.tenantId,
  })
    .sort({ sortOrder: 1, name: 1 })
    .select("name sortOrder active")
    .lean()
    .exec();
  const items = await MenuItem.find({ tenantId: staff.tenantId })
    .sort({ sortOrder: 1, name: 1 })
    .select(
      "categoryId name description imageUrl isVeg station active sortOrder basePriceMinor taxRateBp variants modifierGroups",
    )
    .lean()
    .exec();
  const states = selectedOutlet
    ? await OutletItemState.find(
        withOutletScope(
          {
            tenantId: staff.tenantId,
            outletId: selectedOutlet._id,
          },
          { itemId: { $in: items.map((item) => item._id) } },
        ),
      )
        .select("itemId available unavailableOptionIds priceOverrideMinor")
        .lean()
        .exec()
    : [];
  const outletStates = Object.fromEntries(
    states.map((state) => [
      state.itemId.toString(),
      {
        available: state.available,
        unavailableOptionIds: state.unavailableOptionIds,
        priceOverrideMinor: state.priceOverrideMinor ?? null,
      },
    ]),
  );

  const result = ownerMenuResponseSchema.safeParse({
    role: staff.role,
    outlets: outlets.map((outlet) => ({
      id: outlet._id.toString(),
      name: outlet.name,
      currency: outlet.currency,
    })),
    selectedOutletId: selectedOutlet?._id.toString() ?? null,
    categories: categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      sortOrder: category.sortOrder,
      active: category.active,
    })),
    items: items.map((item) => ({
      id: item._id.toString(),
      categoryId: item.categoryId.toString(),
      name: item.name,
      description: item.description ?? "",
      imageUrl: item.imageUrl ?? null,
      isVeg: item.isVeg,
      station: item.station ?? "bar",
      active: item.active ?? true,
      sortOrder: item.sortOrder ?? 0,
      basePriceMinor: item.basePriceMinor,
      taxRateBp: item.taxRateBp,
      variants: item.variants ?? [],
      modifierGroups: item.modifierGroups ?? [],
    })),
    outletStates,
  });

  if (!result.success) {
    throw new Error("Menu data did not match the owner menu response contract");
  }

  return Response.json(result.data, {
    headers: { "Cache-Control": "no-store" },
  });
}
