import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { MenuItem } from "@/lib/models/menu-item";
import { OutletItemState } from "@/lib/models/outlet-item-state";
import { findAuthorizedOutlet } from "@/lib/repositories/staff-outlets";
import { withOutletScope, withTenantScope } from "@/lib/repositories/tenant-scope";
import {
  objectIdSchema,
  outletItemStateUpdateSchema,
} from "@/lib/validation/menu";

type RouteContext = {
  params: Promise<{ itemId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { itemId: rawItemId } = await params;
  const parsedItemId = objectIdSchema.safeParse(rawItemId);
  if (!parsedItemId.success) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = outletItemStateUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid outlet item details" }, { status: 400 });
  }

  const itemObjectId = new Types.ObjectId(parsedItemId.data);
  const { outletId, ...updates } = parsed.data;
  const outletObjectId = new Types.ObjectId(outletId);
  const [item, outlet] = await Promise.all([
    MenuItem.findOne(
      withTenantScope({ tenantId: staff.tenantId }, { _id: itemObjectId }),
    )
      .select("modifierGroups")
      .lean()
      .exec(),
    findAuthorizedOutlet(staff, outletObjectId),
  ]);
  if (!item) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }
  if (parsed.data.unavailableOptionIds) {
    const optionIds = new Set(
      (item.modifierGroups ?? []).flatMap((group) =>
        group.options.map((option) => option.id),
      ),
    );
    if (
      parsed.data.unavailableOptionIds.some(
        (optionId) => !optionIds.has(optionId),
      )
    ) {
      return Response.json(
        { error: "Unavailable options must belong to this menu item" },
        { status: 400 },
      );
    }
  }
  if (!outlet) {
    return Response.json({ error: "Outlet not found" }, { status: 404 });
  }

  const setOnInsert: { available?: boolean; unavailableOptionIds?: string[] } =
    {};
  if (updates.available === undefined) {
    setOnInsert.available = true;
  }
  if (updates.unavailableOptionIds === undefined) {
    setOnInsert.unavailableOptionIds = [];
  }

  const state = await OutletItemState.findOneAndUpdate(
    withOutletScope(
      { tenantId: staff.tenantId, outletId: outletObjectId },
      { itemId: itemObjectId },
    ),
    { $set: updates, $setOnInsert: setOnInsert },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: false,
    },
  )
    .select("available unavailableOptionIds priceOverrideMinor")
    .lean()
    .exec();

  return Response.json({
    available: state.available,
    unavailableOptionIds: state.unavailableOptionIds,
    priceOverrideMinor: state.priceOverrideMinor,
  });
}
