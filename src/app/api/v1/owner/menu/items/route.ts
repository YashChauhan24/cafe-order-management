import mongoose, { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { MenuCategory } from "@/lib/models/menu-category";
import { MenuItem } from "@/lib/models/menu-item";
import { OutletItemState } from "@/lib/models/outlet-item-state";
import { findAuthorizedOutlet } from "@/lib/repositories/staff-outlets";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import { menuItemCreateSchema } from "@/lib/validation/menu";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = menuItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid menu item details" }, { status: 400 });
  }

  const {
    outletId: requestedOutletId,
    categoryId: requestedCategoryId,
    ...itemFields
  } = parsed.data;
  const categoryId = new Types.ObjectId(requestedCategoryId);
  const outletId = new Types.ObjectId(requestedOutletId);
  const [category, outlet] = await Promise.all([
    MenuCategory.findOne(
      withTenantScope(
        { tenantId: staff.tenantId },
        { _id: categoryId, active: true },
      ),
    )
      .select("_id")
      .lean()
      .exec(),
    findAuthorizedOutlet(staff, outletId),
  ]);
  if (!category) {
    return Response.json({ error: "Active category not found" }, { status: 400 });
  }
  if (!outlet) {
    return Response.json({ error: "Outlet not found" }, { status: 404 });
  }

  const session = await mongoose.startSession();
  let itemId = "";
  try {
    await session.withTransaction(async () => {
      const [item] = await MenuItem.create(
        [
          {
            ...itemFields,
            categoryId,
            tenantId: staff.tenantId,
          },
        ],
        { session },
      );
      await OutletItemState.create(
        [
          {
            tenantId: staff.tenantId,
            outletId,
            itemId: item._id,
          },
        ],
        { session },
      );
      itemId = item._id.toString();
    });
  } finally {
    await session.endSession();
  }

  return Response.json({ id: itemId }, { status: 201 });
}
