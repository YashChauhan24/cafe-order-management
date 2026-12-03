import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { MenuCategory } from "@/lib/models/menu-category";
import { MenuItem } from "@/lib/models/menu-item";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import {
  menuItemUpdateSchema,
  objectIdSchema,
} from "@/lib/validation/menu";

type RouteContext = {
  params: Promise<{ itemId: string }>;
};

async function getItemId(params: RouteContext["params"]) {
  const { itemId } = await params;
  const parsed = objectIdSchema.safeParse(itemId);
  return parsed.success ? parsed.data : null;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const itemId = await getItemId(params);
  if (!itemId) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = menuItemUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid menu item details" }, { status: 400 });
  }

  const { categoryId: requestedCategoryId, ...otherUpdates } = parsed.data;
  const scopedItemFilter = withTenantScope(
    { tenantId: staff.tenantId },
    { _id: new Types.ObjectId(itemId) },
  );
  const existingItem = await MenuItem.findOne(scopedItemFilter)
    .select("categoryId")
    .lean()
    .exec();
  if (!existingItem) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  const updates = requestedCategoryId
    ? {
        ...otherUpdates,
        categoryId: new Types.ObjectId(requestedCategoryId),
      }
    : otherUpdates;
  if (requestedCategoryId) {
    const category = await MenuCategory.findOne(
      withTenantScope(
        { tenantId: staff.tenantId },
        { _id: new Types.ObjectId(requestedCategoryId) },
      ),
    )
      .select("active")
      .lean()
      .exec();
    if (
      !category ||
      (!category.active &&
        !existingItem.categoryId.equals(
          new Types.ObjectId(requestedCategoryId),
        ))
    ) {
      return Response.json({ error: "Active category not found" }, { status: 400 });
    }
  }

  const item = await MenuItem.findOneAndUpdate(
    scopedItemFilter,
    { $set: updates },
    { new: true, runValidators: true },
  )
    .select("_id")
    .lean()
    .exec();
  if (!item) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  return Response.json({ updated: true });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const itemId = await getItemId(params);
  if (!itemId) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  const item = await MenuItem.findOneAndUpdate(
    withTenantScope(
      { tenantId: staff.tenantId },
      { _id: new Types.ObjectId(itemId) },
    ),
    { $set: { active: false } },
    { new: true },
  )
    .select("_id")
    .lean()
    .exec();
  if (!item) {
    return Response.json({ error: "Menu item not found" }, { status: 404 });
  }

  return Response.json({ archived: true });
}
